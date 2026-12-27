import { categoryForType } from './plannedDay';
import {
  followsWorkouts,
  nextTrainingStep,
  splitDayTypeIds,
  splitStepOnDate,
} from './trainingSplit';
import { addDays } from './trainingSummary';
import type { RoutineDay, TrainingSplit, WorkoutRecommendation, WorkoutType } from './types';

// Up next worked out on the device, as the server's `split_recommendation`
// (backend/app/training_split.py) names it. Both are checked against splitPlaceCases.json. Plain
// TypeScript with no browser APIs, so the native app uses the same rule.

/** What a split's days start with, besides the day itself. */
export interface SplitDays {
  split: TrainingSplit;
  types: WorkoutType[];
  /** A step's own day in the split's routine, when it is known. */
  routineDay: (step: number) => RoutineDay | null | undefined;
}

/** `days`, as the server sends them with Home, by step. */
export function routineDayOn(
  split: TrainingSplit,
  days: readonly RoutineDay[] | null | undefined,
  step: number,
): RoutineDay | null {
  const day = days?.[step];
  return day && day.workout_type_id === split.steps[step]?.workout_type_id ? day : null;
}

/** Up next on a step of the split, on `date`. `recommendation` is the one it takes the place of. */
export function upNextOnStep(
  recommendation: WorkoutRecommendation,
  { split, types, routineDay }: SplitDays,
  step: number,
  date: string,
): WorkoutRecommendation {
  const planned = splitDayTypeIds(split.steps[step]);
  const known = planned.flatMap((id) => types.filter((type) => type.id === id && !type.archived));
  const day: WorkoutRecommendation = {
    ...recommendation,
    category: 'other',
    rotation_next: 'other',
    workout_type: null,
    extra_workout_types: [],
    is_rest_day: false,
    needs_split_update: false,
    scheduled_date: date,
    split_name: split.name,
    routine_day: null,
    next_training_day: null,
  };
  if (known.length < planned.length)
    return {
      ...day,
      session_name: 'Update your split',
      reason: 'A workout type in your split was removed. Restore it or change this day.',
      needs_split_update: true,
    };
  if (!planned.length) {
    const size = split.steps.length;
    const next = nextTrainingStep(split, step);
    const after = addDays(date, (next - step + size) % size);
    const following =
      next === step
        ? null
        : upNextOnStep(recommendation, { split, types, routineDay }, next, after);
    return {
      ...day,
      session_name: 'Rest day',
      reason: `Rest day in ${split.name}.`,
      is_rest_day: true,
      next_training_day: following?.needs_split_update ? null : following,
    };
  }
  const [type, ...extraTypes] = known;
  const category = categoryForType(type);
  return {
    ...day,
    category,
    rotation_next: category,
    session_name: `${type.name} workout`,
    reason: `Day ${step + 1} of your ${split.steps.length}-day ${split.name} cycle.`,
    workout_type: type,
    extra_workout_types: extraTypes,
    routine_day: routineDay(step) ?? null,
  };
}

/**
 * Up next for today. The server names the day when it is asked, so after a night without a
 * connection this device still has yesterday's. A By date split follows the calendar alone, so
 * the device can move on by itself, as its calendar already does. Any other keeps the server's
 * answer, which also depends on workouts from other devices.
 */
export function upNextToday(
  recommendation: WorkoutRecommendation | null | undefined,
  split: TrainingSplit | null | undefined,
  types: WorkoutType[],
  today: string,
  routineDays?: readonly RoutineDay[] | null,
): WorkoutRecommendation | null | undefined {
  const day = recommendation?.scheduled_date;
  if (!recommendation?.split_name || !day || day >= today || !types.length) return recommendation;
  if (!split?.enabled || followsWorkouts(split)) return recommendation;
  const step = splitStepOnDate(split, today);
  if (step === null) return recommendation;

  // A copy from before 1.5.0 has only the days the server named; another starts from its type.
  const named = [recommendation, recommendation.next_training_day];
  const routineDay = (wanted: number) =>
    routineDayOn(split, routineDays, wanted) ??
    named.find(
      (item) => item?.scheduled_date && splitStepOnDate(split, item.scheduled_date) === wanted,
    )?.routine_day;
  return upNextOnStep(recommendation, { split, types, routineDay }, step, today);
}
