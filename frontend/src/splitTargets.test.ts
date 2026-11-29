import { describe, expect, it } from 'vitest';
import {
  CARDIO_ROW,
  contributorShare,
  exerciseMuscleParts,
  exerciseMuscles,
  formatVolume,
  movementRowValue,
  plannedWeeklyVolume,
  splitRowContributors,
  splitVolumeRows,
  targetStatus,
  volumeRowGap,
} from './splitTargets';
import type { Exercise, RoutineDay, RoutineSet } from './types';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';

const exercise = (patch: Partial<Exercise>): Exercise => ({
  id: 'bench',
  name: 'Bench press',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest',
  equipment: null,
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
  ...patch,
});
const set = (patch: Partial<RoutineSet> = {}): RoutineSet => ({
  reps: 8,
  weight_kg: null,
  duration_seconds: null,
  distance_km: null,
  rest_seconds: null,
  set_type: 'normal',
  ...patch,
});
const [upper, lower] = DEFAULT_WORKOUT_TYPES;
const day = (movements: RoutineDay['movements']): RoutineDay => ({
  workout_type_id: upper.id,
  workout_type: upper,
  movements,
});
const rest: RoutineDay = { workout_type_id: null, workout_type: null, movements: [] };

const bench = exercise({
  muscle_set_credits: [
    { muscle_name: 'Chest', sets: 1 },
    { muscle_name: 'Triceps', sets: 0.5 },
  ],
});
const squat = exercise({ id: 'squat', name: 'Squat', category: 'lower', muscle_group: 'Quads' });
const walk = exercise({ id: 'walk', name: 'Incline walk', category: 'cardio', kind: 'cardio' });

describe('plannedWeeklyVolume', () => {
  it('counts working sets with part credits for a seven-day cycle', () => {
    const week = [
      day([
        {
          exercise_id: bench.id,
          exercise: bench,
          sets: [set({ set_type: 'warmup' }), set(), set(), set({ set_type: 'drop' })],
        },
      ]),
      ...Array.from({ length: 6 }, () => rest),
    ];
    const volume = plannedWeeklyVolume(week);
    expect(volume.cycleDays).toBe(7);
    expect(volume.muscles).toEqual([
      { muscle: 'Chest', sets: 3 },
      { muscle: 'Triceps', sets: 1.5 },
    ]);
    expect(volume.cardioMinutes).toBe(0);
  });

  it('averages a cycle that does not line up with a week, in head-to-toe order', () => {
    const volume = plannedWeeklyVolume([
      day([{ exercise_id: bench.id, exercise: bench, sets: [set(), set(), set(), set()] }]),
      {
        workout_type_id: lower.id,
        workout_type: lower,
        movements: [{ exercise_id: squat.id, exercise: squat, sets: [set(), set()] }],
      },
      day([{ exercise_id: walk.id, exercise: walk, sets: [set({ duration_seconds: 2700 })] }]),
      rest,
    ]);
    expect(volume.muscles).toEqual([
      { muscle: 'Chest', sets: 7 },
      { muscle: 'Triceps', sets: 3.5 },
      { muscle: 'Quads', sets: 3.5 },
    ]);
    expect(volume.cardioMinutes).toBeCloseTo(78.75);
  });

  it('falls back to the main muscle for exercises without detailed credits', () => {
    const custom = exercise({
      id: 'custom',
      muscle_group: ' Forearms ',
      muscle_set_credits: undefined,
    });
    expect(
      plannedWeeklyVolume([day([{ exercise_id: custom.id, exercise: custom, sets: [set()] }])])
        .muscles,
    ).toEqual([{ muscle: 'Forearms', sets: 7 }]);
  });

  it('lists the neck groups above the chest, front to side to back', () => {
    const neck = (id: string, muscle: string) =>
      exercise({
        id,
        name: id,
        category: 'upper',
        muscle_group: muscle,
        muscle_set_credits: [{ muscle_name: muscle, sets: 1 }],
      });
    const movements = [
      bench,
      neck('extension', 'Neck extensors'),
      neck('lateral', 'Lateral neck flexors'),
      neck('flexion', 'Neck flexors'),
    ].map((item) => ({ exercise_id: item.id, exercise: item, sets: [set()] }));
    expect(plannedWeeklyVolume([day(movements)]).muscles.map((item) => item.muscle)).toEqual([
      'Neck flexors',
      'Lateral neck flexors',
      'Neck extensors',
      'Chest',
      'Triceps',
    ]);
  });

  it('ignores movements left on a day changed to rest', () => {
    expect(
      plannedWeeklyVolume([
        { ...rest, movements: [{ exercise_id: bench.id, exercise: bench, sets: [set()] }] },
      ]).muscles,
    ).toEqual([]);
  });
});

