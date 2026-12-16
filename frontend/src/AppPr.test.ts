import { describe, expect, it } from 'vitest';
import {
  calculateDraftPrs,
  calculateScopedDraftPrs,
  draftPrDetail,
  initialPrCelebrations,
  isAllTimePr,
  newPrCelebrations,
  prBadgeLabel,
  prToastLines,
} from './workoutPr';
import { strengthForSize } from './relativeStrength';
import { createWorkoutSet } from './workoutSets';
import type { WorkoutDraftMovement } from './workoutMovements';
import type {
  Exercise,
  ExerciseHistoryBaseline,
  StrengthBest,
  TrackedWorkout,
  WorkoutSetInput,
} from './types';

const bench: Exercise = {
  id: 'bench',
  name: 'Barbell Bench Press',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Pectorals',
  equipment: 'Barbell',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
};
const set = (
  weight_kg: number | null,
  reps: number | null,
  extra: Partial<WorkoutSetInput> = {},
) => ({
  ...createWorkoutSet('strength', undefined, false),
  weight_kg,
  reps,
  completed: true,
  ...extra,
});
/** A condensed best, as the server sends it: its score and the set that holds it. */
const best = (
  value: number,
  weight_kg: number,
  reps: number,
  workout_date = '2025-06-01',
  bodyweight_kg: number | null = null,
): StrengthBest => ({ value, weight_kg, reps, bodyweight_kg, workout_date });

describe('relative strength PRs', () => {
  it('rewards a better ratio without requiring a heavier weight or more reps', () => {
    expect(
      labels(
        [set(100, 8, { bodyweight_kg: 80 })],
        [history([set(100, 8, { bodyweight_kg: 100 })])],
      ),
    ).toEqual([['Relative strength PR']]);
    expect(
      labels([set(90, 8, { bodyweight_kg: 72 })], [history([set(100, 8, { bodyweight_kg: 80 })])]),
    ).toEqual([]);
    expect(labels([set(100, 8, { bodyweight_kg: 80 })], [history([set(100, 8)])])).toEqual([]);
  });

  it('uses dated check-ins for history without snapshots and respects older baselines', () => {
    const measurements = [
      { measurement_date: '2026-01-01', weight_kg: 100 },
      { measurement_date: '2026-01-15', weight_kg: 80 },
      { measurement_date: '2026-01-20', weight_kg: 70 },
    ].map((measurement) => ({
      ...measurement,
      id: measurement.measurement_date,
      body_fat_pct: null,
      notes: null,
      is_sample: false,
      created_at: '',
    }));
    const result = calculateDraftPrs(
      [draft([set(100, 8)])],
      [history([set(100, 8)])],
      null,
      '2026-01-15',
      null,
      measurements,
    );
    expect([...result.get('movement')!.values()]).toEqual([['Relative strength PR']]);
    const older = new Map([
      [
        bench.id,
        {
          exercise_id: bench.id,
          best_weight_kg: 100,
          reps_by_weight: [{ weight_kg: 100, reps: 9 }],
          // 100 kg x 8 at 80 kg is 1.5833x; the older 100 kg x 9 at 80 kg stands.
          strength_best: best(1.625, 100, 9, '2025-06-01', 80),
          latest: null,
        },
      ],
    ]);
    expect([
      ...calculateDraftPrs([draft([set(100, 8)])], [], null, '2026-01-15', older, measurements)
        .get('movement')!
        .values(),
    ]).toEqual([]);
  });

  it('distinguishes block records and celebrates an all-time record once', () => {
    const blocks = [{ id: 'block', name: 'Rebuild', start_date: '2026-01-10', end_date: null }];
    const workouts = [
      history([set(100, 8, { bodyweight_kg: 70 })]),
      history([set(100, 8, { bodyweight_kg: 100 })], 'recent', '2026-01-10'),
    ];
    const result = calculateScopedDraftPrs(
      [draft([set(100, 8, { bodyweight_kg: 80 })])],
      workouts,
      null,
      '2026-01-15',
      null,
      blocks,
    );
    expect([...result.get('movement')!.values()]).toEqual([['Block relative strength PR']]);
    const lifetime = calculateScopedDraftPrs(
      [draft([set(100, 8, { bodyweight_kg: 60 })])],
      workouts,
      null,
      '2026-01-15',
      null,
      blocks,
    );
    expect([...lifetime.get('movement')!.values()]).toEqual([['All time relative strength PR']]);
  });
});

