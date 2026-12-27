import { describe, expect, it } from 'vitest';
import {
  compactSetSummary,
  formatListVolume,
  groupByYear,
  groupWorkoutsByWeek,
  loggedTotals,
  isStrengthWorkout,
  latestTopSets,
  mostTrainedExerciseId,
  niceTicks,
  prSetCount,
  recentRecords,
  recordCountsByWorkout,
  sessionTemplateFor,
  setLabel,
  topWorkingSet,
  trainingDayGrid,
  upNextSetLabel,
  weekGroupLabel,
  weekGroupSummary,
  weekStartFor,
  weeklyBestPoints,
  weeklyBodyweightAverages,
  weeklyTrainingTotals,
  workoutDisplayName,
} from './trainingSummary';
import type {
  Exercise,
  PersonalRecord,
  TrackedSet,
  TrackedWorkout,
  WorkoutCategory,
} from './types';

function exercise(id: string, name: string, kind: Exercise['kind'] = 'strength'): Exercise {
  return {
    id,
    name,
    category: 'pull',
    kind,
    muscle_group: 'Back',
    equipment: 'Barbell',
    is_custom: false,
    is_favorite: false,
    muscle_contributions: [],
  };
}

function trackedSet(weight: number, reps: number, extra: Partial<TrackedSet> = {}): TrackedSet {
  return {
    id: crypto.randomUUID(),
    order_index: 0,
    reps,
    weight_kg: weight,
    rpe: null,
    rest_seconds: null,
    duration_seconds: null,
    distance_km: null,
    incline_percent: null,
    speed_kph: null,
    bodyweight_kg: null,
    percentile: null,
    warmup: false,
    set_type: 'normal',
    failed: false,
    target_reps: null,
    notes: null,
    completed: true,
    ...extra,
  };
}

function workout(
  id: string,
  date: string,
  category: WorkoutCategory,
  movements: Array<{ exercise: Exercise; sets: TrackedSet[] }>,
  name = `Imported workout · ${date}`,
): TrackedWorkout {
  return {
    id,
    name,
    workout_date: date,
    category,
    notes: null,
    duration_minutes: 60,
    start_time: null,
    end_time: null,
    is_sample: false,
    created_at: `${date}T10:00:00Z`,
    updated_at: `${date}T10:00:00Z`,
    movements: movements.map((movement, index) => ({
      id: `${id}-${index}`,
      order_index: index,
      notes: null,
      exercise: movement.exercise,
      sets: movement.sets,
      machine_photos: [],
      superset_group_id: null,
      superset_name: null,
    })),
  };
}

const deadlift = exercise('deadlift', 'Deadlift');
const row = exercise('row', 'Seated Cable Row');
const squat = exercise('squat', 'Back Squat');

const workouts = [
  workout('w3', '2026-10-05', 'lower', [
    {
      exercise: squat,
      sets: [trackedSet(60, 8, { warmup: true, set_type: 'warmup' }), trackedSet(125, 7)],
    },
  ]),
  workout('w2', '2026-10-03', 'pull', [
    {
      exercise: deadlift,
      sets: [trackedSet(157.5, 5), trackedSet(157.5, 5), trackedSet(157.5, 4)],
    },
    { exercise: row, sets: [trackedSet(68, 10)] },
  ]),
  workout('w1', '2026-09-26', 'pull', [{ exercise: deadlift, sets: [trackedSet(155, 5)] }]),
];

it('does not template a Cardio session from a strength workout filed as Cardio', () => {
  const run = exercise('run', 'Treadmill Run', 'cardio');
  const cardio = workout('cardio', '2026-10-01', 'cardio', [
    { exercise: run, sets: [trackedSet(0, 0)] },
  ]);
  const mislabelled = workout('legs', '2026-10-03', 'cardio', [
    { exercise: squat, sets: [trackedSet(125, 7)] },
  ]);
  expect(sessionTemplateFor([mislabelled, cardio], 'cardio', '2026-10-04')?.sourceWorkout.id).toBe(
    'cardio',
  );
  expect(sessionTemplateFor([mislabelled], 'cardio', '2026-10-04')).toBeNull();
});

