/** Home's figures and the calendar: the dashboard parts of tracker.py and training_time.py. */
import { bodyweightLookup } from '../../frontend/src/relativeStrength';
import type { Account } from './account';
import { cardioSessions, energyPeriods, goalWeeks, zone2Week } from './cardio';
import { addDays, byText, daysBetween, groupBy, maxDay, minDay, round, type Row, runLengths, startOfWeek, sum } from './lib';
import { setVolume, workingSets } from './records';
import { splitRead, splitRecommendation } from './split';

const ALIASES: Row = {
  'Upper back': 'Mid / Upper Back',
  'Upper pectorals': 'Pectorals',
  'Anterior deltoids': 'Front delts',
  'Lateral deltoids': 'Side delts',
  'Upper trapezius': 'Upper traps',
};
const HIDDEN = new Set(['External rotators', 'Brachialis']);

function partialSetsOn(exercise: Row, day: string) {
  const changes = (exercise.partial_set_weeks ?? []).filter((item: Row) => item.week_start <= day);
  if (!changes.length) return exercise.partial_sets_default !== false;
  return changes.reduce((a: Row, b: Row) => (b.week_start > a.week_start ? b : a)).enabled;
}

/** What one working set of an exercise is worth to each muscle. */
export function muscleCredits(exercise: Row, day: string, partial?: boolean): Array<[string, number]> {
  if (exercise.kind === 'cardio' || exercise.category === 'cardio') return [];
  if (exercise.muscle_contributions.length) {
    const credits = new Map<string, number>();
    for (const item of exercise.muscle_contributions) {
      if (HIDDEN.has(item.muscle_name)) continue;
      const name = ALIASES[item.muscle_name] ?? item.muscle_name;
      credits.set(name, Math.max(credits.get(name) ?? 0, item.contribution_factor));
    }
    const all = partial ?? partialSetsOn(exercise, day);
    return [...credits].filter(([, sets]) => sets >= 1 || all);
  }
  const name = (exercise.muscle_group ?? '').trim();
  return !name || HIDDEN.has(name) ? [] : [[ALIASES[name] ?? name, 1]];
}

export function muscleVolume(account: Account, start: string, end: string): Row[] {
  const totals = new Map<string, number>();
  for (const workout of account.db.workouts) {
    if (workout.workout_date < start || workout.workout_date > end) continue;
    for (const movement of workout.movements) {
      const sets = workingSets(movement).length;
      if (!sets) continue;
      for (const [muscle, credit] of muscleCredits(account.exercise(movement.exercise_id), workout.workout_date))
        totals.set(muscle, (totals.get(muscle) ?? 0) + credit * sets);
    }
  }
  return [...totals]
    .sort((a, b) => byText(a[0], b[0]))
    .map(([muscle_name, set_total]) => ({ muscle_name, set_total }));
}

function weeklySets(account: Account, today: string, weeksAgo: number, contributions: boolean): Row {
  const start = addDays(startOfWeek(today, account.db.preferences.week_start), -7 * weeksAgo);
  const end = addDays(start, 6);
  const last = weeksAgo ? end : today;
  const activeStart = addDays(last, -27);
  const groups = new Map<string, { raw: number; effective: number; rpes: number[]; rows: Row[] }>();
  let raw = 0;
  let rated = 0;
  let low = 0;
  for (const workout of account.newestFirst()) {
    if (workout.workout_date < activeStart) break;
    if (workout.workout_date > last) continue;
    for (const movement of workout.movements) {
      const sets = workingSets(movement);
      if (!sets.length) continue;
      const exercise = account.exercise(movement.exercise_id);
      const credits = muscleCredits(exercise, workout.workout_date);
      if (!credits.length) continue;
      for (const [name] of credits)
        if (!groups.has(name)) groups.set(name, { raw: 0, effective: 0, rpes: [], rows: [] });
      if (workout.workout_date < start) continue;
      if (contributions)
        for (const [name, credit] of credits)
          if (credit > 0)
            groups.get(name)!.rows.push({
              workout_id: workout.id,
              workout_name: workout.name,
              workout_date: workout.workout_date,
              movement_id: movement.id,
              exercise_id: exercise.id,
              exercise_name: exercise.name,
              working_sets: sets.length,
              credit_per_set: credit,
              set_credits: sets.length * credit,
            });
      for (const set of sets) {
        raw += 1;
        if (set.rpe != null) rated += 1;
        if (set.rpe != null && set.rpe < 7) low += 1;
        for (const [name, credit] of credits) {
          const group = groups.get(name)!;
          group.raw += credit;
          if (set.rpe == null || set.rpe >= 7) group.effective += credit;
          if (set.rpe != null) group.rpes.push(set.rpe);
        }
      }
    }
  }
  const muscles = [...groups]
    .sort((a, b) => byText(a[0], b[0]))
    .map(([muscle_group, group]) => ({
      muscle_group,
      raw_sets: round(group.raw, 1),
      effective_sets: round(group.effective, 1),
      average_rpe: group.rpes.length ? round(sum(group.rpes) / group.rpes.length, 1) : null,
      contributions: group.rows,
    }));
  return {
    week_start: start,
    week_end: end,
    raw_sets: raw,
    effective_sets: round(sum(muscles.map((item) => item.effective_sets)), 1),
    unrated_sets: raw - rated,
    low_rpe_sets: low,
    rpe_logging_percent: raw ? round((rated / raw) * 100, 1) : 0,
    muscle_groups: muscles,
  };
}