describe('fresh start PRs', () => {
  const workouts = [history([set(120, 8)]), history([set(90, 8)], 'since', '2026-06-01')];
  const scoped = (
    weight: number,
    blocks: Parameters<typeof calculateScopedDraftPrs>[5] = [],
    freshStarts = ['2026-06-01'],
    date = '2026-06-10',
    history = workouts,
    older: Map<string, ExerciseHistoryBaseline> | null = null,
  ) => [
    ...calculateScopedDraftPrs(
      [draft([set(weight, 8)])],
      history,
      null,
      date,
      older,
      blocks,
      [],
      freshStarts,
    )
      .get('movement')!
      .values(),
  ];

  it('compares with lifts since the fresh start without training blocks', () => {
    expect(scoped(95)).toEqual([['Fresh start estimated 1RM PR']]);
    expect(scoped(125)).toEqual([['All time estimated 1RM PR']]);
    expect(scoped(90)).toEqual([]);
    expect(scoped(95, [], [])).toEqual([]);
    // A workout dated before the fresh start only compares with all history.
    expect(scoped(95, [], ['2026-06-01'], '2026-05-20')).toEqual([]);
  });

  it('gives each fresh start its own baseline until the next one', () => {
    const periods = [...workouts, history([set(100, 8)], 'june', '2026-06-05')];
    const both = ['2026-06-01', '2026-08-01'];
    const withAugust = [...periods, history([set(70, 8)], 'august', '2026-08-01')];
    // In August only lifts since 1 Aug count, so 80 kg beats 70 kg despite June's 100 kg.
    expect(scoped(80, [], both, '2026-08-10', withAugust)).toEqual([
      ['Fresh start estimated 1RM PR'],
    ]);
    // Editing a July workout compares with June's fresh start, which excludes August.
    expect(scoped(105, [], both, '2026-07-10', withAugust)).toEqual([
      ['Fresh start estimated 1RM PR'],
    ]);
    expect(scoped(95, [], both, '2026-07-10', withAugust)).toEqual([]);
  });

  it('names a record by its broadest scope when a block also applies', () => {
    const lateBlock = [{ id: 'block', name: 'Rebuild', start_date: '2026-06-05', end_date: null }];
    expect(scoped(95, lateBlock)).toEqual([['Fresh start estimated 1RM PR']]);
    // The early block's 100 kg stands, but the lift beats everything since the fresh start.
    const earlyBlock = [{ id: 'block', name: 'Rebuild', start_date: '2026-05-01', end_date: null }];
    const withBlockLift = [...workouts, history([set(100, 8)], 'block', '2026-05-02')];
    expect(scoped(95, earlyBlock, ['2026-06-01'], '2026-06-10', withBlockLift)).toEqual([
      ['Fresh start estimated 1RM PR'],
    ]);
    expect(scoped(105, earlyBlock, [], '2026-06-10', withBlockLift)).toEqual([
      ['Block estimated 1RM PR'],
    ]);
  });

  it('uses the server-condensed bests since the fresh start', () => {
    const older = new Map<string, ExerciseHistoryBaseline>([
      [
        bench.id,
        {
          exercise_id: bench.id,
          best_weight_kg: 120,
          reps_by_weight: [{ weight_kg: 120, reps: 8 }],
          estimate_best: best(152, 120, 8),
          fresh_start_bests: [
            {
              start_date: '2026-03-01',
              best_weight_kg: 110,
              reps_by_weight: [{ weight_kg: 110, reps: 8 }],
              estimate_best: best(139.3333, 110, 8, '2026-03-02'),
            },
            {
              start_date: '2026-06-01',
              best_weight_kg: 100,
              reps_by_weight: [{ weight_kg: 100, reps: 8 }],
              estimate_best: best(126.6667, 100, 8, '2026-06-02'),
            },
          ],
          latest: null,
        },
      ],
    ]);
    const starts = ['2026-03-01', '2026-06-01'];
    expect(scoped(105, [], starts, '2026-06-10', [], older)).toEqual([
      ['Fresh start estimated 1RM PR'],
    ]);
    expect(scoped(100, [], starts, '2026-06-10', [], older)).toEqual([]);
    // March's fresh start has its own bests.
    expect(scoped(105, [], starts, '2026-04-10', [], older)).toEqual([]);
  });
});
function draft(sets: WorkoutSetInput[], exercise = bench, key = 'movement'): WorkoutDraftMovement {
  return {
    key,
    exercise,
    notes: '',
    machinePhotoIds: [],
    machinePhotosInitialized: true,
    supersetKey: null,
    isComplete: false,
    sets: sets.map((item, index) => ({ ...item, key: `${key}-${index}` })),
  };
}
function history(
  sets: WorkoutSetInput[],
  id = 'prior',
  date = '2026-01-01',
  exercise = bench,
): TrackedWorkout {
  return {
    id,
    name: 'Sample workout',
    workout_date: date,
    category: 'push',
    notes: null,
    duration_minutes: 30,
    start_time: null,
    end_time: null,
    is_sample: true,
    created_at: `${date}T10:00:00Z`,
    updated_at: `${date}T10:00:00Z`,
    movements: [
      {
        id: 'm',
        order_index: 0,
        exercise,
        notes: null,
        machine_photos: [],
        superset_group_id: null,
        superset_name: null,
        sets: sets.map((item, index) => ({
          ...item,
          id: `s${index}`,
          order_index: index,
          incline_percent: null,
          speed_kph: null,
          bodyweight_kg: item.bodyweight_kg ?? null,
          percentile: null,
          warmup: item.warmup ?? false,
          set_type: item.set_type ?? 'normal',
          failed: item.failed ?? false,
          target_reps: item.target_reps ?? null,
        })),
      },
    ],
  };
}
const baseline = history([set(100, 8), set(90, 12), set(80, 10)]);
const labels = (
  sets: WorkoutSetInput[],
  workouts = [baseline],
  excluded: string | null = null,
  date = '2026-01-15',
) => [
  ...(calculateDraftPrs([draft(sets)], workouts, excluded, date)
    .get('movement')
    ?.values() ?? []),
];

