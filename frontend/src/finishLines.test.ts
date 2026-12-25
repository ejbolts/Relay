import { describe, expect, it } from 'vitest';
import cases from './finishLineCases.json';
import {
  checkedLifts,
  finishGreeting,
  finishLifts,
  finishLiftText,
  finishSetsNote,
  finishTip,
  isRecordLine,
  shownReward,
  type FinishLift,
  type FinishLiftsInput,
} from './finishLines';
import type {
  BodyMeasurement,
  Exercise,
  ExerciseHistoryBaseline,
  Routine,
  TrackedWorkout,
  TrainingBlock,
  WorkoutHistorySummary,
} from './types';
import type { WorkoutDraftMovement } from './workoutMovements';
import { machineFactorsOf } from './workoutPr';
import { createWorkoutSet } from './workoutSets';

type CaseSet = readonly (number | string | null)[];
const exerciseOf = (fields: Partial<Exercise> = {}): Exercise => ({
  id: 'lift',
  name: 'Bench Press',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest',
  equipment: 'Barbell',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
  ...fields,
});
const day = (index: number) => `2026-01-${String(index + 5).padStart(2, '0')}`;
const setOf = ([weight, reps, machine]: CaseSet, key = 'set') => ({
  ...createWorkoutSet('strength', undefined, false),
  key,
  weight_kg: weight as number | null,
  reps: reps as number,
  machine_photo_id: (machine as string) ?? null,
  completed: true,
});
const cardioOf = (km: number, seconds: number, key = 'set') => ({
  ...createWorkoutSet('cardio', undefined, false),
  key,
  distance_km: km,
  duration_seconds: seconds,
  completed: true,
});
type DraftSet = WorkoutDraftMovement['sets'][number];
const draft = (exercise: Exercise, sets: DraftSet[]): WorkoutDraftMovement => ({
  key: `movement-${exercise.id}`,
  exercise,
  notes: '',
  machinePhotoIds: [],
  machinePhotosInitialized: true,
  supersetKey: null,
  isComplete: false,
  sets: sets.map((item, index) => ({ ...item, key: `set-${index}` })),
});
const workout = (
  index: number,
  exercise: Exercise,
  sets: DraftSet[],
  id = `workout-${index}`,
): TrackedWorkout =>
  ({
    id,
    name: 'Push',
    workout_date: day(index),
    category: 'push',
    created_at: `${day(index)}T10:00:00Z`,
    movements: [{ id: `movement-${id}`, exercise, machine_photos: [], sets }],
  }) as unknown as TrackedWorkout;
const weighIn = (index: number, weight_kg: number) =>
  ({ measurement_date: day(index), weight_kg }) as BodyMeasurement;

const linesFor = (input: Partial<FinishLiftsInput>) =>
  finishLifts({
    movements: [],
    workouts: [],
    resumedWorkoutId: null,
    workoutDate: day(9),
    olderHistory: null,
    unknownBefore: null,
    blocks: [],
    measurements: [weighIn(0, 80)],
    ...input,
  });
const text = (lift: FinishLift) =>
  finishLiftText(lift, 'kg')
    .join(' · ')
    .replace(/\u00a0/g, ' ');
const said = (lifts: FinishLift[]) =>
  lifts.map((lift) => `${isRecordLine(lift) ? '* ' : ''}${lift.name}: ${text(lift)}`);