function displayCategories(account: Account, workouts: Row[]): string[] {
  let cardio = false;
  const strength: string[] = [];
  for (const workout of workouts) {
    const categories = new Set<string>(
      workout.movements.map((movement: Row) => account.exercise(movement.exercise_id).category),
    );
    cardio ||= categories.has('cardio');
    categories.delete('cardio');
    if (categories.size) {
      const only = categories.size === 1 ? [...categories][0] : 'full_body';
      strength.push(workout.category === 'cardio' ? only : workout.category);
    } else if (workout.category === 'cardio') cardio = true;
    else strength.push(workout.category);
  }
  const unique = new Set(strength);
  return [...(unique.size > 1 ? ['full_body'] : unique), ...(cardio ? ['cardio'] : [])];
}

/** Calendar days, oldest first, from `start` to `end`. */
export function calendarDays(account: Account, start: string | null, end: string | null): Row[] {
  const lookup = bodyweightLookup(account.db.measurements as never[]);
  const builtin = new Map(account.db.workout_types.filter((item) => !item.is_custom).map((item) => [item.id, item]));
  const workouts = account
    .newestFirst()
    .filter((row) => (!start || row.workout_date >= start) && (!end || row.workout_date <= end));
  return [...groupBy(workouts, (row) => row.workout_date as string)]
    .sort((a, b) => byText(a[0], b[0]))
    .map(([workout_date, items]) => {
      const types = new Map<string, Row>();
      for (const item of items) {
        const custom = account.workoutType(item);
        if (custom) {
          types.set(custom.id, custom);
          if (item.movements.some((movement: Row) => account.exercise(movement.exercise_id).kind === 'cardio'))
            types.set('cardio', builtin.get('cardio')!);
        } else for (const name of displayCategories(account, [item])) types.set(name, builtin.get(name)!);
      }
      return {
        workout_date,
        categories: displayCategories(account, items),
        workout_types: [...types.values()],
        workout_count: items.length,
        set_count: sum(items.flatMap((item) => item.movements).map((movement: Row) => workingSets(movement).length)),
        workouts: items.map((item) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          workout_type_id: item.workout_type_id,
          workout_type: account.workoutType(item),
          duration_minutes: item.duration_minutes,
          exercises: item.movements
            .map((movement: Row) => ({ movement, sets: workingSets(movement) }))
            .filter(({ sets }: Row) => sets.length)
            .map(({ movement, sets }: Row) => ({
              exercise_name: account.exercise(movement.exercise_id).name,
              kind: account.exercise(movement.exercise_id).kind,
              set_count: sets.length,
              bodyweight_kg:
                lookup(item.workout_date) ||
                (sets.find((set: Row) => set.bodyweight_kg != null)?.bodyweight_kg ?? null),
            })),
        })),
      };
    });
}

const ROTATION = ['push', 'pull', 'lower', 'cardio'];
const SESSION_GROUPS: Row = {
  push: ['Pectorals', 'Front delts', 'Side delts', 'Triceps'],
  pull: ['Lats', 'Mid / Upper Back', 'Rear deltoids', 'Biceps', 'Forearms'],
  lower: ['Quadriceps', 'Hamstrings', 'Glutes', 'Calves'],
  cardio: ['Cardio'],
};
const SESSION_NAMES: Row = { push: 'Push', pull: 'Pull', lower: 'Legs', cardio: 'Cardio' };

