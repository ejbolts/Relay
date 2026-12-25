/** Cardio sessions, their estimates and totals: cardio_estimates.py, cardio_energy.py, cardio_zones.py. */
import type { Account } from './account';
import { addDays, minDay, monthsBefore, round, type Row, startOfWeek, sum } from './lib';

const RUN = /\b(run|running|jog|jogging|sprint|sprints)\b/;
const FOOT = /\b(walk|walking|hike|hiking|treadmill|ruck|rucking)\b/;
const STAIRS = /stair|step/i;
const CYCLE = /cycl|bike|biking|spin/;
const TYPICAL: Array<[RegExp, number]> = [
  [RUN, 9.8],
  [/\b(hike|hiking|ruck|rucking)\b/, 6],
  [STAIRS, 9],
  [/\b(walk|walking|treadmill)\b/, 3.5],
  [CYCLE, 7],
  [/\brow(ing|er)?\b/, 7],
  [/\bswim/, 6],
  [/elliptical|cross.?trainer/, 5],
  [/rope|skipping/, 11],
  [/\bski/, 7],
];
export const isOnFoot = (activity: string) => RUN.test(activity.toLowerCase()) || FOOT.test(activity.toLowerCase());
const clampMets = (value: number) => round(Math.min(Math.max(value, 1), 25), 1);

function estimateMets(session: Row, bodyWeight: number | null): number | null {
  const name = session.activity_type.toLowerCase();
  const minutes = session.duration_minutes;
  const { calories_kcal: calories, distance_km: distance, incline_percent: incline } = session;
  const gain = session.elevation_gain_m;
  const fromCalories = () => clampMets(1 + calories / ((bodyWeight! * minutes) / 60));
  if (isOnFoot(name)) {
    const speed = session.average_speed_kph || (distance && minutes ? distance / (minutes / 60) : null);
    const known = incline != null || (gain != null && distance);
    if (!known && calories && bodyWeight && minutes) return fromCalories();
    if (speed !== null && speed >= 0.5 && speed <= 30) {
      const metres = (speed * 1000) / 60;
      const grade =
        incline != null ? incline / 100 : gain != null && distance ? Math.min(gain / (distance * 1000), 0.4) : 0;
      const running = speed > 8 || (RUN.test(name) && speed >= 5);
      const [horizontal, vertical] = running ? [0.2, 0.9] : [0.1, 1.8];
      return clampMets((3.5 + horizontal * metres + vertical * metres * grade) / 3.5);
    }
  }
  if (CYCLE.test(name) && session.average_power_watts && bodyWeight)
    return clampMets(((1.8 * 6.12 * session.average_power_watts) / bodyWeight + 7) / 3.5);
  if (calories && bodyWeight && minutes) return fromCalories();
  return TYPICAL.find(([pattern]) => pattern.test(name))?.[1] ?? null;
}

function estimateGain(session: Row): number | null {
  if (session.incline_percent == null) return null;
  let distance = session.distance_km;
  if (distance == null) {
    if (!session.average_speed_kph || !session.duration_minutes) return null;
    distance = (session.average_speed_kph * session.duration_minutes) / 60;
  }
  const grade = session.incline_percent / 100;
  return round((distance * 1000 * grade) / Math.sqrt(1 + grade * grade));
}

/** The body weight nearest a day: the latest weigh-in up to it, or the first after it. */
function weightNear(account: Account, day: string): number | null {
  const rows = account.memo('weights', () =>
    [...account.db.measurements].sort((a, b) => (a.measurement_date < b.measurement_date ? -1 : 1)),
  );
  let found = rows[0];
  for (const row of rows) {
    if (row.measurement_date > day) break;
    found = row;
  }
  return found?.weight_kg ?? null;
}

function sessionZone(session: Row, preferences: Row): number | null {
  if (!preferences.heart_rate_zones.length) {
    if (session.source_workout_id) return null;
    const label = (session.zone ?? '').replace(/^Zone /, '').trim();
    if (/^[1-5]$/.test(label)) return Number(label);
    return session.qualifies_zone2 ? 2 : null;
  }
  const rate = session.average_heart_rate_bpm;
  if (rate == null) return null;
  return (
    preferences.heart_rate_zones.find((item: Row) => item.min_bpm <= rate && rate <= item.max_bpm)?.zone ?? null
  );
}