describe('what a lift’s line says', () => {
  // backend/tests/test_finish_lines.py checks the server's records with the same cases.
  describe.each(cases)('$name', (item) => {
    const machines: Record<string, number[]> = item.machines ?? {};
    const exercise = exerciseOf({
      ...item.exercise,
      machine_factors: item.machines
        ? Object.fromEntries(Object.entries(machines).map(([id, [at, to]]) => [id, to / at]))
        : null,
    });
    const last = item.workouts.length - 1;
    const input = {
      movements: [
        draft(
          exercise,
          item.workouts[last].map((set) => setOf(set)),
        ),
      ],
      workoutDate: day(last),
      measurements: item.bodyweights.flatMap((weight, index) =>
        weight === null ? [] : [weighIn(index, weight)],
      ),
      factors: machineFactorsOf([exercise]),
    };
    const expected = item.line === null ? [] : [item.line];

    it('from the workouts on the device', () => {
      const workouts = item.workouts.slice(0, last).map((sets, index) =>
        workout(
          index,
          exercise,
          sets.map((set) => setOf(set)),
        ),
      );
      const lifts = linesFor({ ...input, workouts });
      expect(lifts.map(text)).toEqual(expected);
      expect(lifts.some(isRecordLine)).toBe(item.record);
    });

    it('from the bests the server condensed', () => {
      if (!item.best) return;
      const bodyweight = item.bodyweights[0];
      const best: { weight_kg: number; reps: number; machine_factor?: number } = item.best;
      const factor = best.machine_factor ?? 1;
      const help = item.exercise.name.startsWith('Assisted');
      const body = help || item.exercise.equipment === 'Bodyweight' ? (bodyweight ?? 0) : 0;
      const max =
        ((help ? -best.weight_kg : best.weight_kg) * factor + body) * (1 + best.reps / 30);
      const held = {
        ...best,
        bodyweight_kg: bodyweight,
        workout_date: day(0),
        value: bodyweight === null ? max : Math.round((max / bodyweight) * 10_000) / 10_000,
      };
      const olderHistory = new Map([
        [
          exercise.id,
          {
            exercise_id: exercise.id,
            strength_best: bodyweight === null ? null : held,
            estimate_best: held,
            best_weight_kg: best.weight_kg,
            heaviest_weight_kg: best.weight_kg,
            reps_by_weight: [],
            latest: null,
          } as ExerciseHistoryBaseline,
        ],
      ]);
      expect(linesFor({ ...input, olderHistory }).map(text)).toEqual(expected);
    });
  });
});

