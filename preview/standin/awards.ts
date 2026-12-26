/** Profile borders and badges: profile_borders.py, profile_badges.py, profile_unlocks.py. */
import type { Account } from './account';
import { cardioSessions, isOnFoot } from './cardio';
import { muscleCredits } from './dashboard';
import { addDays, byText, daysBetween, groupBy, maxDay, minDay, Refusal, round, type Row, runLengths, startOfWeek, sum, weekday } from './lib';
import { allRecords } from './records';

const KG_TO_LB = 2.2046226218;
const PINNED = 4;

/** What each border is measured by and its target, for everyone or as [men, women]. */
type Target = number | [number, number];
const steps = (metric: string, key: string, targets: Target[]): Array<[string, string, Target]> =>
  targets.map((target, index) => [`${key}-${index + 1}`, metric, target]);
const BORDERS: Array<[key: string, metric: string, target: Target]> = [
  ['seven-straight', 'logged_21_days', 7],
  ['locked-in', 'logged_90_days', 30],
  ['hundred-days', 'logged_200_days', 100],
  ['first-steps', 'workouts', 5],
  ['regular', 'workouts', 50],
  ['centurion', 'workouts', 100],
  ['veteran', 'workouts', 250],
  ['old-guard', 'workouts', 500],
  ['living-legend', 'workouts', 1000],
  ['monday-club', 'monday_streak', 12],
  ['dawn-patrol', 'early_starts', 25],
  ['night-shift', 'late_starts', 25],
  ['specialist', 'same_workout', 25],
  ['balanced-build', 'balanced_weeks', 16],
  ['iron-habit', 'week_streak', 16],
  ['iron-legion', 'legion_weeks', 26],
  ['four-seasons', 'months_trained', 12],
  ['eight-seasons', 'months_in_all', 24],
  ['twelve-seasons', 'months_in_all', 36],
  ['twenty-seasons', 'months_in_all', 60],
  ['whale-lifter', 'tonnes', 200],
  ['million-kilo', 'tonnes', 1000],
  ['moonshot', 'tonnes', 3000],
  ['iron-lady', 'tonnes', 7300],
  ['on-the-clock', 'training_hours', 25],
  ['hundred-hours', 'training_hours', 100],
  ['clockwork', 'training_hours', 300],
  ['thousand-hours', 'training_hours', 1000],
  ...steps('bench_kg', 'bench-club', [[40, 20], [60, 30], [100, 50], [130, 70], [160, 90]]),
  ...steps('squat_kg', 'squat-club', [[60, 40], [100, 60], [140, 85], [180, 110], [220, 140]]),
  ...steps('deadlift_kg', 'deadlift-club', [[100, 60], [140, 90], [180, 120], [220, 145], [260, 170]]),
  ...steps('press_kg', 'press-club', [[30, 20], [50, 27.5], [65, 37.5], [85, 47.5], [100, 57.5]]),
  ...steps('total_ratio', 'pound-for-pound', [[4, 3], [5, 3.75], [6, 4.5]]),
  ...steps('bodyweight_reps', 'gravity-defier', [[1, 1], [8, 3], [15, 6], [30, 18], [40, 25]]),
  ['hat-trick', 'records_in_workout', 3],
  ['old-rival', 'old_rivals', 1],
  ...steps('records', 'record-breaker', [50, 300, 600, 1000]),
  ['marathon-month', 'cardio_month_km', 42.2],
  ...steps('on_foot_km', 'long-haul', [100, 500, 1500, 3500]),
  ...steps('cardio_week_minutes', 'cardiomaniac', [150, 360, 720]),
  ...steps('best_5k_seconds', 'pace-5k', [[1920, 2160], [1560, 1800], [1320, 1530], [1140, 1320], [1020, 1170]]),
  ['hybrid', 'hybrid_weeks', 20],
  ['everest', 'climb_45_m', 8849],
  ['seven-summits', 'climb_180_m', 43313],
];
const MEASURES = new Map(BORDERS.map(([key, metric, target]) => [key, { metric, target }]));
/** Gravity Defier can be earned with dips instead. */
const DIPS: Record<string, [number, number]> = {
  'gravity-defier-1': [5, 3],
  'gravity-defier-2': [15, 8],
  'gravity-defier-3': [25, 15],
  'gravity-defier-4': [45, 28],
  'gravity-defier-5': [60, 38],
};
const LIFT_TEXT: Record<string, string> = {
  bench_kg: 'Bench press',
  squat_kg: 'Squat',
  deadlift_kg: 'Deadlift',
  press_kg: 'Overhead press',
};
const LIFTS: Record<string, string> = {
  'barbell bench press': 'bench',
  'back squat': 'squat',
  deadlift: 'deadlift',
  'sumo deadlift': 'deadlift',
  'overhead press': 'press',
};
const MOVES: Record<string, string> = {
  'pull-up': 'pull-ups',
  'chin-up': 'pull-ups',
  'weighted pull-up': 'pull-ups',
  'weighted chin-up': 'pull-ups',
  dips: 'dips',
  dip: 'dips',
  'weighted dips': 'dips',
  'weighted dip': 'dips',
};
const words = (text: string) => new Set(text.split(','));
const REGIONS = [
  words('chest,pectorals,pectoral,pecs,pec,upper pectorals,chest / triceps'),
  words(
    'back,lats,lat,mid / upper back,upper back,lower back,upper traps,traps,trap,rhomboids,spinal erectors,posterior chain',
  ),
  words(
    'legs,leg,quadriceps,quads,quad,hamstrings,hamstring,glutes,glute,calves,calf,adductors,abductors,posterior chain',
  ),
  words('shoulders,shoulder,delts,delt,deltoids,front delts,side delts,rear deltoids,rear delts'),
  words('arms,arm,biceps,bicep,triceps,tricep,forearms,forearm,chest / triceps'),
];
const CLIMB_DAYS: Record<string, number> = { climb_45_m: 45, climb_180_m: 180 };

interface History {
  workouts: Row[];
  /** Whether one of them holds nothing but cardio, which no number called "Workouts" counts. */
  countsCardioOnly: boolean;
  cardio: Row[];
  weighIns: string[];
  sets: Array<{ day: string; workout: string; lift?: string; move?: string; weight: number; reps: number; body: number | null; regions: number[] }>;
  records: Array<{ day: string; workout: string; exercise: string; strength: boolean }>;
  firstLogged: Map<string, string>;
  efforts: Array<{ day: string; seconds: number; km: number; saved: string }>;
  week: (day: string) => string;
}

