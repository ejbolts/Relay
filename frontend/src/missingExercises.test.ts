import { describe, expect, it, vi } from 'vitest';
import {
  findMissingExercises,
  missingMovements,
  movementKind,
  storedExercise,
  withReplacedExercises,
} from './missingExercises';
import type { Exercise, ExerciseCreateInput } from './types';
import type { ActiveWorkoutDraft, StoredDraftMovement } from './workoutDraft';
import { createWorkoutSet } from './workoutSets';

const exercise = (id: string, name: string, change: Partial<Exercise> = {}): Exercise => ({
  id,
  name,
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest',
  equipment: 'Cable',
  is_custom: true,
  is_favorite: false,
  muscle_contributions: [],
  default_muscle_set_credits: [
    { muscle_name: 'Triceps', sets: 0.5 },
    { muscle_name: 'Chest', sets: 1 },
  ],
  ...change,
});
const fly = exercise('fly-old', 'Low Cable Fly');
const bench = exercise('bench', 'Bench Press', { is_custom: false });

const movement = (
  item: Exercise,
  change: Partial<StoredDraftMovement> = {},
): StoredDraftMovement => ({
  key: `movement-${item.id}`,
  exerciseId: item.id,
  exercise: storedExercise(item),
  notes: `${item.name} note`,
  machinePhotoIds: [],
  machineSettings: [{ name: 'Seat', value: '4' }],
  supersetKey: 'pair',
  isComplete: true,
  repRange: { min: 8, max: 12 },
  sets: [
    {
      ...createWorkoutSet(item.kind),
      key: `set-${item.id}`,
      reps: 9,
      weight_kg: 12.5,
      rest_seconds: 75,
      notes: 'Slow',
      completed: true,
    },
  ],
  ...change,
});

/** The account's exercises on a server that, like Relay's, refuses a name already taken. */
function server(...known: Exercise[]) {
  const exercises = [...known];
  return {
    exercises,
    list: vi.fn(async () => [...exercises]),
    create: vi.fn(async (input: ExerciseCreateInput) => {
      if (exercises.some((item) => item.name.toLowerCase() === input.name.toLowerCase()))
        throw new Error('An exercise with that name already exists.');
      const made = exercise(`made-${exercises.length}`, input.name, { kind: input.kind });
      exercises.push(made);
      return made;
    }),
  };
}

const draft = (movements: StoredDraftMovement[]): ActiveWorkoutDraft => ({
  version: 1,
  clientSessionId: '3f0f4b56-1a2b-4c3d-8e4f-5a6b7c8d9e0f',
  startedAt: 1_000,
  updatedAt: 2_000,
  name: 'Push',
  workoutDate: '2026-12-25',
  category: 'push',
  notes: 'Workout note',
  movements,
});

describe('finding a missing exercise again', () => {
  it('makes it again with the request for a new exercise, once', async () => {
    const account = server(bench);
    const { replacements, exercises, error } = await findMissingExercises(
      [movement(bench), movement(fly)],
      account,
    );
    expect(account.create.mock.calls).toEqual([
      [
        {
          name: 'Low Cable Fly',
          category: 'push',
          kind: 'strength',
          muscle_group: 'Chest',
          equipment: 'Cable',
          muscle_set_credits: [
            { muscle_name: 'Chest', sets: 1 },
            { muscle_name: 'Triceps', sets: 0.5 },
          ],
        },
      ],
    ]);
    expect([...replacements].map(([id, found]) => [id, found.id])).toEqual([['fly-old', 'made-1']]);
    expect(exercises.map((item) => item.id)).toEqual(['bench', 'made-1']);
    expect(error).toBeNull();
  });

  it('takes the exercise of the same name and kind instead of making another', async () => {
    const own = exercise('fly-new', ' low cable  FLY');
    const account = server(exercise('run', 'Low Cable Fly', { kind: 'cardio' }), own);
    const { replacements } = await findMissingExercises([movement(fly)], account);
    expect(replacements.get('fly-old')).toBe(own);
    expect(account.create).not.toHaveBeenCalled();
  });

  it('ends with one exercise when two tabs try at once', async () => {
    const account = server(bench);
    const [first, second] = await Promise.all([
      findMissingExercises([movement(fly)], account),
      findMissingExercises([movement(fly)], account),
    ]);
    expect(account.create).toHaveBeenCalledTimes(2);
    expect(account.exercises.map((item) => item.name)).toEqual(['Bench Press', 'Low Cable Fly']);
    expect(first.replacements.get('fly-old')?.id).toBe('made-1');
    expect(second.replacements.get('fly-old')?.id).toBe('made-1');
    expect(second.error).toBeNull();
  });

  it('uses the one it made when the answer was lost, and after a reload', async () => {
    const account = server(bench);
    const create = account.create.getMockImplementation()!;
    account.create.mockImplementationOnce(async (input) => {
      await create(input);
      throw new TypeError('Connection interrupted');
    });
    const lost = await findMissingExercises([movement(fly)], account);
    expect(lost.replacements.get('fly-old')?.id).toBe('made-1');
    const reloaded = await findMissingExercises([movement(fly)], account);
    expect(reloaded.replacements.get('fly-old')?.id).toBe('made-1');
    expect(account.exercises).toHaveLength(2);
  });

  it('leaves what it cannot bring back: no description, an old one, a refusal, a repeat', async () => {
    const account = server(bench);
    const refused = new Error('You have reached the limit.');
    account.create.mockRejectedValue(refused);
    const nameless = movement(exercise('nameless', 'x'), { exercise: undefined });
    // An older release swapped the exercise and left the description of the one before.
    const swapped = movement(bench, { key: 'swapped', exerciseId: 'elsewhere' });
    const repeat = movement(exercise('bench-old', 'Bench press'), { key: 'repeat' });
    const found = await findMissingExercises(
      [movement(bench), nameless, swapped, repeat, movement(fly)],
      account,
    );
    expect(found.replacements.size).toBe(0);
    expect(account.create).toHaveBeenCalledTimes(1);
    expect(found.error).toBe(refused);
  });

  it('does nothing without the server', async () => {
    const account = server();
    account.list.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(findMissingExercises([movement(fly)], account)).rejects.toThrow('Failed to fetch');
    expect(account.create).not.toHaveBeenCalled();
  });

  it('knows a merged exercise by its old id', () => {
    const target = { ...bench, merged_from_ids: ['fly-old'] };
    expect(missingMovements([movement(fly)], [target])).toEqual([]);
    expect(missingMovements([movement(fly)], [bench])).toHaveLength(1);
  });
});

