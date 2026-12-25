import { expect, it } from 'vitest';
import {
  collectedCount,
  nextLevel,
  nextReward,
  rewardAfterWorkout,
  trainingPace,
  type TrainingPace,
} from './nextReward';
import { addDays } from './trainingSummary';
import type { ProfileBorder, ProfileCollection, TrackedWorkout } from './types';

const TODAY = '2026-12-24';
/** Three hours a week in three workouts of five tonnes. */
const PACE: TrainingPace = {
  workouts: 3 / 7,
  hours: 3 / 7,
  tonnes: 15 / 7,
  days: 3 / 7,
  today: TODAY,
};

function border(key: string, extra: Partial<ProfileBorder> = {}): ProfileBorder {
  return {
    key,
    name: key,
    group: 'Consistency',
    rarity: 'common',
    requirement: '',
    unlocked: false,
    progress: null,
    needs_sex: false,
    ...extra,
  };
}
/** A family's levels: the first `earned` are held, and `current` counts towards the rest. */
const family = (name: string, unit: string, earned: number, current: number, targets: number[]) =>
  targets.map((target, index) =>
    border(`${name}-${index + 1}`, {
      family: name,
      tier: index + 1,
      unlocked: index < earned,
      progress: { current, target, unit },
    }),
  );
const workouts = (earned: number, current: number) =>
  family('workouts', 'workouts', earned, current, [5, 50, 100, 250]);
const season = (current: number, target: number, daysLeft: number) =>
  border('christmas-2026', {
    kind: 'event',
    status: 'active',
    days_left: daysLeft,
    ends_on: addDays(TODAY, daysLeft - 1),
    progress: { current, target, unit: 'days' },
  });

function workout(date: string, extra: Partial<TrackedWorkout> = {}): TrackedWorkout {
  return {
    id: date,
    name: 'Push',
    workout_date: date,
    category: 'push',
    notes: null,
    duration_minutes: 60,
    start_time: null,
    end_time: null,
    is_sample: false,
    created_at: `${date}T10:00:00Z`,
    updated_at: `${date}T10:00:00Z`,
    movements: [],
    ...extra,
  };
}
const every = (days: number, count: number, from = TODAY) =>
  Array.from({ length: count }, (_, index) => workout(addDays(from, -days * index)));

it('starts everybody on First Steps, whatever their pace', () => {
  const none = trainingPace([], TODAY);
  expect(nextReward([season(10, 12, 9), ...workouts(0, 0)], none)?.key).toBe('workouts-1');
  expect(nextReward([season(10, 12, 9), ...workouts(0, 3)], PACE)?.progress.current).toBe(3);
});

it('names the reward the account reaches first at its own pace', () => {
  // Seven workouts take 16 days, thirteen hours 30, and 190 tonnes 89.
  const borders = [
    ...family('tonnes', 't', 0, 10, [200, 1000]),
    ...family('hours', 'hours', 1, 87, [25, 100]),
    ...workouts(1, 43),
  ];
  expect(nextReward(borders, PACE)).toEqual({
    key: 'workouts-2',
    name: 'workouts-2',
    progress: { current: 43, target: 50, unit: 'workouts' },
  });
  expect(nextReward(borders.slice(0, 4), PACE)?.key).toBe('hours-2');
  expect(nextReward(borders.slice(0, 2), PACE)?.key).toBe('tonnes-1');
});

it('names nothing further away than about half a year, or at no pace at all', () => {
  expect(nextReward(workouts(3, 200), PACE)?.key).toBe('workouts-4');
  expect(nextReward(workouts(3, 160), PACE)).toBeNull();
  // Just past First Steps at two workouts a week, with no times logged.
  const slow = { today: TODAY, workouts: 2 / 7, hours: 0, tonnes: 0, days: 2 / 7 };
  expect(nextReward(workouts(1, 5), slow)?.key).toBe('workouts-2');
  expect(nextReward(workouts(1, 49), trainingPace([], TODAY))).toBeNull();
  expect(nextReward(workouts(4, 900), PACE)).toBeNull();
});

it('never names a heavier lift, a time, a distance, a streak or a window', () => {
  const nearly = { current: 99, target: 100, unit: 'kg' };
  expect(
    nextReward(
      [
        ...workouts(4, 900),
        ...family('bench', 'kg', 2, 99, [40, 60, 100]),
        ...family('records', 'PRs', 0, 49, [50]),
        ...family('long-haul', 'km', 0, 99, [100]),
        ...family('streak', 'days', 2, 99, [7, 30, 100]),
        ...family('iron', 'weeks', 0, 15, [16]),
        border('pace-5k-1', { family: 'pace-5k', tier: 1, progress: { ...nearly, kind: 'time' } }),
        border('night-shift', { progress: nearly }),
        border('monday-club', { progress: nearly }),
        border('four-seasons', {
          family: 'seasons',
          tier: 1,
          progress: { current: 11, target: 12, unit: 'months' },
          streak: { unit: 'months', current: 11, active: true, best: 11 },
        }),
      ],
      PACE,
    ),
  ).toBeNull();
});

it('names the long seasons for their last six months, while months still count', () => {
  const seasons = (current: number) => family('seasons', 'months', 1, current, [12, 24, 36]);
  expect(nextReward([...workouts(4, 900), ...seasons(18)], PACE)?.key).toBe('seasons-2');
  expect(nextReward([...workouts(4, 900), ...seasons(17)], PACE)).toBeNull();
  // Two training days a month do not make a month count.
  expect(nextReward([...workouts(4, 900), ...seasons(22)], { ...PACE, days: 2 / 30 })).toBeNull();
});

