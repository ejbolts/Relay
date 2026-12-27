import { loadKind, type LoadKind } from './relativeStrength';
import { newestFirst } from './workoutOrder';
import { formatWeight, formatWeightNumber, weightFromKg, type WeightUnit } from './weightUnits';
import type {
  Exercise,
  PersonalRecord,
  RepRange,
  RoutineSet,
  TrackedSet,
  TrackedWorkout,
  WorkoutCategory,
  WorkoutHistorySummary,
} from './types';
import { isCompletedWorkingSet, latestExerciseSets } from './workoutSets';
import { mixedWorkoutName } from './workoutCategory';

const DAY_MS = 86_400_000;

export const CATEGORY_LABELS: Record<WorkoutCategory, string> = {
  upper: 'Upper body',
  lower: 'Lower body',
  push: 'Push',
  pull: 'Pull',
  full_body: 'Full body',
  cardio: 'Cardio',
  other: 'Other',
};

/** Parses a YYYY-MM-DD string as a local calendar day (noon avoids DST edges). */
export function parseLocalDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

export function isoLocalDate(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(
    value.getDate(),
  ).padStart(2, '0')}`;
}

export function addDays(value: string, days: number): string {
  const date = parseLocalDate(value);
  date.setDate(date.getDate() + days);
  return isoLocalDate(date);
}

export function daysBetween(start: string, end: string): number {
  return Math.round((parseLocalDate(end).getTime() - parseLocalDate(start).getTime()) / DAY_MS);
}

/** Start of the week containing `value`, where `weekStartDay` uses Date#getDay numbering. */
export function weekStartFor(value: string, weekStartDay: number): string {
  const offset = (parseLocalDate(value).getDay() - weekStartDay + 7) % 7;
  return addDays(value, -offset);
}

/** The dashboard reports the current week's first day; reuse it so every total agrees. */
export function weekStartDayFrom(weekStart: string | null | undefined): number {
  return weekStart && /^\d{4}-\d{2}-\d{2}$/.test(weekStart)
    ? parseLocalDate(weekStart).getDay()
    : 1;
}

/** The weekday (0 Sunday to 6 Saturday) a week-start preference names; Monday until it loads. */
export function weekStartDayOf(weekStart: string | null | undefined): number {
  return weekStart === 'sunday' ? 0 : weekStart === 'saturday' ? 6 : 1;
}

export function workingSets(workout: TrackedWorkout): TrackedSet[] {
  return workout.movements.flatMap((movement) => movement.sets.filter(isCompletedWorkingSet));
}

/** Working sets of the workout's strength exercises; a cardio movement's entry is not a set. */
export function strengthSets(workout: Pick<TrackedWorkout, 'movements'>): TrackedSet[] {
  return workout.movements
    .filter((movement) => movement.exercise.kind !== 'cardio')
    .flatMap((movement) => movement.sets.filter(isCompletedWorkingSet));
}

/** A workout that only logged cardio, such as a session logged on the Cardio tab. */
export function isCardioOnlyWorkout(workout: Pick<TrackedWorkout, 'movements'>): boolean {
  return (
    workout.movements.length > 0 &&
    workout.movements.every((movement) => movement.exercise.kind === 'cardio')
  );
}

/**
 * A workout counted under "Workouts": any but a cardio-only one, whose session is counted as
 * cardio, so the two add up (as the server counts them).
 */
export function isStrengthWorkout(workout: Pick<TrackedWorkout, 'movements'>): boolean {
  return !isCardioOnlyWorkout(workout);
}

export function workoutVolumeKg(workout: TrackedWorkout): number {
  return workingSets(workout).reduce(
    (total, item) => total + (item.weight_kg ?? 0) * (item.reps ?? 0),
    0,
  );
}

/**
 * Cardio sessions in a workout: one per cardio movement with at least a minute of completed
 * time, mirroring how the backend writes the cardio-session ledger (so cardio done after
 * strength counts too).
 */
export function cardioSessionCount(workout: Pick<TrackedWorkout, 'movements'>): number {
  return workout.movements.filter(
    (movement) =>
      movement.exercise.kind === 'cardio' &&
      movement.sets.reduce(
        (seconds, item) => seconds + (item.completed ? Math.max(item.duration_seconds ?? 0, 0) : 0),
        0,
      ) >= 60,
  ).length;
}

export interface WeeklyTotals {
  weekStart: string;
  workouts: number;
  cardioSessions: number;
  sets: number;
  volumeKg: number;
}

/**
 * Totals for the last `weeks` weeks, oldest first, ending with the week containing `today`.
 * `cardioDates` are the days of cardio without a workout (`cardio_dates_without_workout`).
 */
export function weeklyTrainingTotals(
  workouts: TrackedWorkout[],
  today: string,
  weekStartDay: number,
  weeks = 12,
  cardioDates: readonly string[] = [],
): WeeklyTotals[] {
  const currentWeek = weekStartFor(today, weekStartDay);
  const buckets = Array.from({ length: weeks }, (_, index) => ({
    weekStart: addDays(currentWeek, (index - weeks + 1) * 7),
    workouts: 0,
    cardioSessions: 0,
    sets: 0,
    volumeKg: 0,
  }));
  const byStart = new Map(buckets.map((bucket) => [bucket.weekStart, bucket]));
  for (const workout of workouts) {
    if (workout.workout_date > today) continue;
    const bucket = byStart.get(weekStartFor(workout.workout_date, weekStartDay));
    if (!bucket) continue;
    if (isStrengthWorkout(workout)) bucket.workouts += 1;
    bucket.cardioSessions += cardioSessionCount(workout);
    bucket.sets += strengthSets(workout).length;
    bucket.volumeKg += workoutVolumeKg(workout);
  }
  for (const date of cardioDates) {
    const bucket = date <= today && byStart.get(weekStartFor(date, weekStartDay));
    if (bucket) bucket.cardioSessions += 1;
  }
  return buckets;
}

export function averageOf(values: number[]): number | null {
  return values.length ? values.reduce((total, value) => total + value, 0) / values.length : null;
}

/** Average body weight per week for the last `weeks` weeks, oldest first; null where nothing was logged. */
export function weeklyBodyweightAverages(
  measurements: Array<{ measurement_date: string; weight_kg: number }>,
  today: string,
  weekStartDay: number,
  weeks = 12,
): Array<number | null> {
  const currentWeek = weekStartFor(today, weekStartDay);
  const firstWeek = addDays(currentWeek, (1 - weeks) * 7);
  const buckets = new Map<string, number[]>();
  for (const measurement of measurements) {
    if (measurement.measurement_date > today || measurement.measurement_date < firstWeek) continue;
    const week = weekStartFor(measurement.measurement_date, weekStartDay);
    buckets.set(week, [...(buckets.get(week) ?? []), measurement.weight_kg]);
  }
  return Array.from({ length: weeks }, (_, index) =>
    averageOf(buckets.get(addDays(firstWeek, index * 7)) ?? []),
  );
}

export interface TrainingDay {
  date: string;
  sets: number;
  workouts: number;
  categories: WorkoutCategory[];
  future: boolean;
}

/** A week-per-column grid (oldest week first) of working sets per day for consistency stats. */
export function trainingDayGrid(
  workouts: TrackedWorkout[],
  today: string,
  weekStartDay: number,
  weeks = 12,
): TrainingDay[][] {
  const firstDay = addDays(weekStartFor(today, weekStartDay), -(weeks - 1) * 7);
  const byDate = new Map<string, TrainingDay>();
  for (let offset = 0; offset < weeks * 7; offset += 1) {
    const date = addDays(firstDay, offset);
    byDate.set(date, { date, sets: 0, workouts: 0, categories: [], future: date > today });
  }
  for (const workout of workouts) {
    const day = byDate.get(workout.workout_date);
    if (!day || day.future) continue;
    day.workouts += 1;
    day.sets += workingSets(workout).length;
    if (!day.categories.includes(workout.category)) day.categories.push(workout.category);
  }
  const days = [...byDate.values()];
  return Array.from({ length: weeks }, (_, week) => days.slice(week * 7, week * 7 + 7));
}

/** Evenly stepped axis ticks on 1/2/5 multiples that cover [min, max]. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) {
    const pad = Math.max(Math.abs(min) * 0.05, 1);
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / Math.max(count, 1);
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalized = raw / magnitude;
  const step = (normalized < 1.5 ? 1 : normalized < 3 ? 2 : normalized < 7 ? 5 : 10) * magnitude;
  const first = Math.floor(min / step) * step;
  const last = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let value = first; value <= last + step / 1e6; value += step) {
    ticks.push(Number(value.toFixed(6)));
  }
  return ticks;
}

/** Imported workouts are named “Imported workout · YYYY-MM-DD”; their type reads better. */
export function workoutDisplayName(
  workout: Pick<TrackedWorkout, 'name' | 'category' | 'workout_type'> &
    Partial<Pick<TrackedWorkout, 'movements'>>,
): string {
  const name = workout.name.trim();
  const base =
    !name || /^Imported workout\b/i.test(name)
      ? (workout.workout_type?.name ?? CATEGORY_LABELS[workout.category])
      : name;
  return mixedWorkoutName(base, workout.movements?.map((movement) => movement.exercise) ?? []);
}

export function formatVolume(kg: number, unit: WeightUnit = 'kg'): string {
  if (unit === 'lb') return `${Math.round(weightFromKg(kg, unit)).toLocaleString('en-GB')} lb`;
  if (kg >= 10_000) return `${(kg / 1000).toFixed(1)} t`;
  return `${Math.round(kg).toLocaleString('en-GB')} kg`;
}

/**
 * Volume in a list of sessions, in one unit for every row: tonnes to one decimal, or pounds
 * with thousands separators. `formatVolume` would switch between kg and t from row to row.
 */
export function formatListVolume(kg: number, unit: WeightUnit = 'kg'): string {
  if (unit === 'lb') return formatVolume(kg, unit);
  return `${(kg / 1000).toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} t`;
}

export function formatKg(value: number): string {
  return `${Number(value.toFixed(1)).toLocaleString('en-GB')} kg`;
}

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** “Mon 5 Oct” */
export function shortDate(value: string): string {
  const date = parseLocalDate(value);
  return `${SHORT_DAYS[date.getDay()]} ${date.getDate()} ${SHORT_MONTHS[date.getMonth()]}`;
}

export type YearGroup<T> = { year: string; items: T[] };

/** Groups date-ordered items into consecutive runs that share a calendar year. */
export function groupByYear<T>(items: T[], dateOf: (item: T) => string): YearGroup<T>[] {
  const groups: YearGroup<T>[] = [];
  for (const item of items) {
    const year = dateOf(item).slice(0, 4);
    const last = groups[groups.length - 1];
    if (last?.year === year) last.items.push(item);
    else groups.push({ year, items: [item] });
  }
  return groups;
}

/** “5 Oct” */
export function dayMonth(value: string): string {
  const date = parseLocalDate(value);
  return `${date.getDate()} ${SHORT_MONTHS[date.getMonth()]}`;
}

/**
 * Whether a working set can be a session's top set: a set marked as attempted counts only when it
 * still reached its target, matching the server's PR rule.
 */
export function isTopSetCandidate(item: TrackedSet): boolean {
  if (!isCompletedWorkingSet(item)) return false;
  return !item.failed || (item.target_reps != null && (item.reps ?? 0) >= item.target_reps);
}

/**
 * Heaviest completed working set, preferring more reps at equal weight; on a lift that logs help,
 * the one with the least. A set with a missed rep still counts for volume, but is the top set only
 * when no other set qualifies.
 */
export function topWorkingSet(sets: TrackedSet[], kind: LoadKind = 'plain'): TrackedSet | null {
  const working = sets.filter(isCompletedWorkingSet);
  const candidates = working.some(isTopSetCandidate) ? working.filter(isTopSetCandidate) : working;
  return candidates.reduce<TrackedSet | null>((best, item) => {
    if (item.weight_kg === null) return best;
    if (!best || best.weight_kg === null) return item;
    if (kind === 'help' ? item.weight_kg < best.weight_kg : item.weight_kg > best.weight_kg)
      return item;
    if (item.weight_kg === best.weight_kg && (item.reps ?? 0) > (best.reps ?? 0)) return item;
    return best;
  }, null);
}

/** Each exercise's top working set from its newest workout on or before `today`. */
export function latestTopSets(workouts: TrackedWorkout[], today: string): Map<string, TrackedSet> {
  const latest = new Map<string, { date: string; set: TrackedSet }>();
  for (const workout of workouts) {
    if (workout.workout_date > today) continue;
    for (const movement of workout.movements) {
      const top = topWorkingSet(movement.sets, loadKind(movement.exercise));
      const known = latest.get(movement.exercise.id);
      if (top && (!known || workout.workout_date > known.date)) {
        latest.set(movement.exercise.id, { date: workout.workout_date, set: top });
      }
    }
  }
  return new Map([...latest].map(([id, { set }]) => [id, set]));
}

/**
 * The compact set shown for an exercise in Home's Up next list: the planned weight when the plan
 * has one, otherwise the last top set the logger will suggest, otherwise the planned sets.
 */
export function upNextSetLabel(
  item: SessionTemplateExercise,
  latest: TrackedSet | undefined,
  unit: WeightUnit = 'kg',
): { text: string; title: string } {
  if (item.exercise.kind === 'cardio') return { text: item.summary, title: item.summary };
  const planned = item.topSet?.weight_kg != null ? item.topSet : null;
  const shown = planned ?? latest ?? null;
  if (shown && (shown.weight_kg ?? 0) > 0) {
    const text = `${formatWeightNumber(shown.weight_kg ?? 0, unit)}×${shown.reps ?? '–'}`;
    return { text, title: `${formatWeight(shown.weight_kg ?? 0, unit)} × ${shown.reps ?? '–'}` };
  }
  if (shown?.reps) return { text: `${shown.reps} reps`, title: `${shown.reps} reps` };
  const sets = item.plannedSets?.length ?? 0;
  const reps = item.repRange
    ? `${item.repRange.min}–${item.repRange.max}`
    : (item.topSet?.reps ?? null);
  if (sets && reps !== null) {
    return {
      text: `${sets}×${reps}`,
      title: `${sets} ${sets === 1 ? 'set' : 'sets'} of ${reps} reps`,
    };
  }
  return { text: item.summary, title: item.summary };
}

export function setLabel(
  item: Pick<TrackedSet, 'weight_kg' | 'reps'>,
  unit: WeightUnit = 'kg',
): string {
  // Bodyweight sets are saved at 0 kg; "8 reps" reads better than "0 kg × 8".
  if (!item.weight_kg && item.reps !== null) return `${item.reps} reps`;
  return `${formatWeight(item.weight_kg ?? 0, unit)} × ${item.reps ?? '–'}`;
}

export interface SessionTemplateExercise {
  exercise: Exercise;
  plannedSets?: RoutineSet[];
  /** The plan's target reps for this exercise, if it set one. */
  repRange?: RepRange;
  topSet: TrackedSet | null;
  /** “157.5 kg × 5” for strength, “30 min · 4.8 km” for cardio. */
  summary: string;
  /** Its superset in the saved workout it comes from; exercises with the same one belong together. */
  supersetGroup?: string | null;
  /** Its own sets there, for when no newer session of the exercise is known on this device. */
  saved?: SavedExerciseSession;
}

/** An exercise's sets in one saved workout. */
export interface SavedExerciseSession {
  workoutId: string;
  workoutDate: string;
  sets: TrackedSet[];
}

function cardioSummary(sets: TrackedSet[]): string {
  const done = sets.filter((item) => item.completed);
  const seconds = done.reduce((total, item) => total + (item.duration_seconds ?? 0), 0);
  const distance = done.reduce((total, item) => total + (item.distance_km ?? 0), 0);
  return (
    [
      seconds ? `${Math.round(seconds / 60)} min` : null,
      distance ? `${Number(distance.toFixed(1))} km` : null,
    ]
      .filter(Boolean)
      .join(' · ') || '–'
  );
}

export interface SessionTemplate {
  category: WorkoutCategory;
  sourceWorkout: TrackedWorkout;
  exercises: SessionTemplateExercise[];
  /** Planned exercises from a split day or a workout type, rather than the last session. */
  planned?: 'routine' | 'type';
}

/** The newest saved workout of a type, used to pre-fill the recommended next session. */
export function sessionTemplateFor(
  workouts: TrackedWorkout[],
  category: WorkoutCategory,
  today: string,
  unit: WeightUnit = 'kg',
  workoutTypeId: string | null = null,
): SessionTemplate | null {
  const source = newestFirst(workouts)
    .filter(
      (workout) =>
        workout.category === category &&
        (workout.workout_type_id ?? null) === workoutTypeId &&
        workout.workout_date <= today &&
        workout.movements.length > 0 &&
        // A strength session filed as Cardio is not a cardio session to repeat.
        (category !== 'cardio' ||
          workoutTypeId !== null ||
          workout.movements.some((movement) => movement.exercise.kind === 'cardio')),
    )
    .sort(
      (left, right) =>
        right.workout_date.localeCompare(left.workout_date) ||
        workingSets(right).length - workingSets(left).length,
    )[0];
  if (!source) return null;
  return { ...sessionTemplateFromWorkout(source, unit), category };
}

/**
 * Pre-fills a workout from one saved workout: its exercises, in order, with top sets and supersets.
 * Two of its exercises can have been merged into one since. A workout holds an exercise once, so
 * that one starts where it came first, with the sets of both.
 */
export function sessionTemplateFromWorkout(
  source: TrackedWorkout,
  unit: WeightUnit = 'kg',
): SessionTemplate {
  const movements = [...source.movements].sort(
    (left, right) => left.order_index - right.order_index,
  );
  return {
    category: source.category,
    sourceWorkout: source,
    exercises: movements
      .filter(
        ({ exercise }, index) =>
          movements.findIndex((item) => item.exercise.id === exercise.id) === index,
      )
      .map((movement) => {
        const sets = movements
          .filter((item) => item.exercise.id === movement.exercise.id)
          .flatMap((item) => item.sets);
        const topSet = topWorkingSet(sets);
        return {
          exercise: movement.exercise,
          topSet,
          summary:
            movement.exercise.kind === 'cardio'
              ? cardioSummary(sets)
              : topSet
                ? setLabel(topSet, unit)
                : '–',
          supersetGroup: movement.superset_group_id,
          saved: {
            workoutId: source.id,
            workoutDate: source.workout_date,
            sets: latestExerciseSets([source], movement.exercise.id, source.workout_date),
          },
        };
      }),
  };
}

export interface WorkoutWeekGroup {
  weekStart: string;
  workouts: TrackedWorkout[];
  /** Workouts other than cardio-only ones. */
  strengthWorkouts: number;
  /** Cardio sessions, in workouts too, as Home and the weekly review count them. */
  cardioSessions: number;
  /** Working sets of strength exercises. */
  sets: number;
  volumeKg: number;
}

/**
 * A list's workouts by week. `cardioDates` are the days of cardio without a workout: they have no
 * entry to list, but count in the week they fall in, as on Home.
 */
export function groupWorkoutsByWeek(
  workouts: TrackedWorkout[],
  weekStartDay: number,
  cardioDates: readonly string[] = [],
): WorkoutWeekGroup[] {
  const groups: WorkoutWeekGroup[] = [];
  for (const workout of workouts) {
    const weekStart = weekStartFor(workout.workout_date, weekStartDay);
    let group = groups.at(-1);
    if (!group || group.weekStart !== weekStart) {
      group = {
        weekStart,
        workouts: [],
        strengthWorkouts: 0,
        cardioSessions: 0,
        sets: 0,
        volumeKg: 0,
      };
      groups.push(group);
    }
    group.workouts.push(workout);
    if (isStrengthWorkout(workout)) group.strengthWorkouts += 1;
    group.cardioSessions += cardioSessionCount(workout);
    group.sets += strengthSets(workout).length;
    group.volumeKg += workoutVolumeKg(workout);
  }
  if (cardioDates.length) {
    const byStart = new Map(groups.map((group) => [group.weekStart, group]));
    for (const date of cardioDates) {
      const group = byStart.get(weekStartFor(date, weekStartDay));
      if (group) group.cardioSessions += 1;
    }
  }
  return groups;
}

/**
 * "1 workout · 2 cardio logged": the whole log's two totals, as Home's profile card counts them.
 * `loaded` covers workouts the summary doesn't include yet.
 */
export function loggedTotals(
  history: WorkoutHistorySummary | null,
  cardioSessions: number | null,
  loaded: Pick<TrackedWorkout, 'movements'>[],
): string {
  const words = (value: number) =>
    `${value.toLocaleString('en-GB')} ${value === 1 ? 'workout' : 'workouts'}`;
  // Servers before the split count send only the sum of both.
  if (history && history.strength_workouts == null)
    return `${words(Math.max(history.total_workouts, loaded.length))} logged`;
  const strength = Math.max(
    history?.strength_workouts ?? 0,
    loaded.filter(isStrengthWorkout).length,
  );
  const cardio = Math.max(
    cardioSessions ?? 0,
    loaded.reduce((total, workout) => total + cardioSessionCount(workout), 0),
  );
  const parts = [
    strength || !cardio ? words(strength) : null,
    cardio ? `${cardio.toLocaleString('en-GB')} cardio` : null,
  ].filter(Boolean);
  return `${parts.join(' · ')} logged`;
}

/** "4 workouts · 3 cardio · 66 sets · 24.1 t": a week's workouts, cardio sessions and sets. */
export function weekGroupSummary(group: WorkoutWeekGroup, unit: WeightUnit = 'kg'): string {
  const count = (value: number, word: string) => `${value} ${word}${value === 1 ? '' : 's'}`;
  return [
    group.strengthWorkouts || !group.cardioSessions
      ? count(group.strengthWorkouts, 'workout')
      : null,
    group.cardioSessions ? `${group.cardioSessions} cardio` : null,
    group.sets ? count(group.sets, 'set') : null,
    group.volumeKg > 0 ? formatListVolume(group.volumeKg, unit) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function weekGroupLabel(weekStart: string, today: string, weekStartDay: number): string {
  const current = weekStartFor(today, weekStartDay);
  if (weekStart === current) return 'This week';
  if (weekStart === addDays(current, -7)) return 'Last week';
  const end = addDays(weekStart, 6);
  const sameMonth = parseLocalDate(weekStart).getMonth() === parseLocalDate(end).getMonth();
  return sameMonth
    ? `${parseLocalDate(weekStart).getDate()}–${dayMonth(end)}`
    : `${dayMonth(weekStart)} – ${dayMonth(end)}`;
}

// Weight and reps-at-weight records are no longer created, but older servers may still send them.
// A set without a known bodyweight earns an estimated 1RM record instead of a relative one.
const COUNTED_RECORD_TYPES: PersonalRecord['record_type'][] = [
  'weight',
  'reps_at_weight',
  'relative_strength',
  'estimated_1rm',
  'distance',
  'duration',
  'pace',
];
/**
 * Which of a set's records names it in a list: a weight PR before a volume or ratio PR, and a
 * cardio set's fastest time (longest distance first) before its distance or duration.
 */
const RECORD_TYPE_RANK: Partial<Record<PersonalRecord['record_type'], number>> = {
  weight: 0,
  reps_at_weight: 1,
  relative_strength: 2,
  estimated_1rm: 3,
  pace: 4,
  distance: 5,
  duration: 6,
};

/** A record counted as a PR: a strength or cardio record. */
export const isCountedRecord = (record: PersonalRecord) =>
  COUNTED_RECORD_TYPES.includes(record.record_type) && record.value > 0;

/**
 * PRs as counted everywhere a total is shown: one per set. A set can earn a weight PR and a
 * relative-strength PR at once, or a run a distance and a pace PR; it is still one PR.
 */
export function prSetCount(records: PersonalRecord[]): number {
  return new Set(records.filter(isCountedRecord).map((record) => record.set_id)).size;
}

/** Records worth surfacing on Today, newest first: one per set, exercise and type. */
export function recentRecords(records: PersonalRecord[], limit = 3): PersonalRecord[] {
  const seenTypes = new Set<string>();
  const seenSets = new Set<string>();
  return records
    .filter(isCountedRecord)
    .sort(
      (left, right) =>
        right.achieved_date.localeCompare(left.achieved_date) ||
        (RECORD_TYPE_RANK[left.record_type] ?? 6) - (RECORD_TYPE_RANK[right.record_type] ?? 6) ||
        (left.record_type === 'pace' && right.record_type === 'pace'
          ? (right.normalized_weight ?? 0) - (left.normalized_weight ?? 0)
          : right.value - left.value),
    )
    .filter((record) => {
      // A set's relative-strength record repeats its weight PR, so the set is listed once.
      if (seenSets.has(record.set_id)) return false;
      // One row per exercise and record type: the best of a day's repeated records.
      const key = `${record.exercise_id}:${record.record_type}:${
        record.record_type === 'pace' ? record.normalized_weight : ''
      }`;
      if (seenTypes.has(key)) return false;
      seenSets.add(record.set_id);
      seenTypes.add(key);
      return true;
    })
    .slice(0, limit);
}

/** PRs in each workout, counted once per set. */
export function recordCountsByWorkout(records: PersonalRecord[]): Map<string, number> {
  const sets = new Map<string, Set<string>>();
  for (const record of records) {
    if (!isCountedRecord(record)) continue;
    const ids = sets.get(record.workout_id) ?? new Set<string>();
    ids.add(record.set_id);
    sets.set(record.workout_id, ids);
  }
  return new Map([...sets].map(([workoutId, ids]) => [workoutId, ids.size]));
}

/** The strength exercise trained in the most sessions recently, a sensible default to chart. */
export function mostTrainedExerciseId(
  workouts: TrackedWorkout[],
  today: string,
  days = 90,
): string | null {
  const since = addDays(today, -days);
  const counts = new Map<string, { count: number; latest: string }>();
  for (const workout of workouts) {
    if (workout.workout_date < since || workout.workout_date > today) continue;
    for (const movement of workout.movements) {
      if (movement.exercise.kind !== 'strength' || !movement.sets.some(isCompletedWorkingSet))
        continue;
      const entry = counts.get(movement.exercise.id) ?? { count: 0, latest: '' };
      entry.count += 1;
      if (workout.workout_date > entry.latest) entry.latest = workout.workout_date;
      counts.set(movement.exercise.id, entry);
    }
  }
  let best: string | null = null;
  let bestEntry: { count: number; latest: string } | null = null;
  for (const [id, entry] of counts) {
    if (
      !bestEntry ||
      entry.count > bestEntry.count ||
      (entry.count === bestEntry.count && entry.latest > bestEntry.latest)
    ) {
      best = id;
      bestEntry = entry;
    }
  }
  return best;
}

/** One point per Monday-start week holding that week's best value (light days stop reading as regressions). */
export function weeklyBestPoints<T extends { workout_date: string }>(
  points: T[],
  beats: (point: T, best: T) => boolean,
): T[] {
  const byWeek = new Map<string, T>();
  for (const point of points) {
    const week = weekStartFor(point.workout_date, 1);
    const current = byWeek.get(week);
    if (!current || beats(point, current)) byWeek.set(week, point);
  }
  return [...byWeek.values()].sort((left, right) =>
    left.workout_date.localeCompare(right.workout_date),
  );
}

/** “157.5×5 ×2, 157.5×4”: consecutive identical working sets collapsed. */
export function compactSetSummary(sets: TrackedSet[], unit: WeightUnit = 'kg'): string {
  const parts: Array<{ label: string; count: number }> = [];
  for (const item of sets.filter(isCompletedWorkingSet)) {
    if (item.weight_kg === null && item.reps === null) continue;
    const label =
      item.weight_kg === null
        ? `${item.reps} reps`
        : `${formatWeightNumber(item.weight_kg, unit)}×${item.reps ?? '–'}`;
    const last = parts.at(-1);
    if (last && last.label === label) last.count += 1;
    else parts.push({ label, count: 1 });
  }
  return parts
    .map((part) => (part.count > 1 ? `${part.label} ×${part.count}` : part.label))
    .join(', ');
}
