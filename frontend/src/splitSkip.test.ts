import { describe, expect, it } from 'vitest';
import shared from './splitPlaceCases.json';
import { splitDayName, splitPlaceOn, splitSkipMessage, splitSkipMove } from './splitSkip';
import type {
  DashboardData,
  RoutineDay,
  SplitProgression,
  TrainingSplit,
  WorkoutRecommendation,
  WorkoutType,
} from './types';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';

const today = '2026-11-22';
// A calendar split that started today: Upper today, then Lower, then a rest day.
const split: TrainingSplit = {
  name: 'Upper / Lower',
  enabled: true,
  start_date: today,
  progression: 'calendar',
  steps: [{ workout_type_id: 'upper' }, { workout_type_id: 'lower' }, { workout_type_id: null }],
};
const recommendation = {
  category: 'upper',
  session_name: 'Upper body',
  split_name: 'Upper / Lower',
} as WorkoutRecommendation;

describe('skipping a split day', () => {
  it("moves from Up next's split day to the next workout day", () => {
    const move = splitSkipMove(split, recommendation, false, today);
    expect(move).toEqual({ split, from: 0, to: 1 });
    expect(splitSkipMessage(move!, DEFAULT_WORKOUT_TYPES)).toBe(
      'Skipped Upper body · Lower body is up next',
    );
  });

  it('offers no skip without a split day to skip', () => {
    expect(splitSkipMove(null, recommendation, false, today)).toBeNull();
    expect(splitSkipMove({ ...split, enabled: false }, recommendation, false, today)).toBeNull();
    expect(splitSkipMove(split, { ...recommendation, split_name: null }, false, today)).toBeNull();
    expect(splitSkipMove(split, recommendation, true, today)).toBeNull();
    expect(
      splitSkipMove(split, { ...recommendation, scheduled_date: '2026-11-23' }, false, today),
    ).toBeNull();
    // A split with one workout day has nowhere to skip to.
    const single = { ...split, steps: [{ workout_type_id: 'upper' }, { workout_type_id: null }] };
    expect(splitSkipMove(single, recommendation, false, today)).toBeNull();
  });

  it('names split days', () => {
    expect(splitDayName(split, 1, DEFAULT_WORKOUT_TYPES)).toBe('Lower body');
    expect(splitDayName(split, 2, DEFAULT_WORKOUT_TYPES)).toBe('rest day');
    expect(
      splitDayName({ ...split, steps: [{ workout_type_id: 'gone' }] }, 0, DEFAULT_WORKOUT_TYPES),
    ).toBe('workout');
  });
});

describe('the split after a move, worked out on the device', () => {
  const arms = { id: 'arms', name: 'Arms', color: '#123456', is_custom: true } as WorkoutType;
  /** As the server's test writes it, so both read the same cases. */
  const named = (item: WorkoutRecommendation | null | undefined): unknown =>
    item
      ? {
          category: item.category,
          session_name: item.session_name,
          reason: item.reason,
          types: item.needs_split_update
            ? null
            : [item.workout_type, ...(item.extra_workout_types ?? [])].flatMap((type) =>
                type ? [type.name] : [],
              ),
          scheduled_date: item.scheduled_date,
          is_rest_day: item.is_rest_day,
          needs_split_update: item.needs_split_update,
          next: named(item.next_training_day),
        }
      : null;
  const written = (item: Record<string, unknown> | undefined): unknown =>
    item
      ? {
          types: null,
          is_rest_day: false,
          needs_split_update: false,
          ...item,
          next: written(item.next as Record<string, unknown> | undefined),
        }
      : null;

  // backend/tests/test_split_place_cases.py checks the server against the same cases.
  it.each(shared.cases)('$name', (item) => {
    const removed = item.removed ?? [];
    const types = [...DEFAULT_WORKOUT_TYPES, { ...arms, archived: removed.includes('Arms') }];
    const follows = item.progression === 'workouts';
    const before: TrainingSplit = {
      name: 'My split',
      enabled: true,
      start_date: shared.today,
      progression: item.progression as SplitProgression,
      steps: item.split.map((day: string[]) => {
        const [first = null, ...extra] = day.map((id) => (id === 'Arms' ? arms.id : id));
        return { workout_type_id: first, extra_workout_type_ids: extra };
      }),
      next_step: follows ? (item.logged ? 1 : 0) : null,
      next_date: follows ? (item.logged ? item.next_date : shared.today) : null,
      shift: null,
    };
    const home = { recommendation, training_split: before } as DashboardData;
    const place = splitPlaceOn(home, before, item.step, types, shared.today);
    expect(named(place.recommendation)).toEqual(written(item.upNext));
    expect(place.training_split).toEqual({
      ...before,
      next_step: item.next_step ?? null,
      next_date: item.next_date ?? null,
      shift: item.shift,
    });
  });

  it("starts the new day with the split's own exercises, when they came with Home", () => {
    const day = (workout_type_id: string | null) =>
      ({ workout_type_id, workout_type: null, movements: [] }) as RoutineDay;
    const days = [day('upper'), day('lower'), day(null)];
    const on = (step: number, split_routine_days?: RoutineDay[]) =>
      splitPlaceOn(
        { recommendation, training_split: split, split_routine_days } as DashboardData,
        split,
        step,
        DEFAULT_WORKOUT_TYPES,
        today,
      ).recommendation;
    expect(on(1, days).routine_day).toBe(days[1]);
    expect(on(2, days)).toMatchObject({ routine_day: null });
    expect(on(2, days).next_training_day?.routine_day).toBe(days[0]);
    // A day the routine no longer plans, a split without a routine, and an older server.
    expect(on(1, [days[0], day('cardio'), days[2]]).routine_day).toBeNull();
    expect(on(1, []).routine_day).toBeNull();
    expect(on(1).routine_day).toBeNull();
  });
});