function rotationRecommendation(account: Account, today: string): Row {
  const dates = new Map<string, Set<string>>();
  const workouts = account.newestFirst();
  for (const workout of workouts) {
    if (workout.workout_date < addDays(today, -6)) break;
    if (workout.workout_date > today) continue;
    for (const movement of workout.movements) {
      if (!workingSets(movement).length) continue;
      const exercise = account.exercise(movement.exercise_id);
      const groups =
        exercise.kind === 'cardio' || exercise.category === 'cardio'
          ? ['Cardio']
          : muscleCredits(exercise, workout.workout_date).map(([name]) => name);
      for (const name of groups) {
        if (!dates.has(name)) dates.set(name, new Set());
        dates.get(name)!.add(workout.workout_date);
      }
    }
  }
  const last = workouts.find((row) => ROTATION.includes(row.category))?.category;
  const next = last ? ROTATION[(ROTATION.indexOf(last) + 1) % 4] : 'push';
  const target = (category: string) => (category === 'cardio' ? 1 : 2);
  const score = (category: string) => {
    const groups: string[] = SESSION_GROUPS[category];
    const trained = groups.map((name) => dates.get(name) ?? new Set<string>());
    const deficits = sum(trained.map((days) => Math.max(0, target(category) - days.size)));
    const rested = sum(
      trained.map((days) => (days.size ? Math.min(daysBetween(maxDay(...days), today), 7) : 7)),
    );
    return (deficits / groups.length) * 2 + rested / groups.length / 7 + (category === next ? 0.8 : 0);
  };
  const best = ROTATION.reduce((a, b) => (score(b) > score(a) ? b : a));
  const frequency = SESSION_GROUPS[best].map((muscle_group: string) => ({
    muscle_group,
    sessions_last_7_days: dates.get(muscle_group)?.size ?? 0,
    target_sessions: target(best),
  }));
  const overdue = frequency
    .filter((item: Row) => item.sessions_last_7_days < target(best))
    .slice(0, 3)
    .map((item: Row) => item.muscle_group)
    .join(', ');
  return {
    ...account.shapes.recommendation,
    category: best,
    session_name: `${SESSION_NAMES[best]} workout`,
    rotation_next: next,
    reason:
      best === next
        ? `Next in your Push → Pull → Legs → Cardio rotation.${overdue ? ` ${overdue} are also below their 7-day frequency target.` : ''}`
        : `${SESSION_NAMES[best]} moves ahead of ${SESSION_NAMES[next]} because ${overdue || 'its muscle groups'} have the largest 7-day frequency gap.`,
    muscle_frequency: frequency,
  };
}

function weeklyDays(account: Account, workouts: Row[]): Row[] {
  return [...groupBy(workouts, (row) => row.workout_date as string)]
    .sort((a, b) => byText(b[0], a[0]))
    .map(([workout_date, items]) => {
      const exercises = new Map<string, Row>();
      const all = items.flatMap((item) => item.movements).flatMap(workingSets);
      for (const movement of items.flatMap((item) => item.movements)) {
        const sets = workingSets(movement);
        if (!sets.length) continue;
        const exercise = account.exercise(movement.exercise_id);
        const row = exercises.get(exercise.id) ?? {
          exercise_id: exercise.id,
          exercise_name: exercise.name,
          muscle_group: exercise.muscle_group,
          category: exercise.category,
          set_count: 0,
          volume_kg: 0,
        };
        row.set_count += sets.length;
        row.volume_kg += sum(sets.map(setVolume));
        exercises.set(exercise.id, row);
      }
      return {
        workout_date,
        workout_count: items.length,
        total_sets: all.length,
        volume_kg: round(sum(all.map(setVolume)), 1),
        workout_names: items.map((item) => item.name),
        categories: displayCategories(account, items),
        exercises: [...exercises.values()]
          .map((row) => ({ ...row, volume_kg: round(row.volume_kg, 1) }) as Row)
          .sort(
            (a, b) =>
              byText(a.muscle_group.toLowerCase(), b.muscle_group.toLowerCase()) ||
              byText(a.exercise_name.toLowerCase(), b.exercise_name.toLowerCase()),
          ),
      };
    });
}

export function streakOf(days: string[], today: string): number {
  const sorted = [...new Set(days)].sort().reverse();
  if (!sorted.length || sorted[0] < addDays(today, -1)) return 0;
  let streak = 0;
  let cursor = sorted[0];
  for (const day of sorted) {
    if (day === cursor) {
      streak += 1;
      cursor = addDays(cursor, -1);
    } else if (day < cursor) break;
  }
  return streak;
}