describe('replacing an exercise in a workout', () => {
  const made = exercise('made', 'Low Cable Fly');

  it('changes only the exercise: sets, notes, order, superset, rests and settings stay', () => {
    const before = draft([movement(fly), movement(bench)]);
    const after = withReplacedExercises(before, new Map([['fly-old', made]]));
    expect(after).toEqual({
      ...before,
      movements: [
        { ...before.movements[0], exerciseId: 'made', exercise: storedExercise(made) },
        before.movements[1],
      ],
    });
  });

  it('drops the photos of the old machine, and its settings with them', () => {
    const stored = movement(fly, { machinePhotoIds: ['photo'] });
    stored.sets[0].machine_photo_id = 'photo';
    const [after] = withReplacedExercises(draft([stored]), new Map([['fly-old', made]])).movements;
    expect(after).toMatchObject({ machinePhotoIds: [], machineSettings: undefined });
    expect(after.sets).toEqual([{ ...stored.sets[0], machine_photo_id: null }]);
  });

  it('uses the machine picked with another exercise', () => {
    const [after] = withReplacedExercises(draft([movement(fly)]), new Map([['fly-old', bench]]), {
      bench: 'rack',
    }).movements;
    expect(after).toMatchObject({
      exerciseId: 'bench',
      machinePhotoIds: ['rack'],
      machineSettings: undefined,
      sets: movement(fly).sets,
    });
  });

  it('changes the waiting save of a finished workout the same way', () => {
    const before = draft([movement(fly)]);
    const { key: _key, ...set } = before.movements[0].sets[0];
    const payload = {
      client_session_id: before.clientSessionId,
      name: 'Push',
      workout_date: '2026-12-25',
      category: 'push' as const,
      notes: null,
      duration_minutes: 40,
      start_time: null,
      end_time: null,
      movements: [
        {
          exercise_id: 'fly-old',
          notes: 'Low Cable Fly note',
          machine_photo_ids: [],
          machine_settings: [{ name: 'Seat', value: '4' }],
          superset_key: 'pair',
          sets: [set],
        },
      ],
    };
    const finished = {
      ...before,
      pendingSave: { userId: 'me', finishedAt: 3_000, workoutId: null, payload },
    };
    const after = withReplacedExercises(finished, new Map([['fly-old', made]]));
    expect(after.pendingSave).toEqual({
      ...finished.pendingSave,
      payload: { ...payload, movements: [{ ...payload.movements[0], exercise_id: 'made' }] },
    });
    expect(after.movements[0].exerciseId).toBe('made');
  });
});

it('tells the kind of exercise from the description, else from the sets', () => {
  const run = exercise('run', 'Run', { kind: 'cardio' });
  expect(movementKind(movement(run))).toBe('cardio');
  const bare = movement(fly, { exercise: undefined });
  expect(movementKind(bare)).toBe('strength');
  const blank = { ...createWorkoutSet('cardio'), key: 'set', reps: null, weight_kg: null };
  expect(movementKind({ ...bare, sets: [{ ...blank, duration_seconds: 600 }] })).toBe('cardio');
  expect(movementKind({ ...bare, sets: [{ ...blank, duration_seconds: null }] })).toBeNull();
});
