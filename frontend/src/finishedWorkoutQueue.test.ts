import { describe, expect, it } from 'vitest';
import {
  addFinishedWorkout,
  clearFinishedWorkouts,
  FINISHED_WORKOUTS_KEY,
  finishedWorkoutKey,
  HELD_FINISHED_WORKOUTS_KEY,
  holdFinishedWorkouts,
  keepFinishedWorkoutsFor,
  MAX_HELD_FINISHED_WORKOUTS,
  moveLegacyFinishedWorkout,
  noteNamedRecords,
  readFinishedWorkouts,
  removeFinishedWorkout,
  type FinishedWorkout,
} from './finishedWorkoutQueue';
import {
  ACTIVE_WORKOUT_DRAFT_KEY,
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
  type ActiveWorkoutDraft,
  type DraftStorage,
} from './workoutDraft';

class MemoryStorage implements DraftStorage {
  values = new Map<string, string>();
  full = false;

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    if (this.full) throw new DOMException('Quota exceeded', 'QuotaExceededError');
    this.values.set(key, value);
  }

  removeItem(key: string) {
    this.values.delete(key);
  }
}

const sessions = [
  '1b4e28ba-2fa1-41d2-883f-0016d3cca427',
  '6f1c1e3a-7f2b-4c8d-9a3e-2b5d7c9e1f40',
  '9d2a4b6c-8e0f-4a1b-b3c5-d7e9f1a3b5c7',
];

function finished(index: number, overrides: Partial<FinishedWorkout['pendingSave']> = {}) {
  const startedAt = Date.UTC(2026, 9, 10 + index, 8);
  const workoutDate = `2026-10-${10 + index}`;
  const draft: ActiveWorkoutDraft = {
    version: 1,
    clientSessionId: sessions[index],
    startedAt,
    updatedAt: startedAt,
    name: `Workout ${index}`,
    workoutDate,
    category: 'push',
    notes: '',
    movements: [],
  };
  return {
    ...draft,
    pendingSave: {
      userId: 'sample-account',
      finishedAt: startedAt + 45 * 60_000,
      workoutId: null,
      payload: {
        client_session_id: sessions[index],
        name: `Workout ${index}`,
        workout_date: workoutDate,
        category: 'push',
        notes: null,
        duration_minutes: 45,
        start_time: null,
        end_time: null,
        movements: [
          {
            exercise_id: 'bench',
            notes: null,
            machine_photo_ids: [],
            sets: [{ reps: 8, weight_kg: 60, completed: true } as never],
          },
        ],
      },
      ...overrides,
    },
  } satisfies FinishedWorkout;
}

const names = (storage: DraftStorage) => readFinishedWorkouts(storage).map((item) => item.name);