describe('exercise strength PRs', () => {
  // Without a bodyweight the baseline's best is 100 kg x 8: an estimated 126.67 kg.
  it.each([
    ['heavier but weaker for its reps', 105, 1, []],
    ['more reps at the heaviest weight', 100, 9, ['Estimated 1RM PR']],
    ['more reps at a lighter known weight', 90, 13, ['Estimated 1RM PR']],
    ['more reps that still estimate lower', 80, 11, []],
    ['tied reps and weight', 100, 8, []],
    ['zero completed reps at a heavier weight', 110, 0, []],
    ['missing reps', 110, null, []],
    ['missing weight', null, 20, []],
  ] as const)('without a bodyweight: %s', (_name, weight, reps, expected) => {
    expect(labels([set(weight, reps)])).toEqual(expected.length ? [[...expected]] : []);
  });

  // The weighed baseline's best is 100 kg x 8: an estimated 126.67 kg, 1.2667x 100 kg.
  const weighed = (weight: number, reps: number, extra: Partial<WorkoutSetInput> = {}) =>
    set(weight, reps, { bodyweight_kg: 100, ...extra });
  const weighedBaseline = history([weighed(100, 8), weighed(90, 12), weighed(80, 10)]);
  it.each([
    ['more reps at the heaviest weight', 100, 9, ['Relative strength PR']],
    ['more reps at a lighter weight', 90, 13, ['Relative strength PR']],
    ['a lighter weight for many more reps', 95, 30, ['Relative strength PR']],
    ['more reps that still estimate lower', 80, 11, []],
    ['tied reps and weight', 100, 8, []],
    ['heavier and stronger', 110, 6, ['Relative strength PR']],
    ['heavier but weaker for its reps', 105, 1, []],
    ['past the 30 reps an estimate covers', 95, 31, []],
  ] as const)('with a bodyweight: %s', (_name, weight, reps, expected) => {
    expect(labels([weighed(weight, reps)], [weighedBaseline])).toEqual(
      expected.length ? [[...expected]] : [],
    );
  });

  it('compares a set without a bodyweight with the best estimate of every set before it', () => {
    // 110 kg x 9 is an estimated 143 kg, logged with a bodyweight: no estimate record, and the
    // later set without one has to beat it.
    const mixed = history([weighed(100, 8), weighed(110, 9)]);
    expect(labels([set(105, 10)], [mixed])).toEqual([]);
    expect(labels([set(110, 10)], [mixed])).toEqual([['Estimated 1RM PR']]);
  });

  it.each([
    { completed: false },
    { set_type: 'warmup' as const },
    { warmup: true },
    { failed: true },
    { failed: true, target_reps: 10 },
    { set_type: 'drop' as const },
  ])('excludes ineligible sets: %o', (extra) => {
    expect(labels([weighed(110, 9, extra)], [weighedBaseline])).toEqual([]);
  });
  it('allows a failed set that met its target', () => {
    expect(labels([set(105, 9, { failed: true, target_reps: 9 })])).toEqual([['Estimated 1RM PR']]);
  });
  it('establishes a first-exercise baseline without celebrating it', () => {
    expect(labels([set(100, 8)], [])).toEqual([]);
    expect(labels([weighed(100, 8), weighed(100, 9), weighed(105, 1)], [])).toEqual([
      ['Relative strength PR'],
    ]);
  });
  it('uses the best set, rather than the last or total reps', () => {
    expect(
      labels([weighed(100, 8), weighed(100, 8)], [history([weighed(100, 10), weighed(100, 5)])]),
    ).toEqual([]);
  });
  it('does not repeat a PR for a tied later set', () => {
    expect(labels([weighed(100, 9), weighed(100, 9), weighed(100, 10)], [weighedBaseline])).toEqual(
      [['Relative strength PR'], ['Relative strength PR']],
    );
  });
  it('counts completed sets only as the baseline', () => {
    const prior = history([
      set(100, 8),
      set(120, 15, { warmup: true }),
      set(130, 1, { completed: false }),
    ]);
    expect(labels([set(105, 8)], [prior])).toEqual([['Estimated 1RM PR']]);
  });
  it('keeps exercise IDs independent and shares a baseline across repeated movements', () => {
    const other = { ...bench, id: 'other' };
    expect(
      calculateDraftPrs([draft([set(110, 10)], other)], [baseline], null, '2026-01-15').get(
        'movement',
      )?.size,
    ).toBe(0);
    const result = calculateDraftPrs(
      [draft([set(110, 9)]), draft([set(110, 9)], bench, 'second')],
      [baseline],
      null,
      '2026-01-15',
    );
    expect(result.get('movement')?.size).toBe(1);
    expect(result.get('second')?.size).toBe(0);
  });
  it('gives a first cardio set no PR, nor a strength PR from legacy weight fields', () => {
    const cardio = { ...bench, kind: 'cardio' as const };
    const result = calculateDraftPrs(
      [draft([set(150, 20, { duration_seconds: 3600, distance_km: 20 })], cardio)],
      [baseline],
      null,
      '2026-01-15',
    );
    expect(result.get('movement')?.size).toBe(0);
  });
  it('excludes the edited or resumed workout itself', () => {
    const own = history([set(105, 8)], 'own', '2026-01-15');
    expect(labels([set(105, 8)], [baseline, own], 'own')).toEqual([['Estimated 1RM PR']]);
  });
  it('excludes later workouts when logging or editing an earlier date', () => {
    const future = history([set(150, 15)], 'future', '2026-02-01');
    expect(labels([set(105, 8)], [future, baseline])).toEqual([['Estimated 1RM PR']]);
  });
  it('respects same-day creation order when editing', () => {
    const own = history([set(105, 8)], 'own', '2026-01-15');
    const later = {
      ...history([set(150, 15)], 'later', '2026-01-15'),
      created_at: '2026-01-15T12:00:00Z',
    };
    expect(labels([set(105, 8)], [baseline, own, later], 'own')).toEqual([['Estimated 1RM PR']]);
  });
  it('treats a bodyweight exercise as lifting the body plus its added weight', () => {
    const pullUp: Exercise = { ...bench, id: 'pull-up', name: 'Pull-up', equipment: 'Bodyweight' };
    const pull = (weight: number, reps: number) => set(weight, reps, { bodyweight_kg: 80 });
    const pullLabels = (sets: WorkoutSetInput[], prior: TrackedWorkout[]) => [
      ...(calculateDraftPrs([draft(sets, pullUp)], prior, null, '2026-01-15')
        .get('movement')
        ?.values() ?? []),
    ];
    const eight = history([pull(0, 8)], 'prior', '2026-01-01', pullUp);
    expect(pullLabels([pull(0, 8)], [])).toEqual([]);
    expect(pullLabels([pull(0, 9)], [eight])).toEqual([['Relative strength PR']]);
    // (80 + 10) kg x 6 is 108 kg, beyond 8 bodyweight reps' 101.33 kg.
    expect(pullLabels([pull(10, 6)], [eight])).toEqual([['Relative strength PR']]);
    // Without a bodyweight only the added weight is known: 0 kg never beats 0 kg.
    const unweighed = history([set(0, 8)], 'prior', '2026-01-01', pullUp);
    expect(pullLabels([set(0, 20)], [unweighed])).toEqual([]);
    expect(pullLabels([set(10, 10)], [unweighed])).toEqual([['Estimated 1RM PR']]);
    // A barbell lift logged at 0 kg has no load to compare.
    expect(labels([set(0, 9)], [history([set(0, 8)])])).toEqual([]);
  });
  it('keeps close but distinct weights separate and absorbs conversion noise', () => {
    expect(labels([set(100.04, 8)])).toEqual([['Estimated 1RM PR']]);
    expect(labels([set(100.000001, 8)])).toEqual([]);
    expect(labels([set(100.04, 9)], [history([set(100.05, 10)])])).toEqual([]);
  });

  it('compares with older history condensed by the server', () => {
    const older = new Map([
      [
        bench.id,
        {
          exercise_id: bench.id,
          best_weight_kg: 120,
          reps_by_weight: [
            { weight_kg: 100, reps: 10 },
            { weight_kg: 120, reps: 3 },
          ],
          // 100 kg x 10 is an estimated 133.33 kg.
          estimate_best: best(133.3333, 100, 10),
          strength_best: best(1.5, 100, 14, '2025-06-01', 112),
          latest: null,
        },
      ],
    ]);
    const withOlder = (sets: WorkoutSetInput[], workouts = [baseline]) => [
      ...(calculateDraftPrs([draft(sets)], workouts, null, '2026-01-15', older)
        .get('movement')
        ?.values() ?? []),
    ];
    // Loaded history alone would celebrate these; years-old bests outrank them.
    expect(withOlder([set(100, 9)])).toEqual([]);
    expect(withOlder([weighed(100, 9)], [weighedBaseline])).toEqual([]);
    expect(withOlder([set(130, 1)])).toEqual([['Estimated 1RM PR']]);
    // 100 kg x 20 is an estimated 166.67 kg, 1.6667x bodyweight.
    expect(withOlder([weighed(100, 20)], [weighedBaseline])).toEqual([['Relative strength PR']]);
    // Loaded workouts still count alongside it.
    expect(withOlder([set(90, 12)])).toEqual([]);
  });
});

