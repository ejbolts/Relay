import { describe, expect, it } from 'vitest';
import type { FinishedPreview } from './homePendingWorkouts';
import type {
  DashboardData,
  TrackedWorkout,
  TrainingSplit,
  WorkoutRecommendation,
  WorkoutType,
} from './types';
import { upNextDone, upNextDoneLabel } from './upNextDone';

const TODAY = '2026-12-24';
const YESTERDAY = '2026-12-23';
const type = (id: string, is_custom = false) => ({ id, name: id, is_custom }) as WorkoutType;
const split: TrainingSplit = {
  name: 'Upper / Lower',
  enabled: true,
  start_date: '2026-12-01',
  steps: [{ workout_type_id: 'upper' }, { workout_type_id: 'lower' }, { workout_type_id: null }],
  next_step: 0,
};
const byDate: TrainingSplit = { ...split, progression: 'calendar' };
const upper = {
  category: 'upper',
  workout_type: type('upper'),
  split_name: split.name,
  scheduled_date: TODAY,
} as WorkoutRecommendation;

function workout(category: string, overrides: Partial<TrackedWorkout> = {}): TrackedWorkout {
  return {
    id: `${category}-${overrides.workout_date ?? TODAY}`,
    category,
    workout_date: TODAY,
    client_session_id: `session-${category}`,
    movements: [],
    ...overrides,
  } as unknown as TrackedWorkout;
}
const waiting = (item: TrackedWorkout, isNew = true): FinishedPreview => ({ workout: item, isNew });

function done(
  recommendation: WorkoutRecommendation | null,
  uncounted: FinishedPreview[],
  {
    plan = split as TrainingSplit | null,
    last = '2026-12-22',
    saved = [] as TrackedWorkout[],
    recent = [] as TrackedWorkout[],
    today = TODAY,
  } = {},
) {
  return upNextDone({
    recommendation,
    dashboard: {
      training_split: plan,
      history: { last_workout_date: last } as DashboardData['history'],
      recent_workouts: recent,
    },
    uncounted,
    workouts: [...uncounted.map((item) => item.workout), ...saved],
    today,
  });
}

describe('a workout this device has not sent yet', () => {
  it('has done the split day Up next still names', () => {
    expect(done(upper, [waiting(workout('upper'))])).toEqual({ date: TODAY, nextAfterSync: true });
    expect(done(upper, [])).toBeNull();
    // Without a split, the suggested workout is done the same way.
    const suggested = { category: 'push' } as WorkoutRecommendation;
    expect(done(suggested, [waiting(workout('push'))], { plan: null })).not.toBeNull();
    expect(done(null, [waiting(workout('push'))], { plan: null })).toBeNull();
  });

  it('leaves Up next alone when it was something else', () => {
    expect(done(upper, [waiting(workout('cardio'))])).toBeNull();
    expect(done(upper, [waiting(workout('other', { workout_type_id: 'arms' }))])).toBeNull();
    // A saved workout resumed and finished again was counted before.
    expect(done(upper, [waiting(workout('upper'), false)])).toBeNull();
  });

  it('does a cardio day with a cardio session, and a custom type’s day with that type', () => {
    const cardio = { ...upper, category: 'cardio', workout_type: type('cardio') } as const;
    expect(done(cardio, [waiting(workout('cardio'))])).not.toBeNull();
    const arms = { ...upper, category: 'other', workout_type: type('arms', true) } as const;
    expect(done(arms, [waiting(workout('other', { workout_type_id: 'arms' }))])).not.toBeNull();
    expect(done(arms, [waiting(workout('other'))])).toBeNull();
  });

  it('counts the newest of two workouts on one day', () => {
    // The first was counted, so Up next is the second already.
    const lower = { ...upper, category: 'lower', workout_type: type('lower') } as const;
    const saved = [workout('upper')];
    expect(done(lower, [], { last: TODAY, saved })).toBeNull();
    expect(done(lower, [waiting(workout('lower'))], { last: TODAY, saved })).not.toBeNull();
  });

  it('never does a rest day, a day to update, or a split that has not started', () => {
    expect(done({ ...upper, is_rest_day: true }, [waiting(workout('upper'))])).toBeNull();
    expect(done({ ...upper, needs_split_update: true }, [waiting(workout('upper'))])).toBeNull();
    expect(
      done({ ...upper, scheduled_date: '2026-12-28' }, [waiting(workout('upper'))], {
        plan: { ...split, start_date: '2026-12-28' },
      }),
    ).toBeNull();
  });

  it('is still done after midnight, and is not by a workout added to an earlier day', () => {
    const late = waiting(workout('upper', { workout_date: YESTERDAY }));
    const after = done({ ...upper, scheduled_date: YESTERDAY }, [late]);
    expect(after).toEqual({ date: YESTERDAY, nextAfterSync: true });
    expect(done(upper, [late], { last: TODAY })).toBeNull();
  });

  it('is not done by a workout from before the split started', () => {
    const plan = { ...split, start_date: TODAY };
    const earlier = waiting(workout('upper', { workout_date: YESTERDAY }));
    expect(done(upper, [earlier], { plan })).toBeNull();
    expect(done(upper, [earlier, waiting(workout('upper'))], { plan })).not.toBeNull();
  });

  it('is not done twice when the server has it but its answer was lost', () => {
    const lost = workout('upper');
    // An Upper / Upper split: the figures count the first one and Up next names the second.
    expect(done(upper, [waiting(lost)], { last: TODAY, recent: [lost] })).toBeNull();
  });

  it('does a mixed day of a split that follows workouts with one of its types', () => {
    const mixed = { ...upper, extra_workout_types: [type('cardio')] };
    expect(done(mixed, [waiting(workout('cardio'))])).not.toBeNull();
  });
});

describe('a By date split', () => {
  it('stays done for the rest of the day once the workout has synced', () => {
    const saved = [workout('upper')];
    expect(done(upper, [waiting(workout('upper'))], { plan: byDate })).toEqual({
      date: TODAY,
      nextAfterSync: false,
    });
    expect(done(upper, [], { plan: byDate, last: TODAY, saved })).toEqual({
      date: TODAY,
      nextAfterSync: false,
    });
    expect(
      done(upper, [], { plan: byDate, saved: [workout('upper', { workout_date: YESTERDAY })] }),
    ).toBeNull();
  });

  it('needs every type of a mixed day', () => {
    const mixed = { ...upper, extra_workout_types: [type('cardio')] };
    const cardio = waiting(workout('cardio'));
    expect(done(mixed, [cardio], { plan: byDate })).toBeNull();
    expect(done(mixed, [cardio], { plan: byDate, saved: [workout('upper')] })).not.toBeNull();
  });

  it('says after midnight that the next day shows once the workout has synced', () => {
    const late = waiting(workout('upper', { workout_date: YESTERDAY }));
    expect(done({ ...upper, scheduled_date: YESTERDAY }, [late], { plan: byDate })).toEqual({
      date: YESTERDAY,
      nextAfterSync: true,
    });
    // The new day's own plan, once the server has sent it.
    expect(done(upper, [late], { plan: byDate })).toBeNull();
  });
});

it('says when it was done', () => {
  const on = (date: string) => upNextDoneLabel({ date, nextAfterSync: true }, TODAY);
  expect([on(TODAY), on(YESTERDAY), on('2026-12-21')]).toEqual([
    'Done today',
    'Done yesterday',
    'Done Mon 21 Dec',
  ]);
});