/** Weeks trained in a row; up to two of the seven before each one can be off: week_streak.py. */
export function weekStreak(account: Account, today: string): Row {
  const start = startOfWeek(today, account.db.preferences.week_start);
  const days = [
    ...account.db.workouts.map((row) => row.workout_date as string),
    ...account.db.cardio.map((row) => row.session_date as string),
  ].filter((day) => daysBetween(today, day) <= 1);
  const weeks = [...new Set(days.map((day) => Math.floor(daysBetween(start, day) / 7)))].sort((a, b) => a - b);
  if (!weeks.length) return { weeks: 0, best: 0, this_week: false };
  const lengths = runLengths(weeks, 2, 8);
  const trained = weeks[weeks.length - 1] >= 0;
  return {
    // Nothing yet this week: the open streak is the one that training now would carry on.
    weeks: trained ? lengths[lengths.length - 1] : runLengths([...weeks, 0], 2, 8)[weeks.length] - 1,
    best: Math.max(...lengths),
    this_week: weeks.includes(0),
  };
}

export function dashboard(account: Account, today: string, calendarStart: string | null, compact: boolean): Row {
  return account.memo(`dashboard:${today}:${calendarStart}:${compact}`, () => {
    const { preferences, workouts } = account.db;
    const week = startOfWeek(today, preferences.week_start);
    const newest = account.newestFirst();
    const thisWeek = newest.filter((row) => row.workout_date >= week && row.workout_date <= today);
    const sets = thisWeek.flatMap((row) => row.movements).flatMap(workingSets);
    const cardio = cardioSessions(account);
    const minutes = (from: string, to: string) =>
      sum(
        cardio
          .filter((item) => from <= item.session_date && item.session_date <= to)
          .map((item) => item.duration_minutes),
      );
    const weeks = Array.from({ length: 9 }, (_, back) => {
      const start = addDays(week, -7 * back);
      return {
        week_start: start,
        total_minutes: minutes(start, minDay(addDays(start, 6), today)),
        goals: goalWeeks(account, start, today),
      };
    });
    const days = workouts.map((row) => row.workout_date as string);
    return {
      cardio_goals: weeks[0].goals,
      cardio_weeks: weeks,
      workouts_this_week: thisWeek.length,
      strength_workouts_this_week: thisWeek.filter((row) => !account.isCardioOnly(row)).length,
      // Sessions older apps saved without a workout.
      cardio_dates_without_workout: cardio
        .filter((item) => !item.source_workout_id)
        .map((item) => item.session_date as string)
        .sort(),
      sets_this_week: sets.length,
      volume_this_week_kg: round(sum(sets.map(setVolume)), 1),
      current_streak: streakOf(days, today),
      week_streak: weekStreak(account, today),
      total_cardio_sessions: cardio.length,
      cardio_minutes_this_week: minutes(week, today),
      cardio_energy_periods: energyPeriods(account, today),
      heatmap: calendarDays(account, calendarStart, null),
      weekly_days: weeklyDays(account, thisWeek),
      recommendation: splitRecommendation(account, today) ?? rotationRecommendation(account, today),
      training_split: splitRead(account, today),
      weekly_sets: weeklySets(account, today, 0, true),
      weekly_sets_history: [1, 2, 3, 4, 5, 6, 7, 8].map((back) => weeklySets(account, today, back, !compact)),
      muscle_volume: muscleVolume(account, week, today),
      zone2: zone2Week(account, week),
      recent_workouts: newest.slice(0, 5).map((row) => account.workoutRead(row)),
      history: {
        total_workouts: workouts.length,
        strength_workouts: workouts.filter((row) => !account.isCardioOnly(row)).length,
        first_workout_date: days.length ? minDay(...days) : null,
        last_workout_date: days.length ? maxDay(...days) : null,
        has_sample_workouts: workouts.some((row) => row.is_sample),
      },
    };
  });
}

export function trainingTime(account: Account, since: string | null = null): Row {
  const workouts = account.db.workouts.filter((row) => !row.is_sample && (!since || row.workout_date >= since));
  const cardio = account.db.cardio.filter((row) => !since || row.session_date >= since);
  const strength = workouts.filter((row) =>
    row.movements.some((movement: Row) => account.exercise(movement.exercise_id).kind !== 'cardio'),
  );
  const inside = new Map<string | null, number>();
  for (const item of cardio)
    inside.set(item.source_workout_id, (inside.get(item.source_workout_id) ?? 0) + item.duration_minutes);
  return {
    workout_minutes: sum(strength.map((row) => row.duration_minutes ?? 0)),
    workout_count: strength.length,
    cardio_minutes: sum(cardio.map((row) => row.duration_minutes)),
    cardio_count: cardio.length,
    total_minutes:
      (inside.get(null) ?? 0) +
      sum(workouts.map((row) => Math.max(row.duration_minutes ?? 0, inside.get(row.id) ?? 0))),
    imported_workout_minutes: 0,
    imported_workout_count: 0,
    imported_cardio_minutes: 0,
    imported_cardio_count: 0,
    imported_total_minutes: 0,
  };
}