describe('training-block PR scopes', () => {
  const blocks = [{ id: 'block', name: 'Rebuild', start_date: '2026-01-10', end_date: null }];
  const scoped = (
    sets: WorkoutSetInput[],
    workouts: TrackedWorkout[],
    date = '2026-01-15',
    older?: Map<string, ExerciseHistoryBaseline>,
  ) => [
    ...(calculateScopedDraftPrs([draft(sets)], workouts, null, date, older, blocks)
      .get('movement')
      ?.values() ?? []),
  ];
  it('keeps old all-time bests while rewarding improvements within the block', () => {
    const recent = history([set(80, 8)], 'recent', '2026-01-10');
    expect(scoped([set(90, 8)], [baseline, recent])).toEqual([['Block estimated 1RM PR']]);
    expect(scoped([set(105, 8)], [baseline, recent])).toEqual([['All time estimated 1RM PR']]);
    expect(scoped([set(80, 8)], [baseline])).toEqual([]);
  });
  it('uses condensed block history without importing lifetime bests', () => {
    const older = new Map<string, ExerciseHistoryBaseline>([
      [
        bench.id,
        {
          exercise_id: bench.id,
          best_weight_kg: 120,
          reps_by_weight: [{ weight_kg: 120, reps: 8 }],
          estimate_best: best(152, 120, 8),
          latest: null,
          block_bests: [
            {
              block_id: 'block',
              best_weight_kg: 80,
              reps_by_weight: [{ weight_kg: 80, reps: 8 }],
              estimate_best: best(106.6667, 80, 8, '2026-01-11'),
              strength_best: best(1.2, 80, 8, '2026-01-11', 88.8889),
            },
          ],
        },
      ],
    ]);
    expect(scoped([set(85, 8)], [], '2026-01-15', older)).toEqual([['Block estimated 1RM PR']]);
    // 80 kg x 9 is an estimated 104 kg, 1.3x an 80 kg bodyweight.
    expect(scoped([set(80, 9, { bodyweight_kg: 80 })], [], '2026-01-15', older)).toEqual([
      ['Block relative strength PR'],
    ]);
  });
  it('uses the workout date rather than the viewed/current block', () => {
    expect(scoped([set(105, 8)], [baseline], '2026-01-05')).toEqual([
      ['All time estimated 1RM PR'],
    ]);
  });
});

