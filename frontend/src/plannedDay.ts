import { prettyDate } from './appShared';
import {
  followsWorkouts,
  splitDayTypeIds,
  splitPreview,
  splitStepOnDate,
  type SplitPreviewDay,
} from './trainingSplit';
import { daysBetween, parseLocalDate, type SessionTemplate } from './trainingSummary';
import type {
  Routine,
  RoutineDay,
  RoutineMovement,
  SplitMissedDay,
  TrackedWorkout,
  TrainingSplit,
  WorkoutCategory,
  WorkoutType,
} from './types';
import { splitDayTemplate } from './upNextSession';
import type { WeightUnit } from './weightUnits';
import { clockTimedWorkout } from './workoutResume';

/** What the split plans on a day from today on. */
export type PlannedDay =
  /** `type` starts the workout; a mixed day's other types follow in `extraTypes`. */
  | { kind: 'training'; date: string; step: number; type: WorkoutType; extraTypes: WorkoutType[] }
  | { kind: 'rest'; date: string }
  /** The split names a workout type that was removed or archived. */
  | { kind: 'update'; date: string }
  /** No split, or a day a workout-following split has not reached yet. */
  | { kind: 'none'; date: string };

/** A past day whose planned workout was not done, for logging it on that day. */
export interface MissedDay {
  date: string;
  /** The split day it was. Null when the type fits several and the server doesn't say which. */
  step: number | null;
  type: WorkoutType;
  extraTypes: WorkoutType[];
}

/** How far ahead a rest day looks for the next training day. */
const NEXT_TRAINING_LOOKAHEAD = 28;

function planFor(day: SplitPreviewDay, types: WorkoutType[]): PlannedDay {
  if (day.typeId === null) return { kind: 'rest', date: day.date };
  if (day.typeId === undefined || day.step === undefined) return { kind: 'none', date: day.date };
  const planned = (day.typeIds.length ? day.typeIds : [day.typeId]).map((id) =>
    types.find((item) => item.id === id),
  );
  if (planned.some((type) => !type || type.archived)) return { kind: 'update', date: day.date };
  const [type, ...extraTypes] = planned as WorkoutType[];
  return { kind: 'training', date: day.date, step: day.step, type, extraTypes };
}

/**
 * The split's plan for `date`, counted from `today` as if each earlier day is done as planned,
 * the same way the calendar outlines planned days.
 */
export function plannedDayOn(
  split: TrainingSplit | null | undefined,
  date: string,
  today: string,
  types: WorkoutType[],
): PlannedDay {
  if (!split?.enabled || !split.steps.length || date < today) return { kind: 'none', date };
  const preview = splitPreview(split, today, daysBetween(today, date) + 1);
  return planFor(preview.at(-1) ?? { date, typeId: undefined, typeIds: [] }, types);
}

/**
 * The split day a missed day was. Servers before 1.5.0 leave it out: then it is the only day with
 * those types, or for a By date split the one its date falls on (counted from the latest skip,
 * the only one the phone knows, so not for days before it).
 */
function missedDayStep(split: TrainingSplit, day: SplitMissedDay, typeIds: string[]) {
  const planned = typeIds.join('|');
  const matches = split.steps.flatMap((step, index) =>
    splitDayTypeIds(step).join('|') === planned ? [index] : [],
  );
  const dated =
    followsWorkouts(split) || (split.shift && day.workout_date < split.shift.from_date)
      ? null
      : splitStepOnDate(split, day.workout_date);
  const step = day.step ?? dated;
  if (step !== null && matches.includes(step)) return step;
  return matches.length === 1 ? matches[0] : null;
}

/**
 * The workout a past day missed, from the days the server marks missed for both kinds of split.
 * `loggedTypeIds` are the types logged that day, which the marks may not include yet. Null when
 * nothing was missed or its workout type was removed.
 */
export function missedDayOn(
  split: TrainingSplit | null | undefined,
  date: string,
  today: string,
  types: WorkoutType[],
  loggedTypeIds: readonly string[] = [],
): MissedDay | null {
  if (!split?.enabled || date >= today) return null;
  const day = split.missed_days?.find((item) => item.workout_date === date);
  if (!day) return null;
  const typeIds = day.workout_type_ids?.length ? day.workout_type_ids : [day.workout_type_id];
  if (typeIds.some((id) => loggedTypeIds.includes(id))) return null;
  const [type, ...extraTypes] = typeIds.flatMap((id) =>
    types.filter((item) => item.id === id && !item.archived),
  );
  if (!type) return null;
  return { date, step: missedDayStep(split, day, typeIds), type, extraTypes };
}

/** The first training day from `from` on, for starting it early from a rest day. */
export function nextTrainingDay(
  split: TrainingSplit | null | undefined,
  from: string,
  types: WorkoutType[],
): Extract<PlannedDay, { kind: 'training' }> | null {
  if (!split?.enabled || !split.steps.length) return null;
  for (const day of splitPreview(split, from, NEXT_TRAINING_LOOKAHEAD)) {
    const plan = planFor(day, types);
    if (plan.kind === 'training') return plan;
  }
  return null;
}

/** The routine day behind a split step, when the routine still plans that type there. */
export function routineDayFor(
  routine: Routine | null | undefined,
  step: number,
  type: WorkoutType,
): RoutineDay | null {
  const day = routine?.days[step];
  if (!day || day.workout_type_id !== type.id) return null;
  return day.workout_type ? day : { ...day, workout_type: type };
}

/** Built-in types are their own category; custom ones log as Other, as the server does. */
export function categoryForType(type: WorkoutType): WorkoutCategory {
  return (type.is_custom ? 'other' : type.id) as WorkoutCategory;
}