/** Sessions as the server lists them, newest first, with their zone, workout and estimates. */
export function cardioSessions(account: Account): Row[] {
  return account.memo('cardio', () => {
    const { cardio_preferences: preferences } = account.db;
    return [...account.db.cardio]
      .map((stored, index) => ({ stored, index }))
      .sort((a, b) =>
        a.stored.session_date === b.stored.session_date
          ? a.index - b.index
          : a.stored.session_date < b.stored.session_date
            ? 1
            : -1,
      )
      .map(({ stored }) => {
        const zone = sessionZone(stored, preferences);
        const workout = stored.source_workout_id
          ? account.db.workouts.find((item) => item.id === stored.source_workout_id)
          : null;
        const kinds = (workout?.movements ?? []).map((movement: Row) => ({
          order: movement.order_index,
          cardio: account.exercise(movement.exercise_id).kind === 'cardio',
        }));
        const weights = kinds.filter((item: Row) => !item.cardio);
        const own = stored.source_movement_index ?? -1;
        const mets = estimateMets(stored, weightNear(account, stored.session_date));
        const gain = estimateGain(stored);
        return {
          ...stored,
          zone: zone ? `Zone ${zone}` : null,
          qualifies_zone2: zone === 2,
          source_workout_name: workout?.name ?? null,
          workout_context: weights.length ? 'workout_plus_cardio' : 'pure_cardio',
          performed_after_strength: weights.some((item: Row) => item.order < own),
          estimated_mets: mets,
          estimated_elevation_gain_m: gain,
        };
      });
  });
}

const mets = (session: Row) => session.average_mets ?? session.estimated_mets;
const gain = (session: Row) => session.elevation_gain_m ?? session.estimated_elevation_gain_m;

function weighted(sessions: Row[], value: (session: Row) => number | null): number | null {
  const recorded = sessions.filter((session) => value(session) != null);
  if (!recorded.length) return null;
  return round(
    sum(recorded.map((session) => value(session)! * session.duration_minutes)) /
      sum(recorded.map((session) => session.duration_minutes)),
    1,
  );
}

function performance(sessions: Row[]): Row {
  const stairs = sessions.filter((item) => STAIRS.test(item.activity_type));
  const linear = sessions.filter((item) => !STAIRS.test(item.activity_type));
  const count = (rows: Row[], value: (session: Row) => unknown) => rows.filter((row) => value(row) != null).length;
  return {
    average_heart_rate_bpm: weighted(sessions, (item) => item.average_heart_rate_bpm),
    distance_km: round(sum(sessions.map((item) => item.distance_km ?? 0)), 2),
    average_speed_kph: weighted(linear, (item) => item.average_speed_kph),
    average_steps_per_minute: weighted(stairs, (item) => item.average_steps_per_minute),
    average_incline_percent: weighted(sessions, (item) => item.incline_percent),
    average_mets: weighted(sessions, mets),
    met_minutes: round(sum(sessions.map((item) => (mets(item) ?? 0) * item.duration_minutes)), 1),
    elevation_gain_m: round(sum(sessions.map((item) => gain(item) ?? 0)), 1),
    heart_rate_sessions: count(sessions, (item) => item.average_heart_rate_bpm),
    distance_sessions: count(sessions, (item) => item.distance_km),
    speed_sessions: count(linear, (item) => item.average_speed_kph),
    incline_sessions: count(sessions, (item) => item.incline_percent),
    mets_sessions: count(sessions, mets),
    elevation_sessions: count(sessions, gain),
  };
}

const COMPARED = [
  'average_heart_rate_bpm',
  'distance_km',
  'average_speed_kph',
  'average_steps_per_minute',
  'average_incline_percent',
  'average_mets',
  'met_minutes',
  'elevation_gain_m',
];