function history(account: Account): History {
  return account.memo('award-history', () => {
    const { db } = account;
    const today = account.today();
    const week = (day: string) => startOfWeek(day, db.awards_week_start ?? db.preferences.week_start);
    const all = account.savedFirst().filter((row) => row.workout_date <= today);
    const own = db.cardio.filter((row) => row.session_date <= today);
    const weighIns = db.measurements.filter((row) => row.measurement_date <= today);
    // Saved on time, or within the two backdated entries a week that still count.
    const counted = new Set<string>();
    const used = new Map<string, number>();
    const entries = [
      ...all.map((row) => ({ id: row.id, day: row.workout_date, saved: row.created_at })),
      ...own
        .filter((row) => !row.source_workout_id)
        .map((row) => ({ id: row.id, day: row.session_date, saved: row.created_at })),
      ...weighIns.map((row) => ({ id: row.id, day: row.measurement_date, saved: row.created_at })),
    ].sort((a, b) => byText(a.saved ?? '', b.saved ?? ''));
    for (const { id, day, saved } of entries) {
      const savedDay = saved?.slice(0, 10);
      if (!saved || daysBetween(day, savedDay) <= 2) counted.add(id);
      else if ((used.get(week(savedDay)) ?? 0) < 2) {
        used.set(week(savedDay), (used.get(week(savedDay)) ?? 0) + 1);
        counted.add(id);
      }
    }
    const workouts = all.filter((row) => counted.has(row.id));
    const sets: History['sets'] = [];
    const firstLogged = new Map<string, string>();
    const efforts: History['efforts'] = [];
    const regions = new Map<string, number[]>();
    const regionsOf = (exercise: Row): number[] => {
      if (!regions.has(exercise.id)) {
        const muscles = muscleCredits(exercise, today, false).map(([muscle]) => muscle.toLowerCase());
        regions.set(
          exercise.id,
          REGIONS.flatMap((names, index) => (muscles.some((muscle) => names.has(muscle)) ? [index] : [])),
        );
      }
      return regions.get(exercise.id)!;
    };
    for (const workout of all)
      for (const movement of workout.movements) {
        const exercise = account.exercise(movement.exercise_id);
        const name = exercise.name.toLowerCase();
        if (!firstLogged.has(exercise.id) && movement.sets.some((set: Row) => set.completed))
          firstLogged.set(exercise.id, workout.workout_date);
        for (const set of movement.sets) {
          if (!set.completed || set.warmup || set.set_type === 'warmup') continue;
          if (exercise.kind === 'cardio') {
            if (set.distance_km >= 3 && set.duration_seconds > 0 && isOnFoot(exercise.name) && counted.has(workout.id))
              efforts.push({
                day: workout.workout_date,
                seconds: set.duration_seconds,
                km: set.distance_km,
                saved: workout.created_at,
              });
          } else if (exercise.kind === 'strength' && !set.failed && set.reps >= 1)
            sets.push({
              day: workout.workout_date,
              workout: workout.id,
              lift: LIFTS[name],
              move: set.weight_kg == null || set.weight_kg >= 0 ? MOVES[name] : undefined,
              weight: Math.max(set.weight_kg ?? 0, 0),
              reps: set.reps,
              body: set.bodyweight_kg > 0 ? set.bodyweight_kg : null,
              regions: regionsOf(exercise),
            });
        }
      }
    const cardio = cardioSessions(account).filter(
      (row) => row.session_date <= today && counted.has(row.source_workout_id ?? row.id),
    );
    for (const row of cardio)
      if (!row.source_workout_id && isOnFoot(row.activity_type) && row.distance_km >= 3 && row.duration_minutes > 0)
        efforts.push({
          day: row.session_date,
          seconds: row.duration_minutes * 60,
          km: row.distance_km,
          saved: row.created_at,
        });
    const records = allRecords(account)
      .filter((record) => record.scope === 'all_time' && record.value > 0 && record.achieved_date <= today)
      .map((record) => ({
        day: record.achieved_date as string,
        workout: record.workout_id as string,
        exercise: record.exercise_id as string,
        strength: ['relative_strength', 'estimated_1rm'].includes(record.record_type),
      }));
    return {
      workouts,
      countsCardioOnly: workouts.some((row) => account.isCardioOnly(row)),
      cardio,
      weighIns: weighIns.filter((row) => counted.has(row.id)).map((row) => row.measurement_date),
      sets,
      records,
      firstLogged,
      efforts,
      week,
    };
  });
}

/** What some borders count in a row, and how much of it they let someone miss: runs.py. */
interface RunRule {
  unit: 'Mondays' | 'weeks' | 'months';
  /** Training days that make one count. */
  days: number;
  missed: number;
  span: number;
}
const WEEKS_OFF = { missed: 2, span: 8 };
const RUNS: Record<string, RunRule> = {
  monday_streak: { unit: 'Mondays', days: 1, ...WEEKS_OFF },
  week_streak: { unit: 'weeks', days: 4, ...WEEKS_OFF },
  legion_weeks: { unit: 'weeks', days: 5, ...WEEKS_OFF },
  months_trained: { unit: 'months', days: 4, missed: 2, span: 12 },
};
/** Days logged inside a window of this many. */
const WINDOWS: Record<string, number> = { logged_21_days: 21, logged_90_days: 90, logged_200_days: 200 };
/** These first asked for their number without a miss; who met that keeps the day it gave. */
const FIRST_RULES = new Set([
  'seven-straight',
  'locked-in',
  'hundred-days',
  'monday-club',
  'iron-habit',
  'iron-legion',
  'four-seasons',
]);

const month = (day: string) => day.slice(0, 7);
const runNumber = (unit: RunRule['unit'], day: string) =>
  unit === 'months'
    ? Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1
    : Math.floor(daysBetween('1970-01-01', day) / 7);

/** The first day of the week or month (or the Monday) this many after the one from `first`. */
function runDay(unit: RunRule['unit'], first: string, count: number): string {
  if (unit !== 'months') return addDays(first, 7 * count);
  const number = runNumber(unit, first) + count;
  return `${Math.floor(number / 12)}-${String((number % 12) + 1).padStart(2, '0')}-01`;
}