describe('finished workouts waiting to sync', () => {
  it('keeps several finished workouts in finish order, one per session', () => {
    const storage = new MemoryStorage();
    expect(addFinishedWorkout(finished(2), storage)).toBe(true);
    expect(addFinishedWorkout(finished(0), storage)).toBe(true);
    expect(addFinishedWorkout(finished(1), storage)).toBe(true);
    expect(addFinishedWorkout({ ...finished(1), name: 'Workout 1 again' }, storage)).toBe(true);

    expect(names(storage)).toEqual(['Workout 0', 'Workout 1 again', 'Workout 2']);
    removeFinishedWorkout(finishedWorkoutKey(finished(0)), storage);
    expect(names(storage)).toEqual(['Workout 1 again', 'Workout 2']);
    clearFinishedWorkouts(storage);
    expect(storage.getItem(FINISHED_WORKOUTS_KEY)).toBeNull();
  });

  it('identifies a resumed workout by its id and finish time', () => {
    const resumed = finished(0, { workoutId: 'saved-workout' });
    const draft = { ...resumed, resumingWorkoutId: 'saved-workout' };
    expect(finishedWorkoutKey(draft)).toBe(sessions[0]);
    expect(
      finishedWorkoutKey({
        pendingSave: {
          ...draft.pendingSave,
          payload: { ...draft.pendingSave.payload, client_session_id: undefined },
        },
      }),
    ).toBe(`saved-workout@${draft.pendingSave.finishedAt}`);
  });

  it('skips a damaged entry without hiding the others', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      FINISHED_WORKOUTS_KEY,
      JSON.stringify({ version: 1, items: [finished(0), { name: 'damaged' }, finished(1)] }),
    );
    expect(names(storage)).toEqual(['Workout 0', 'Workout 1']);
    storage.setItem(FINISHED_WORKOUTS_KEY, 'not json');
    expect(readFinishedWorkouts(storage)).toEqual([]);
  });

  it('stores an unknown duration so that an older release keeps the workout', () => {
    const storage = new MemoryStorage();
    const known = finished(0);
    const missed = finished(1);
    missed.pendingSave.payload.duration_minutes = null as never;
    addFinishedWorkout(missed, storage);
    const items = () => JSON.parse(storage.getItem(FINISHED_WORKOUTS_KEY)!).items;
    // Releases before 1.5.0 drop an entry without whole minutes, so it has one minute and a mark.
    expect(items()[0].pendingSave.payload.duration_minutes).toBe(1);
    expect(items()[0].pendingSave.durationUnknown).toBe(true);
    expect(readFinishedWorkouts(storage)).toEqual([missed]);
    // Such a release writes entries back as it read them; adding another keeps the mark.
    storage.setItem(FINISHED_WORKOUTS_KEY, JSON.stringify({ version: 1, items: items() }));
    addFinishedWorkout(known, storage);
    expect(
      readFinishedWorkouts(storage).map((item) => item.pendingSave.payload.duration_minutes),
    ).toEqual([45, null]);
    // Set aside for its account and back again, it is still unknown.
    keepFinishedWorkoutsFor('other', storage);
    keepFinishedWorkoutsFor('sample-account', storage);
    expect(readFinishedWorkouts(storage)[1]).toEqual(missed);
  });

  it('keeps which records the pop-up named, beside what is sent', () => {
    const storage = new MemoryStorage();
    const [first, second] = [finished(0), finished(1)];
    addFinishedWorkout(first, storage);
    addFinishedWorkout(second, storage);
    noteNamedRecords(finishedWorkoutKey(first), ['bench'], storage);
    const [noted, other] = readFinishedWorkouts(storage);
    expect(noted.pendingSave).toEqual({ ...first.pendingSave, namedRecords: ['bench'] });
    // Entries without it, such as those of an older release, are read as they were.
    expect(other).toEqual(second);
    // Older releases check an entry like this one: they look at the fields they know only.
    expect(noted.pendingSave.payload).toEqual(first.pendingSave.payload);
  });

  it('never brings back a sent workout, nor loses one on a full device, for the names', () => {
    const storage = new MemoryStorage();
    noteNamedRecords(finishedWorkoutKey(finished(0)), ['bench'], storage);
    expect(storage.values.size).toBe(0);
    addFinishedWorkout(finished(0), storage);
    storage.full = true;
    noteNamedRecords(finishedWorkoutKey(finished(0)), ['bench'], storage);
    expect(readFinishedWorkouts(storage)).toEqual([finished(0)]);
  });

  it('reports a full device instead of losing a finished workout', () => {
    const storage = new MemoryStorage();
    addFinishedWorkout(finished(0), storage);
    storage.full = true;
    expect(addFinishedWorkout(finished(1), storage)).toBe(false);
    expect(names(storage)).toEqual(['Workout 0']);
  });

  it('moves a finished workout an older release left in the draft, freeing the draft', () => {
    const storage = new MemoryStorage();
    addFinishedWorkout(finished(0), storage);
    writeActiveWorkoutDraft(finished(1), storage);
    // Still listed while it waits to move.
    expect(names(storage)).toEqual(['Workout 0', 'Workout 1']);

    moveLegacyFinishedWorkout(storage);
    expect(readActiveWorkoutDraft(storage)).toBeNull();
    expect(names(storage)).toEqual(['Workout 0', 'Workout 1']);
    expect(JSON.parse(storage.getItem(FINISHED_WORKOUTS_KEY)!).items).toHaveLength(2);
  });

  it('leaves an older finished workout in the draft when the queue cannot be written', () => {
    const storage = new MemoryStorage();
    writeActiveWorkoutDraft(finished(0), storage);
    storage.full = true;
    moveLegacyFinishedWorkout(storage);
    expect(readActiveWorkoutDraft(storage)?.pendingSave).toBeDefined();
    expect(names(storage)).toEqual(['Workout 0']);

    // Sending it removes it from wherever it is held.
    removeFinishedWorkout(finishedWorkoutKey(finished(0)), storage);
    expect(readActiveWorkoutDraft(storage)).toBeNull();
    expect(readFinishedWorkouts(storage)).toEqual([]);
  });

  it('never clears an unfinished workout in the draft', () => {
    const storage = new MemoryStorage();
    const unfinished: ActiveWorkoutDraft = { ...finished(1), pendingSave: undefined };
    writeActiveWorkoutDraft(unfinished, storage);
    moveLegacyFinishedWorkout(storage);
    removeFinishedWorkout(finishedWorkoutKey(finished(1)), storage);
    expect(readActiveWorkoutDraft(storage)?.name).toBe('Workout 1');
    expect(storage.getItem(ACTIVE_WORKOUT_DRAFT_KEY)).not.toBeNull();
  });

  it('leaves only the signed-in account’s finished workouts in the queue', () => {
    const storage = new MemoryStorage();
    addFinishedWorkout(finished(0), storage);
    addFinishedWorkout(finished(1, { userId: 'other-account' }), storage);
    writeActiveWorkoutDraft(finished(2, { userId: 'other-account' }), storage);

    keepFinishedWorkoutsFor('sample-account', storage);
    expect(names(storage)).toEqual(['Workout 0']);
    expect(readActiveWorkoutDraft(storage)).toBeNull();
  });
});