describe('which lifts are listed', () => {
  const bench = exerciseOf();
  const row = exerciseOf({ id: 'row', name: 'Row' });
  const squat = exerciseOf({ id: 'squat', name: 'Squat' });
  const run = exerciseOf({ id: 'run', name: 'Treadmill Run', kind: 'cardio', equipment: null });

  it('puts records first, then those with nothing to beat, then the heaviest yet', () => {
    const lifts = linesFor({
      movements: [
        draft(squat, [setOf([150, 1])]),
        draft(row, [setOf([50, 8]), setOf([60, 8])]),
        draft(bench, [setOf([105, 5])]),
        draft(run, [cardioOf(7.2, 2160)]),
      ],
      workouts: [
        workout(1, squat, [setOf([140, 5])]),
        workout(2, bench, [setOf([100, 5])]),
        workout(3, run, [cardioOf(5, 1500)]),
      ],
    });
    expect(said(lifts)).toEqual([
      '* Bench Press: 105 kg × 5 · beat 100 kg × 5',
      '* Treadmill Run: 7.2 km in 36:00 · farthest yet',
      '* Row: 60 kg × 8 · new best',
      'Squat: 150 kg × 1 · heaviest yet',
    ]);
  });

  it('names the fresh start or block a best holds in', () => {
    const workouts = [
      workout(1, bench, [setOf([110, 5])]),
      workout(5, bench, [setOf([100, 5])]),
      workout(1, run, [cardioOf(10, 3000)], 'long-run'),
      workout(5, run, [cardioOf(5, 1500)], 'run'),
    ];
    const movements = [draft(bench, [setOf([105, 5])]), draft(run, [cardioOf(7, 2100)])];
    const block = { id: 'block', name: 'Block', start_date: day(4), end_date: null };
    expect(said(linesFor({ movements, workouts, blocks: [block as TrainingBlock] }))).toEqual([
      '* Bench Press: 105 kg × 5 · best in this block',
      '* Treadmill Run: 7 km in 35:00 · farthest in this block',
    ]);
    expect(said(linesFor({ movements, workouts, freshStarts: [day(4)] }))).toEqual([
      '* Bench Press: 105 kg × 5 · best since your fresh start',
      '* Treadmill Run: 7 km in 35:00 · farthest since your fresh start',
    ]);
  });

  it('claims no record, and nothing the heaviest, against history this device does not have', () => {
    const lifts = linesFor({
      unknownBefore: '2025-10-02',
      movements: [draft(bench, [setOf([105, 5])]), draft(squat, [setOf([150, 1])])],
      workouts: [workout(1, bench, [setOf([100, 5])]), workout(1, squat, [setOf([140, 5])], 'two')],
    });
    expect(said(lifts)).toEqual(['Bench Press: 105 kg × 5 · best since 2 Oct']);
  });

  it('says nothing it cannot know of a lift, block or day before the ones on this device', () => {
    const known = { unknownBefore: day(3), workouts: [workout(4, bench, [setOf([110, 5])])] };
    // Only today's own sets to compare with.
    const ramp = [draft(row, [setOf([50, 8]), setOf([60, 8])])];
    expect(linesFor({ ...known, movements: ramp })).toEqual([]);
    const movements = [draft(bench, [setOf([100, 5]), setOf([105, 5])])];
    const block = (start: number) =>
      ({ id: 'block', name: 'Block', start_date: day(start), end_date: null }) as TrainingBlock;
    // The block began earlier, so its best may be older.
    expect(linesFor({ ...known, movements, blocks: [block(1)] })).toEqual([]);
    expect(said(linesFor({ ...known, movements, blocks: [block(5)] }))).toEqual([
      '* Bench Press: 105 kg × 5 · best in this block',
    ]);
    // Today's own sets are not the best of a block or fresh start with days it does not know.
    expect(linesFor({ ...known, movements: ramp, blocks: [block(1)] })).toEqual([]);
    expect(linesFor({ ...known, movements: ramp, freshStarts: [day(1)] })).toEqual([]);
    expect(said(linesFor({ ...known, movements: ramp, blocks: [block(5)] }))).toEqual([
      '* Row: 60 kg × 8 · best in this block',
    ]);
    // A workout from before those days: only its own sets to compare with, cardio's too.
    const runs = [draft(run, [cardioOf(5, 1500), cardioOf(6, 1800)])];
    expect(linesFor({ ...known, movements: runs })).toHaveLength(1);
    expect(linesFor({ ...known, movements: runs, workoutDate: day(1) })).toEqual([]);
    expect(linesFor({ ...known, movements: ramp, workoutDate: day(1) })).toEqual([]);
  });

  it('leaves out what a resumed workout had already said', () => {
    const resumed = workout(9, bench, [setOf([105, 5])], 'resumed');
    const input = {
      resumedWorkoutId: 'resumed',
      workouts: [resumed, workout(1, bench, [setOf([100, 5])])],
    };
    expect(linesFor({ ...input, movements: [draft(bench, [setOf([105, 5])])] })).toEqual([]);
    const added = draft(bench, [setOf([105, 5]), setOf([110, 5])]);
    expect(said(linesFor({ ...input, movements: [added] }))).toEqual([
      '* Bench Press: 110 kg × 5 · beat 100 kg × 5',
    ]);
  });

  it('recognises a new working record matching a warm-up from before resume', () => {
    const warmup = { ...setOf([105, 5]), warmup: true, set_type: 'warmup' as const };
    const lifts = linesFor({
      resumedWorkoutId: 'resumed',
      workouts: [workout(9, bench, [warmup], 'resumed'), workout(1, bench, [setOf([100, 5])])],
      movements: [draft(bench, [warmup, setOf([105, 5])])],
    });
    expect(said(lifts)).toEqual(['* Bench Press: 105 kg × 5 · beat 100 kg × 5']);
  });

  it.each([
    ['a warm-up', { warmup: true, set_type: 'warmup' }],
    ['a drop set', { set_type: 'drop' }],
    ['a missed set', { failed: true, target_reps: 8 }],
    ['a set not ticked', { completed: false }],
  ] as const)('says that %s from before resume became a record', (_, was) => {
    const before = workout(9, bench, [{ ...setOf([105, 5]), ...was }], 'resumed');
    const lifts = linesFor({
      resumedWorkoutId: 'resumed',
      workouts: [before, workout(1, bench, [setOf([100, 5])])],
      movements: [draft(bench, [setOf([105, 5])])],
    });
    expect(said(lifts)).toEqual(['* Bench Press: 105 kg × 5 · beat 100 kg × 5']);
  });

  it('counts sets with the same numbers before and after resume', () => {
    // The record was the first of them, and was said then. The same weight on a machine that
    // counts for more is a better lift, and comes after it.
    const resumed = {
      resumedWorkoutId: 'resumed',
      factors: new Map([[bench.id, { heavy: 1.2 }]]),
      workouts: [
        workout(9, bench, [setOf([105, 5])], 'resumed'),
        workout(1, bench, [setOf([100, 5])]),
      ],
    };
    const twice = [setOf([105, 5]), setOf([105, 5])];
    expect(linesFor({ ...resumed, movements: [draft(bench, twice)] })).toEqual([]);
    const heavier = [setOf([105, 5]), setOf([105, 5, 'heavy'])];
    expect(said(linesFor({ ...resumed, movements: [draft(bench, heavier)] }))).toHaveLength(1);
    // A warm-up with those numbers is not the set that was said.
    const warmup = { ...setOf([105, 5]), warmup: true, set_type: 'warmup' as const };
    const warmed = [warmup, setOf([105, 5])];
    expect(linesFor({ ...resumed, movements: [draft(bench, warmed)] })).toEqual([]);
  });

  it('does not say a record again when a set on a lighter machine gets its numbers', () => {
    // 105 kg on the second machine was said. The first set now has the same numbers, on a machine
    // that counts for less, and comes before it.
    const finished = [setOf([100, 1, 'light']), setOf([105, 1, 'heavy'])];
    const input = {
      resumedWorkoutId: 'resumed',
      factors: new Map([[bench.id, { light: 1, heavy: 1.2 }]]),
      workouts: [
        workout(9, bench, finished, 'resumed'),
        workout(1, bench, [setOf([90, 1, 'light'])]),
      ],
    };
    const corrected = [setOf([105, 1, 'light']), setOf([105, 1, 'heavy'])];
    expect(linesFor({ ...input, movements: [draft(bench, corrected)] })).toEqual([]);
    const better = [...corrected, setOf([110, 1, 'heavy'])];
    expect(said(linesFor({ ...input, movements: [draft(bench, better)] }))).toHaveLength(1);
  });

  it('leaves out sets not ticked, warm-ups and missed reps', () => {
    const warmup = { ...setOf([120, 5]), set_type: 'warmup' as const, warmup: true };
    const missed = { ...setOf([130, 2]), failed: true, target_reps: 5 };
    const open = { ...setOf([125, 5]), completed: false };
    expect(
      linesFor({
        movements: [draft(bench, [warmup, missed, open, setOf([95, 5])])],
        workouts: [workout(1, bench, [setOf([100, 5])])],
      }),
    ).toEqual([]);
  });

  it('calls a weight the heaviest only against later workouts too', () => {
    // A missed day filled in: a heavier set was already logged after it.
    const lifts = linesFor({
      workoutDate: day(3),
      movements: [draft(bench, [setOf([105, 1])])],
      workouts: [workout(1, bench, [setOf([100, 5])]), workout(6, bench, [setOf([110, 1])])],
    });
    expect(lifts).toEqual([]);
  });

  describe('the heaviest yet', () => {
    const missed = { ...setOf([110, 2]), failed: true, target_reps: 5 };
    const drop = { ...setOf([110, 2]), set_type: 'drop' as const };
    const warmup = { ...setOf([110, 2]), set_type: 'warmup' as const, warmup: true };
    const single = [draft(bench, [setOf([107.5, 1])])];
    const lifted = workout(1, bench, [setOf([100, 8])]);

    it.each([
      ['missed its target', missed],
      ['was a drop set', drop],
      ['was a warm-up', warmup],
    ])('is not claimed after a heavier set that %s', (_, heavier) => {
      expect(said(linesFor({ movements: single, workouts: [lifted] }))).toEqual([
        'Bench Press: 107.5 kg × 1 · heaviest yet',
      ]);
      const workouts = [lifted, workout(3, bench, [heavier], 'heavier')];
      expect(linesFor({ movements: single, workouts })).toEqual([]);
      // The same on the day itself.
      const movements = [draft(bench, [heavier, setOf([107.5, 1])])];
      expect(linesFor({ movements, workouts: [lifted] })).toEqual([]);
    });

    it('is claimed after sets that never moved', () => {
      const none = { ...setOf([110, 0]), failed: true, target_reps: 5 };
      const open = { ...setOf([110, 5]), completed: false };
      const workouts = [lifted, workout(3, bench, [none, open], 'none')];
      expect(linesFor({ movements: single, workouts })).toHaveLength(1);
    });

    it('needs every older weight, not only those that count for records', () => {
      const older = (heaviest?: number | null) =>
        new Map([
          [
            bench.id,
            {
              exercise_id: bench.id,
              best_weight_kg: 90,
              heaviest_weight_kg: heaviest,
              reps_by_weight: [],
              latest: null,
            } as ExerciseHistoryBaseline,
          ],
        ]);
      const claimed = (heaviest?: number | null) =>
        linesFor({ movements: single, workouts: [lifted], olderHistory: older(heaviest) }).length;
      expect(claimed(90)).toBe(1);
      expect(claimed(110)).toBe(0);
      expect(claimed(null)).toBe(1);
      // A copy kept from a server that did not say.
      expect(claimed(undefined)).toBe(0);
    });

    it('is not claimed on machines whose weights are converted', () => {
      const workouts = [lifted];
      const converted = exerciseOf({ machine_factors: { home: 1, travel: 0.6 } });
      const input = { movements: single, workouts };
      expect(linesFor(input)).toHaveLength(1);
      expect(linesFor({ ...input, factors: machineFactorsOf([converted]) })).toEqual([]);
    });
  });

  it('writes pounds in pounds', () => {
    const [lift] = linesFor({
      movements: [draft(bench, [setOf([102.0582833, 5])])],
      workouts: [workout(1, bench, [setOf([99.7903214, 5])])],
    });
    expect(finishLiftText(lift, 'lb')).toEqual([
      '225\u00a0lb\u00a0×\u00a05',
      'beat 220\u00a0lb\u00a0×\u00a05',
    ]);
  });
});