/** Each Monday, week or month trained enough, by its first day, with the day that did it. */
function countedDays(days: string[], rule: RunRule, week: (day: string) => string): Map<string, string> {
  const counted = new Map<string, string>();
  const trained = new Map<string, number>();
  for (const day of days) {
    if (rule.unit === 'Mondays' && weekday(day)) continue;
    const first = rule.unit === 'weeks' ? week(day) : rule.unit === 'months' ? `${month(day)}-01` : day;
    trained.set(first, (trained.get(first) ?? 0) + 1);
    if (trained.get(first) === rule.days) counted.set(first, day);
  }
  return counted;
}

const noStreak = (unit: string): Row => ({
  unit,
  current: 0,
  current_start: null,
  current_end: null,
  best: 0,
  best_start: null,
  best_end: null,
  active: false,
  broken_on: null,
});

/** The latest and the longest run of these Mondays, weeks or months. */
function runDetails(counted: string[], rule: RunRule, through: string, week: (day: string) => string): Row {
  const { unit, missed, span } = rule;
  const read = noStreak(unit);
  if (!counted.length) return read;
  const numbers = counted.map((first) => runNumber(unit, first));
  // The next one that can still count: this week or month, or the first Monday from today.
  const upcoming = runNumber(
    unit,
    unit === 'Mondays' ? addDays(through, (7 - weekday(through)) % 7) : unit === 'weeks' ? week(through) : through,
  );
  const lengths = runLengths(numbers, missed, span);
  const lastDay = (first: string) =>
    unit === 'Mondays' ? first : minDay(addDays(runDay(unit, first, 1), -1), through);
  const end = counted.length - 1;
  read.best = Math.max(...lengths);
  const last = lengths.lastIndexOf(read.best);
  read.best_start = counted[last - read.best + 1];
  read.best_end = lastDay(counted[last]);
  read.current = lengths[end];
  read.active = true;
  if (upcoming > numbers[end]) {
    // The run that counting the next one would carry on.
    const open = runLengths([...numbers, upcoming], missed, span)[end + 1] - 1;
    read.active = open > 0;
    read.current = open || lengths[end];
  }
  read.current_start = counted[counted.length - read.current];
  read.current_end = lastDay(counted[end]);
  if (!read.active) read.broken_on = runDay(unit, counted[end], missed + 1);
  return read;
}

/** The days logged in the `span` days up to `through`, and the most in any such window. */
function windowDetails(logged: string[], span: number, through: string): Row {
  const read = noStreak('days');
  let first = 0;
  logged.forEach((day, last) => {
    while (daysBetween(logged[first], day) >= span) first += 1;
    if (last - first + 1 >= read.best)
      Object.assign(read, { best: last - first + 1, best_start: logged[first], best_end: day });
  });
  const recent = logged.filter((day) => day > addDays(through, -span));
  if (recent.length)
    Object.assign(read, {
      current: recent.length,
      current_start: recent[0],
      current_end: recent[recent.length - 1],
      active: true,
    });
  return read;
}

/** The day a border's first rule was met, its number in a row without a miss, if it ever was. */
function firstRuleDay(account: Account, border: Row): string | null {
  const measure = MEASURES.get(border.key);
  if (!measure || !FIRST_RULES.has(border.key)) return null;
  const { workouts, cardio, weighIns, week } = history(account);
  const days = workouts.map((row) => row.workout_date as string);
  const rule = RUNS[measure.metric];
  const all = rule ? days : [...days, ...cardio.map((row) => row.session_date as string), ...weighIns];
  const sorted = [...new Set(all)].sort();
  const counted = rule ? countedDays(sorted, rule, week) : new Map(sorted.map((day) => [day, day]));
  const numbers = [...counted.keys()].map((day) =>
    rule ? runNumber(rule.unit, day) : daysBetween('1970-01-01', day),
  );
  const at = runLengths(numbers, 0, 2).findIndex((length) => length >= (measure.target as number));
  return at < 0 ? null : [...counted.values()][at];
}

interface Stats {
  values: Record<string, number>;
  streaks: Record<string, Row>;
  activity: string[];
}

const tally = (keys: Iterable<string>) => {
  const counts = new Map<string, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
};
const most = (values: Iterable<number>) => Math.max(0, ...values);