it('keeps custom-type templates separate from other custom and built-in Other sessions', () => {
  const a = {
    ...workout('a', '2026-10-01', 'other', [{ exercise: row, sets: [trackedSet(40, 8)] }]),
    workout_type_id: 'custom-a',
  };
  const b = { ...a, id: 'b', workout_date: '2026-10-02', workout_type_id: 'custom-b' };
  const other = { ...a, id: 'other', workout_date: '2026-10-03', workout_type_id: null };
  expect(
    sessionTemplateFor([a, b, other], 'other', '2026-10-04', 'kg', 'custom-a')?.sourceWorkout.id,
  ).toBe('a');
  expect(sessionTemplateFor([a, b, other], 'other', '2026-10-04')?.sourceWorkout.id).toBe('other');
  expect(sessionTemplateFor([b, other], 'other', '2026-10-04', 'kg', 'custom-a')).toBeNull();
});

describe('training summary helpers', () => {
  it('finds week starts for Monday and Sunday weeks', () => {
    expect(weekStartFor('2026-10-06', 1)).toBe('2026-10-05');
    expect(weekStartFor('2026-10-05', 1)).toBe('2026-10-05');
    expect(weekStartFor('2026-10-06', 0)).toBe('2026-10-04');
  });

  it('totals working sets and volume per week, excluding warmups and future workouts', () => {
    const future = workout('future', '2026-10-09', 'push', [
      { exercise: row, sets: [trackedSet(50, 10)] },
    ]);
    const weeks = weeklyTrainingTotals([...workouts, future], '2026-10-06', 1, 3);

    expect(weeks.map((week) => week.weekStart)).toEqual(['2026-09-21', '2026-09-28', '2026-10-05']);
    expect(weeks[2]).toMatchObject({ workouts: 1, sets: 1, volumeKg: 875 });
    expect(weeks[1]).toMatchObject({ workouts: 1, sets: 4, volumeKg: 2885 });
    expect(weeks[0]).toMatchObject({ workouts: 1, sets: 1 });
  });

  it('counts cardio sessions per week, including cardio after strength', () => {
    const bike = exercise('bike', 'Bike', 'cardio');
    const treadmill = exercise('treadmill', 'Treadmill', 'cardio');
    const cardioSet = (seconds: number | null, completed = true) =>
      trackedSet(0, 0, { weight_kg: null, reps: null, duration_seconds: seconds, completed });
    const sessions = [
      // Cardio-only workout: one session.
      workout('c1', '2026-10-06', 'cardio', [{ exercise: bike, sets: [cardioSet(1800)] }]),
      // Strength plus two cardio movements; one is under a minute and one is not completed.
      workout('c2', '2026-10-05', 'lower', [
        { exercise: squat, sets: [trackedSet(100, 5)] },
        { exercise: treadmill, sets: [cardioSet(600), cardioSet(900)] },
        { exercise: bike, sets: [cardioSet(45)] },
        { exercise: bike, sets: [cardioSet(1200, false)] },
      ]),
      workout('c3', '2026-09-30', 'pull', [{ exercise: row, sets: [trackedSet(68, 10)] }]),
    ];
    const weeks = weeklyTrainingTotals(sessions, '2026-10-06', 1, 2);

    expect(weeks.map((week) => week.cardioSessions)).toEqual([0, 2]);
    // The cardio-only workout is a cardio session, so Workouts and Cardio sessions add up.
    expect(weeks.map((week) => week.workouts)).toEqual([1, 1]);
  });

  it('averages body weight per week and leaves empty weeks null', () => {
    const entries = [
      { measurement_date: '2026-10-06', weight_kg: 80 },
      { measurement_date: '2026-10-05', weight_kg: 81 },
      { measurement_date: '2026-09-17', weight_kg: 83 },
      { measurement_date: '2026-09-10', weight_kg: 90 },
      { measurement_date: '2026-10-09', weight_kg: 70 },
    ];

    expect(weeklyBodyweightAverages(entries, '2026-10-06', 1, 4)).toEqual([83, null, null, 80.5]);
    expect(weeklyBodyweightAverages([], '2026-10-06', 1, 2)).toEqual([null, null]);
  });

  it('builds a week-by-day training grid ending in the current week', () => {
    const grid = trainingDayGrid(workouts, '2026-10-06', 1, 2);

    expect(grid).toHaveLength(2);
    expect(grid[0][0].date).toBe('2026-09-28');
    expect(grid[1][0]).toMatchObject({ date: '2026-10-05', sets: 1, categories: ['lower'] });
    expect(grid[1][2].future).toBe(true);
    expect(grid[0][5]).toMatchObject({ date: '2026-10-03', sets: 4 });
  });

  it('chooses clean 1/2/5 axis ticks', () => {
    expect(niceTicks(114.9, 159.3)).toEqual([110, 120, 130, 140, 150, 160]);
    expect(niceTicks(80.3, 84.6)).toEqual([80, 81, 82, 83, 84, 85]);
    expect(niceTicks(0, 150, 3)).toEqual([0, 50, 100, 150]);
  });

  it('names imported workouts by their type', () => {
    expect(workoutDisplayName({ name: 'Imported workout · 2026-10-05', category: 'lower' })).toBe(
      'Lower body',
    );
    expect(workoutDisplayName({ name: 'Heavy pulls', category: 'pull' })).toBe('Heavy pulls');
  });

  it('shows saved and imported mixed sessions in movement order without rewriting history', () => {
    const bike = { ...exercise('bike', 'Exercise bike', 'cardio'), category: 'cardio' as const };
    const bench = exercise('bench', 'Bench press');
    const saved = workout(
      'mixed',
      '2026-10-28',
      'upper',
      [
        { exercise: bike, sets: [trackedSet(0, 0)] },
        { exercise: bench, sets: [trackedSet(80, 8)] },
      ],
      'Upper body + Cardio workout',
    );
    expect(workoutDisplayName(saved)).toBe('Cardio + Upper body workout');
    expect(saved.name).toBe('Upper body + Cardio workout');
    expect(workoutDisplayName({ ...saved, movements: [...saved.movements].reverse() })).toBe(
      'Upper body + Cardio workout',
    );
    expect(workoutDisplayName({ ...saved, name: 'Imported workout · 2026-10-28' })).toBe(
      'Cardio + Upper body',
    );
  });

  it('templates the next session from the newest workout of that type', () => {
    const template = sessionTemplateFor(workouts, 'pull', '2026-10-06');

    expect(template?.sourceWorkout.id).toBe('w2');
    expect(template?.exercises.map((item) => item.exercise.name)).toEqual([
      'Deadlift',
      'Seated Cable Row',
    ]);
    expect(template?.exercises[0].topSet).toMatchObject({ weight_kg: 157.5, reps: 5 });
    expect(sessionTemplateFor(workouts, 'push', '2026-10-06')).toBeNull();
  });

  it('converts template summaries when the unit changes and preserves the canonical source sets', () => {
    const before = structuredClone(workouts);
    const kg = sessionTemplateFor(workouts, 'pull', '2026-10-06', 'kg');
    const pounds = sessionTemplateFor(workouts, 'pull', '2026-10-06', 'lb');
    const kgAgain = sessionTemplateFor(workouts, 'pull', '2026-10-06', 'kg');

    expect(kg?.exercises[0].summary).toBe('157.5 kg × 5');
    expect(pounds?.exercises[0].summary).toBe('347.2 lb × 5');
    expect(pounds?.exercises[0].topSet?.weight_kg).toBe(157.5);
    expect(pounds?.sourceWorkout).toBe(kg?.sourceWorkout);
    expect(kgAgain?.exercises.map((item) => item.summary)).toEqual(
      kg?.exercises.map((item) => item.summary),
    );
    expect(workouts).toEqual(before);
  });

  it('keeps cardio duration and distance in their own units in a pound template', () => {
    const cardio = workout('cardio-template', '2026-10-05', 'cardio', [
      {
        exercise: exercise('bike', 'Bike', 'cardio'),
        sets: [
          trackedSet(0, 0, {
            weight_kg: null,
            reps: null,
            duration_seconds: 1800,
            distance_km: 4.8,
          }),
        ],
      },
    ]);
    expect(sessionTemplateFor([cardio], 'cardio', '2026-10-06', 'lb')?.exercises[0].summary).toBe(
      '30 min · 4.8 km',
    );
  });

  it('collapses repeated sets for the last-session summary', () => {
    expect(compactSetSummary(workouts[1].movements[0].sets)).toBe('157.5×5 ×2, 157.5×4');
    expect(compactSetSummary(workouts[0].movements[0].sets)).toBe('125×7');
  });

  it('groups history by week with labels relative to today', () => {
    const groups = groupWorkoutsByWeek(workouts, 1);

    expect(groups.map((group) => [group.weekStart, group.workouts.length])).toEqual([
      ['2026-10-05', 1],
      ['2026-09-28', 1],
      ['2026-09-21', 1],
    ]);
    expect(weekGroupLabel('2026-10-05', '2026-10-06', 1)).toBe('This week');
    expect(weekGroupLabel('2026-09-28', '2026-10-06', 1)).toBe('Last week');
    expect(weekGroupLabel('2026-09-21', '2026-10-06', 1)).toBe('21–27 Sep');
  });

  it('defaults progress to the most-trained strength exercise', () => {
    expect(mostTrainedExerciseId(workouts, '2026-10-06')).toBe('deadlift');
  });

  it('keeps the best point per week for strength trends', () => {
    const points = [
      { workout_date: '2026-09-30', value: 151 },
      { workout_date: '2026-10-03', value: 120 },
      { workout_date: '2026-10-05', value: 154 },
    ];
    expect(weeklyBestPoints(points, (point, best) => point.value > best.value)).toEqual([
      { workout_date: '2026-09-30', value: 151 },
      { workout_date: '2026-10-05', value: 154 },
    ]);
  });

  it('surfaces weight and volume records and ignores legacy estimated 1RM records', () => {
    const record = (
      id: string,
      date: string,
      type: PersonalRecord['record_type'],
    ): PersonalRecord => ({
      id,
      exercise_id: 'squat',
      workout_id: 'w3',
      set_id: `set-${id}`,
      achieved_date: date,
      record_type: type,
      value: 100,
      unit: 'kg',
      normalized_weight: null,
      formula: null,
      exercise_name: 'Back Squat',
    });
    const records = [
      record('a', '2026-09-01', 'weight'),
      record('b', '2026-10-05', 'reps_at_weight'),
      record('c', '2026-10-05', 'weight'),
      record('d', '2026-10-05', 'estimated_1rm'),
    ];
    expect(recentRecords(records, 2).map((item) => item.id)).toEqual(['c', 'b']);
  });
});

