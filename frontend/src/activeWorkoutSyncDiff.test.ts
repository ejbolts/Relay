import { describe, expect, it } from 'vitest';
import { endedWorkoutQuestion, syncSetText, workoutSyncDifferences } from './activeWorkoutSyncDiff';
import { finishedAndSaved } from './sharedWorkoutTestServer';
import type { Exercise } from './types';
import type { ActiveWorkoutDraft, StoredDraftSet } from './workoutDraft';

const set = (key: string, weight: number | null, reps: number | null, completed = false) =>
  ({ key, weight_kg: weight, reps, completed, notes: null }) as StoredDraftSet;
const draft = (sets: StoredDraftSet[], overrides: Partial<ActiveWorkoutDraft> = {}) =>
  ({
    version: 1,
    startedAt: 1,
    updatedAt: 1,
    name: '',
    workoutDate: '2026-11-19',
    category: 'pull',
    notes: '',
    movements: [
      {
        key: 'row',
        exerciseId: 'barbell-row',
        notes: '',
        machinePhotoIds: [],
        supersetKey: null,
        sets,
      },
    ],
    ...overrides,
  }) as ActiveWorkoutDraft;
const name = () => 'Barbell Row';

describe('workout sync differences', () => {
  it('lists only the sets that differ, in the lifter’s unit', () => {
    const local = draft([set('a', 70, 8), set('b', 87.5, 7)]);
    const remote = draft([set('a', 95, 8), set('b', 87.5, 7)]);
    expect(workoutSyncDifferences(local, remote, name, 'kg')).toEqual([
      {
        key: 'row:0',
        label: 'Barbell Row · set 1',
        local: '70 kg × 8 reps',
        remote: '95 kg × 8 reps',
      },
    ]);
    expect(workoutSyncDifferences(local, remote, name, 'lb')[0].local).toBe('154.3 lb × 8 reps');
  });

  it('shows blank sets as a dash, not "0 sec", and marks ticked sets', () => {
    expect(syncSetText(set('a', null, null), 'kg')).toBe('–');
    expect(syncSetText(set('a', 60, 10, true), 'kg')).toBe('60 kg × 10 reps ✓');
  });

  it('names exercises, notes and a workout ended on one device', () => {
    const local = draft([set('a', 70, 8)], { notes: 'Gym busy' });
    const remote = draft([], { movements: [] });
    expect(workoutSyncDifferences(local, remote, name, 'kg')).toEqual([
      { key: 'row', label: 'Barbell Row', local: 'Added · 1 set', remote: 'Not added' },
      { key: 'notes', label: 'Workout notes', local: 'Gym busy', remote: '–' },
    ]);
    expect(workoutSyncDifferences(local, null, name, 'kg')).toEqual([
      { key: 'workout', label: 'Workout', local: 'In progress', remote: 'Ended' },
      {
        key: 'row',
        label: 'Barbell Row',
        local: 'Set\u00a01: 70\u00a0kg\u00a0× 8\u00a0reps',
        remote: '–',
      },
      { key: 'notes', label: 'Workout notes', local: 'Gym busy', remote: '–' },
    ]);
    expect(workoutSyncDifferences(null, remote, name, 'kg')).toEqual([
      { key: 'workout', label: 'Workout', local: 'Ended', remote: 'In progress' },
    ]);
  });
});