function statsOn(account: Account, through: string): Stats {
  return account.memo(`award-stats:${through}`, () => {
    const { workouts, cardio, weighIns, sets, records, firstLogged, efforts, week } = history(account);
    const counted = new Set(workouts.map((row) => row.id));
    const to = <T>(rows: T[], day: (row: T) => string) => rows.filter((row) => day(row) <= through);
    const done = to(workouts, (row) => row.workout_date);
    const moved = to(cardio, (row) => row.session_date);
    const lifted = to(sets, (row) => row.day);
    const beaten = to(records, (row) => row.day);
    const days = [...new Set(done.map((row) => row.workout_date as string))].sort();
    const starts = done.map((row) => row.start_time?.slice(0, 5)).filter(Boolean) as string[];
    const minutes = new Map<string, number>();
    const kilometres = new Map<string, number>();
    for (const row of moved) {
      const key = week(row.session_date);
      minutes.set(key, (minutes.get(key) ?? 0) + row.duration_minutes);
      if (isOnFoot(row.activity_type))
        kilometres.set(month(row.session_date), (kilometres.get(month(row.session_date)) ?? 0) + (row.distance_km ?? 0));
    }
    const onFoot = moved.filter((row) => isOnFoot(row.activity_type));
    const climbs = onFoot
      .map((row) => ({ day: row.session_date, m: row.elevation_gain_m ?? row.estimated_elevation_gain_m ?? 0 }))
      .sort((a, b) => byText(a.day, b.day));
    const climbed = (span: number) =>
      most(
        climbs.map(({ day }) =>
          sum(climbs.filter((row) => row.day <= day && daysBetween(row.day, day) < span).map((row) => row.m)),
        ),
      );
    const working = lifted.filter((row) => counted.has(row.workout));
    const liftingWeeks = tally([...new Set(working.map((row) => row.day))].map(week));
    const regions = new Map<string, Set<number>>();
    for (const row of working) {
      const seen = regions.get(week(row.day)) ?? new Set();
      row.regions.forEach((region) => seen.add(region));
      regions.set(week(row.day), seen);
    }
    const heaviest = (lift: string) => most(lifted.filter((row) => row.lift === lift).map((row) => row.weight));
    const reps = (move: string) => most(lifted.filter((row) => row.move === move).map((row) => row.reps));
    const strength = beaten.filter((row) => row.strength && counted.has(row.workout));
    const perWorkout = [...groupBy(strength, (row) => row.workout).values()].map(
      (rows) => new Set(rows.map((row) => row.exercise)).size,
    );
    let rivals = 0;
    for (const [exercise, rows] of groupBy(
      beaten.filter((row) => row.strength),
      (row) => row.exercise,
    )) {
      let since = firstLogged.get(exercise);
      const unique = new Map(rows.map((row) => [row.workout, row]));
      for (const row of [...unique.values()].sort((a, b) => byText(a.day, b.day))) {
        if (since && daysBetween(since, row.day) >= 90 && counted.has(row.workout)) rivals += 1;
        since = row.day;
      }
    }
    const routines = done
      .map((row) => [
        ...new Set(
          row.movements
            .filter((movement: Row) => movement.sets.some((set: Row) => set.completed))
            .map((movement: Row) => account.exercise(movement.exercise_id).name.toLowerCase()),
        ),
      ])
      .filter((names) => names.length >= 3)
      .map((names) => names.sort().join('|'));
    const fives = to(efforts, (row) => row.day)
      .filter((row) => row.km >= 5)
      .map((row) => Math.ceil((row.seconds * 5) / row.km - 1e-9))
      .filter((seconds) => seconds >= 750);
    const logged = [
      ...new Set([...days, ...moved.map((row) => row.session_date as string), ...weighIns.filter((day) => day <= through)]),
    ].sort();
    const inRow = Object.entries(RUNS).map(([metric, rule]) => ({ metric, rule, counted: [...countedDays(days, rule, week).keys()] }));
    const streaks: Record<string, Row> = {
      ...Object.fromEntries(Object.entries(WINDOWS).map(([metric, span]) => [metric, windowDetails(logged, span, through)])),
      ...Object.fromEntries(inRow.map(({ metric, rule, counted: firsts }) => [metric, runDetails(firsts, rule, through, week)])),
    };
    const ratio = totalRatio(account, lifted);
    return {
      streaks,
      activity: [...days, ...moved.map((row) => row.session_date)],
      values: {
        workouts: done.length,
        ...Object.fromEntries(Object.entries(streaks).map(([metric, item]) => [metric, item.best])),
        early_starts: starts.filter((time) => time >= '04:00' && time < '07:00').length,
        late_starts: starts.filter((time) => time >= '21:00' || time < '04:00').length,
        months_in_all: inRow.find((item) => item.metric === 'months_trained')!.counted.length,
        same_workout: most(tally(routines).values()),
        balanced_weeks: [...regions.values()].filter((seen) => seen.size === REGIONS.length).length,
        tonnes: round(sum(working.map((row) => row.weight * row.reps)), 3) / 1000,
        training_hours:
          sum(
            account
              .oldestFirst()
              .filter((row) => row.workout_date <= through)
              .map((row) => row.duration_minutes ?? 0),
          ) / 60,
        bench_kg: heaviest('bench'),
        squat_kg: heaviest('squat'),
        deadlift_kg: heaviest('deadlift'),
        press_kg: heaviest('press'),
        total_ratio: ratio,
        bodyweight_reps: reps('pull-ups'),
        dip_reps: reps('dips'),
        records: sum(perWorkout),
        records_in_workout: most(perWorkout),
        old_rivals: rivals,
        cardio_week_minutes: most(minutes.values()),
        cardio_month_km: most(kilometres.values()),
        on_foot_km: sum(onFoot.map((row) => row.distance_km ?? 0)),
        best_5k_seconds: fives.length ? Math.min(...fives) : 0,
        hybrid_weeks: [...liftingWeeks].filter(([key, count]) => count >= 3 && (minutes.get(key) ?? 0) >= 150).length,
        climb_45_m: climbed(45),
        climb_180_m: climbed(180),
      },
    };
  });
}

function bodyWeightOn(account: Account, day: string): number | null {
  const recorded = account.memo('body-weights-lifted-at', () => {
    const heaviest = new Map<string, number>();
    for (const row of history(account).sets)
      if (row.body && row.lift && row.lift !== 'press')
        heaviest.set(row.day, Math.max(heaviest.get(row.day) ?? 0, row.body));
    return heaviest;
  });
  if (recorded.has(day)) return recorded.get(day)!;
  return account.memo(`body-weight:${day}`, () => {
    const last = account
      .memo('weigh-ins', () =>
        [...account.db.measurements]
          .filter((row) => row.weight_kg > 0)
          .sort((a, b) => byText(a.measurement_date, b.measurement_date))
          .reverse(),
      )
      .find((row) => row.measurement_date <= day);
    return last && daysBetween(last.measurement_date, day) <= 30 ? last.weight_kg : null;
  });
}

/** Bench, squat and deadlift within 90 days, against that day's body weight. */
function totalRatio(account: Account, sets: History['sets']): number {
  const heavy = sets.filter((row) => row.lift && row.lift !== 'press');
  const byDay = new Map<string, Record<string, number>>();
  for (const row of heavy) {
    const day = byDay.get(row.day) ?? {};
    day[row.lift!] = Math.max(day[row.lift!] ?? 0, row.weight);
    byDay.set(row.day, day);
  }
  const days = [...byDay.keys()].sort();
  let best = 0;
  days.forEach((day, index) => {
    const lifts: Record<string, number> = {};
    for (let back = index; back >= 0 && daysBetween(days[back], day) < 90; back -= 1)
      for (const [lift, weight] of Object.entries(byDay.get(days[back])!))
        lifts[lift] = Math.max(lifts[lift] ?? 0, weight);
    if (!lifts.bench || !lifts.squat || !lifts.deadlift) return;
    const body = bodyWeightOn(account, day);
    if (body) best = Math.max(best, (lifts.bench + lifts.squat + lifts.deadlift) / body);
  });
  return best;
}

const targetFor = (target: Target, sex: string | null) =>
  typeof target === 'number' ? target : sex === 'male' ? target[0] : sex === 'female' ? target[1] : null;
const number = (value: number, places = 1) =>
  value.toLocaleString('en-US', { maximumFractionDigits: places, minimumFractionDigits: 0 });
const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;
const inUnit = (kg: number, unit: string) => (unit === 'lb' ? Math.ceil(kg * KG_TO_LB * 10) / 10 : kg);