describe('another account’s finished workouts', () => {
  const held = (storage: MemoryStorage) =>
    (
      JSON.parse(storage.getItem(HELD_FINISHED_WORKOUTS_KEY) ?? '{"items":[]}') as {
        items: FinishedWorkout[];
      }
    ).items.map((item) => `${item.pendingSave.userId}: ${item.name}`);

  it('are set aside, not deleted, and come back when their account signs in again', () => {
    const storage = new MemoryStorage();
    addFinishedWorkout(finished(0), storage);
    addFinishedWorkout(finished(1, { userId: 'other-account' }), storage);
    // An older release kept its one finished workout inside the active draft.
    writeActiveWorkoutDraft(finished(2, { userId: 'other-account' }), storage);

    keepFinishedWorkoutsFor('sample-account', storage);
    expect(names(storage)).toEqual(['Workout 0']);
    expect(held(storage)).toEqual(['other-account: Workout 1', 'other-account: Workout 2']);

    keepFinishedWorkoutsFor('other-account', storage);
    expect(names(storage)).toEqual(['Workout 1', 'Workout 2']);
    expect(held(storage)).toEqual(['sample-account: Workout 0']);

    keepFinishedWorkoutsFor('sample-account', storage);
    expect(names(storage)).toEqual(['Workout 0']);
    expect(held(storage)).toEqual(['other-account: Workout 1', 'other-account: Workout 2']);
  });

  it('stay set aside while a third account uses the device', () => {
    const storage = new MemoryStorage();
    addFinishedWorkout(finished(0), storage);
    keepFinishedWorkoutsFor('other-account', storage);
    keepFinishedWorkoutsFor('third-account', storage);

    expect(names(storage)).toEqual([]);
    expect(held(storage)).toEqual(['sample-account: Workout 0']);
  });

  it('are all set aside before a device is cleared for another account', () => {
    const storage = new MemoryStorage();
    addFinishedWorkout(finished(0), storage);
    addFinishedWorkout(finished(1, { userId: 'other-account' }), storage);

    holdFinishedWorkouts(storage);
    clearFinishedWorkouts(storage);

    expect(names(storage)).toEqual([]);
    expect(held(storage)).toEqual(['sample-account: Workout 0', 'other-account: Workout 1']);
  });

  it('never come back twice', () => {
    const storage = new MemoryStorage();
    addFinishedWorkout(finished(0), storage);
    keepFinishedWorkoutsFor('other-account', storage);
    // The same workout is queued again while its set-aside copy is still stored.
    addFinishedWorkout(finished(0), storage);

    keepFinishedWorkoutsFor('sample-account', storage);
    expect(names(storage)).toEqual(['Workout 0']);
    expect(held(storage)).toEqual([]);
  });

  it('are dropped when no account is known to own them', () => {
    const storage = new MemoryStorage();
    addFinishedWorkout(finished(0, { userId: null }), storage);

    keepFinishedWorkoutsFor('sample-account', storage);
    expect(names(storage)).toEqual([]);
    expect(storage.getItem(HELD_FINISHED_WORKOUTS_KEY)).toBeNull();
  });

  it('are dropped rather than left in the queue when storage has no room to set them aside', () => {
    const storage = new MemoryStorage();
    addFinishedWorkout(finished(0, { userId: 'other-account' }), storage);
    storage.full = true;

    keepFinishedWorkoutsFor('sample-account', storage);
    expect(names(storage)).toEqual([]);
    expect(storage.getItem(HELD_FINISHED_WORKOUTS_KEY)).toBeNull();
  });

  it('keep the newest when more are set aside than the device keeps', () => {
    const storage = new MemoryStorage();
    const total = MAX_HELD_FINISHED_WORKOUTS + 2;
    const many = Array.from({ length: total }, (_, index) => {
      const session = `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
      const base = finished(0, { userId: 'other-account' });
      return {
        ...base,
        clientSessionId: session,
        name: `Old ${index}`,
        pendingSave: {
          ...base.pendingSave,
          finishedAt: base.pendingSave.finishedAt + index * 60_000,
          payload: { ...base.pendingSave.payload, client_session_id: session },
        },
      } satisfies FinishedWorkout;
    });
    for (const item of many) addFinishedWorkout(item, storage);

    keepFinishedWorkoutsFor('sample-account', storage);
    const kept = held(storage);
    expect(kept).toHaveLength(MAX_HELD_FINISHED_WORKOUTS);
    expect(kept[0]).toBe('other-account: Old 2');
    expect(kept.at(-1)).toBe(`other-account: Old ${total - 1}`);
  });
});
