import { expect, it } from 'vitest';
import type { RoutineDay, TrainingSplit, WorkoutRecommendation, WorkoutType } from './types';
import { upNextToday } from './upNextToday';

const type = (id: string, overrides: Partial<WorkoutType> = {}) =>
  ({ id, name: id, is_custom: false, ...overrides }) as WorkoutType;
const types = [type('upper'), type('lower'), type('cardio'), type('arms', { is_custom: true })];
const split: TrainingSplit = {
  name: 'My split',
  enabled: true,
  progression: 'calendar',
  start_date: '2026-12-21',
  steps: [
    { workout_type_id: 'upper' },
    { workout_type_id: 'upper' },
    { workout_type_id: 'lower', extra_workout_type_ids: ['cardio'] },
    { workout_type_id: null },
    { workout_type_id: 'arms' },
  ],
};
/** Up next as the server sent it on Monday 21 December, the split's first day. */
const monday = {
  category: 'upper',
  session_name: 'upper workout',
  rotation_next: 'upper',
  reason: 'Day 1 of your 5-day My split cycle.',
  muscle_frequency: [],
  workout_type: types[0],
  is_rest_day: false,
  needs_split_update: false,
  scheduled_date: '2026-12-21',
  split_name: 'My split',
  routine_day: { workout_type_id: 'upper', workout_type: types[0], movements: [] },
} as WorkoutRecommendation;
const on = (date: string, plan: TrainingSplit | null = split, catalog = types) =>
  upNextToday(monday, plan, catalog, `2026-12-${date}`)!;

it('moves a By date split on to today, as the server would', () => {
  expect(on('22')).toMatchObject({
    category: 'upper',
    scheduled_date: '2026-12-22',
    reason: 'Day 2 of your 5-day My split cycle.',
    // Tuesday is another day of the routine, so Monday's exercises are not its plan.
    routine_day: null,
  });
  expect(on('23')).toMatchObject({
    category: 'lower',
    session_name: 'lower workout',
    workout_type: { id: 'lower' },
    extra_workout_types: [{ id: 'cardio' }],
  });
  expect(on('25')).toMatchObject({ category: 'other', workout_type: { id: 'arms' } });
  // A cycle later it is the kept day again, with its own plan.
  expect(on('26')).toMatchObject({
    scheduled_date: '2026-12-26',
    routine_day: monday.routine_day,
  });
});

it('names the rest day, and the next training day a workout then trains', () => {
  expect(on('24')).toMatchObject({
    session_name: 'Rest day',
    is_rest_day: true,
    workout_type: null,
    scheduled_date: '2026-12-24',
    next_training_day: {
      is_rest_day: false,
      scheduled_date: '2026-12-25',
      workout_type: { id: 'arms' },
    },
  });
});

it('keeps the exercises of the next training day it was sent on a rest day', () => {
  const armsDay = { workout_type_id: 'arms', workout_type: types[3], movements: [] };
  const rest: WorkoutRecommendation = {
    ...monday,
    workout_type: null,
    is_rest_day: true,
    scheduled_date: '2026-12-24',
    routine_day: null,
    next_training_day: { ...monday, scheduled_date: '2026-12-25', routine_day: armsDay },
  };
  const after = (date: string) => upNextToday(rest, split, types, date)!;
  expect(after('2026-12-25')).toMatchObject({
    is_rest_day: false,
    workout_type: { id: 'arms' },
    routine_day: armsDay,
  });
  expect(after('2026-12-26')).toMatchObject({ category: 'upper', routine_day: null });
});

it("starts a later day with the split's own exercises, sent with Home", () => {
  const days = split.steps.map(
    ({ workout_type_id }) => ({ workout_type_id, workout_type: null, movements: [] }) as RoutineDay,
  );
  const later = (date: string) => upNextToday(monday, split, types, `2026-12-${date}`, days)!;
  expect(later('22').routine_day).toBe(days[1]);
  expect(later('24').next_training_day?.routine_day).toBe(days[4]);
});

it('follows a skip, and asks to update a day whose type was removed', () => {
  const skipped = { ...split, shift: { from_date: '2026-12-22', step: 2 } };
  expect(on('22', skipped)).toMatchObject({ workout_type: { id: 'lower' } });
  const removed = types.map((item) => (item.id === 'cardio' ? { ...item, archived: true } : item));
  expect(on('23', split, removed as WorkoutType[])).toMatchObject({
    needs_split_update: true,
    session_name: 'Update your split',
    workout_type: null,
  });
});

it('keeps the answer of the server for anything else', () => {
  // Asked today, or for a split that starts later.
  expect(on('21')).toBe(monday);
  expect(on('20')).toBe(monday);
  // A split that follows workouts depends on what other devices logged.
  expect(on('23', { ...split, progression: 'workouts' })).toBe(monday);
  expect(on('23', { ...split, enabled: false })).toBe(monday);
  expect(on('23', null)).toBe(monday);
  // The workout types are not read yet.
  expect(on('23', split, [])).toBe(monday);
  const noSplit = { ...monday, split_name: null };
  expect(upNextToday(noSplit, split, types, '2026-12-23')).toBe(noSplit);
  expect(upNextToday(null, split, types, '2026-12-23')).toBeNull();
});