/** The requirement of a border whose words depend on the account's sex or weight unit. */
function requirement(border: Row, sex: string | null, unit: string): string {
  const measure = MEASURES.get(border.key);
  if (!measure) return border.requirement;
  const { metric, target } = measure;
  const lift = LIFT_TEXT[metric];
  if (typeof target === 'number') return border.requirement;
  const text = (value: number) => {
    if (metric === 'best_5k_seconds') return clockText(value);
    if (metric === 'total_ratio') return number(value, 2);
    const plates = (value - 20) / 40;
    return `${number(inUnit(value, unit))} ${unit}${
      plates >= 1 && Number.isInteger(plates) ? ` · ${plates} plate${plates > 1 ? 's' : ''}` : ''
    }`;
  };
  const wanted = targetFor(target, sex);
  if (metric === 'bodyweight_reps') {
    const pullUps = (count: number) =>
      `${count} pull-up${count === 1 ? '' : 's'} or chin-up${count === 1 ? '' : 's'}`;
    const dips = DIPS[border.key];
    return wanted === null
      ? `Do ${pullUps(target[0])}, or ${dips[0]} dips (men), or ${pullUps(target[1])}, or ${dips[1]} dips (women), in one set`
      : `Do ${pullUps(wanted)}, or ${targetFor(dips, sex)} dips, in one set`;
  }
  const shown = wanted === null ? `${text(target[0])} (men) or ${text(target[1])} (women)` : text(wanted);
  if (metric === 'best_5k_seconds') return `Run 5 km in ${shown} or faster`;
  if (metric === 'total_ratio')
    return `Bench, squat and deadlift a combined ${shown} × your body weight within 90 days`;
  return `${lift} ${shown}`;
}

const CARDIO_INCLUDED = ', cardio included';

/** The captured border, moved to what the account's history now says. */
function readBorder(account: Account, border: Row, stats: Stats, unit: string): Row {
  const sex = account.me.sex as string | null;
  const read: Row = { ...border, requirement: requirement(border, sex, unit).replace(CARDIO_INCLUDED, '') };
  if (border.kind === 'event') {
    const count = new Set(stats.activity.filter((day) => day >= border.starts_on && day <= border.ends_on)).size;
    const active = border.status !== 'upcoming';
    read.progress = border.progress && { ...border.progress, current: active ? count : 0 };
    read.unlocked = active && Boolean(border.progress) && count >= border.progress.target;
    return read;
  }
  const measure = MEASURES.get(border.key);
  if (!measure) return read;
  const { metric } = measure;
  const target = targetFor(measure.target, sex);
  read.streak = stats.streaks[metric] ?? null;
  read.needs_sex = target === null;
  if (target === null) return { ...read, unlocked: false, progress: null };
  const value = stats.values[metric];
  if (metric === 'bodyweight_reps') {
    const dipTarget = targetFor(DIPS[border.key], sex)!;
    const dips = stats.values.dip_reps;
    const useDips = dips / dipTarget > value / target;
    read.progress = useDips
      ? { current: dips, target: dipTarget, unit: 'dips' }
      : { current: value, target, unit: 'pull-ups' };
    read.unlocked = read.progress.current >= read.progress.target;
    return read;
  }
  const time = metric === 'best_5k_seconds';
  const weight = metric in LIFT_TEXT;
  read.unlocked = time ? value > 0 && value <= target + 1e-9 : value + 1e-9 >= target;
  let shown = value;
  if (read.streak && !read.unlocked) shown = read.streak.active ? read.streak.current : 0;
  const scale = metric === 'total_ratio' ? 100 : 10;
  const converted = weight && unit === 'lb' ? shown * KG_TO_LB : shown;
  read.progress = {
    ...border.progress,
    ...(time && { kind: 'time' }),
    current: time ? Math.ceil(value - 1e-9) : Math.floor(converted * scale + 1e-9) / scale,
    target: weight ? inUnit(target, unit) : target,
    unit: weight ? unit : (border.progress?.unit ?? (metric === 'total_ratio' ? '× body weight' : '')),
  };
  // Said once, where the number is, when a session of cardio alone is one of the workouts.
  if (metric === 'workouts') {
    read.progress.unit = 'workouts';
    if (history(account).countsCardioOnly) {
      if (read.unlocked) read.requirement += CARDIO_INCLUDED;
      else read.progress.unit = 'incl. cardio';
    }
  }
  return read;
}

function attempt(account: Account, border: Row, today: string): Row | null {
  const metric = MEASURES.get(border.key)?.metric ?? '';
  const { cardio, week } = history(account);
  const foot = cardio.filter((row) => isOnFoot(row.activity_type));
  const floor = (value: number) => Math.floor(value * 10 + 1e-9) / 10;
  if (metric in CLIMB_DAYS) {
    const days = CLIMB_DAYS[metric];
    const starts = addDays(today, 1 - days);
    const climbed = new Map<string, number>();
    for (const row of foot)
      if (row.session_date >= starts)
        climbed.set(
          row.session_date,
          (climbed.get(row.session_date) ?? 0) + (row.elevation_gain_m ?? row.estimated_elevation_gain_m ?? 0),
        );
    return {
      kind: 'rolling',
      days,
      starts_on: starts,
      ends_on: today,
      current: floor(sum(climbed.values())),
      entries: [...climbed]
        .sort((a, b) => byText(a[0], b[0]))
        .map(([day, metres]) => [day, floor(metres)])
        .filter(([, metres]) => (metres as number) > 0),
    };
  }
  const span =
    metric === 'cardio_month_km'
      ? { starts: `${month(today)}-01`, ends: addDays(`${month(addDays(`${month(today)}-28`, 4))}-01`, -1) }
      : metric === 'cardio_week_minutes'
        ? { starts: week(today), ends: addDays(week(today), 6) }
        : null;
  if (!span) return null;
  const total =
    metric === 'cardio_month_km'
      ? sum(foot.filter((row) => row.session_date >= span.starts).map((row) => row.distance_km ?? 0))
      : sum(cardio.filter((row) => row.session_date >= span.starts).map((row) => row.duration_minutes));
  return {
    kind: 'period',
    days: daysBetween(span.starts, span.ends) + 1,
    starts_on: span.starts,
    ends_on: span.ends,
    current: floor(total),
    entries: [],
  };
}

/** The workout an award came from, when it can only have been one. */
function only(ids: Array<string | null>): string | null {
  const all = new Set(ids);
  return all.size === 1 ? [...all][0] : null;
}

const workoutsOn = (account: Account, day: string): string[] =>
  history(account)
    .workouts.filter((row) => row.workout_date === day)
    .map((row) => row.id);