describe('PR details', () => {
  const blocks = [{ id: 'block', name: 'Rebuild', start_date: '2026-01-10', end_date: null }];
  const detail = (
    sets: WorkoutSetInput[],
    workouts: TrackedWorkout[],
    exercise = bench,
    setIndex = 0,
  ) =>
    draftPrDetail(
      [draft(sets, exercise)],
      workouts,
      null,
      '2026-01-15',
      null,
      blocks,
      [],
      [],
      'movement',
      `movement-${setIndex}`,
      'kg',
    );

  it('shows a block record with the block best it beat and the all-time best', () => {
    const workouts = [
      history([set(100, 8, { bodyweight_kg: 70 })]),
      history([set(100, 8, { bodyweight_kg: 100 })], 'recent', '2026-01-10'),
    ];
    expect(detail([set(100, 8, { bodyweight_kg: 80 })], workouts)).toEqual({
      title: 'Block PR',
      subtitle: 'Barbell Bench Press · 100 kg × 8',
      rows: [
        { label: 'Estimated 1RM', value: '126.7 kg' },
        { label: 'Bodyweight', value: '80 kg' },
        { label: 'Strength for size', value: '1.58× BW' },
        {
          label: 'Rebuild best',
          value: '1.27× BW',
          detail: '100 kg × 8',
          when: 'Sat 10 Jan · 5 days ago',
        },
        {
          label: 'All time best',
          value: '1.81× BW',
          detail: '100 kg × 8',
          when: 'Thu 1 Jan · 14 days ago',
        },
      ],
    });
  });

  it('compares a set without a bodyweight on its estimated 1RM', () => {
    expect(detail([set(100, 9)], [baseline])).toEqual({
      title: 'All time PR',
      subtitle: 'Barbell Bench Press · 100 kg × 9',
      rows: [
        { label: 'Estimated 1RM', value: '130 kg' },
        { label: 'Bodyweight', value: 'Not logged' },
        {
          label: 'Previous best',
          value: '126.7 kg',
          detail: '100 kg × 8',
          when: 'Thu 1 Jan · 14 days ago',
        },
      ],
    });
  });

  it('names an earlier set in the same workout as today, and adds the body to its load', () => {
    const pullUp: Exercise = { ...bench, id: 'pull-up', name: 'Pull-up', equipment: 'Bodyweight' };
    const pull = (weight: number, reps: number) => set(weight, reps, { bodyweight_kg: 80 });
    const shown = detail(
      [pull(0, 8), pull(10, 6)],
      [history([pull(0, 5)], 'old', '2026-01-01', pullUp)],
      pullUp,
      1,
    );
    expect(shown?.title).toBe('All time PR');
    expect(shown?.rows).toContainEqual({ label: 'Load', value: '80 kg body + 10 kg' });
    expect(shown?.rows).toContainEqual({
      label: 'Previous best',
      value: '1.27× BW',
      detail: '0 kg × 8',
      when: 'Today',
    });
  });

  it('says yesterday for a best from the day before', () => {
    const shown = detail([set(100, 9)], [history([set(100, 8)], 'recent', '2026-01-14')]);
    expect(shown?.rows).toContainEqual({
      label: 'Previous best',
      value: '126.7 kg',
      detail: '100 kg × 8',
      when: 'Wed 14 Jan · yesterday',
    });
  });

  it('has nothing to show for a set without a record', () => {
    expect(detail([set(90, 8)], [baseline])).toBeNull();
    expect(detail([set(100, 9)], [baseline], bench, 3)).toBeNull();
  });
});