describe('once the server has answered', () => {
  const lift = (fields: Partial<FinishLift>): FinishLift => ({
    exerciseId: 'lift',
    name: 'Bench Press',
    kind: 'record',
    scope: 'all_time',
    load: 'plain',
    set: { weightKg: 105, reps: 5 },
    ...fields,
  });
  const beat = { weightKg: 100, reps: 5 };
  const record = (scope: 'all_time' | 'block' | 'fresh_start', exercise_id = 'lift') => ({
    id: `${exercise_id}-${scope}`,
    exercise_id,
    scope,
  });

  it.each([
    [
      'agrees',
      lift({ beat }),
      [record('block'), record('all_time')],
      '* Bench Press: 105 kg × 5 · beat 100 kg × 5',
    ],
    ['knows of no record', lift({ beat }), [], 'Bench Press: 105 kg × 5 · best today'],
    [
      'knows it only of the block',
      lift({ beat }),
      [record('block')],
      '* Bench Press: 105 kg × 5 · block best',
    ],
    [
      'confirms what the device could not',
      lift({ scope: 'since', since: '2025-10-02', beat }),
      [record('all_time')],
      '* Bench Press: 105 kg × 5 · new best',
    ],
    [
      'knows it only of the fresh start',
      lift({ scope: 'since', since: '2025-10-02', beat }),
      [record('fresh_start')],
      '* Bench Press: 105 kg × 5 · fresh start best',
    ],
    [
      'knows older, better sets',
      lift({ scope: 'since', since: '2025-10-02', beat }),
      [],
      'Bench Press: 105 kg × 5 · best since 2 Oct',
    ],
    [
      'has a record where the device saw only weight',
      lift({ kind: 'heaviest' }),
      [record('all_time')],
      '* Bench Press: 105 kg × 5 · new best',
    ],
    [
      'leaves the heaviest as it is',
      lift({ kind: 'heaviest' }),
      [],
      'Bench Press: 105 kg × 5 · heaviest yet',
    ],
  ])('corrects the line in place when it %s', (_name, line, records, expected) => {
    expect(said(checkedLifts([line], records))).toEqual([expected]);
  });

  it('never adds, drops or moves a line', () => {
    const lines = [lift({ beat }), lift({ exerciseId: 'row', name: 'Row', kind: 'heaviest' })];
    const checked = checkedLifts(lines, [record('all_time', 'row'), record('all_time', 'squat')]);
    expect(checked.map((item) => item.name)).toEqual(['Bench Press', 'Row']);
    expect(checkedLifts(lines, undefined)).toBe(lines);
  });
});