function borderSource(account: Account, border: Row, day: string): string | null {
  const { sets, cardio, weighIns, workouts } = history(account);
  const measure = MEASURES.get(border.key);
  const lifted = sets.filter((set) => set.day === day);
  if (measure) {
    const { metric } = measure;
    const target = targetFor(measure.target, account.me.sex)!;
    if (metric === 'total_ratio') return only(lifted.filter((set) => set.lift && set.lift !== 'press').map((set) => set.workout));
    if (metric in LIFT_TEXT)
      return only(
        lifted
          .filter((set) => set.lift === metric.replace(/_kg$/, '') && set.weight + 1e-9 >= target)
          .map((set) => set.workout),
      );
    if (metric === 'bodyweight_reps') {
      const dips = targetFor(DIPS[border.key], account.me.sex)!;
      return only(
        lifted
          .filter((set) => (set.move === 'pull-ups' && set.reps >= target) || (set.move === 'dips' && set.reps >= dips))
          .map((set) => set.workout),
      );
    }
    if (metric === 'training_hours')
      return only(
        account.db.workouts.filter((row) => row.workout_date === day && row.duration_minutes > 0).map((row) => row.id),
      );
    if (metric === 'workouts') {
      const before = workouts.filter((row) => row.workout_date < day).length;
      return workoutsOn(account, day)[target - 1 - before] ?? null;
    }
  }
  if (weighIns.includes(day) || cardio.some((row) => row.session_date === day && !row.source_workout_id)) return null;
  return only(workoutsOn(account, day));
}

function badgeSource(account: Account, badge: Row, day: string): string | null {
  const { sets, cardio, records } = history(account);
  const moved = cardio.filter((row) => row.session_date === day && isOnFoot(row.activity_type));
  if (badge.key === 'first-pr') return only(records.filter((row) => row.day === day).map((row) => row.workout));
  if (badge.key in DISTANCES)
    return only(moved.filter((row) => (row.distance_km ?? 0) >= DISTANCES[badge.key]).map((row) => row.source_workout_id));
  if (badge.key === 'first-pull-up')
    return only(sets.filter((row) => row.day === day && row.move === 'pull-ups').map((row) => row.workout));
  if (badge.key === 'bodyweight-bar') {
    const body = bodyWeightOn(account, day);
    const share = account.me.sex === 'female' ? 0.7 : 1;
    return only(
      sets
        .filter((row) => row.day === day && row.lift === 'bench' && body !== null && row.weight + 1e-9 >= body * share)
        .map((row) => row.workout),
    );
  }
  if (badge.kind === 'challenge') return only(moved.map((row) => row.source_workout_id));
  return only(workoutsOn(account, day));
}

/** When a border was earned as captured, unless a change since took it away. */
const capturedDay = (account: Account, border: Row): string | null =>
  account.db.awards.lost.includes(border.key) ? null : border.unlocked_on;

/** The first day the history supports a border it now grants. */
function firstDay(account: Account, border: Row, today: string): string {
  const first = firstRuleDay(account, border);
  if (first) return first;
  const { workouts, cardio, weighIns, sets } = history(account);
  const days = [
    ...new Set<string>([
      ...sets.map((row) => row.day),
      ...workouts.map((row) => row.workout_date),
      ...cardio.map((row) => row.session_date),
      ...weighIns,
    ]),
  ].sort();
  const met = (day: string) => readBorder(account, border, statsOn(account, day), 'kg').unlocked;
  // Nearly always the latest day: look there before searching.
  let low = 0;
  let high = days.length - 1;
  if (high < 1) return days[0] ?? today;
  if (!met(days[high - 1])) return days[high];
  high -= 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (met(days[middle])) high = middle;
    else low = middle + 1;
  }
  return days[low];
}

export function readBorders(account: Account): Row {
  const captured = account.db.borders;
  if (!account.changed) return { ...captured, selected: account.me.profile_border, sex: account.me.sex };
  const today = account.today();
  return {
    selected: account.me.profile_border,
    sex: account.me.sex,
    borders: account.memo('borders', () => {
      const stats = statsOn(account, today);
      const unit = account.db.preferences.preferred_weight_unit;
      return captured.borders.map((border: Row) => {
        const read = readBorder(account, border, stats, unit);
        const earned = capturedDay(account, border) ?? account.db.awards.met[`border:${border.key}`] ?? today;
        return {
          ...read,
          unlocked_on: read.unlocked ? earned : null,
          unlocked_workout_id: read.unlocked ? borderSource(account, border, earned) : null,
          attempt: read.unlocked ? null : attempt(account, border, today),
        };
      });
    }),
  };
}

const DISTANCES: Record<string, number> = { 'first-5k': 5, 'first-10k': 10, 'first-half': 21.1 };
const THREE_K: Record<string, [number, number]> = {
  'there-and-back': [1260, 1440],
  'there-and-back-2': [1080, 1230],
  'there-and-back-3': [900, 1050],
};
const WAY_UP: Record<string, [number, number]> = {
  'long-way-up': [300, 10],
  'long-way-up-2': [800, 25],
  'long-way-up-3': [2000, 40],
};

function runRead(account: Account, badge: Row, run: Row): { goals: Row[]; done: string | null } {
  const { cardio, efforts } = history(account);
  const inside = (day: string) => day >= run.started_on && day <= run.ends_on;
  if (badge.family === 'there-and-back') {
    const target = targetFor(THREE_K[badge.key], account.me.sex) ?? THREE_K[badge.key][0];
    const times = efforts
      .filter((row) => inside(row.day))
      .map((row) => ({ day: row.day, seconds: Math.ceil((row.seconds * 3) / row.km - 1e-9) }))
      .filter((row) => row.seconds >= 450);
    const best = times.length ? Math.min(...times.map((row) => row.seconds)) : null;
    return {
      goals: best === null ? [] : [{ label: 'Best 3 km', current: best, target, unit: '', kind: 'time' }],
      done: times.filter((row) => row.seconds <= target).map((row) => row.day).sort()[0] ?? null,
    };
  }
  const [climb, km] = WAY_UP[badge.key];
  let up = 0;
  let far = 0;
  let done: string | null = null;
  for (const row of cardio
    .filter((item) => inside(item.session_date) && isOnFoot(item.activity_type))
    .sort((a, b) => byText(a.session_date, b.session_date))) {
    up += row.elevation_gain_m ?? row.estimated_elevation_gain_m ?? 0;
    far += row.distance_km ?? 0;
    if (!done && up + 1e-9 >= climb && far + 1e-9 >= km) done = row.session_date;
  }
  return {
    goals: [
      { label: 'Climb', current: Math.floor(up + 1e-9), target: climb, unit: 'm', kind: null },
      { label: 'Distance', current: Math.floor(far * 10 + 1e-9) / 10, target: km, unit: 'km', kind: null },
    ],
    done,
  };
}