describe('cardio PRs', () => {
  const running: Exercise = { ...bench, id: 'running', name: 'Running', kind: 'cardio' };
  const rowing: Exercise = { ...running, id: 'rowing', name: 'Rowing' };
  const run = (distance_km: number | null, duration_seconds: number | null, extra = {}) =>
    set(null, null, { distance_km, duration_seconds, ...extra });
  const cardioLabels = (
    sets: WorkoutSetInput[],
    workouts: TrackedWorkout[],
    exercise = running,
    older: Map<string, ExerciseHistoryBaseline> | null = null,
  ) => [
    ...calculateDraftPrs([draft(sets, exercise)], workouts, null, '2026-01-15', older)
      .get('movement')!
      .values(),
  ];

  it('rewards distance, duration and the fastest time over each covered set distance', () => {
    const prior = [history([run(5, 1800)], 'prior', '2026-01-01', running)];
    // 7.2 km in 36:00 covers 1 km in 5:00 and 5 km in 25:00, but not 10 km.
    expect(cardioLabels([run(7.2, 2160)], prior)).toEqual([
      ['Distance PR', 'Duration PR', 'Fastest 1 km', 'Fastest 5 km'],
    ]);
    expect(cardioLabels([run(3, 840)], prior)).toEqual([['Fastest 1 km']]);
    expect(cardioLabels([run(5, 1800)], prior)).toEqual([]);
    // Within one workout, the first set is the next set's baseline.
    expect(cardioLabels([run(2, 600), run(3, 840)], [])).toEqual([
      ['Distance PR', 'Duration PR', 'Fastest 1 km'],
    ]);
  });

  it('keeps each exercise and its sport’s set distances separate', () => {
    const prior = [
      history([run(12, 3600)], 'run', '2026-01-01', running),
      history([run(2.4, 576)], 'row', '2026-01-02', rowing),
    ];
    expect(cardioLabels([run(2, 470)], prior, rowing)).toEqual([['Fastest 500 m', 'Fastest 2 km']]);
  });

  it('ignores unfinished and warm-up sets', () => {
    const prior = [
      history(
        [run(15, 3600, { completed: false }), run(15, 3600, { set_type: 'warmup' }), run(5, 1500)],
        'prior',
        '2026-01-01',
        running,
      ),
    ];
    expect(cardioLabels([run(6, 1800)], prior)).toEqual([['Distance PR', 'Duration PR']]);
    expect(cardioLabels([run(20, 7200, { set_type: 'warmup' })], prior)).toEqual([]);
  });

  it('compares with cardio bests condensed by the server', () => {
    const older = new Map<string, ExerciseHistoryBaseline>([
      [
        running.id,
        {
          exercise_id: running.id,
          best_weight_kg: null,
          reps_by_weight: [],
          best_distance_km: 10,
          best_duration_seconds: 3600,
          best_times: [
            { distance_km: 1, seconds: 280 },
            { distance_km: 5, seconds: 1450 },
          ],
          latest: null,
        },
      ],
    ]);
    expect(cardioLabels([run(7.2, 2160)], [], running, older)).toEqual([]);
    expect(cardioLabels([run(5, 1390)], [], running, older)).toEqual([
      ['Fastest 1 km', 'Fastest 5 km'],
    ]);
  });

  it('names a fresh start’s cardio records by their scope', () => {
    const workouts = [
      history([run(8, 2400)], 'before', '2026-01-01', running),
      history([run(5, 1800)], 'since', '2026-06-01', running),
    ];
    expect([
      ...calculateScopedDraftPrs(
        [draft([run(5, 1750)], running)],
        workouts,
        null,
        '2026-06-10',
        null,
        [],
        [],
        ['2026-06-01'],
      )
        .get('movement')!
        .values(),
    ]).toEqual([['Fresh start fastest 1 km', 'Fresh start fastest 5 km']]);
  });
});