describe('the question when one device has ended the workout', () => {
  const names: Record<string, string> = { 'barbell-row': 'Barbell Row', curl: 'Curl', run: 'Run' };
  const nameOf = (id: string) => names[id];
  const exerciseOf = (id: string) =>
    ({ id, name: nameOf(id), kind: id === 'run' ? 'cardio' : 'strength' }) as Exercise;
  const movement = (exerciseId: string, sets: StoredDraftSet[], notes = '') => ({
    ...draft(sets).movements[0],
    ...{ key: `${exerciseId}-key`, exerciseId, notes },
  });
  const workout = (...movements: ActiveWorkoutDraft['movements']) =>
    draft([], { clientSessionId: 'one', name: 'Pull day', movements });
  const run = { ...set('r', null, null, true), duration_seconds: 600, distance_km: 2 };
  const [a, b, c] = [set('a', 70, 8, true), set('b', 70, 8, true), set('c', 70, 8, true)];
  /** The question, with ordinary spaces so that the expected texts stay readable. */
  const ask = (
    local: ActiveWorkoutDraft | null,
    remote: ActiveWorkoutDraft | null,
    finished: ActiveWorkoutDraft | null = null,
  ) => {
    const saved = finished && finishedAndSaved(finished, exerciseOf);
    const question = endedWorkoutQuestion(local, remote, saved, nameOf, 'kg')!;
    return JSON.parse(JSON.stringify(question).replace(/\u00a0/g, ' ')) as typeof question;
  };
  const rows = (...args: Parameters<typeof ask>) =>
    ask(...args).differences.map(({ label, local, remote }) => [label, local, remote]);

  it('is asked only while one of them still has it open', () => {
    const open = workout(movement('curl', [a]));
    expect(endedWorkoutQuestion(open, open, null, nameOf, 'kg')).toBeNull();
    expect(endedWorkoutQuestion(null, null, null, nameOf, 'kg')).toBeNull();
  });

  it('lists only the sets the finished workout lacks, equal neighbours together', () => {
    const finished = workout(movement('barbell-row', [a]), movement('run', [run]));
    const open = workout(
      movement('barbell-row', [a, b, c, set('d', 72.5, 6, true)]),
      movement('run', [run]),
      movement('curl', [{ ...set('e', 20, 12, true), rpe: 9, failed: true, notes: 'Left arm' }]),
    );
    const question = ask(open, null, finished);
    expect(question.differences.map(({ label, local, remote }) => [label, local, remote])).toEqual([
      ['Barbell Row', 'Sets 2–3: 70 kg × 8 reps ✓\nSet 4: 72.5 kg × 6 reps ✓', ''],
      ['Curl', 'Set 1: 20 kg × 12 reps ✓ · RPE 9 · failed · Left arm', ''],
    ]);
    expect(question.sides.local.only).toBe('Only on this device');
    expect(question.keep).toMatch(/workout of its own, and the finished one stays.*count twice/);
    expect(question.other).toBe('it ends here too, and what only this device has is removed.');
  });

  it('shows both versions of a set changed here, and what only the finished workout has', () => {
    const mine = workout(movement('run', [{ ...run, duration_seconds: 900 }]));
    const finished = workout(
      movement('run', [{ ...run, calories_kcal: 90 }]),
      movement('curl', [a]),
    );
    expect(rows(mine, null, finished)).toEqual([
      ['Run', 'Set 1: 15 min · 2 km ✓', 'Set 1: 10 min · 2 km ✓ · 90 kcal'],
      ['Curl', '', 'Set 1: 70 kg × 8 reps ✓'],
    ]);
    // Without a set in both, nothing would count twice.
    expect(ask(mine, null, finished).keep).not.toContain('twice');
  });

  it('lists names, notes and the order, but no suggestion nobody entered', () => {
    const finished = workout(movement('barbell-row', [a]), movement('curl', [b]));
    const suggested = { ...set('s', 90, 5), fromPrevious: true };
    const renamed = {
      ...workout(movement('barbell-row', [a, suggested], 'Slow'), movement('curl', [b])),
      ...{ name: 'Back day', notes: 'Gym busy' },
    };
    expect(rows(renamed, null, finished)).toEqual([
      ['Name', 'Back day', 'Pull day'],
      ['Barbell Row · note', 'Slow', ''],
      ['Workout notes', 'Gym busy', ''],
    ]);
    const paired = { ...finished, movements: finished.movements.toReversed() };
    paired.movements = paired.movements.map((item) => ({ ...item, supersetKey: 'pair' }));
    expect(rows(paired, null, finished)).toEqual([
      ['Order and supersets', 'Curl + Barbell Row', 'Barbell Row, Curl'],
    ]);
  });

  it('lists everything entered in the open one when the finished workout is not known', () => {
    const open = workout(movement('barbell-row', [a, b, set('d', null, null)]));
    const here = ask(open, null);
    expect(here.differences).toMatchObject([{ local: 'Sets 1–2: 70 kg × 8 reps ✓', remote: '' }]);
    expect(here.sides.local.only).toBe('On this device');
    expect(here.keep).toBe('it goes on here as a workout of its own.');
    expect(here.other).toBe('it ends here too, and everything listed here is removed.');
    // Nothing entered, nothing to lose.
    expect(ask(workout(movement('curl', [set('d', null, null)])), null)).toMatchObject({
      differences: [],
      other: 'it ends here too.',
    });
  });

  it('says what goes on the other device when this one ended the workout', () => {
    const open = workout(movement('barbell-row', [a, b]));
    const question = ask(null, open);
    expect(question.differences).toMatchObject([
      { local: '', remote: 'Sets 1–2: 70 kg × 8 reps ✓' },
    ]);
    expect(question.sides.remote.only).toBe('On the other device');
    expect(question.keep).toBe('it ends there too, and everything listed here is removed.');
    expect(question.other).toBe('it opens here again with everything from that device.');
    expect(ask(null, open, workout(movement('barbell-row', [a])))).toMatchObject({
      differences: [{ local: '', remote: 'Set 2: 70 kg × 8 reps ✓' }],
      keep: 'it ends there too, and what only that device has is removed.',
    });
  });
});