export function energyPeriods(account: Account, today: string): Row[] {
  const sessions = cardioSessions(account);
  const starts: Row = {
    week: startOfWeek(today, account.db.preferences.week_start),
    month: `${today.slice(0, 7)}-01`,
    '3m': monthsBefore(today, 3),
    '6m': monthsBefore(today, 6),
    year: `${today.slice(0, 4)}-01-01`,
    all: sessions.length ? minDay(...sessions.map((item) => item.session_date)) : today,
  };
  const between = (from: string, to: string) =>
    sessions.filter((item) => from <= item.session_date && item.session_date <= to);
  const calories = (rows: Row[]) => rows.filter((item) => item.calories_kcal != null);
  return Object.entries(starts).map(([period, from]) => {
    const start = minDay(from, today);
    const end = period === 'all' ? null : addDays(start, -1);
    const previousStart: string | null = !end
      ? null
      : period === 'week'
        ? addDays(start, -7)
        : period === 'month'
          ? `${end.slice(0, 7)}-01`
          : period === 'year'
            ? `${Number(start.slice(0, 4)) - 1}${start.slice(4)}`
            : monthsBefore(start, period === '3m' ? 3 : 6);
    const selected = between(start, today);
    const previous = end && previousStart ? between(previousStart, end) : [];
    const now = performance(selected);
    const before = performance(previous);
    return {
      period,
      start_date: start,
      end_date: today,
      calories_kcal: sum(calories(selected).map((item) => item.calories_kcal)),
      logged_sessions: calories(selected).length,
      total_sessions: selected.length,
      previous_start_date: previousStart,
      previous_end_date: end,
      previous_calories_kcal: end ? sum(calories(previous).map((item) => item.calories_kcal)) : null,
      ...now,
      ...Object.fromEntries(COMPARED.map((name) => [`previous_${name}`, end ? before[name] : null])),
    };
  });
}

export function goalWeeks(account: Account, week: string, today: string): Row[] {
  const end = minDay(addDays(week, 6), today);
  const totals: Row = {};
  for (const session of cardioSessions(account))
    if (week <= session.session_date && session.session_date <= end && session.zone)
      totals[session.zone] = (totals[session.zone] ?? 0) + session.duration_minutes;
  return account.db.cardio_preferences.goals.map((goal: Row) => {
    const done = totals[`Zone ${goal.zone}`] ?? 0;
    return {
      zone: goal.zone,
      goal_minutes: goal.minutes,
      completed_minutes: done,
      remaining_minutes: Math.max(0, goal.minutes - done),
      complete: done >= goal.minutes,
    };
  });
}

export function zone2Week(account: Account, week: string): Row {
  const goal = account.db.preferences.zone2_goal_minutes;
  const end = addDays(week, 6);
  const last = minDay(end, account.today());
  const done = sum(
    cardioSessions(account)
      .filter((item) => item.qualifies_zone2 && week <= item.session_date && item.session_date <= last)
      .map((item) => item.duration_minutes),
  );
  return {
    week_start: week,
    week_end: end,
    goal_minutes: goal,
    completed_minutes: done,
    remaining_minutes: Math.max(0, goal - done),
    percentage: goal ? round(Math.min((done / goal) * 100, 100), 1) : 0,
    complete: goal > 0 && done >= goal,
  };
}

export function cardioOverview(account: Account): Row {
  const today = account.today();
  const week = startOfWeek(today, account.db.preferences.week_start);
  return account.memo(`cardio-overview:${today}`, () => ({
    cardio_preferences: account.db.cardio_preferences,
    goal_weeks: goalWeeks(account, week, today),
    preferences: account.db.preferences,
    current_week: zone2Week(account, week),
    previous_weeks: [1, 2, 3, 4, 5, 6, 7, 8].map((back) => zone2Week(account, addDays(week, -7 * back))),
    sessions: cardioSessions(account),
    energy_periods: energyPeriods(account, today),
  }));
}

const TYPED = ['calories_kcal', 'average_heart_rate_bpm', 'average_power_watts', 'average_mets', 'elevation_gain_m'];
const doneSeconds = (movement: Row) =>
  sum(movement.sets.filter((set: Row) => set.completed).map((set: Row) => set.duration_seconds ?? 0));

/**
 * What was typed on a workout's sessions, by the place of the entry that goes on with it: the one
 * of its own time and distance, and otherwise the next one left.
 */