describe('personal record toast lines', () => {
  it('describes a cardio set by what it covered', () => {
    expect(
      prToastLines(
        [{ exercise: 'Running', labels: ['Distance PR'], summary: '7.2 km in 36:00' }],
        'kg',
      ),
    ).toEqual([{ title: 'Distance PR', detail: 'Running · 7.2 km in 36:00' }]);
  });

  it('names the badge, then the exercise and set', () => {
    expect(
      prToastLines(
        [
          {
            exercise: 'Bench Press',
            labels: ['All time relative strength PR'],
            reps: 9,
            weightKg: 100,
          },
        ],
        'kg',
      ),
    ).toEqual([{ title: 'All time PR', detail: 'Bench Press · 9 reps at 100 kg' }]);
  });

  it('says the estimated 1RM ratio a relative record set, in the preferred unit', () => {
    const entry = {
      exercise: 'Bench Press',
      labels: ['Block relative strength PR'],
      reps: 8,
      weightKg: 100,
      bodyweightKg: 80,
      strengthForSize: 1.5833,
    };
    const [kg] = prToastLines([entry], 'kg');
    expect(kg).toEqual({
      title: 'Block PR',
      detail: 'Bench Press · 8 reps at 100 kg · Est. 1RM 1.58× BW · at 80 kg BW',
    });
    const [lb] = prToastLines([entry], 'lb');
    expect(lb.detail).toContain('8 reps at 220.5 lb');
    expect(lb.detail).not.toContain(' kg');
  });

  it('says the estimated 1RM of a set without a bodyweight', () => {
    const [line] = prToastLines(
      [
        {
          exercise: 'Bench Press',
          labels: ['All time estimated 1RM PR'],
          reps: 9,
          weightKg: 100,
          bodyweightKg: null,
          estimateKg: 130,
        },
      ],
      'kg',
    );
    expect(line).toEqual({
      title: 'All time PR',
      detail: 'Bench Press · 9 reps at 100 kg · Est. 1RM 130 kg',
    });
  });
});

