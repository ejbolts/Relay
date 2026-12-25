import { describe, expect, it } from 'vitest';
import {
  endedWorkoutQuestion,
  savedWorkoutOf,
  syncSetText,
  workoutSyncDifferences,
} from './activeWorkoutSyncDiff';
import { finishedAndSaved } from './sharedWorkoutTestServer';
import type { Exercise, MachinePhoto, TrackedWorkout } from './types';
import { savedWorkoutMatchesOldDraft } from './workoutDraft';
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

  it('shows the seconds of cardio, so that two different times never read the same', () => {
    const timed = (duration_seconds: number) =>
      syncSetText({ ...set('a', null, null), duration_seconds }, 'kg');
    expect([45, 60, 90, 600, 0].map(timed)).toEqual([
      '45 sec',
      '1 min',
      '1 min 30 sec',
      '10 min',
      '0 sec',
    ]);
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
        remote: 'Ended',
      },
      { key: 'notes', label: 'Workout notes', local: 'Gym busy', remote: 'Ended' },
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
    ({
      ...{ id, name: nameOf(id), category: id === 'run' ? 'cardio' : 'pull' },
      kind: id === 'run' ? 'cardio' : 'strength',
    }) as Exercise;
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
    revision = 1,
  ) => {
    const saved = finished && { ...finishedAndSaved(finished, exerciseOf)!, revision };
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
      ['Curl', 'Attempted: 20 kg × 12 reps ✓ · RPE 9 · Left arm', ''],
    ]);
    expect(question.sides.local.only).toBe('Only on this device');
    expect(question.keep).toBe('carry on here as a separate workout. Sets in both count twice.');
    expect(question.other).toBe('close it here and delete what only this device has.');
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

  it('numbers sets as the logger does, past warm-ups and drop sets', () => {
    const warmup = { ...set('w', 40, 10, true), set_type: 'warmup' as const, warmup: true };
    const drop = { ...set('x', 50, 12, true), set_type: 'drop' as const };
    const open = workout(movement('barbell-row', [warmup, a, set('d', 75, 5, true), drop]));
    expect(rows(open, null, workout(movement('barbell-row', [warmup, a])))).toEqual([
      ['Barbell Row', 'Set 2: 75 kg × 5 reps ✓\nDrop set: 50 kg × 12 reps ✓', ''],
    ]);
    expect(rows(open, null)[0][1]).toMatch(/^Warm-up: 40 kg × 10 reps ✓\nSet 1: 70 kg/);
  });

  it('pairs an exercise done twice with the block that shares its sets', () => {
    const [light, heavy] = [set('l', 40, 15, true), set('h', 90, 3, true)];
    const finished = workout(movement('curl', [light]), movement('curl', [heavy]));
    const open = workout(movement('curl', [heavy, set('n', 95, 2, true)]));
    const question = ask(open, null, finished);
    expect(question.differences.map(({ local, remote }) => [local, remote])).toEqual([
      ['Set 2: 95 kg × 2 reps ✓', ''],
      ['', 'Set 1: 40 kg × 15 reps ✓'],
    ]);
    expect(question.keep).toContain('twice');
  });

  it('lists the sets of an exercise when only their order differs', () => {
    const [light, heavy] = [set('l', 40, 15, true), set('h', 90, 3, true)];
    const finished = workout(movement('barbell-row', [a]), movement('curl', [light, heavy]));
    const open = workout(movement('barbell-row', [a]), movement('curl', [heavy, light]));
    expect(rows(open, null, finished)).toEqual([
      [
        'Curl · set order',
        'Set 1: 90 kg × 3 reps ✓\nSet 2: 40 kg × 15 reps ✓',
        'Set 1: 40 kg × 15 reps ✓\nSet 2: 90 kg × 3 reps ✓',
      ],
    ]);
  });

  it('says that a workout opened again replaces the saved one when it is finished', () => {
    const open = {
      ...workout(movement('barbell-row', [a, set('d', 90, 3, true)])),
      ...{ resumingWorkoutId: 'saved', resumingWorkoutRevision: 1 },
    };
    const saved = (...sets: StoredDraftSet[]) => workout(movement('barbell-row', sets));
    const both = ask(open, null, saved(a, set('x', 22, 10, true)), 2);
    expect(both.differences).toMatchObject([
      { local: 'Set 2: 90 kg × 3 reps ✓', remote: 'Set 2: 22 kg × 10 reps ✓' },
    ]);
    expect(both.after).toBe(' has ended elsewhere, and the saved workout differs from this one.');
    expect(both.sides.remote).toEqual({ both: 'Saved workout', only: 'Only in the saved workout' });
    expect(both.keep).toBe(
      'carry on here. Finishing replaces the saved workout and deletes what only that one has.',
    );
    expect(both.other).toBe('close it here and delete what only this device has.');
    expect(ask(open, null, saved(a), 2).keep).toBe(
      'carry on here. Finishing replaces the saved workout.',
    );
    // Only the copy from before the other device's changes, or none: they can't be listed.
    expect(ask(open, null, saved(a), 1).keep).toBe(
      'carry on here. Finishing replaces the saved workout and deletes anything added there.',
    );
    expect(ask(open, null)).toMatchObject({
      after: ' has ended elsewhere, but it’s still open on this device.',
      keep: 'carry on here. Finishing replaces the saved workout and deletes anything added there.',
      other: 'close it here and delete what the saved workout doesn’t have.',
    });
  });

  it('finds the saved workout by its session, or by its id when it was opened again', () => {
    const saved = [
      { id: 'w1', client_session_id: 'first' },
      { id: 'w2', client_session_id: 'one' },
    ] as TrackedWorkout[];
    const open = workout(movement('curl', [a]));
    expect(savedWorkoutOf(open, saved)?.id).toBe('w2');
    expect(savedWorkoutOf({ ...open, resumingWorkoutId: 'w1' }, saved)?.id).toBe('w1');
    expect(savedWorkoutOf({ ...open, clientSessionId: undefined }, saved)).toBeNull();
  });

  it('lists everything entered in the open one when the finished workout is not known', () => {
    const open = workout(movement('barbell-row', [a, b, set('d', null, null)]));
    const here = ask(open, null);
    expect(here.differences).toMatchObject([{ local: 'Sets 1–2: 70 kg × 8 reps ✓', remote: '' }]);
    expect(here.sides.local.only).toBe('On this device');
    expect(here.keep).toBe('carry on here as a separate workout.');
    expect(here.other).toBe('close it here and delete everything listed.');
    // Nothing entered, nothing to lose.
    expect(ask(workout(movement('curl', [set('d', null, null)])), null)).toMatchObject({
      differences: [],
      other: 'close it here.',
    });
  });

  it('says what goes on the other device when this one ended the workout', () => {
    const open = workout(movement('barbell-row', [a, b]));
    const question = ask(null, open);
    expect(question.differences).toMatchObject([
      { local: '', remote: 'Sets 1–2: 70 kg × 8 reps ✓' },
    ]);
    expect(question.sides.remote.only).toBe('On the other device');
    expect(question.keep).toBe('close it there too and delete everything listed.');
    expect(question.other).toBe('open it here again with everything from that device.');
    expect(ask(null, open, workout(movement('barbell-row', [a])))).toMatchObject({
      differences: [{ local: '', remote: 'Set 2: 70 kg × 8 reps ✓' }],
      keep: 'close it there too and delete what only that device has.',
    });
  });

  it('shows notes only on the newer saved version before replacing it', () => {
    const open = {
      ...workout(movement('barbell-row', [a, b])),
      resumingWorkoutId: 'saved',
      resumingWorkoutRevision: 1,
    };
    const saved = {
      ...workout(movement('barbell-row', [a], 'Slow eccentric')),
      notes: 'Pain in shoulder',
    };
    const question = ask(open, null, saved, 2);
    expect(question.differences.map((item) => item.remote)).toEqual(
      expect.arrayContaining(['Pain in shoulder', 'Slow eccentric']),
    );
    expect(question.keep).toContain('deletes what only that one has');
  });

  describe('a machine, type or date', () => {
    const photo = (id: string, caption: string, merged: string[] = []) =>
      ({ id, caption, images: [id, ...merged].map((one) => ({ id: one })) }) as MachinePhoto;
    const photos = [photo('hammer', 'Hammer row'), photo('smith', 'Smith machine')];
    /** The exercise with its machines, the one each set names, and the seat. */
    const on = (sets: StoredDraftSet[], machines: string[], seat?: string, ids: string[] = []) => ({
      ...movement('barbell-row', sets),
      machinePhotoIds: machines,
      machineSettings: seat ? [{ name: 'Seat', value: seat }] : [],
      sets: sets.map((item, at) => ({ ...item, machine_photo_id: ids[at] ?? null })),
    });
    const compare = (
      open: ActiveWorkoutDraft,
      finished: ActiveWorkoutDraft,
      machine = (id: string) => photos.find((item) => item.id === id)?.caption,
    ) => {
      const saved = { ...finishedAndSaved(finished, exerciseOf)!, revision: 2 };
      for (const { machine_photos: pinned } of saved.movements)
        pinned.forEach((item) =>
          Object.assign(
            item,
            photos.find(({ id }) => id === item.id),
          ),
        );
      const names = { machine };
      const question = endedWorkoutQuestion(open, null, saved, nameOf, 'kg', names)!;
      const plain = JSON.parse(JSON.stringify(question).replace(/\u00a0/g, ' ')) as typeof question;
      return {
        ...plain,
        rows: plain.differences.map(({ label, local, remote }) => [label, local, remote]),
      };
    };
    const again = (open: ActiveWorkoutDraft) => ({
      ...open,
      ...{ resumingWorkoutId: 'saved', resumingWorkoutRevision: 1 },
    });
    const label = 'Barbell Row · machine';

    it('names the machine and settings only this device has', () => {
      const open = workout(on([a, b], ['hammer'], '4'));
      const { rows: listed, keep, other } = compare(open, workout(on([a, b], [])));
      expect(listed).toEqual([[label, 'Hammer row · Seat 4', '']]);
      expect(keep).toBe('carry on here as a separate workout. Sets in both count twice.');
      expect(other).toBe('close it here and delete what only this device has.');
      expect(compare(open, workout(on([a, b], ['hammer'], '5'))).rows).toEqual([
        [label, 'Hammer row · Seat 4', 'Hammer row · Seat 5'],
      ]);
      expect(compare(open, workout(on([a, b], ['smith'], '4'))).rows).toEqual([
        [label, 'Hammer row · Seat 4', 'Smith machine · Seat 4'],
      ]);
      expect(compare(open, workout(on([a, b], [])), () => undefined).rows).toEqual([
        [label, 'A saved machine · Seat 4', ''],
      ]);
    });

    it('lists the machine by set when an exercise was done on several', () => {
      const both = ['hammer', 'smith'];
      const open = workout(on([a, b, c], both, undefined, ['hammer', 'hammer', 'smith']));
      expect(compare(open, workout(on([a, b, c], ['hammer']))).rows).toEqual([
        [label, 'Sets 1–2: Hammer row\nSet 3: Smith machine', 'Hammer row'],
      ]);
      // Another set on a machine the finished workout knows is listed as a set only.
      const more = workout(on([a, b, set('d', 90, 3, true)], ['hammer']));
      expect(compare(more, workout(on([a, b], ['hammer']))).rows).toEqual([
        ['Barbell Row', 'Set 3: 90 kg × 3 reps ✓', ''],
      ]);
    });

    it('says nothing about the same machine recorded another way, or more of it there', () => {
      const here = workout(on([a], ['hammer'], '4'), movement('curl', [b]));
      const there = workout(on([a], ['hammer'], '4', ['hammer']));
      expect(compare(here, there).rows).toEqual([['Curl', 'Set 1: 70 kg × 8 reps ✓', '']]);
      const none = workout(on([a], []), movement('curl', [b]));
      expect(compare(none, there).rows).toEqual([['Curl', 'Set 1: 70 kg × 8 reps ✓', '']]);
    });

    it('lists the machine only the saved workout has when finishing here replaces it', () => {
      const open = again(workout(on([a], [])));
      const question = compare(open, workout(on([a], ['smith'], '4')));
      expect(question.rows).toEqual([[label, '', 'Smith machine · Seat 4']]);
      expect(question.keep).toContain('deletes what only that one has');
      const [seat, noSeat] = ['4', undefined].map((one) => workout(on([a], ['hammer'], one)));
      expect(compare(again(noSeat), seat).rows).toEqual([
        [label, 'Hammer row', 'Hammer row · Seat 4'],
      ]);
    });

    it('lists a date and a type chosen by hand', () => {
      const finished = workout(movement('curl', [a]));
      const open = {
        ...finished,
        ...{ workoutDate: '2026-11-18', category: 'push' as const, workoutTypeExplicit: true },
      };
      const { rows: listed } = compare(open, finished);
      expect(listed.map(([name]) => name)).toEqual(['Type', 'Date']);
      expect(listed[0]).toEqual(['Type', 'Push', 'Pull']);
      expect(listed[1][1]).not.toBe(listed[1][2]);
    });
  });

  describe('a workout opened again, which finishing here replaces', () => {
    const again = (open: ActiveWorkoutDraft) => ({
      ...open,
      ...{ resumingWorkoutId: 'saved', resumingWorkoutRevision: 1 },
    });
    const deletes = 'deletes what only that one has';

    it('names a note, name, set or exercise only the saved one has', () => {
      const curl = movement('curl', [b]);
      const open = again(workout(movement('barbell-row', [a]), curl));
      const skipped = { ...set('s', 60, 5), fromPrevious: true, notes: 'Shoulder hurt' };
      const cases: [ActiveWorkoutDraft, string, string][] = [
        [{ ...open, notes: 'Slept badly' }, 'Workout notes', 'Slept badly'],
        [workout(movement('barbell-row', [a], 'Slow'), curl), 'Barbell Row · note', 'Slow'],
        [
          workout(movement('barbell-row', [a, skipped]), curl),
          'Barbell Row',
          'Set 2: 60 kg × 5 reps · Shoulder hurt',
        ],
        [
          workout(...open.movements, movement('run', [run], 'Windy')),
          'Run',
          'Set 1: 10 min · 2 km ✓',
        ],
      ];
      for (const [saved, label, remote] of cases) {
        const question = ask(open, null, { ...saved, resumingWorkoutId: undefined }, 2);
        expect(question.differences, label).toContainEqual(
          expect.objectContaining({ label, local: '', remote }),
        );
        expect(question.keep, label).toContain(deletes);
      }
      const note = ask(open, null, cases[3][0], 2).differences.at(-1);
      expect(note).toMatchObject({ label: 'Run · note', local: '', remote: 'Windy' });
      // A name typed there, while here it is still the one Relay gave the workout.
      const unnamed = { ...open, name: 'Pull workout' };
      const named = ask(unnamed, null, { ...open, name: 'Heavy day' }, 2);
      expect(named.differences).toMatchObject([
        { label: 'Name', local: 'Pull workout', remote: 'Heavy day' },
      ]);
      expect(named.keep).toContain(deletes);
      expect(rows(unnamed, null, { ...open, name: 'Pull workout' }, 2)).toEqual([]);
    });

    it('lists its order and supersets beside other differences', () => {
      const [row, curl] = [movement('barbell-row', [a]), movement('curl', [b])];
      const paired = [curl, row].map((item) => ({ ...item, supersetKey: 'pair' }));
      const open = again(workout(row, curl, movement('run', [run])));
      expect(rows(open, null, workout(...paired), 2)).toEqual([
        ['Run', 'Set 1: 10 min · 2 km ✓', ''],
        ['Order and supersets', 'Barbell Row, Curl', 'Curl + Barbell Row'],
      ]);
      const same = again(workout(row, curl));
      expect(ask(same, null, workout(...paired), 2).keep).toContain(deletes);
    });

    it('lists a set ticked only there', () => {
      const open = again(workout(movement('curl', [a, { ...b, completed: false }])));
      expect(rows(open, null, workout(movement('curl', [a, b])), 2)).toEqual([
        ['Curl', 'Set 2: 70 kg × 8 reps', 'Set 2: 70 kg × 8 reps ✓'],
      ]);
    });

    it('says so too when it was ended here and is opened again from the other device', () => {
      const open = again(workout(movement('curl', [a])));
      const question = ask(null, open, { ...workout(movement('curl', [a])), notes: 'Tired' }, 2);
      expect(question.differences).toMatchObject([{ local: 'Tired', remote: '' }]);
      expect(question.sides.local.only).toBe('Only in the saved workout');
      expect(question.other).toBe(
        'open it here again. Finishing then replaces the saved workout and deletes what only that one has.',
      );
    });

    it('keeps a new workout beside the finished one, whose notes stay', () => {
      const open = workout(movement('curl', [a, b]));
      const finished = { ...workout(movement('curl', [a], 'Slow')), notes: 'Tired' };
      const question = ask(open, null, finished);
      expect(question.differences).toMatchObject([{ label: 'Curl', remote: '' }]);
      expect(question.keep).toBe('carry on here as a separate workout. Sets in both count twice.');
    });
  });

  it('always says what differs when it is asked, and lists nothing when nothing does', () => {
    let state = 7;
    const pick = <T>(items: readonly T[]): T => {
      state = (state * 48271) % 2147483647;
      return items[state % items.length];
    };
    const options = {
      reps: [8, 9],
      setNotes: [[], ['Easy'], [null, 'Easy']],
      note: ['', 'Slow'],
      pins: [[], ['hammer'], ['hammer', 'smith']],
      machines: [[], ['hammer', 'hammer'], ['hammer', 'smith']],
      seat: ['', '4', '5'],
      superset: [null, 'pair'],
      order: ['row curl', 'curl row', 'row', 'curl'],
      name: ['Pull day', 'Pull workout'],
      notes: ['', 'Tired'],
      category: ['pull', 'upper'],
      workoutDate: ['2026-11-19', '2026-11-18'],
    } as const;
    type Choices = { [Key in keyof typeof options]: (typeof options)[Key][number] };
    const fields = Object.keys(options) as (keyof typeof options)[];
    const choose = (which: typeof fields) =>
      Object.fromEntries(which.map((field) => [field, pick<unknown>(options[field])]));
    /** The workout as a device with these choices has it. */
    const version = ({ order, superset, seat, pins, ...choices }: Choices) => {
      const machines = pins.length > 1 && !choices.machines.length ? pins : choices.machines;
      const done = {
        row: { ...movement('barbell-row', [a]), supersetKey: superset },
        curl: {
          ...movement('curl', [b, { ...c, reps: choices.reps }], choices.note),
          ...{ machinePhotoIds: [...pins], supersetKey: superset },
          machineSettings: seat ? [{ name: 'Seat', value: seat }] : [],
        },
      };
      done.curl.sets = done.curl.sets.map((item, at) => ({
        ...{ ...item, notes: choices.setNotes[at] ?? null },
        machine_photo_id: pins.find((id) => id === machines[at]) ?? null,
      }));
      return {
        ...workout(...order.split(' ').map((key) => done[key as keyof typeof done])),
        ...{ name: choices.name, notes: choices.notes, workoutTypeExplicit: true },
        ...{ category: choices.category, workoutDate: choices.workoutDate },
      };
    };
    /** What a person entered in a finished workout. */
    const entered = (item: TrackedWorkout) => {
      const groups = item.movements.map((one) => one.superset_group_id);
      return JSON.stringify([
        ...[item.name, item.category, item.workout_date, item.notes],
        ...item.movements.map(({ exercise, notes, sets, machine_settings, superset_group_id }) => [
          ...[exercise.id, notes, machine_settings],
          superset_group_id && groups.indexOf(superset_group_id),
          sets.map((one) => [one.reps, one.notes, one.machine_photo_id]),
        ]),
      ]);
    };
    let same = 0;
    for (let run = 0; run < 500; run += 1) {
      const mine = choose(fields) as Choices;
      const [open, finished] = [mine, { ...mine, ...choose([pick(fields), pick(fields)]) }].map(
        version,
      );
      const saved = finishedAndSaved(finished, exerciseOf)!;
      const session = { ...saved, client_session_id: 'one' };
      const texts = () => JSON.stringify([open, finished]);
      const question = endedWorkoutQuestion(open, null, session, nameOf, 'kg')!;
      const goes = savedWorkoutMatchesOldDraft(open, session);
      expect(question.differences.length === 0, texts()).toBe(goes);
      // Opened again, both sides count: finishing here would make another workout of it.
      const again = { ...open, resumingWorkoutId: saved.id };
      const equal = entered(finishedAndSaved(open, exerciseOf)!) === entered(saved);
      const listed = endedWorkoutQuestion(again, null, saved, nameOf, 'kg')!.differences;
      expect(listed.length === 0, texts()).toBe(equal);
      if (goes) same += 1;
    }
    expect(same).toBeGreaterThan(50);
  });
});