function typedMetrics(account: Account, sessions: Row[], movements: Row[]): Map<number, Row> {
  const left = [...sessions].sort((a, b) => (a.source_movement_index ?? 0) - (b.source_movement_index ?? 0));
  const found = new Map<number, Row>();
  const entries = movements.filter(
    (movement) => account.exercise(movement.exercise_id).kind === 'cardio' && doneSeconds(movement) >= 60,
  );
  for (const alike of [true, false])
    for (const movement of entries) {
      if (found.has(movement.order_index)) continue;
      const minutes = Math.floor(doneSeconds(movement) / 60);
      const km = round(sum(movement.sets.filter((set: Row) => set.completed).map((set: Row) => set.distance_km ?? 0)), 2);
      const at = left.findIndex(
        (item) =>
          item.exercise_id === movement.exercise_id &&
          (!alike || (item.duration_minutes === minutes && round(item.distance_km ?? 0, 2) === km)),
      );
      if (at >= 0) found.set(movement.order_index, left.splice(at, 1)[0]);
    }
  return found;
}

/** Before a save replaces the sets: calories and heart rate a session has from them are cleared. */
export function clearEmptiedCardio(account: Account, workout: Row, body: Row) {
  const sent = new Set(body.movements.flatMap((movement: Row) => movement.sets.flatMap(Object.keys)));
  for (const session of account.db.cardio) {
    if (session.source_workout_id !== workout.id) continue;
    const movement = workout.movements.find((item: Row) => item.order_index === session.source_movement_index);
    for (const metric of ['calories_kcal', 'average_heart_rate_bpm'])
      if (sent.has(metric) && movement?.sets.some((set: Row) => set.completed && set[metric] != null)) session[metric] = null;
  }
}

/** Mirrors a workout's cardio movements into the cardio list, as every save does. */
export function syncWorkoutCardio(account: Account, workout: Row, logged = new Map<number, Row>()) {
  const { db } = account;
  const existing = db.cardio.filter((item) => item.source_workout_id === workout.id);
  const typed = typedMetrics(account, existing, workout.movements);
  const kept: Row[] = [];
  for (const movement of workout.movements) {
    const exercise = account.exercise(movement.exercise_id);
    if (exercise.kind !== 'cardio') continue;
    const done = movement.sets.filter((set: Row) => set.completed);
    const seconds = (rows: Row[]) => sum(rows.map((set) => set.duration_seconds ?? 0));
    const minutes = Math.floor(seconds(done) / 60);
    if (minutes < 1) continue;
    const manual = typed.get(movement.order_index) ?? logged.get(movement.order_index) ?? {};
    const average = (field: string, places: number) => {
      const rows = done.filter((set: Row) => set[field] != null);
      if (!rows.length) return null;
      const duration = seconds(rows);
      return round(
        duration > 0
          ? sum(rows.map((set: Row) => set[field] * (set.duration_seconds ?? 0))) / duration
          : sum(rows.map((set: Row) => set[field])) / rows.length,
        places,
      );
    };
    const total = (field: string) => {
      const rows = done.filter((set: Row) => set[field] != null);
      return rows.length ? round(sum(rows.map((set: Row) => set[field])), 2) : null;
    };
    const before = existing.find((item) => item.source_movement_index === movement.order_index);
    kept.push({
      ...account.shapes.cardio,
      qualifies_zone2: false,
      zone: null,
      ...before,
      ...Object.fromEntries(TYPED.map((name) => [name, manual[name] ?? null])),
      id: before?.id ?? account.newId(),
      created_at: before?.created_at ?? account.timestamp(),
      updated_at: account.timestamp(),
      session_date: workout.workout_date,
      activity_type: exercise.name,
      duration_minutes: minutes,
      source_workout_id: workout.id,
      source_movement_index: movement.order_index,
      exercise_id: exercise.id,
      calories_kcal: total('calories_kcal') ?? manual.calories_kcal ?? null,
      average_heart_rate_bpm: average('average_heart_rate_bpm', 0) ?? manual.average_heart_rate_bpm ?? null,
      distance_km: total('distance_km'),
      average_speed_kph: average('speed_kph', 1),
      average_steps_per_minute: average('steps_per_minute', 1),
      incline_percent: average('incline_percent', 1),
      intensity: 'Imported from workout',
      notes: movement.notes,
    });
  }
  db.cardio = [...kept, ...db.cardio.filter((item) => item.source_workout_id !== workout.id)];
}
