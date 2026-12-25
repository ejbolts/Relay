import { describe, expect, it } from 'vitest';
import { recentExerciseHistory } from './exerciseHistory';
import { buildFinishSummary } from './finishSummary';
import { progressPointsForChart } from './progressChart';
import { favouriteLift, recentRotation } from './setupGuideSteps';
import { sessionTemplateFor } from './trainingSummary';
import type { Exercise, ProgressPoint, TrackedWorkout, WorkoutInput } from './types';
import { cachedWorkoutsSince } from './workoutCache';
import { upsertWorkoutByRecency } from './workoutHistory';
import { newestFirst, oldestFirst } from './workoutOrder';
import cases from './workoutOrderCases.json';
import { createWorkoutSet, latestExerciseSets } from './workoutSets';

function permutations<T>(items: T[]): T[][] {
  if (items.length < 2) return [items];
  return items.flatMap((item, index) =>
    permutations(items.filter((_, other) => other !== index)).map((rest) => [item, ...rest]),
  );
}

describe('the order of the sessions of one day', () => {
  // backend/tests/test_workout_order.py checks the server with the same cases.
  it.each(cases)('$name', ({ sessions }) => {
    const done = sessions.map(([id, workout_date, start_time, created_at]) => ({
      id: id!,
      workout_date: workout_date!,
      start_time,
      created_at: created_at!,
    }));
    for (const given of permutations(done)) {
      expect(oldestFirst(given)).toEqual(done);
      expect(newestFirst(given)).toEqual([...done].reverse());
    }
  });

  it('reads sessions saved before start times existed', () => {
    const session = (id: string, created_at: string) => ({
      id,
      created_at,
      workout_date: '2026-01-05',
    });
    const [early, late] = [
      session('b', '2026-01-05T08:00:00Z'),
      session('a', '2026-01-05T19:00:00Z'),
    ];
    expect(oldestFirst([late, early])).toEqual([early, late]);
  });
});

describe('a morning session typed in after the evening one', () => {
  const exercise = { id: 'curl', name: 'Curl', kind: 'strength', category: 'pull' } as Exercise;
  const session = (id: string, start: string, saved: string, weight_kg: number) =>
    ({
      id,
      name: id,
      workout_date: '2026-01-05',
      start_time: start,
      end_time: start,
      created_at: saved,
      updated_at: saved,
      category: 'pull',
      is_sample: false,
      notes: null,
      duration_minutes: 45,
      movements: [
        {
          id: `${id}-curl`,
          order_index: 0,
          notes: null,
          exercise,
          sets: [
            {
              ...createWorkoutSet('strength', undefined, false),
              id: `${id}-set`,
              order_index: 0,
              weight_kg,
              reps: 8,
              completed: true,
            },
          ],
          machine_photos: [],
        },
      ],
    }) as unknown as TrackedWorkout;
  const evening = session('evening', '18:00:00', '2026-01-05T19:00:00Z', 60);
  const morning = session('morning', '07:00:00', '2026-01-05T21:00:00Z', 50);
  const saved = [morning, evening];

  it('is not "last time"', () => {
    expect(latestExerciseSets(saved, 'curl', '2026-01-06')[0].weight_kg).toBe(60);
    expect(recentExerciseHistory(saved, 'curl').map((entry) => entry.workoutId)).toEqual([
      'evening',
      'morning',
    ]);
  });

  it('is not the session a finished one is compared with', () => {
    const payload = {
      ...evening,
      workout_date: '2026-01-07',
      movements: evening.movements.map((movement) => ({
        ...movement,
        exercise_id: 'curl',
        machine_photo_ids: [],
      })),
    } as unknown as WorkoutInput;
    const named = newestFirst(saved).map((workout) => ({ ...workout, name: 'evening' }));
    expect(buildFinishSummary(payload, [exercise], named, 0).previous?.volumeKg).toBe(480);
  });

  it('comes second in the session lists, also when it was saved a moment ago', () => {
    expect(upsertWorkoutByRecency([evening], morning)).toEqual([evening, morning]);
    expect(
      cachedWorkoutsSince({ revision: 'one', since: '2026-01-01', workouts: saved }, '2026-01-01'),
    ).toEqual([evening, morning]);
  });

  it('is not the one a next session or the guides start from', () => {
    expect(sessionTemplateFor(saved, 'pull', '2026-01-06')?.sourceWorkout.id).toBe('evening');
    expect(recentRotation(saved)).toEqual(['morning', 'evening']);
    expect(favouriteLift(saved)?.latestTopKg).toBe(60);
  });

  it("leaves the server's order of a day alone in the chart", () => {
    const point = (workout_id: string, best_weight_kg: number) =>
      ({ workout_id, workout_date: '2026-01-05', best_weight_kg }) as ProgressPoint;
    const points = [point('morning', 50), point('evening', 60)];
    expect(progressPointsForChart(points, 'best_weight_kg', 'all')).toEqual(points);
  });
});
