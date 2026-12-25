import type { SplitStep, TrainingSplit } from './types';
import { addDays, daysBetween, parseLocalDate } from './trainingSummary';

export const MAX_SPLIT_DAYS = 28;
/** Workout types a mixed day can add to its main one, as the server allows. */
export const MAX_EXTRA_DAY_TYPES = 3;

/** Every workout type a split day plans, its main type first; empty on a rest day. */
export function splitDayTypeIds(step: SplitStep | undefined): string[] {
  return step?.workout_type_id
    ? [step.workout_type_id, ...(step.extra_workout_type_ids ?? [])]
    : [];
}

/**
 * Days with `extra_workout_type_ids` always set, for saving: the server keeps a day's stored extra
 * types when the field is missing (an app from before mixed days), so a plain day must say so.
 */
export function withExplicitDayTypes<T extends SplitStep>(days: T[]): T[] {
  return days.map((day) => ({
    ...day,
    extra_workout_type_ids: day.workout_type_id ? (day.extra_workout_type_ids ?? []) : [],
  }));
}

/** Preserve A/B suffixes in narrow cells while the full name stays accessible. */
export function splitPreviewLabel(name: string): string {
  return name.replace(/\b(upper|lower|full) body\b/gi, '$1');
}
export const SPLIT_TEMPLATES = [
  { id: 'upper-lower', name: 'Upper / Lower', types: ['upper', 'lower', null] },
  { id: 'ppl', name: 'Push / Pull / Legs', types: ['push', 'pull', 'lower', null] },
  { id: 'fbeod', name: 'FBEOD', types: ['full_body', null] },
  { id: 'cardio', name: 'Cardio', types: ['cardio', null] },
] as const;

export function splitFromTemplate(id: string, startDate: string): TrainingSplit {
  const preset = SPLIT_TEMPLATES.find((item) => item.id === id);
  return {
    name: preset?.name ?? 'My split',
    enabled: true,
    start_date: startDate,
    steps: (preset?.types ?? ['upper', null]).map((workout_type_id) => ({ workout_type_id })),
  };
}

/**
 * A By date split's step on a date, counted from its latest skip once that has
 * happened. UTC day numbers avoid daylight-saving changes in the length of a local day.
 */
export function splitStepOnDate(split: TrainingSplit, date: string): number | null {
  const dayNumber = (value: string) => {
    const parsed = parseLocalDate(value);
    return Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()) / 86_400_000;
  };
  const size = split.steps.length;
  const shift = followsWorkouts(split) ? null : split.shift;
  if (size && shift && date >= shift.from_date)
    return (shift.step + dayNumber(date) - dayNumber(shift.from_date)) % size;
  const elapsed = dayNumber(date) - dayNumber(split.start_date);
  return elapsed < 0 || !size ? null : elapsed % size;
}

/** The split day Up next stands on: a followed split's next step, else today's dated step. */
export function currentSplitStep(split: TrainingSplit, today: string): number | null {
  if (!split.steps.length) return null;
  return followsWorkouts(split) ? (split.next_step ?? null) : splitStepOnDate(split, today);
}

/** The next workout day after `step`, passing over rest days; `step` itself if it is the only one. */
export function nextTrainingStep(split: TrainingSplit, step: number): number {
  const size = split.steps.length;
  for (let ahead = 1; ahead <= size; ahead += 1) {
    const next = (step + ahead) % size;
    if (split.steps[next].workout_type_id !== null) return next;
  }
  return step;
}

/** Splits follow logged workouts unless explicitly pinned to the calendar. */
export function followsWorkouts(split: TrainingSplit): boolean {
  return split.progression !== 'calendar';
}

/** A logged workout as a split counts it: its day, and its type or built-in category. */
export interface SplitWorkout {
  date: string;
  typeId: string;
  /** Whether it has a start time. */
  timed: boolean;
}

/**
 * Earlier days count as they always did, so a split that has moved on since stays where it is.
 * The same day is in backend/app/training_split.py.
 */
const UNTIMED_CAN_COUNT_LAST_FROM = '2027-01-04';

/**
 * A day's workouts, in this order, from a split on `index`: where it stands after them, how many
 * steps on that is, and those done.
 */
function replay(steps: readonly string[][], index: number, workouts: readonly SplitWorkout[]) {
  const size = steps.length;
  let moved = 0;
  const done = new Set<number>();
  // The other types of mixed days done, which further workouts that day complete.
  const unfinished: string[] = [];
  for (const { typeId } of workouts) {
    const other = unfinished.indexOf(typeId);
    if (other >= 0) {
      unfinished.splice(other, 1);
      continue;
    }
    const offset = steps.findIndex((_, ahead) => steps[(index + ahead) % size].includes(typeId));
    if (offset < 0) continue;
    const step = (index + offset) % size;
    unfinished.push(...steps[step].filter((item) => item !== typeId));
    done.add(step);
    moved += offset + 1;
    index = (step + 1) % size;
  }
  return { index, moved, done };
}