describe('targetStatus', () => {
  it('marks met, close and under targets using the displayed value', () => {
    expect(targetStatus(10, 10)).toBe('met');
    expect(targetStatus(9.96, 10)).toBe('met');
    expect(targetStatus(7, 10)).toBe('close');
    expect(targetStatus(6.9, 10)).toBe('under');
    expect(formatVolume(8.75)).toBe('8.8');
    expect(formatVolume(7)).toBe('7');
  });
});

describe('splitRowContributors', () => {
  const split = [
    day([
      { exercise_id: squat.id, exercise: squat, sets: [set()] },
      {
        exercise_id: bench.id,
        exercise: bench,
        sets: [set({ set_type: 'warmup' }), set(), set()],
      },
    ]),
    { ...rest, movements: [{ exercise_id: bench.id, exercise: bench, sets: [set()] }] },
    day([
      { exercise_id: bench.id, exercise: bench, sets: [set()] },
      { exercise_id: walk.id, exercise: walk, sets: [set({ duration_seconds: 1800 })] },
    ]),
  ];

  it('lists the exercises that train a muscle, with weekly shares that add up to its row', () => {
    // Three-day cycle: each session repeats 7/3 times a week. Rest days don't count.
    const triceps = splitRowContributors(split, 'Triceps');
    expect(triceps.map(({ day: d, movement }) => [d, movement])).toEqual([
      [0, 1],
      [2, 0],
    ]);
    expect(triceps[0].weekly).toBeCloseTo((2 * 0.5 * 7) / 3);
    expect(triceps[1].weekly).toBeCloseTo((0.5 * 7) / 3);
    const row = plannedWeeklyVolume(split).muscles.find((item) => item.muscle === 'Triceps')!;
    expect(triceps.reduce((total, item) => total + item.weekly, 0)).toBeCloseTo(row.sets);
    expect(splitRowContributors(split, 'Hamstrings')).toEqual([]);
  });

  it('lists cardio by planned minutes', () => {
    expect(splitRowContributors(split, CARDIO_ROW)).toEqual([
      { day: 2, movement: 1, weekly: (30 * 7) / 3 },
    ]);
    expect(movementRowValue({ exercise_id: walk.id, exercise: walk, sets: [set()] }, 'Chest')).toBe(
      0,
    );
  });

  it('counts working-set credits for one session of an exercise', () => {
    const movement = split[0].movements[1];
    expect(movementRowValue(movement, 'Chest')).toBe(2);
    expect(movementRowValue(movement, 'Triceps')).toBe(1);
    expect(movementRowValue(movement, CARDIO_ROW)).toBe(0);
  });
});

describe('volume row details', () => {
  it('describes the gap to a goal and each share as shown', () => {
    const volume = splitVolumeRows(
      [day([{ exercise_id: bench.id, exercise: bench, sets: [set()] }]), rest, rest],
      7,
      undefined,
      150,
    );
    const [chest, triceps] = volume.rows;
    // One set every three days is 2.3 sets a week, shown as 2.3 of 7.
    expect(volumeRowGap(chest)).toBe('4.7 short');
    expect(volumeRowGap(triceps)).toBe('5.8 short');
    expect(volumeRowGap({ ...chest, value: 7, status: 'met' })).toBe('On target');
    expect(volumeRowGap({ ...chest, goal: null, status: null })).toBeNull();
    expect(volumeRowGap(volume.cardio!)).toBe('150 min short');
    expect(volumeRowGap({ ...volume.cardio!, value: 149.4, status: 'close' })).toBe('1 min short');
    expect(contributorShare(chest, 7 / 3)).toBe('+2.3');
    expect(contributorShare(volume.cardio!, 140)).toBe('+140 min');
  });

  it("puts the chosen muscle first in an exercise's muscle line", () => {
    expect(exerciseMuscleParts(bench, 'Triceps')).toEqual({ lead: 'Triceps ½', rest: 'Chest' });
    expect(exerciseMuscleParts(bench, 'Quads')).toEqual({ lead: null, rest: 'Chest · Triceps ½' });
    expect(exerciseMuscleParts(walk, CARDIO_ROW)).toEqual({ lead: 'Cardio', rest: '' });
    expect(exerciseMuscleParts(walk, null)).toEqual({ lead: null, rest: 'Cardio' });
    expect(exerciseMuscles(bench)).toBe('Chest · Triceps ½');
  });
});