describe('groupByYear', () => {
  it('splits newest-first sessions into year runs', () => {
    const dates = ['2026-03-12', '2025-09-14', '2024-02-14', '2024-02-11', '2023-12-28'];
    expect(groupByYear(dates, (date) => date)).toEqual([
      { year: '2026', items: ['2026-03-12'] },
      { year: '2025', items: ['2025-09-14'] },
      { year: '2024', items: ['2024-02-14', '2024-02-11'] },
      { year: '2023', items: ['2023-12-28'] },
    ]);
  });

  it('returns no groups for an empty list', () => {
    expect(groupByYear([], (date: string) => date)).toEqual([]);
  });
});

describe('Up next set labels', () => {
  const pullUp = { ...exercise('pull-up', 'Pull-up'), equipment: 'Bodyweight' };
  const planned = (weight: number | null, reps = 6) => ({
    ...trackedSet(0, reps),
    weight_kg: weight,
    completed: false,
  });

  it('uses the newest top set for a planned exercise without a weight', () => {
    const latest = latestTopSets(workouts, '2026-10-06');
    expect(
      upNextSetLabel(
        {
          exercise: squat,
          topSet: planned(null),
          plannedSets: [
            { reps: 6, weight_kg: null },
            { reps: 6, weight_kg: null },
          ] as never,
          summary: '2 sets',
        },
        latest.get('squat'),
      ),
    ).toEqual({ text: '125×7', title: '125 kg × 7' });
  });

  it('keeps a planned weight, and shows sets and target reps before any history', () => {
    expect(
      upNextSetLabel({ exercise: squat, topSet: planned(100), summary: '100 kg × 6' }, undefined),
    ).toEqual({ text: '100×6', title: '100 kg × 6' });
    expect(
      upNextSetLabel(
        {
          exercise: squat,
          topSet: planned(null),
          plannedSets: [{}, {}, {}] as never,
          repRange: { min: 8, max: 12 },
          summary: '3 sets',
        },
        undefined,
      ),
    ).toEqual({ text: '3×8–12', title: '3 sets of 8–12 reps' });
  });

  it('shows reps for bodyweight sets instead of 0 kg', () => {
    const latest = latestTopSets(
      [workout('bw', '2026-10-01', 'pull', [{ exercise: pullUp, sets: [trackedSet(0, 9)] }])],
      '2026-10-06',
    );
    expect(
      upNextSetLabel(
        { exercise: pullUp, topSet: planned(null), summary: '3 sets' },
        latest.get('pull-up'),
      ),
    ).toEqual({ text: '9 reps', title: '9 reps' });
    expect(setLabel(trackedSet(0, 9))).toBe('9 reps');
    expect(setLabel(trackedSet(60, 9))).toBe('60 kg × 9');
  });

  it('ignores workouts after today when finding the latest set', () => {
    const latest = latestTopSets(workouts, '2026-10-04');
    expect(latest.has('squat')).toBe(false);
    expect(latest.get('deadlift')?.weight_kg).toBe(157.5);
  });
});

