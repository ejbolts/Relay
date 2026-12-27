import { useEffect, useMemo, useState } from 'react';
import {
  LIVE_WORKOUT_ID,
  liveMuscleSetsWithFinished,
  type FinishedMuscleSource,
  type MuscleSetsWeek,
} from './liveMuscleSets';
import {
  ACTIVE_WORKOUT_CHANGE_EVENT,
  ACTIVE_WORKOUT_DRAFT_KEY,
  readActiveWorkoutDraft,
  type ActiveWorkoutDraft,
} from './workoutDraft';
import { isCompletedWorkingSet } from './workoutSets';
import { localDate } from './utils';
import type { DashboardData, Exercise, TrackedWorkout } from './types';

export type { FinishedMuscleSource };

const NONE: FinishedMuscleSource[] = [];

/**
 * What the app shows of the live workout outside the logger: the counted sets, its name, day and
 * type. A typed weight, a rest or a note changes none of it, so the app is not drawn again.
 */
const shownOf = (draft: ActiveWorkoutDraft | null) =>
  draft &&
  JSON.stringify([
    Boolean(draft.pendingSave),
    draft.name,
    draft.workoutDate,
    draft.category,
    draft.workoutTypeId,
    draft.resumingWorkoutId,
    draft.clientSessionId,
    draft.movements.map((movement) => [
      movement.key,
      movement.exerciseId,
      movement.sets.filter(isCompletedWorkingSet).length,
    ]),
  ]);

export function useLiveMuscleSets(
  dashboard: DashboardData | null,
  exercises: Exercise[],
  workouts: TrackedWorkout[],
  /** Finished workouts waiting to sync, and saved ones the dashboard does not include yet. */
  finished: FinishedMuscleSource[] = NONE,
) {
  const [activeDraft, setActiveDraft] = useState(readActiveWorkoutDraft);
  useEffect(() => {
    const update = () => {
      const next = readActiveWorkoutDraft();
      setActiveDraft((current) => (shownOf(current) === shownOf(next) ? current : next));
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === ACTIVE_WORKOUT_DRAFT_KEY || event.key === null) update();
    };
    update();
    window.addEventListener(ACTIVE_WORKOUT_CHANGE_EVENT, update);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ACTIVE_WORKOUT_CHANGE_EVENT, update);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  // A finished workout an older release left in the draft is counted with the queue instead.
  const draft = activeDraft?.pendingSave ? null : activeDraft;
  const today = localDate();
  return useMemo(() => {
    const withWorkouts = (week: MuscleSetsWeek) =>
      liveMuscleSetsWithFinished(week, draft, exercises, workouts, today, finished);
    return {
      weeklySets: dashboard?.weekly_sets ? withWorkouts(dashboard.weekly_sets) : undefined,
      history: dashboard?.weekly_sets_history?.map(withWorkouts),
      workoutId: draft ? (draft.resumingWorkoutId ?? LIVE_WORKOUT_ID) : null,
    };
  }, [dashboard, draft, exercises, finished, workouts, today]);
}