it('goes on from the highest level earned when one before it was never met', () => {
  const [one, two, three] = family('seasons', 'months', 0, 35, [12, 24, 36]);
  const borders = [...workouts(4, 900), one, { ...two, unlocked: true }, three];
  expect(nextReward(borders, PACE)?.key).toBe('seasons-3');
  expect(nextLevel(borders, borders[5])?.key).toBe('seasons-3');
});

it('names an open season only while a week off and two rest days a week do not lose it', () => {
  const next = (current: number, target: number, left: number, pace = PACE) =>
    nextReward([...workouts(4, 900), season(current, target, left)], pace)?.key ?? null;
  expect(next(8, 12, 17)).toBe('christmas-2026');
  // Four more days take ten at three a week, and there are only nine besides a week off.
  expect(next(8, 12, 16)).toBeNull();
  // Twelve days in 31 take 28 at three a week: one week off would lose it.
  expect(next(0, 12, 31)).toBeNull();
  // Even someone who trains daily is not asked to use every day left.
  expect(next(6, 12, 15, { ...PACE, days: 1 })).toBeNull();
  expect(next(7, 12, 15, { ...PACE, days: 1 })).toBe('christmas-2026');
  // A Collection kept since then still says 17 days, and the season has ended.
  expect(next(8, 12, 17, { ...PACE, today: addDays(TODAY, 17) })).toBeNull();
  expect(
    nextReward([...workouts(4, 900), { ...season(0, 13, 60), status: 'upcoming' }], PACE),
  ).toBeNull();
});

it('reads the pace of the last eight weeks, without sample or future workouts', () => {
  const pace = trainingPace(
    [
      ...every(2, 40),
      workout(addDays(TODAY, 1)),
      workout(TODAY, { id: 'sample', is_sample: true, duration_minutes: 600 }),
    ],
    TODAY,
  );
  expect(pace.workouts).toBeCloseTo(0.5);
  expect(pace.hours).toBeCloseTo(0.5);
  expect(pace.days).toBeCloseTo(0.5);
});

it('reads a new account from its first workout, over two weeks at least', () => {
  expect(trainingPace(every(1, 3), TODAY).workouts).toBeCloseTo(3 / 14);
  expect(trainingPace(every(2, 14), TODAY).workouts).toBeCloseTo(14 / 27);
  // Back after a long break: the weeks away count, so nothing sounds nearer than it is.
  expect(trainingPace([...every(1, 2), workout('2026-10-01')], TODAY).workouts).toBeCloseTo(2 / 56);
});

it('counts two sessions on a day as one training day', () => {
  const pace = trainingPace([...every(7, 8), ...every(7, 8)], TODAY);
  expect(pace.workouts / pace.days).toBeCloseTo(2);
});

it('gives an earned border the first level still ahead, for strength as well', () => {
  const bench = family('bench', 'kg', 2, 95, [40, 60, 100, 130]);
  expect(nextLevel(bench, bench[1])?.key).toBe('bench-3');
  expect(nextLevel(bench, bench[0])?.key).toBe('bench-3');
  expect(nextLevel(bench, bench[2])).toBeNull();
  expect(nextLevel(family('bench', 'kg', 2, 95, [40, 60]), bench[1])).toBeNull();
  expect(nextLevel([border('monday-club', { unlocked: true })], border('monday-club'))).toBeNull();
});

it('counts the workout just finished on top of the kept Collection', () => {
  const done = { durationMinutes: 66, volumeKg: 5250 };
  expect(rewardAfterWorkout(workouts(1, 43), done, PACE)?.progress.current).toBe(44);
  expect(
    rewardAfterWorkout(family('hours', 'hours', 1, 91.3, [25, 100]), done, PACE)?.progress.current,
  ).toBe(92.4);
  // Never rounded up: 185.2 + 5.25 tonnes.
  expect(
    rewardAfterWorkout(family('tonnes', 't', 0, 185.2, [200]), done, PACE)?.progress.current,
  ).toBe(190.4);
});

it('says nothing after a workout that moved nothing, is not nearly there, or earned one', () => {
  const done = { durationMinutes: null, volumeKg: 0 };
  expect(rewardAfterWorkout(workouts(1, 30), done, PACE)).toBeNull();
  // Most of the way, yet two months off at three a week.
  expect(rewardAfterWorkout(workouts(3, 220), done, PACE)).toBeNull();
  expect(rewardAfterWorkout(family('hours', 'hours', 1, 95, [25, 100]), done, PACE)).toBeNull();
  // The fiftieth: the reward pop-up follows.
  expect(
    rewardAfterWorkout(
      [...workouts(1, 49), ...family('hours', 'hours', 1, 95, [25, 100])],
      { durationMinutes: 60, volumeKg: 0 },
      PACE,
    ),
  ).toBeNull();
  expect(rewardAfterWorkout([season(11, 12, 5)], done, PACE)).toBeNull();
});

it('counts the borders and badges held', () => {
  const badges = [{ earned_on: '2026-01-01' }, { earned_on: null }];
  const collection = {
    borders: { selected: null, sex: null, borders: workouts(2, 60) },
    badges: { badges },
  } as unknown as ProfileCollection;
  expect(collectedCount(collection)).toBe(3);
});