it.each([
  [{ sets: 12 }, null],
  [{ sets: 12, warmups: 2, cardio: 1 }, 'Plus 2 warm-ups and 1 cardio'],
  [{ sets: 12, cardio: 1 }, 'Plus 1 cardio'],
  // The tile counts the cardio itself.
  [{ sets: 0, cardio: 2 }, null],
  [{ sets: 0, warmups: 1, cardio: 2 }, 'Plus 1 warm-up'],
  [{ sets: 0, warmups: 3 }, '3 warm-ups'],
])('names what is not among the sets: %o', (summary, expected) => {
  expect(finishSetsNote(summary)).toBe(expected);
});

it('names the next reward only when there is no lift and no tip', () => {
  const reward = {
    key: 'regular',
    name: 'Regular',
    progress: { current: 44, target: 50, unit: 'workouts' },
  };
  const lift: FinishLift = {
    exerciseId: 'lift',
    name: 'Bench Press',
    kind: 'heaviest',
    scope: 'all_time',
    load: 'plain',
  };
  const news = { greeting: null, lifts: [], tip: null, reward };
  expect(shownReward(news)).toBe(reward);
  expect(shownReward({ ...news, greeting: 'back' })).toBe(reward);
  expect(shownReward({ ...news, lifts: [lift] })).toBeNull();
  const tip = { kind: 'machines', exerciseId: 'press', exerciseName: 'Leg Press' } as const;
  expect(shownReward({ ...news, tip })).toBeNull();
  // News kept by an older release has no reward.
  expect(shownReward({ greeting: null, lifts: [], tip: null })).toBeNull();
  expect(shownReward(undefined)).toBeNull();
});

