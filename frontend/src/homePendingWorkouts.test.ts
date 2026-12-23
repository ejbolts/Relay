import { describe, expect, it } from 'vitest';
import type { FinishedWorkout } from './finishedWorkoutQueue';
import {
  dashboardWithPreviews,
  waitingWorkoutPreviews,
  workoutsWithPreviews,
} from './homePendingWorkouts';
import type { DashboardData, Exercise, TrackedWorkout } from './types';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';

const bench = {
  id: 'bench',
  name: 'Bench press',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest',
  equipment: 'Barbell',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
} as Exercise;

function finished(session: string, date: string, workoutId: string | null = null) {
  return {
    pendingSave: {
      userId: 'sample',
      finishedAt: Date.parse(`${date}T10:00:00Z`),
      workoutId,
      payload: {
        client_session_id: session,
        name: `Push ${session}`,
        workout_date: date,
        category: 'push',
        workout_type_id: null,
        notes: null,
        duration_minutes: 45,
        start_time: null,
        end_time: null,
        movements: [
          {
            exercise_id: 'bench',
            notes: null,
            machine_photo_ids: [],
            sets: [
              {
                reps: 5,
                weight_kg: 100,
                rpe: null,
                rest_seconds: null,
                duration_seconds: null,
                distance_km: null,
                notes: null,
                completed: true,
              },
            ],
          },
        ],
      },
    },
  } as unknown as FinishedWorkout;
}

const dashboard = {
  workouts_this_week: 1,
  sets_this_week: 3,
  volume_this_week_kg: 1500,
  current_streak: 1,
  week_streak: { weeks: 8, best: 8, weeks_off: 0, this_week: false },
  heatmap: [],
  weekly_days: [],
  weekly_sets: { week_start: '2026-10-19', week_end: '2026-10-25' },
  recent_workouts: [],
  history: {
    total_workouts: 368,
    strength_workouts: 300,
    first_workout_date: '2026-01-05',
    last_workout_date: '2026-10-19',
    has_sample_workouts: false,
  },
} as unknown as DashboardData;

const today = '2026-10-21';

describe("Home's figures while finished workouts wait to be sent", () => {
  it('counts every waiting workout as saved, but not one the server refused', () => {
    const items = [finished('a', '2026-10-20'), finished('b', '2026-10-21'), finished('c', today)];
    const previews = waitingWorkoutPreviews(
      items,
      { c: 'Refused' },
      [bench],
      DEFAULT_WORKOUT_TYPES,
    );
    expect(previews.map((preview) => preview.workout.client_session_id)).toEqual(['a', 'b']);
    const shown = dashboardWithPreviews(dashboard, previews, DEFAULT_WORKOUT_TYPES, today);
    expect(shown.workouts_this_week).toBe(3);
    expect(shown.history?.total_workouts).toBe(370);
    expect(shown.history?.strength_workouts).toBe(302);
    expect(shown.current_streak).toBe(2);
    // Two workouts in one week make it one trained week.
    expect(shown.week_streak).toEqual({ weeks: 9, best: 9, weeks_off: 0, this_week: true });
    expect(shown.recent_workouts.map((workout) => workout.client_session_id)).toEqual(['b', 'a']);
  });

  it('leaves out a workout whose exercises are not loaded, and counts none twice', () => {
    expect(waitingWorkoutPreviews([finished('a', today)], {}, [], DEFAULT_WORKOUT_TYPES)).toEqual(
      [],
    );
    const previews = waitingWorkoutPreviews(
      [finished('a', today)],
      {},
      [bench],
      DEFAULT_WORKOUT_TYPES,
    );
    // Its save reached the server, but the answer was lost: the server's figures already have it.
    const saved = { ...previews[0].workout, id: 'saved-a' } as TrackedWorkout;
    const answered = { ...dashboard, recent_workouts: [saved] } as DashboardData;
    expect(dashboardWithPreviews(answered, previews, DEFAULT_WORKOUT_TYPES, today)).toBe(answered);
    expect(workoutsWithPreviews([saved], previews)).toEqual([saved]);
  });

  it('puts waiting workouts into history newest first, and a resumed one in its own place', () => {
    const older = {
      id: 'older',
      client_session_id: null,
      workout_date: '2026-10-18',
      movements: [],
    };
    const previews = waitingWorkoutPreviews(
      [finished('a', '2026-10-20'), finished('b', today, 'older')],
      {},
      [bench],
      DEFAULT_WORKOUT_TYPES,
    );
    expect(previews.map((preview) => preview.isNew)).toEqual([true, false]);
    const shown = workoutsWithPreviews([older as unknown as TrackedWorkout], previews);
    expect(shown.map((workout) => [workout.id, workout.workout_date])).toEqual([
      ['older', today],
      ['pending:a', '2026-10-20'],
    ]);
  });
});
