import { describe, expect, it } from 'vitest';
import { compactSnapshotPath, fullSnapshot, type SnapshotAnswer } from './compactSnapshot';
import type { Exercise, TrackedMovement, TrackedWorkout, WorkoutSnapshot } from './types';

const bench = { id: 'bench', name: 'Bench press' } as Exercise;
const squat = { id: 'squat', name: 'Back squat' } as Exercise;

function movement(id: string, exercise: Exercise): TrackedMovement {
  return {
    id,
    order_index: 0,
    notes: null,
    exercise,
    sets: [],
    machine_photos: [],
    superset_group_id: null,
    superset_name: null,
  };
}

function workout(id: string, movements: TrackedMovement[]): TrackedWorkout {
  return { id, name: id, workout_date: '2026-12-01', movements } as TrackedWorkout;
}

const full: WorkoutSnapshot = {
  revision: 'r1',
  workouts: [
    workout('w1', [movement('m1', bench), movement('m2', squat)]),
    workout('w2', [movement('m3', bench)]),
  ],
};

/** The compact form, as the server sends it: each movement's exercise replaced by its ID. */
function compact(snapshot: WorkoutSnapshot): SnapshotAnswer {
  const exercises: Record<string, Exercise> = {};
  return {
    revision: snapshot.revision,
    workouts: snapshot.workouts.map((item) => ({
      ...item,
      movements: item.movements.map(({ exercise, ...rest }) => {
        exercises[exercise.id] = exercise;
        return { ...rest, exercise_id: exercise.id };
      }),
    })),
    exercises,
  };
}

describe('compact workout snapshots', () => {
  it('asks for the compact form', () => {
    expect(compactSnapshotPath('/api/workouts/snapshot?start=2026-08-01')).toBe(
      '/api/workouts/snapshot?start=2026-08-01&compact=1',
    );
    expect(compactSnapshotPath('/api/workouts/snapshot')).toBe('/api/workouts/snapshot?compact=1');
  });

  it('puts the full snapshot back together from the compact form', () => {
    const answer = compact(full);
    expect(answer.workouts[0].movements[0]).not.toHaveProperty('exercise');
    const rebuilt = fullSnapshot(answer);
    expect(rebuilt).toEqual(full);
    expect(rebuilt).not.toHaveProperty('exercises');
    expect(rebuilt.workouts[0].movements[0]).not.toHaveProperty('exercise_id');
  });

  it("returns an older server's full answer as it is", () => {
    expect(fullSnapshot(full)).toBe(full);
    const empty = { revision: 'r2', workouts: [] };
    expect(fullSnapshot(empty)).toBe(empty);
    expect(fullSnapshot({ revision: 'r3', workouts: [], exercises: {} })).toEqual({
      revision: 'r3',
      workouts: [],
    });
  });

  it('refuses a compact answer missing one of its exercises', () => {
    const answer = compact(full);
    delete answer.exercises!.squat;
    expect(() => fullSnapshot(answer)).toThrow(/without one of its exercises/);
  });
});
