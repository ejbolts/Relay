import { describe, expect, it } from 'vitest';
import type { FinishedPreview } from './homePendingWorkouts';
import { anyOrderFrom, cases } from './splitFollowCases.json';
import { addDays } from './trainingSummary';
import { followSplit, nextTrainingStep } from './trainingSplit';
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
    created_at: `${TODAY}T12:00:00Z`,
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
      recommendation: recommendation!,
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
    const planOf = (id: string) => ({
      plan: { ...split, steps: [{ workout_type_id: id }, ...split.steps] },
    });
    const cardio = { ...upper, category: 'cardio', workout_type: type('cardio') } as const;
    expect(done(cardio, [waiting(workout('cardio'))], planOf('cardio'))).not.toBeNull();
    const arms = { ...upper, category: 'other', workout_type: type('arms', true) } as const;
    const custom = waiting(workout('other', { workout_type_id: 'arms' }));
    expect(done(arms, [custom], planOf('arms'))).not.toBeNull();
    expect(done(arms, [waiting(workout('other'))], planOf('arms'))).toBeNull();
  });

  it('counts the newest of two workouts on one day', () => {
    // The first was counted, so Up next is the second already.
    const lower = { ...upper, category: 'lower', workout_type: type('lower') } as const;
    const saved = [workout('upper')];
    const plan = { ...split, next_step: 1 };
    expect(done(lower, [], { plan, last: TODAY, saved })).toBeNull();
    expect(done(lower, [waiting(workout('lower'))], { plan, last: TODAY, saved })).not.toBeNull();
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
    // Upper / Lower without a rest day: today's Lower brought it back to Upper either way.
    const plan = { ...split, steps: split.steps.slice(0, 2) };
    expect(done(upper, [late], { plan, last: TODAY, saved: [workout('lower')] })).toBeNull();
    // Without a split, the newest workout decides what comes next.
    const suggested = { category: 'upper' } as WorkoutRecommendation;
    expect(done(suggested, [late], { plan: null })).not.toBeNull();
    expect(done(suggested, [late], { plan: null, last: TODAY })).toBeNull();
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
});