describe('the greeting', () => {
  const history = (total: number, last: string | null) =>
    ({ total_workouts: total, last_workout_date: last }) as WorkoutHistorySummary;
  const greet = (
    value: WorkoutHistorySummary | null,
    days: string[] = [],
    extra: Partial<Parameters<typeof finishGreeting>[0]> = {},
  ) =>
    finishGreeting({
      history: value,
      workouts: days.map((workout_date) => ({ workout_date })),
      workoutDate: '2026-03-20',
      today: '2026-03-20',
      resumed: false,
      ...extra,
    });

  it('is for the first workout, or the first after two weeks', () => {
    expect(greet(history(0, null))).toBe('first');
    expect(greet(history(12, '2026-03-06'))).toBe('back');
    expect(greet(history(12, '2026-03-07'))).toBeNull();
  });
  it('knows of workouts still waiting to send', () => {
    expect(greet(history(0, null), ['2026-03-19'])).toBeNull();
    expect(greet(history(12, '2026-03-01'), ['2026-03-19'])).toBeNull();
  });
  it('says nothing while the log has not loaded, for a resumed workout or for a missed day', () => {
    expect(greet(null)).toBeNull();
    expect(greet(history(0, null), [], { resumed: true })).toBeNull();
    expect(greet(history(12, '2026-01-01'), [], { workoutDate: '2026-03-18' })).toBeNull();
  });
});

describe('the one next step', () => {
  const change = { exerciseId: 'press', exerciseName: 'Leg Press' };
  const stuck = { exerciseId: 'curl', exerciseName: 'Curl', weightKg: 20, reps: 12 };
  const routine = {
    id: 'routine',
    days: [{ movements: [{ exercise_id: 'curl' }] }],
  } as unknown as Routine;
  const press = (machine_factors?: Record<string, number> | null) =>
    exerciseOf({ id: 'press', machine_factors });
  const both = { machineChanges: [change], plateaus: [stuck] };

  it('is comparing machines first, while their weights are not compared', () => {
    expect(finishTip(both, [press(null)], routine)).toEqual({ kind: 'machines', ...change });
    expect(finishTip(both, [press({ other: 0.5 })], routine)?.kind).toBe('range');
    // Compared, with no pair that says how yet.
    expect(finishTip(both, [press({})], null)).toBeNull();
    // An exercise list from an older release does not say.
    expect(finishTip(both, [press(undefined)], null)).toBeNull();
  });
  it('is a rep range only on an exercise the split plans without one', () => {
    const only = { machineChanges: [], plateaus: [stuck] };
    expect(finishTip(only, [], routine)).toEqual({ kind: 'range', ...stuck, routineId: 'routine' });
    expect(finishTip(only, [], null)).toBeNull();
    const ranged = {
      id: 'routine',
      days: [{ movements: [{ exercise_id: 'curl', rep_range: { min: 8, max: 12 } }] }],
    } as unknown as Routine;
    expect(finishTip(only, [], ranged)).toBeNull();
  });
});
