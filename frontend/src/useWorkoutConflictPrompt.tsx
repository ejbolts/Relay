import { useCallback, useState, type ReactNode } from 'react';
import { api, isWorkoutConflict } from './api';
import { workoutLoss, type WorkoutLoss } from './borderImpact';
import {
  awardsAtStake,
  editCanCostAwards,
  WorkoutEditKeptOpen,
  type HeldWorkouts,
} from './editAwardLoss';
import { BorderLossDialog } from './lazyScreens';
import type { TrackedWorkout, WorkoutInput } from './types';
import { WorkoutConflictDialog } from './WorkoutConflictDialog';
import { WORKOUT_CONFLICT_UNSAVED, type WorkoutConflictChoice } from './workoutConflict';

export { WORKOUT_CONFLICT_UNSAVED };

/** The user chose the other device's version; their own edits are dropped. */
export class WorkoutEditDiscarded extends Error {}

type Question =
  | { kind: 'conflict'; name: string; resolve: (choice: WorkoutConflictChoice) => void }
  | { kind: 'awards'; loss: WorkoutLoss; resolve: (saveAnyway: boolean) => void };

/**
 * Saves an edit and asks when the server refuses it: which version to keep when the workout
 * changed elsewhere, and whether to go on when the edit would cost a border or badge. Render
 * `dialog` while a choice is pending.
 */
export function useWorkoutConflictPrompt(): {
  /**
   * Resolves with the saved workout. Rejects with `WorkoutEditDiscarded` when the latest version
   * is loaded instead, with `WorkoutEditKeptOpen` when the edit is not to cost an award, and with
   * an ordinary error when the choice between versions is cancelled. `held` are the workouts on
   * this device, which tell whether the edit can cost an award at all.
   */
  saveEdit: (
    workout: TrackedWorkout,
    payload: WorkoutInput,
    held: HeldWorkouts,
  ) => Promise<TrackedWorkout>;
  dialog: ReactNode;
} {
  const [question, setQuestion] = useState<Question | null>(null);

  const saveEdit = useCallback(
    async (workout: TrackedWorkout, payload: WorkoutInput, held: HeldWorkouts) => {
      let attempt = payload;
      let mayCostAwards = editCanCostAwards(workout, payload, held);
      for (;;) {
        try {
          return await (mayCostAwards
            ? api.updateWorkoutUnlessAwardsLost(workout.id, attempt)
            : api.updateWorkout(workout.id, attempt));
        } catch (reason) {
          const atStake = awardsAtStake(reason);
          if (atStake) {
            const saveAnyway = await new Promise<boolean>((resolve) =>
              setQuestion({ kind: 'awards', loss: workoutLoss(atStake), resolve }),
            );
            if (!saveAnyway) throw new WorkoutEditKeptOpen();
            mayCostAwards = false;
            continue;
          }
          if (!isWorkoutConflict(reason)) throw reason;
        }
        const choice = await new Promise<WorkoutConflictChoice>((resolve) =>
          setQuestion({ kind: 'conflict', name: workout.name, resolve }),
        );
        if (choice === 'load-latest') throw new WorkoutEditDiscarded();
        if (choice === 'cancel') throw new Error(WORKOUT_CONFLICT_UNSAVED);
        // Keep mine: save over the version that is on the server now. A change that lands between
        // this read and the save is still caught, and asks again.
        const latest = await api.getWorkout(workout.id);
        attempt = { ...payload, base_revision: latest.revision };
        mayCostAwards = editCanCostAwards(latest, payload, held);
      }
    },
    [],
  );

  const answer = <Choice,>(resolve: (choice: Choice) => void, choice: Choice) => {
    setQuestion(null);
    resolve(choice);
  };
  let dialog: ReactNode = null;
  if (question?.kind === 'conflict') {
    dialog = (
      <WorkoutConflictDialog
        name={question.name}
        onChoose={(choice) => answer(question.resolve, choice)}
      />
    );
  } else if (question) {
    dialog = (
      <BorderLossDialog
        action="save"
        borders={question.loss.borders}
        badges={question.loss.badges}
        onCancel={() => answer(question.resolve, false)}
        onConfirm={() => answer(question.resolve, true)}
      />
    );
  }

  return { saveEdit, dialog };
}