/** A split day to start, pre-filled the way Up next starts one. */
export interface PlannedStart {
  template: SessionTemplate | null;
  category: WorkoutCategory;
  type: WorkoutType;
}

/**
 * What tapping a calendar day opens: a logged day its workouts; today with a split, and every
 * later day, the plan (started today); and a past empty day, or today without a split, the
 * question whether to log a workout on that date.
 */
export function calendarDayTarget(
  date: string,
  today: string,
  logged: boolean,
  splitEnabled: boolean,
): 'logged' | 'planned' | 'create' {
  if (logged) return 'logged';
  if (date > today || (date === today && splitEnabled)) return 'planned';
  return 'create';
}

/** A split day by its workout types: "Upper body + Cardio day". */
export function trainingDayTitle(day: Pick<MissedDay, 'type' | 'extraTypes'>): string {
  return `${[day.type, ...day.extraTypes].map((type) => type.name).join(' + ')} day`;
}

/**
 * What a missed day says above its exercises. A split that follows workouts has no fixed dates:
 * the same workout can be up next on several missed days. Just after midnight the clock still
 * times yesterday's workout.
 */
export function missedDayNote(split: TrainingSplit, date: string, now = Date.now()): string {
  const missed = followsWorkouts(split) ? 'Up next on this day' : 'Planned for this day';
  const saved = clockTimedWorkout(now, date)
    ? 'It is saved on this day.'
    : 'It is saved on this day, without a time unless you add one.';
  return `${missed} but not logged. ${saved}`;
}

/** The planned-day sheet's title. */
export function plannedDayTitle(plan: PlannedDay): string {
  switch (plan.kind) {
    case 'training':
      return trainingDayTitle(plan);
    case 'rest':
      return 'Rest day';
    case 'update':
      return 'Update your split';
    default:
      return 'Nothing planned';
  }
}

/** The line above the title: Today, or the day's long date. */
export function plannedDayKicker(date: string, today: string): string {
  return date === today
    ? 'Today'
    : parseLocalDate(date).toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      });
}

/** The training day the sheet starts: the day's own, or from today's rest day the next one. */
export function plannedStartPlan(
  plan: PlannedDay,
  split: TrainingSplit | null | undefined,
  today: string,
  types: WorkoutType[],
): Extract<PlannedDay, { kind: 'training' }> | null {
  if (plan.kind === 'training') return plan;
  return plan.date === today ? nextTrainingDay(split, today, types) : null;
}

/**
 * The planned day as a workout to start: its routine day when the split's routine still plans
 * that type there, else the type's saved exercises or its last session.
 */
export function plannedDayStart({
  startPlan,
  routine,
  workouts,
  savedExercises,
  today,
  weightUnit,
}: {
  startPlan: Pick<MissedDay, 'type' | 'step'>;
  routine: Routine | null | undefined;
  workouts: TrackedWorkout[];
  savedExercises: Record<string, RoutineMovement[]>;
  /** The day the workout is for: a missed day repeats nothing done after it. */
  today: string;
  weightUnit: WeightUnit;
}): PlannedStart {
  const { type, step } = startPlan;
  const category = categoryForType(type);
  return {
    category,
    type,
    template: splitDayTemplate({
      routineDay: step === null ? null : routineDayFor(routine, step, type),
      type,
      category,
      name: `${type.name} workout`,
      workouts,
      savedExercises,
      today,
      weightUnit,
    }),
  };
}

/**
 * The sheet's buttons. Workouts always start today, so a later day never gets a workout dated
 * ahead: a later training day offers Start now, and only today offers an empty workout.
 */
export function plannedDayButtons({
  plan,
  startPlan,
  today,
  activeWorkout,
}: {
  plan: PlannedDay;
  startPlan: Pick<MissedDay, 'type'> | null;
  today: string;
  activeWorkout: boolean;
}): {
  resume: boolean;
  start: { label: string; accessibilityLabel: string } | null;
  empty: { label: string; compact: boolean } | null;
} {
  if (activeWorkout) return { resume: true, start: null, empty: null };
  const isToday = plan.date === today;
  const start =
    startPlan && (isToday || plan.kind === 'training')
      ? {
          label: isToday ? `Start ${startPlan.type.name}` : 'Start now',
          accessibilityLabel: isToday
            ? `Start ${startPlan.type.name}`
            : `Start ${startPlan.type.name} now`,
        }
      : null;
  const empty = isToday
    ? { label: startPlan ? 'Empty' : 'Start empty workout', compact: !!startPlan }
    : null;
  return { resume: false, start, empty };
}

/**
 * A missed day's buttons: its workout, or an empty one for something else done that day. With a
 * workout in progress they stay, and the calendar asks before replacing it.
 */
export function missedDayButtons(missed: Pick<MissedDay, 'type'>): {
  resume: false;
  start: { label: string; accessibilityLabel: string };
  empty: { label: string; compact: boolean };
} {
  const label = `Log ${missed.type.name}`;
  return {
    resume: false,
    start: { label, accessibilityLabel: label },
    empty: { label: 'Empty', compact: true },
  };
}

/** Asks before starting a workout on an empty day; red when it would discard the live one. */
export function calendarCreatePrompt(workoutDate: string, activeWorkout: boolean) {
  return activeWorkout
    ? {
        title: 'Cancel your current workout?',
        message: `Creating a workout for ${prettyDate(workoutDate)} will discard your current unsaved workout.`,
        cancel: 'Keep current workout',
        confirm: 'Cancel & create new',
        destructive: true,
      }
    : {
        title: 'Create a new workout?',
        message: `Start a workout for ${prettyDate(workoutDate)}?`,
        cancel: 'Cancel',
        confirm: 'Create workout',
        destructive: false,
      };
}