describe('PR counts, workout counts and session list totals', () => {
  const pr = (
    id: string,
    setId: string,
    type: PersonalRecord['record_type'],
    workoutId = 'w1',
    date = '2026-10-05',
  ): PersonalRecord => ({
    id,
    exercise_id: 'squat',
    workout_id: workoutId,
    set_id: setId,
    achieved_date: date,
    record_type: type,
    value: type === 'relative_strength' ? 1.5 : 120,
    unit: type === 'relative_strength' ? '× BW' : 'kg',
    normalized_weight: 120,
    formula: null,
    exercise_name: 'Back Squat',
  });

  it('counts a set with a weight and a relative-strength PR once', () => {
    const records = [
      pr('a', 'set-1', 'weight'),
      pr('b', 'set-1', 'relative_strength'),
      pr('c', 'set-2', 'reps_at_weight'),
      pr('d', 'set-3', 'relative_strength', 'w2'),
      pr('e', 'set-4', 'estimated_1rm'),
    ];

    // A set without a known bodyweight earns an estimated 1RM record, which counts too.
    expect(prSetCount(records)).toBe(4);
    expect(Object.fromEntries(recordCountsByWorkout(records))).toEqual({ w1: 3, w2: 1 });
    // The set is listed by its weight PR; its ratio PR does not repeat it.
    expect(recentRecords(records, 10).map((record) => record.id)).toEqual(['a', 'c', 'd', 'e']);
  });

  it('counts cardio sessions in week headers, in workouts too, without cardio sets', () => {
    const treadmill = exercise('treadmill', 'Treadmill', 'cardio');
    const cardio = (id: string, date: string) =>
      workout(id, date, 'cardio', [
        {
          exercise: treadmill,
          sets: [trackedSet(0, 0, { weight_kg: null, reps: null, duration_seconds: 1800 })],
        },
      ]);
    const [week] = groupWorkoutsByWeek(
      [
        cardio('c1', '2026-10-07'),
        workout('s1', '2026-10-06', 'lower', [
          { exercise: squat, sets: [trackedSet(100, 5), trackedSet(100, 5)] },
          // A finisher keeps the workout a strength workout, but its entry is not a set.
          {
            exercise: treadmill,
            sets: [trackedSet(0, 0, { weight_kg: null, reps: null, duration_seconds: 600 })],
          },
        ]),
        cardio('c2', '2026-10-05'),
      ],
      1,
    );

    // As Home and the weekly review count them: the workout's finisher is a session too.
    expect(week).toMatchObject({ strengthWorkouts: 1, cardioSessions: 3, sets: 2 });
    expect(weekGroupSummary(week)).toBe('1 workout · 3 cardio · 2 sets · 1.0 t');
    // So the rows add up to the heading.
    expect(loggedTotals(null, null, week.workouts)).toBe('1 workout · 3 cardio logged');
    expect(weekGroupSummary({ ...week, strengthWorkouts: 0, sets: 0, volumeKg: 0 })).toBe(
      '3 cardio',
    );
    expect(isStrengthWorkout(workout('empty', '2026-10-05', 'lower', []))).toBe(true);
  });

  it('counts cardio older apps saved without a workout in its week, on Home and Training', () => {
    const lift = workout('s1', '2026-10-06', 'lower', [
      { exercise: squat, sets: [trackedSet(100, 5)] },
    ]);
    // One this week, one in a week with nothing else, one after today.
    const dates = ['2026-09-23', '2026-10-05', '2026-10-09'];
    const totals = weeklyTrainingTotals([lift], '2026-10-07', 1, 3, dates);
    expect(totals.map((week) => week.cardioSessions)).toEqual([1, 0, 1]);
    const groups = groupWorkoutsByWeek([lift], 1, dates.slice(0, 2));
    expect(groups.map((group) => weekGroupSummary(group))).toEqual([
      '1 workout · 1 cardio · 1 set · 0.5 t',
    ]);
  });

  it("heads Training with Home's two totals, not their sum", () => {
    const history = {
      total_workouts: 3,
      strength_workouts: 1,
      first_workout_date: '2026-10-05',
      last_workout_date: '2026-10-07',
      has_sample_workouts: false,
    };
    const lift = workout('s1', '2026-10-06', 'lower', [
      { exercise: squat, sets: [trackedSet(100, 5)] },
    ]);
    const walk = workout('c1', '2026-10-07', 'cardio', [
      {
        exercise: exercise('treadmill', 'Treadmill', 'cardio'),
        sets: [trackedSet(0, 0, { weight_kg: null, reps: null, duration_seconds: 1800 })],
      },
    ]);
    expect(loggedTotals(history, 2, [walk, lift])).toBe('1 workout · 2 cardio logged');
    expect(loggedTotals({ ...history, strength_workouts: 0 }, 2, [])).toBe('2 cardio logged');
    expect(loggedTotals({ ...history, strength_workouts: 3 }, 0, [])).toBe('3 workouts logged');
    expect(loggedTotals(null, null, [])).toBe('0 workouts logged');
    // Workouts the summary doesn't include yet.
    expect(loggedTotals(null, null, [walk, lift])).toBe('1 workout · 1 cardio logged');
    expect(loggedTotals({ ...history, strength_workouts: 1652 }, 1204, [])).toBe(
      '1,652 workouts · 1,204 cardio logged',
    );
    // A server that only sends the sum.
    expect(loggedTotals({ ...history, strength_workouts: undefined }, 2, [])).toBe(
      '3 workouts logged',
    );
  });

  it('formats every session volume in a list in one unit', () => {
    expect([950, 4907, 13_512].map((kg) => formatListVolume(kg))).toEqual([
      '1.0 t',
      '4.9 t',
      '13.5 t',
    ]);
    expect(formatListVolume(4907, 'lb')).toBe('10,818 lb');
  });

  it('does not make a set with a missed rep the top set', () => {
    const missed = trackedSet(122.5, 3, { failed: true, target_reps: 4 });
    const madeTarget = trackedSet(125, 4, { failed: true, target_reps: 4 });

    expect(topWorkingSet([trackedSet(112.5, 6), trackedSet(112.5, 4), missed])?.weight_kg).toBe(
      112.5,
    );
    // A set marked as attempted that still reached its target counts, as it does for PRs.
    expect(topWorkingSet([trackedSet(112.5, 6), madeTarget])?.weight_kg).toBe(125);
    // With nothing else logged, the attempted set still shows.
    expect(topWorkingSet([missed])?.weight_kg).toBe(122.5);
  });

  it("takes the least help as an assisted lift's latest top set", () => {
    const pullUp = { ...exercise('pull-up', 'Assisted Pull-up'), equipment: null };
    const sets = [trackedSet(40, 8), trackedSet(20, 8), trackedSet(55, 8)];
    const saved = workout('w', '2026-10-28', 'pull', [{ exercise: pullUp, sets }]);
    expect(latestTopSets([saved], '2026-10-29').get('pull-up')).toBe(sets[1]);
  });

  it('takes the set with the least help as the top set of an assisted lift', () => {
    const sets = [trackedSet(40, 8), trackedSet(20, 6), trackedSet(20, 8), trackedSet(55, 8)];
    expect(topWorkingSet(sets, 'help')).toBe(sets[2]);
    expect(topWorkingSet(sets)).toBe(sets[3]);
  });
});