/** The day a badge was earned, from the history as it is now. */
function badgeDay(account: Account, badge: Row): string | null {
  const { sets, records, cardio, workouts } = history(account);
  const first = (days: string[]) => [...days].sort()[0] ?? null;
  const counted = new Set(workouts.map((row) => row.id));
  if (badge.key === 'first-pr') return first(records.filter((row) => counted.has(row.workout)).map((row) => row.day));
  if (badge.key === 'first-pull-up') return first(sets.filter((row) => row.move === 'pull-ups').map((row) => row.day));
  if (badge.key === 'bodyweight-bar') {
    const share = account.me.sex === 'female' ? 0.7 : 1;
    return first(
      sets
        .filter((row) => {
          const body = row.lift === 'bench' ? bodyWeightOn(account, row.day) : null;
          return body !== null && row.weight + 1e-9 >= body * share;
        })
        .map((row) => row.day),
    );
  }
  if (badge.key in DISTANCES)
    return first(
      cardio
        .filter((row) => isOnFoot(row.activity_type) && (row.distance_km ?? 0) >= DISTANCES[badge.key])
        .map((row) => row.session_date),
    );
  if (badge.key === 'one-year-strong') {
    const days = workouts.map((row) => row.workout_date as string).sort();
    return days.find((day, index) => index >= 49 && daysBetween(days[0], day) >= 365) ?? null;
  }
  const run = account.db.awards.runs[badge.family];
  if (badge.kind === 'challenge' && run) return runRead(account, badge, run).done;
  return null;
}

export function readBadges(account: Account): Row {
  const captured = account.db.badges;
  const { awards } = account.db;
  const today = account.today();
  const badges: Row[] = !account.changed
    ? captured.badges
    : account.memo('badges', () => {
        const longest = most(
          history(account)
            .cardio.filter((row) => isOnFoot(row.activity_type))
            .map((row) => row.distance_km ?? 0),
        );
        const reads = captured.badges.map((badge: Row) => {
          // One still earned keeps the day it was first recorded.
          const first = badgeDay(account, badge);
          const day = first && (badge.earned_on ?? awards.met[`badge:${badge.key}`] ?? first);
          // Challenges and training together are kept as captured unless a run here reached one.
          const fixed = badge.kind === 'challenge' || /together|buddies/.test(badge.key);
          const earned = day ?? (fixed ? badge.earned_on : null);
          return {
            ...badge,
            earned_on: earned,
            earned_workout_id: earned === badge.earned_on ? badge.earned_workout_id : earned && badgeSource(account, badge, earned),
            progress: earned
              ? null
              : badge.progress && badge.key in DISTANCES
                ? { ...badge.progress, current: longest }
                : badge.progress,
          } as Row;
        });
        const lowest = reads.filter((badge: Row) => badge.kind === 'challenge');
        for (const badge of lowest) {
          const run = awards.runs[badge.family];
          if (!run || badge.earned_on) continue;
          const reached = lowest.filter((other: Row) => other.family === badge.family && runRead(account, other, run).done);
          badge.run = {
            started_on: run.started_on,
            ends_on: run.ends_on,
            status: today <= run.ends_on ? 'active' : 'ended',
            days_left: today <= run.ends_on ? daysBetween(today, run.ends_on) + 1 : 0,
            tiers_reached: reached.length,
            goals: runRead(account, badge, run).goals,
            note: null,
          };
        }
        return reads;
      });
  const chosen: string[] = awards.pins ?? captured.pinned;
  const pinned: string[] = [];
  for (const key of chosen) {
    const badge = badges.find((item) => item.key === key && item.earned_on);
    if (!badge) continue;
    // A pinned tier shows as the best one earned.
    const family = badge.family ? badges.filter((item) => item.family === badge.family && item.earned_on) : [badge];
    const top = family[family.length - 1].key;
    if (!pinned.includes(top)) pinned.push(top);
  }
  return {
    badges: badges.map((badge) => ({ ...badge, pinned: pinned.includes(badge.key) })),
    pinned: pinned.slice(0, PINNED),
  };
}

/** Records what a write newly earned, and takes back what it no longer supports. */
export function reconcile(account: Account): boolean {
  const { awards } = account.db;
  const today = account.today();
  let gained = false;
  const keep = (id: string, earned: string | null, before: string | null) => {
    if (earned && !before && !awards.met[id]) {
      awards.met[id] = earned;
      gained = true;
    } else if (!earned && awards.met[id]) delete awards.met[id];
  };
  const borders: Row[] = readBorders(account).borders;
  for (const [index, border] of borders.entries()) {
    const captured = account.db.borders.borders[index];
    if (!border.unlocked && captured.unlocked_on && !awards.lost.includes(border.key)) awards.lost.push(border.key);
    const fresh = border.unlocked && !capturedDay(account, captured) && !awards.met[`border:${border.key}`];
    keep(
      `border:${border.key}`,
      border.unlocked ? (fresh ? firstDay(account, captured, today) : today) : null,
      capturedDay(account, captured),
    );
  }
  const { badges, pinned } = readBadges(account);
  badges.forEach((badge: Row, index: number) =>
    keep(`badge:${badge.key}`, badge.earned_on, account.db.badges.badges[index].earned_on),
  );
  const worn = borders.find((border: Row) => border.key === account.me.profile_border);
  if (account.me.profile_border && !worn?.unlocked) wear(account, null);
  account.me.profile_badges = pinnedRead(badges, pinned);
  return gained;
}

const pinnedRead = (badges: Row[], pinned: string[]) =>
  pinned.map((key) => {
    const { name, kind, requirement: text, family, tier, earned_on } = badges.find((badge) => badge.key === key)!;
    return { key, name, kind, requirement: text, family, tier, earned_on };
  });

/** One earned on another day is another unlock. */
export const unlockId = (item: Row) => `${item.kind}:${item.key}:${item.unlocked_on}`;