/**
 * A day's workouts in the order they count: those without a start time first.
 *
 * When they were done is unknown. Counted first, a run after Upper leads Upper, Cardio, Lower past
 * Upper, and Upper then round to Cardio again. So if the split comes round to a step that the day's
 * workouts do either way, they count last where that is the shorter way: Up next then names a later
 * step, never one before it.
 */
function doDay(steps: readonly string[][], index: number, workouts: readonly SplitWorkout[]) {
  const timed = workouts.filter((workout) => workout.timed);
  const untimed = workouts.filter((workout) => !workout.timed);
  const first = replay(steps, index, [...untimed, ...timed]);
  if (workouts[0].date < UNTIMED_CAN_COUNT_LAST_FROM) return first;
  const last = replay(steps, index, [...timed, ...untimed]);
  const comesRound = first.done.has(first.index) && last.done.has(first.index);
  return comesRound && last.moved < first.moved ? last : first;
}

/**
 * The step a split that follows workouts stands on at the end of `until`, when it stood on `step`
 * at the start of `from`. `logged` has each day's workouts by start time. A mixed day is done by
 * one of its types; its other types done the same day count toward it and move nothing.
 *
 * The server's `follow_progress` (backend/app/training_split.py) in the browser, for workouts
 * it does not have yet. Both are checked against splitFollowCases.json.
 */
export function followSplit(
  split: Pick<TrainingSplit, 'steps'>,
  { from, step, until }: { from: string; step: number; until: string },
  logged: readonly SplitWorkout[],
): number {
  const steps = split.steps.map(splitDayTypeIds);
  const size = steps.length;
  let index = step;
  let day = from;
  // A day off completes a planned rest; on a workout day the split waits.
  const daysOff = (count: number) => {
    for (let left = count; left > 0 && !steps[index].length; left -= 1) index = (index + 1) % size;
  };
  const byDay = new Map<string, SplitWorkout[]>();
  for (const workout of logged)
    if (from <= workout.date && workout.date <= until)
      byDay.set(workout.date, [...(byDay.get(workout.date) ?? []), workout]);
  for (const [date, workouts] of [...byDay].sort(([left], [right]) => left.localeCompare(right))) {
    daysOff(daysBetween(day, date));
    const did = doDay(steps, index, workouts);
    index = did.index;
    if (!did.done.size && date < until) daysOff(1);
    day = addDays(date, 1);
  }
  daysOff(daysBetween(day, until));
  return index;
}

/**
 * A day of the split ahead: its step (the routine day it follows) and main workout type: null
 * on a rest day, undefined before the split starts. `typeIds` lists every type a mixed day plans.
 */
export interface SplitPreviewDay {
  date: string;
  step?: number;
  typeId: string | null | undefined;
  typeIds: string[];
}

function previewDay(split: TrainingSplit, date: string, step: number): SplitPreviewDay {
  const item = split.steps[step];
  return { date, step, typeId: item.workout_type_id, typeIds: splitDayTypeIds(item) };
}

export function splitPreview(split: TrainingSplit, from: string, count = 7): SplitPreviewDay[] {
  if (followsWorkouts(split)) return followedSplitPreview(split, from, count);
  return Array.from({ length: count }, (_, offset) => {
    const date = addDays(from, offset);
    const index = splitStepOnDate(split, date);
    return index === null
      ? { date, typeId: undefined, typeIds: [] }
      : previewDay(split, date, index);
  });
}

/**
 * Days ahead of a workout-following split if each one is done as planned. A saved rest skips
 * the first planned rest it reaches; earlier days have no plan because they follow history.
 */
function followedSplitPreview(
  split: TrainingSplit,
  from: string,
  count: number,
): SplitPreviewDay[] {
  const size = split.steps.length;
  const first = split.next_date ?? split.start_date;
  let index = split.next_step ?? 0;
  let saved = split.rest_saved === true;
  let started = false;
  return Array.from({ length: count }, (_, offset) => {
    const date = addDays(from, offset);
    if (!size || date < first) return { date, typeId: undefined, typeIds: [] };
    if (started) index = (index + 1) % size;
    started = true;
    if (saved && split.steps[index].workout_type_id === null) {
      saved = false;
      index = (index + 1) % size;
    }
    return previewDay(split, date, index);
  });
}

/**
 * The workout types a split puts on calendar days, several on a mixed day: the past days it marks
 * missed, then today and the `daysAhead` after it as if each is done as planned. Rest days are
 * left out.
 */
export function splitCalendarDays(
  split: TrainingSplit | null | undefined,
  today: string,
  daysAhead: number,
): Map<string, string[]> {
  const days = new Map<string, string[]>();
  if (!split?.enabled) return days;
  for (const day of split.missed_days ?? []) {
    if (day.workout_date < today)
      days.set(
        day.workout_date,
        day.workout_type_ids?.length ? day.workout_type_ids : [day.workout_type_id],
      );
  }
  for (const { date, typeIds } of splitPreview(split, today, daysAhead + 1)) {
    if (typeIds.length) days.set(date, typeIds);
  }
  return days;
}
