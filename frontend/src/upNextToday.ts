import { categoryForType, nextTrainingDay, plannedDayOn, type PlannedDay } from './plannedDay';
import { followsWorkouts, splitStepOnDate } from './trainingSplit';
import { addDays } from './trainingSummary';
import type { TrainingSplit, WorkoutRecommendation, WorkoutType } from './types';

type TrainingPlan = Extract<PlannedDay, { kind: 'training' }>;

/**
 * Up next for today. The server names the day when it is asked, so after a night without a
 * connection this device still has yesterday's. A By date split follows the calendar alone, so
 * the device can move on by itself, as its calendar already does. Any other keeps the server's
 * answer, which also depends on workouts from other devices.
 *
 * Plain TypeScript with no browser APIs, so the native app can use the same rule.
 */
export function upNextToday(
  recommendation: WorkoutRecommendation | null | undefined,
  split: TrainingSplit | null | undefined,
  types: WorkoutType[],
  today: string,
): WorkoutRecommendation | null | undefined {
  const day = recommendation?.scheduled_date;
  if (!recommendation?.split_name || !day || day >= today || !types.length) return recommendation;
  if (!split?.enabled || followsWorkouts(split)) return recommendation;

  // Only the days the server sent have their routine's exercises; another starts from its type.
  const kept = [recommendation, recommendation.next_training_day];
  const routineDay = (step: number) =>
    kept.find(
      (item) => item?.scheduled_date && splitStepOnDate(split, item.scheduled_date) === step,
    )?.routine_day ?? null;
  const training = (plan: TrainingPlan): WorkoutRecommendation => ({
    ...recommendation,
    category: categoryForType(plan.type),
    session_name: `${plan.type.name} workout`,
    reason: `Day ${plan.step + 1} of your ${split.steps.length}-day ${split.name} cycle.`,
    workout_type: plan.type,
    extra_workout_types: plan.extraTypes,
    is_rest_day: false,
    needs_split_update: false,
    scheduled_date: plan.date,
    routine_day: routineDay(plan.step),
    next_training_day: null,
  });
  const plan = plannedDayOn(split, today, today, types);
  if (plan.kind === 'training') return training(plan);
  const other = {
    ...recommendation,
    workout_type: null,
    extra_workout_types: [],
    scheduled_date: today,
    routine_day: null,
    next_training_day: null,
  };
  if (plan.kind === 'update')
    return {
      ...other,
      session_name: 'Update your split',
      reason: 'A workout type in your split was removed. Restore it or change this day.',
      is_rest_day: false,
      needs_split_update: true,
    };
  if (plan.kind === 'none') return recommendation;
  const next = nextTrainingDay(split, addDays(today, 1), types);
  return {
    ...other,
    session_name: 'Rest day',
    reason: `Rest day in ${split.name}.`,
    is_rest_day: true,
    needs_split_update: false,
    next_training_day: next && training(next),
  };
}