export function readUnlocks(account: Account): Row {
  const { awards } = account.db;
  const seen = new Set<string>(awards.seen);
  const borders = new Map<string, Row>(readBorders(account).borders.map((item: Row) => [item.key, item]));
  const badges = new Map<string, Row>(readBadges(account).badges.map((item: Row) => [item.key, item]));
  const captured = account.db.unlocks.unlocks.filter(
    (item: Row) =>
      !awards.met[`${item.kind}:${item.key}`] &&
      (item.kind === 'border' ? borders.get(item.key)?.unlocked : badges.get(item.key)?.earned_on),
  );
  const since = maxDay(account.db.celebrations_since, addDays(account.today(), -30));
  const fresh = Object.entries(awards.met as Record<string, string>)
    .filter(([, day]) => day >= since)
    .map(([id, day]) => {
      const [kind, key] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
      const item = (kind === 'border' ? borders.get(key) : badges.get(key)) as Row;
      return {
        kind,
        key,
        name: item.name,
        requirement: item.requirement,
        unlocked_on: day,
        rarity: item.rarity ?? null,
        family: item.family,
        tier: item.tier,
        badge_kind: kind === 'badge' ? item.kind : null,
      };
    });
  return {
    unlocks: [...captured, ...fresh]
      // Without a day: seen in a preview saved before 26 December.
      .filter((item) => !seen.has(unlockId(item)) && !seen.has(`${item.kind}:${item.key}`))
      .sort((a, b) => byText(a.unlocked_on, b.unlocked_on) || byText(a.kind, b.kind) || byText(a.key, b.key)),
  };
}

export function wear(account: Account, key: string | null) {
  if (key) {
    const border = readBorders(account).borders.find((item: Row) => item.key === key);
    if (!border) throw new Refusal(404, 'That border is not available.', 'border_not_found');
    if (!border.unlocked) throw new Refusal(403, 'Earn this border before you wear it.', 'border_locked');
    Object.assign(account.me, { profile_border: key, profile_border_name: border.name });
  } else Object.assign(account.me, { profile_border: null, profile_border_name: null });
}

export function pin(account: Account, keys: string[]) {
  if (keys.length > PINNED) throw new Refusal(400, `Pin up to ${PINNED} badges.`, 'too_many_badges');
  const earned = new Set(readBadges(account).badges.filter((item: Row) => item.earned_on).map((item: Row) => item.key));
  if (keys.some((key) => !earned.has(key)))
    throw new Refusal(403, 'Earn this badge before you pin it.', 'badge_locked');
  account.db.awards.pins = keys;
  const { badges, pinned } = readBadges(account);
  account.me.profile_badges = pinnedRead(badges, pinned);
}

export function challenge(account: Account, key: string, start: boolean) {
  const badge = readBadges(account).badges.find((item: Row) => item.key === key);
  if (!badge) throw new Refusal(404, 'That badge is not available.', 'badge_not_found');
  if (badge.kind !== 'challenge') throw new Refusal(400, 'Only challenges can be started.', 'not_a_challenge');
  const { runs } = account.db.awards;
  const today = account.today();
  const active = runs[badge.family] && today <= runs[badge.family].ends_on;
  if (start && active) throw new Refusal(409, 'This challenge is already running.', 'challenge_running');
  if (!start && !active) throw new Refusal(404, 'This challenge is not running.', 'challenge_not_running');
  if (start) runs[badge.family] = { started_on: today, ends_on: addDays(today, badge.days - 1) };
  else delete runs[badge.family];
}

/** What was earned and what moved closer in a week, for the weekly review. */
export function collectionProgress(account: Account, start: string, end: string): Row {
  const today = account.today();
  if (start > today) return { start, end, earned: [], progressed: [] };
  const through = minDay(end, today);
  const within = (day: string | null) => day !== null && day >= start && day <= through;
  const { borders } = readBorders(account);
  const earned: Row[] = [
    ...borders
      .filter((item: Row) => within(item.unlocked_on))
      .map((item: Row) => ({ type: 'border', ...pick(item), rarity: item.rarity, badge_kind: null, earned_on: item.unlocked_on })),
    ...readBadges(account)
      .badges.filter((item: Row) => within(item.earned_on))
      .map((item: Row) => ({ type: 'badge', ...pick(item), rarity: null, badge_kind: item.kind, earned_on: item.earned_on })),
  ].sort((a, b) => byText(a.earned_on, b.earned_on));
  const unit = account.db.preferences.preferred_weight_unit;
  const now = statsOn(account, through);
  const then = statsOn(account, addDays(start, -1));
  const seen = new Set<string>();
  const progressed: Row[] = [];
  for (const border of borders) {
    const family = border.family ?? border.key;
    if (seen.has(family) || border.status === 'upcoming' || border.status === 'ended') continue;
    const current = readBorder(account, border, now, unit);
    if (current.unlocked) continue;
    seen.add(family);
    const before = readBorder(account, border, then, unit).progress;
    if (!current.progress || !before || current.needs_sex) continue;
    const time = current.progress.kind === 'time';
    const moved = time
      ? current.progress.current > 0 && (before.current === 0 || current.progress.current < before.current)
      : current.progress.current > before.current + 1e-9;
    if (!moved) continue;
    progressed.push({
      ...pick(border),
      group: border.group,
      rarity: border.rarity,
      before: before.current,
      current: current.progress.current,
      target: current.progress.target,
      unit: current.progress.unit,
      kind: time ? 'time' : null,
    });
  }
  const close = (item: Row) => (item.kind === 'time' ? item.target / item.current : item.current / item.target);
  return { start, end, earned, progressed: progressed.sort((a, b) => close(b) - close(a)) };
}

const pick = ({ key, name, family, tier }: Row) => ({ key, name, family, tier });

/** The awards a change to a workout would take away. `changed` makes it, runs its argument and undoes it. */
export function awardImpact(account: Account, changed: (run: () => Row) => Row): Row {
  const before = readBorders(account).borders.filter((item: Row) => item.unlocked);
  const beforeBadges = readBadges(account).badges.filter((item: Row) => item.earned_on);
  return changed(() => {
    const after = new Set(readBorders(account).borders.filter((item: Row) => item.unlocked).map((item: Row) => item.key));
    const left = new Set(readBadges(account).badges.filter((item: Row) => item.earned_on).map((item: Row) => item.key));
    return {
      borders: before
        .filter((item: Row) => !after.has(item.key))
        .map((item: Row) => ({ key: item.key, name: item.name, rarity: item.rarity, worn: item.key === account.me.profile_border })),
      badges: beforeBadges
        .filter((item: Row) => !left.has(item.key))
        .map((item: Row) => ({ ...pick(item), kind: item.kind, pinned: Boolean(item.pinned) })),
    };
  });
}
