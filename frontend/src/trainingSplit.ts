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
}

/**
 * Earlier days count as they always did, so a split that has moved on since stays where it is.
 * The same day is in backend/app/training_split.py.
 */
const ANY_ORDER_FROM = '2027-01-04';

/**
 * Other orders are tried for up to this many workouts of one day, which is 24 orders. A day with
 * more counts in the order given.
 */
const MOST_WORKOUTS_IN_ANY_ORDER = 4;

interface SplitDay {
  /** Where the split stands after the day's workouts, and how many steps on that is. */
  index: number;
  moved: number;
  /** The steps they did. */
  done: Set<number>;
}

/** A day's workouts, in this order, from a split on `index`. */
function replay(
  steps: readonly string[][],
  index: number,
  workouts: readonly SplitWorkout[],
): SplitDay {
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

/** Whether the split's next day has the types of one done that same day. */
function namesDoneDay(steps: readonly string[][], day: SplitDay): boolean {
  const next = steps[day.index].join();
  return [...day.done].some((step) => steps[step].join() === next);
}

function everyOrder<T>(items: readonly T[]): T[][] {
  if (items.length < 2) return [[...items]];
  return items.flatMap((item, at) =>
    everyOrder(items.filter((_, other) => other !== at)).map((rest) => [item, ...rest]),
  );
}

/**
 * A day's workouts, which count by start time and those without one first.
 *
 * That order can lead a split past the day's own work: a run without a start time takes Upper,
 * Cardio, Lower past Upper, and Upper then leads round to Cardio again. So when the next day would
 * be one just done, the shortest way through the split that the same workouts allow in another
 * order counts, first of all one that doesn't name a day just done.
 */
function doDay(steps: readonly string[][], index: number, workouts: readonly SplitWorkout[]) {
  const given = replay(steps, index, workouts);
  if (
    workouts[0].date < ANY_ORDER_FROM ||
    workouts.length > MOST_WORKOUTS_IN_ANY_ORDER ||
    !namesDoneDay(steps, given)
  )
    return given;
  let best = given;
  for (const order of everyOrder(workouts)) {
    const day = replay(steps, index, order);
    if (day.moved >= given.moved) continue;
    const better = Number(namesDoneDay(steps, best)) - Number(namesDoneDay(steps, day));
    if (better > 0 || (better === 0 && day.moved < best.moved)) best = day;
  }
  return best;
}

/**
 * The step a split that follows workouts stands on at the end of `until`, when it stood on `step`
 * at the start of `from`. `logged` is in the order the server counts it. A mixed day is done by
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
