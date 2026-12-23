import { describe, expect, it } from 'vitest';
import { previousSetRests, restIsSuggestion, restRowShown, restToAdd } from './workoutRestHistory';
import { createWorkoutSet } from './workoutSets';
import type { ExerciseHistoryEntry } from './exerciseHistory';
import type { WorkoutDraftSet } from './workoutMovements';

const working = { ...createWorkoutSet('strength'), set_type: 'normal' as const, warmup: false };
const warmup = createWorkoutSet('strength');
const entry: ExerciseHistoryEntry = {
  workoutId: 'previous',
  workoutDate: '2026-11-01',
  workoutName: 'Sample workout',
  movementNotes: null,
  sets: [warmup, warmup, working, working].map((set, index) => ({
    ...set,
    id: `previous-${index}`,
    order_index: index,
    bodyweight_kg: null,
    percentile: null,
    incline_percent: null,
    speed_kph: null,
    failed: false,
    target_reps: null,
    warmup: Boolean(set.warmup),
    set_type: set.warmup ? ('warmup' as const) : ('normal' as const),
    completed: true,
    rest_seconds: [60, 90, 150, 210][index],
  })),
};

describe('previous rest matching', () => {
  it('counts the set position separately for each machine', () => {
    const sets = [
      { ...working, machine_photo_id: 'a' },
      { ...working, machine_photo_id: 'b' },
      { ...working, machine_photo_id: 'a' },
    ];
    expect(previousSetRests(sets, 1, [entry])[0].seconds).toBe(150);
    expect(previousSetRests(sets, 2, [entry])[0].seconds).toBe(210);
  });
  it('matches working sets by their position within the set kind', () => {
    expect(previousSetRests([warmup, working, working], 1, [entry])).toEqual([
      { workoutId: 'previous', date: '2026-11-01', seconds: 150 },
    ]);
    expect(previousSetRests([working, working], 1, [entry])[0].seconds).toBe(210);
    expect(previousSetRests([warmup], 0, [entry])[0].seconds).toBe(60);
  });

  it('does not invent history for extra sets or other kinds', () => {
    expect(previousSetRests([working, working, working], 2, [entry])).toEqual([]);
    expect(previousSetRests([{ ...working, set_type: 'drop' }], 0, [entry])).toEqual([]);
    expect(previousSetRests([working], 0, [])).toEqual([]);
  });

  it('retains explicit no-rest history', () => {
    const noRest = { ...entry, sets: [{ ...entry.sets[2], rest_seconds: null }] };
    expect(previousSetRests([working], 0, [noRest])[0].seconds).toBeNull();
  });
});

describe('rest to add between sets', () => {
  const noRest = { ...working, rest_seconds: null };
  it("reveals the set's own hidden rest first", () => {
    expect(restToAdd([{ ...working, rest_seconds: 75 }, noRest], 0, [entry])).toBe(75);
  });
  it('uses what the same set rested last time', () => {
    expect(restToAdd([noRest, noRest], 1, [entry])).toBe(210);
  });
  it('falls back to the nearest rest in the exercise, then the default rest if one is set', () => {
    const sets = [{ ...noRest, rest_seconds: 45 }, noRest, { ...noRest, rest_seconds: 120 }];
    expect(restToAdd(sets, 1, [], 150)).toBe(45);
    expect(restToAdd([noRest, noRest], 0, [], 150)).toBe(150);
    expect(restToAdd([noRest, noRest], 0, [])).toBeUndefined();
  });
});

describe('when a rest shows between sets', () => {
  const set: WorkoutDraftSet = { ...createWorkoutSet('strength'), key: 'set', rest_seconds: 90 };

  it("shows a logged set's rest, and the rest of every set still to come", () => {
    const logged: WorkoutDraftSet = { ...set, completed: true };
    // A suggestion from last time, also when slotted in with +, shows its rest too.
    const suggested: WorkoutDraftSet = { ...set, fromPrevious: true, restRevealed: false };
    expect(restRowShown(logged, false, true)).toBe(true);
    expect(restRowShown(set, false, true)).toBe(true);
    expect(restRowShown(suggested, false, true)).toBe(true);
  });

  it('dims a rest until its set is logged or the rest is chosen', () => {
    expect(restIsSuggestion({ completed: false })).toBe(true);
    expect(restIsSuggestion({ completed: false, restConfirmed: true })).toBe(false);
    expect(restIsSuggestion({ completed: true })).toBe(false);
  });

  it('never shows for cardio, without a rest, or with Show rest times off', () => {
    const logged = { ...set, completed: true };
    expect(restRowShown(logged, true, true)).toBe(false);
    expect(restRowShown({ ...logged, rest_seconds: null }, false, true)).toBe(false);
    expect(restRowShown(logged, false, false)).toBe(false);
  });
});