describe('celebrating live records', () => {
  const badges = (movement: WorkoutDraftMovement) =>
    calculateDraftPrs([movement], [baseline], null, '2026-01-15');

  it('celebrates a record set once, when it is first ticked, and never one it opened with', () => {
    const opened = draft([set(100, 9)]);
    const start = initialPrCelebrations([opened], badges(opened));
    expect(newPrCelebrations([opened], badges(opened), start, () => null).entries).toEqual([]);

    // 110 kg x 6 is an estimated 132 kg, beyond 100 kg x 9's 130 kg.
    const live = draft([set(100, 9), set(110, 6, { completed: false })]);
    const before = initialPrCelebrations([live], badges(live));
    const ticked = {
      ...live,
      sets: live.sets.map((item) => ({ ...item, completed: true })),
    };
    const first = newPrCelebrations([ticked], badges(ticked), before, () => 80);
    expect(first.entries).toEqual([
      {
        exercise: 'Barbell Bench Press',
        labels: ['Estimated 1RM PR'],
        reps: 6,
        weightKg: 110,
        bodyweightKg: 80,
        strengthForSize: strengthForSize(110, 6, 80),
        estimateKg: 132,
      },
    ]);
    const unticked = { ...ticked, sets: [ticked.sets[0], { ...ticked.sets[1], completed: false }] };
    const second = newPrCelebrations([unticked], badges(unticked), first.next, () => 80);
    expect(newPrCelebrations([ticked], badges(ticked), second.next, () => 80).entries).toEqual([]);
  });

  it('names a badge by its broadest scope alone', () => {
    expect(prBadgeLabel(['Block relative strength PR', 'All time relative strength PR'])).toBe(
      'All time PR',
    );
    expect(prBadgeLabel(['Block estimated 1RM PR', 'Fresh start estimated 1RM PR'])).toBe(
      'Fresh start PR',
    );
    expect(prBadgeLabel(['Block relative strength PR'])).toBe('Block PR');
    expect(prBadgeLabel(['Fresh start fastest 1 km'])).toBe('Fresh start PR');
    expect(prBadgeLabel(['Relative strength PR'])).toBe('PR');
    expect(prBadgeLabel(['Fastest 1 km'])).toBe('PR');

    expect(isAllTimePr(['Block relative strength PR', 'All time relative strength PR'])).toBe(true);
    expect(isAllTimePr(['Block estimated 1RM PR', 'Fresh start estimated 1RM PR'])).toBe(false);
    expect(isAllTimePr(['Block relative strength PR'])).toBe(false);
    expect(isAllTimePr([])).toBe(false);
  });

  it('prefixes every live record with its scope, all time included', () => {
    const result = calculateScopedDraftPrs(
      [draft([set(100, 9)])],
      [baseline],
      null,
      '2026-01-15',
      null,
      [],
    );
    expect([...result.get('movement')!.values()]).toEqual([['All time estimated 1RM PR']]);
  });
});

describe('a live workout working its records out again', () => {
  const blocks = [{ id: 'block', name: 'Rebuild', start_date: '2026-01-10', end_date: null }];
  const checkIns = [
    { measurement_date: '2026-01-01', weight_kg: 90 },
    { measurement_date: '2026-01-12', weight_kg: 85 },
  ].map((measurement) => ({
    ...measurement,
    id: measurement.measurement_date,
    body_fat_pct: null,
    notes: null,
    is_sample: false,
    created_at: '',
  }));
  const workouts = [
    history([set(100, 8), set(105, 6)]),
    history([set(102, 8)], 'recent', '2026-01-11'),
    history([set(110, 5)], 'later', '2026-01-20'),
  ];
  const scoped = (sets: WorkoutSetInput[], history = workouts, date = '2026-01-15') =>
    calculateScopedDraftPrs(
      [draft(sets), draft([set(60, 10)], bench, 'second')],
      history,
      null,
      date,
      null,
      blocks,
      checkIns,
      ['2026-01-05'],
    );

  it('gives the same records as working them out from scratch, set after set', () => {
    // Each edit of a set works the records out again against the same history; a copy of the
    // history is worked out from scratch.
    const edits = [[set(100, 8)], [set(100, 8), set(110, 8)], [set(90, 8)], [set(120, 3)]];
    for (const sets of edits) {
      expect(scoped(sets)).toEqual(scoped(sets, [...workouts]));
    }
    // Another date compares with another part of the history.
    expect(scoped([set(108, 6)], workouts, '2026-01-25')).toEqual(
      scoped([set(108, 6)], [...workouts], '2026-01-25'),
    );
    expect([
      ...scoped([set(110, 8)])
        .get('movement')!
        .values(),
    ]).toEqual([['All time relative strength PR']]);
  });

  it('never lets one workout’s own sets raise the bests the next one is checked against', () => {
    expect([
      ...scoped([set(130, 8)])
        .get('movement')!
        .values(),
    ]).toEqual([['All time relative strength PR']]);
    // 120 kg x 8 would lose to the 130 kg set above if that had been kept with the history.
    expect([
      ...scoped([set(120, 8)])
        .get('movement')!
        .values(),
    ]).toEqual([['All time relative strength PR']]);
  });
});