describe('a split that follows workouts', () => {
  // backend/tests/test_split_follow_cases.py checks that the server names `next` and `then`.
  const stepsOf = (days: string[][]) =>
    days.map(([main, ...extra]) => ({
      workout_type_id: main ?? null,
      extra_workout_type_ids: extra,
    }));
  type Logged = (typeof cases)[number]['counted'];
  const logged = (rows: Logged, key: string) =>
    rows.map(([date, category, start], index) =>
      workout(category!, {
        id: `${key}-${index}`,
        client_session_id: `${key}-${index}`,
        workout_date: date!,
        start_time: start,
        created_at: `2026-11-01T12:0${index}:00Z`,
      }),
    );

  it.each(cases.map((item) => [item.name, item] as const))('%s', (_name, item) => {
    const plan: TrainingSplit = {
      ...split,
      start_date: '2026-10-26',
      steps: stepsOf(item.split),
      next_step: item.next,
      any_order_from: anyOrderFrom,
      shift: item.skipTo === undefined ? null : { from_date: '2026-10-27', step: item.skipTo },
    };
    // On a rest day the Start menu names the training day after it.
    const rest = !item.split[item.next].length;
    const [main, ...extra] = item.split[rest ? nextTrainingStep(plan, item.next) : item.next];
    const named = {
      category: main,
      workout_type: type(main),
      extra_workout_types: extra.map((id) => type(id)),
      split_name: plan.name,
      scheduled_date: rest ? addDays(item.seen, 1) : item.seen,
    } as WorkoutRecommendation;
    const saved = logged(item.counted, 'saved');
    const sent = logged(item.waiting, 'waiting');
    const answer = upNextDone({
      recommendation: named,
      dashboard: {
        recommendation: { ...named, is_rest_day: rest, scheduled_date: item.seen },
        training_split: plan,
        history: { last_workout_date: item.counted.at(-1)?.[0] ?? null },
        recent_workouts: saved,
      } as DashboardData,
      uncounted: sent.map((waitingWorkout) => waiting(waitingWorkout)),
      workouts: [...sent, ...saved].reverse(),
      today: item.today,
    });
    expect(answer?.date ?? null).toBe(item.done);
    // A day the server names again once it has the workouts is never shown as done.
    if (item.next === item.then) expect(answer).toBeNull();
  });

  it.each(cases.map((item) => [item.name, item] as const))(
    '%s, counted from the start',
    (_name, item) => {
      const plan = { steps: stepsOf(item.split), any_order_from: anyOrderFrom };
      const all = [...item.counted, ...item.waiting]
        .map(([date, typeId, start]) => ({ date: date!, typeId: typeId!, start: start ?? '' }))
        .sort((left, right) => left.start.localeCompare(right.start));
      const from =
        item.skipTo === undefined
          ? { from: '2026-10-26', step: 0 }
          : { from: '2026-10-27', step: item.skipTo };
      expect(followSplit(plan, { ...from, until: item.today }, all)).toBe(item.then);
    },
  );

  it('counts by start time while the server names no first day for another order', () => {
    const steps = stepsOf([['upper'], ['cardio'], ['lower']]);
    const day = { from: anyOrderFrom, step: 0, until: anyOrderFrom };
    const both = ['cardio', 'upper'].map((typeId) => ({ date: anyOrderFrom, typeId }));
    expect(followSplit({ steps, any_order_from: anyOrderFrom }, day, both)).toBe(2);
    // An older server, or the copy an older release saved: Cardio takes the split past Upper.
    expect(followSplit({ steps }, day, both)).toBe(1);
  });

  it('leaves the next cardio day available after completing today’s mixed day offline', () => {
    const plan = {
      ...split,
      steps: stepsOf([['upper', 'cardio'], ['cardio'], ['lower']]),
      start_date: TODAY,
      next_step: 1,
    };
    const saved = [workout('upper')];
    const next = { ...upper, category: 'cardio' as const, workout_type: type('cardio') };
    const options = { plan, last: TODAY, saved, recent: saved };
    expect(done(next, [waiting(workout('cardio'))], options)).toBeNull();
    // Also when the signal went before the list with today's Upper was read.
    expect(done(next, [waiting(workout('cardio'))], { ...options, saved: [] })).toBeNull();
  });

  it('counts a workout whose answer was lost once', () => {
    // The figures have today's Upper, and this device still holds it: one cardio belongs to its
    // mixed day, the second does the next day.
    const plan = {
      ...split,
      start_date: TODAY,
      steps: stepsOf([['upper', 'cardio'], ['cardio'], ['lower']]),
      next_step: 1,
    };
    const next = { ...upper, category: 'cardio' as const, workout_type: type('cardio') };
    const lost = waiting(workout('upper', { id: 'pending' }));
    const second = workout('cardio', { id: 'second', client_session_id: 'second' });
    const options = { plan, last: TODAY, recent: [workout('upper')] };
    expect(done(next, [lost, waiting(workout('cardio'))], options)).toBeNull();
    const both = [lost, waiting(workout('cardio')), waiting(second)];
    expect(done(next, both, options)).not.toBeNull();
  });

  it('counts a workout resumed without signal once', () => {
    // Skipped to its first day today. Upper is saved, resumed and finished again; the cardio that
    // follows is the other half of that day, so the second Upper and Cardio day still waits.
    const plan = {
      ...split,
      start_date: TODAY,
      shift: { from_date: TODAY, step: 0 } as TrainingSplit['shift'],
      steps: stepsOf([['upper', 'cardio'], ['cardio', 'upper'], ['lower']]),
      next_step: 1,
    };
    const next = { ...upper, category: 'cardio' as const, workout_type: type('cardio') };
    const saved = workout('upper');
    const resumed = waiting({ ...saved, client_session_id: null } as TrackedWorkout, false);
    const cardio = waiting(workout('cardio'));
    const options = { plan, last: TODAY, saved: [saved], recent: [saved] };
    expect(done(next, [cardio], options)).toBeNull();
    expect(done(next, [resumed, cardio], { ...options, saved: [] })).toBeNull();
    expect(done(next, [resumed, cardio], options)).toBeNull();
  });

  it('counts on from the day it stands on when its older workouts are not on this device', () => {
    // Three months are loaded; this split is older, and stands on its second Upper.
    const plan = {
      ...split,
      start_date: '2025-01-01',
      steps: stepsOf([['upper'], ['lower'], ['upper'], ['cardio']]),
      next_step: 2,
    };
    const saved = [workout('lower', { workout_date: YESTERDAY })];
    expect(done(upper, [waiting(workout('upper'))], { plan, saved })).not.toBeNull();
    // The loaded workouts can also be older or newer than Up next.
    const other = [workout('cardio', { workout_date: YESTERDAY })];
    expect(done(upper, [waiting(workout('upper'))], { plan, saved: other })).not.toBeNull();
  });

  it('is done by the newest workout when the figures do not say where it stands', () => {
    const plan = { ...split, next_step: undefined };
    expect(done(upper, [waiting(workout('upper'))], { plan })).not.toBeNull();
    const late = waiting(workout('upper', { workout_date: YESTERDAY }));
    expect(done(upper, [late], { plan, last: TODAY })).toBeNull();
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
