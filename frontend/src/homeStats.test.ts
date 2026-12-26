import { describe, expect, it } from 'vitest';
import {
  activityAverageLabel,
  bodyCheckInView,
  homeCheckInMode,
  bodyweightStatCaption,
  bodyweightTrendCaption,
  checkInChange,
  homeActivityStats,
  homeBodyweightStats,
  monthChangeTowardsGoal,
  homeCardioGoals,
  nudgedBodyFat,
  nudgedBodyweightKg,
  quickCheckInEntry,
  signedWeightChange,
  weekCounts,
  weekSummary,
} from './homeStats';
import { weeklyTrainingTotals } from './trainingSummary';
import type { BodyMeasurement, DashboardData, TrackedWorkout } from './types';

const measurement = (
  measurement_date: string,
  weight_kg: number,
  body_fat_pct: number | null = null,
): BodyMeasurement => ({
  id: measurement_date,
  measurement_date,
  weight_kg,
  body_fat_pct,
  notes: null,
  is_sample: false,
  created_at: '',
});

const movement = (kind: 'strength' | 'cardio', set: object) => ({
  exercise: { id: kind, name: kind, kind },
  sets: [{ order_index: 0, set_type: 'normal', completed: true, ...set }],
});
const workout = (date: string, movements: object[]) =>
  ({ id: date, workout_date: date, category: 'push', movements }) as unknown as TrackedWorkout;
const lift = movement('strength', { reps: 5, weight_kg: 100 });
const run = movement('cardio', { duration_seconds: 1800 });
const liftOnly = (date: string) => workout(date, [lift]);
const liftAndRun = (date: string) => workout(date, [lift, run]);

describe('Home activity stats', () => {
  const weeks = [1, 2, 3, 4].map((count, index) => ({
    weekStart: `2026-11-0${index + 1}`,
    workouts: count,
    cardioSessions: count * 2,
    sets: 0,
    volumeKg: 0,
  }));

  it('counts this week and averages the chosen number of weeks', () => {
    const stats = homeActivityStats({
      weeks,
      haveWorkouts: true,
      data: null,
      workoutWeeks: 2,
      cardioWeeks: 4,
    });
    expect(stats.workoutsThisWeek).toBe(4);
    expect(stats.cardioSessionsThisWeek).toBe(8);
    expect(stats.workoutHistory).toEqual([3, 4]);
    expect(stats.averageWorkouts).toBe(3.5);
    expect(stats.averageCardioSessions).toBe(5);
    expect(activityAverageLabel(stats.averageWorkouts, 2)).toBe('2-wk avg 3.5');
    expect(activityAverageLabel(null, 8)).toBe('This week');
  });

  it('counts cardio saved without a workout, also in an account with no workouts', () => {
    const today = '2026-12-26';
    const activity = (
      workouts: TrackedWorkout[],
      data: Pick<DashboardData, 'workouts_this_week' | 'cardio_dates_without_workout'> | null,
    ) =>
      homeActivityStats({
        weeks: weeklyTrainingTotals(workouts, today, 1, 12, data?.cardio_dates_without_workout),
        haveWorkouts: true,
        data,
        workoutWeeks: 2,
        cardioWeeks: 2,
      });
    const dashboard = (dates?: string[]) => ({
      // The server still counts a workout whose deletion waits for its Undo.
      workouts_this_week: 1,
      cardio_dates_without_workout: dates,
    });
    const cardioOnly = activity([], dashboard(['2026-12-15', '2026-12-23', '2026-12-23']));
    expect(cardioOnly.workoutsThisWeek).toBe(0);
    expect(cardioOnly.cardioSessionsThisWeek).toBe(2);
    expect(cardioOnly.cardioHistory).toEqual([1, 2]);
    // Nothing this week is a real zero, also from a server that doesn't send the days.
    expect(activity([], dashboard(['2026-12-15'])).cardioSessionsThisWeek).toBe(0);
    expect(activity([], dashboard()).cardioSessionsThisWeek).toBe(0);
    // A run inside a workout and one on its own are two sessions, each counted once.
    const mixed = [liftAndRun('2026-12-24')];
    expect(activity(mixed, dashboard(['2026-12-23'])).cardioSessionsThisWeek).toBe(2);
    expect(activity(mixed, dashboard([])).cardioSessionsThisWeek).toBe(1);
  });

  it('says no cardio only once the dashboard has said so', () => {
    const today = '2026-12-26';
    const withoutDashboard = (workouts: TrackedWorkout[]) =>
      homeActivityStats({
        weeks: weeklyTrainingTotals(workouts, today, 1),
        haveWorkouts: true,
        data: null,
        workoutWeeks: 1,
        cardioWeeks: 1,
      }).cardioSessionsThisWeek;
    expect(withoutDashboard([])).toBeNull();
    expect(withoutDashboard([liftOnly('2026-12-24')])).toBeNull();
    expect(withoutDashboard([liftAndRun('2026-12-24')])).toBe(1);
  });

  it('falls back to the dashboard before any workouts load', () => {
    const data = { workouts_this_week: 2 } as DashboardData;
    const empty = homeActivityStats({
      weeks: [],
      haveWorkouts: false,
      data,
      workoutWeeks: 8,
      cardioWeeks: 8,
    });
    expect(empty.workoutsThisWeek).toBe(2);
    expect(empty.cardioSessionsThisWeek).toBe(0);
    // Without cardio-only workouts where the server says so, as once the workouts have loaded.
    expect(
      homeActivityStats({
        weeks: [],
        haveWorkouts: false,
        data: { ...data, strength_workouts_this_week: 1 },
        workoutWeeks: 8,
        cardioWeeks: 8,
      }).workoutsThisWeek,
    ).toBe(1);
    expect(
      homeActivityStats({
        weeks: [],
        haveWorkouts: false,
        data: null,
        workoutWeeks: 8,
        cardioWeeks: 8,
      }).cardioSessionsThisWeek,
    ).toBeNull();
  });
});

describe('Home bodyweight stats', () => {
  const measurements = [
    measurement('2026-11-20', 84.2),
    measurement('2026-11-10', 85, 18.5),
    measurement('2026-10-22', 86.1),
  ];

  it('reads today, the previous readings and the four-week change', () => {
    const stats = homeBodyweightStats(measurements, '2026-11-20', 1);
    expect(stats.today?.weight_kg).toBe(84.2);
    expect(stats.priorBodyweight).toBe(85);
    expect(stats.priorBodyFat).toBe(18.5);
    expect(stats.latestBodyFat).toBe(18.5);
    expect(stats.recentWeights).toEqual([86.1, 85, 84.2]);
    expect(stats.monthChange).toBeCloseTo(-1.9);
    expect(stats.weeklyWeights).toEqual([86.1, 85, 84.2]);
  });

  it('counts the four-week change as good only when it went towards the goal', () => {
    const goal = (start: number, target: number, start_date = '2026-10-01', range?: number[]) => ({
      start_date,
      start_weight_kg: start,
      target_weight_kg: target,
      maintenance_min_kg: range?.[0] ?? null,
      maintenance_max_kg: range?.[1] ?? null,
    });
    // 86.1 kg four weeks ago, 84.2 kg now.
    const lost = homeBodyweightStats(measurements, '2026-11-20', 1);
    const gained = homeBodyweightStats(
      [measurement('2026-11-20', 86.1), measurement('2026-10-22', 84.2)],
      '2026-11-20',
      1,
    );
    const towards = (stats: typeof lost, goals: Parameters<typeof monthChangeTowardsGoal>[1]) =>
      monthChangeTowardsGoal(stats, goals, measurements, 'male');
    expect(lost.monthAgoKg).toBe(86.1);
    expect(towards(lost, [goal(88, 82)])).toBe(true);
    expect(towards(gained, [goal(88, 82)])).toBe(false);
    expect(towards(lost, [goal(80, 90)])).toBe(false);
    expect(towards(gained, [goal(80, 90)])).toBe(true);
    expect(towards(lost, [goal(84, 84, '2026-10-01', [83, 85])])).toBe(true);
    expect(towards(gained, [goal(84, 84, '2026-10-01', [83, 85])])).toBe(false);
    // No goal, a goal that starts later, or nothing to compare with.
    expect(towards(lost, [])).toBe(false);
    expect(towards(lost, [goal(88, 82, '2026-11-21')])).toBe(false);
    const first = homeBodyweightStats(measurements.slice(0, 1), '2026-11-20', 1);
    expect(towards(first, [goal(88, 82)])).toBe(false);
    // A change too small to show.
    const still = { latest: measurement('2026-11-20', 86.07), monthAgoKg: 86.1 };
    expect(towards({ ...lost, ...still }, [goal(88, 82)])).toBe(false);
  });

  it('words the cards’ captions', () => {
    expect(signedWeightChange(-1.9, 'kg')).toBe('−1.9 kg');
    expect(signedWeightChange(0, 'kg')).toBe('±0.0 kg');
    expect(signedWeightChange(-0.03, 'kg')).toBe('±0.0 kg');
    expect(signedWeightChange(-0.03, 'lb')).toBe('−0.1 lb');
    expect(bodyweightStatCaption(1.25, 3, 'kg')).toBe('+1.3 kg / 4 wk');
    expect(bodyweightStatCaption(null, 1, 'kg')).toBe('1 check-in');
    expect(bodyweightStatCaption(null, 0, 'kg')).toBe('No check-ins');
    expect(bodyweightTrendCaption(null, 2, 'kg')).toBe('2 check-ins');
    expect(bodyweightTrendCaption(-1, 2, 'lb')).toBe('−2.2 lb in 30 days');
  });
});

describe('Home check-in', () => {
  it('steps weight in the shown unit and body fat within 1–70%', () => {
    expect(nudgedBodyweightKg(80, null, 0.1, 'kg')).toBeCloseTo(80.1);
    expect(nudgedBodyweightKg(null, 82, -0.1, 'kg')).toBeCloseTo(81.9);
    expect(nudgedBodyFat('', 18, 0.1)).toBe('18.1');
    expect(nudgedBodyFat('70', null, 0.1)).toBe('70.0');
  });

  it('checks the weight, and body fat when both are asked for', () => {
    expect(
      quickCheckInEntry({ weightKg: null, bodyFat: NaN, requireBodyFat: false, unit: 'kg' }),
    ).toEqual({ error: 'Enter a bodyweight above 0 and up to 500 kg.' });
    expect(
      quickCheckInEntry({ weightKg: 80, bodyFat: NaN, requireBodyFat: true, unit: 'kg' }).error,
    ).toBe('Enter body fat from 1% to 70%.');
    expect(
      quickCheckInEntry({ weightKg: 80, bodyFat: 18, requireBodyFat: true, unit: 'kg' }),
    ).toEqual({ error: null, weightKg: 80 });
  });

  it('compares today with the reading before, at one decimal', () => {
    expect(checkInChange(84.26, 84.04)).toBe(-0.3);
    expect(checkInChange(null, 84)).toBeNull();
  });
});

describe('Home cardio goals', () => {
  it('uses the zone 2 week when the dashboard has no goal list', () => {
    const zone2 = {
      week_start: '2026-11-16',
      week_end: '2026-11-22',
      goal_minutes: 150,
      completed_minutes: 60,
      remaining_minutes: 90,
      percentage: 40,
      complete: false,
    };
    const { goals, daysLeft } = homeCardioGoals({ zone2 } as DashboardData, '2026-11-20');
    expect(goals).toEqual([{ zone: 2, ...zone2 }]);
    expect(daysLeft).toBe(3);
    expect(homeCardioGoals(null, '2026-11-20')).toEqual({ goals: [], daysLeft: null });
  });
});

describe("This week's summary", () => {
  const all = { workouts: true, cardio: true };
  it('counts the week for the cards Home hides', () => {
    expect(weekCounts(all, { workouts: 2, cardio: 1 })).toBe('2 workouts · 1 cardio');
    expect(weekCounts({ ...all, workouts: false }, { workouts: 2, cardio: 1 })).toBe('1 cardio');
    expect(weekCounts(all, { workouts: 0, cardio: 0 })).toBe('0 workouts');
    expect(weekCounts(all, { workouts: null, cardio: null })).toBeNull();
    expect(weekCounts({ workouts: false, cardio: false }, { workouts: 2, cardio: 1 })).toBeNull();
  });
  it('adds a streak of days for the native app', () => {
    expect(weekSummary(all, { workouts: 2, cardio: 1, streak: 5 })).toBe(
      '2 workouts · 1 cardio · 5-day streak',
    );
    expect(weekSummary({ ...all, workouts: false }, { workouts: 2, cardio: 1, streak: 5 })).toBe(
      '1 cardio · 5-day streak',
    );
  });
  it('leaves out cardio and a streak with nothing to say, and waits for the counts', () => {
    expect(weekSummary(all, { workouts: 1, cardio: 0, streak: 1 })).toBe('1 workout');
    expect(weekSummary(all, { workouts: 0, cardio: 0, streak: 0 })).toBe('0 workouts');
    expect(weekSummary(all, { workouts: null, cardio: null, streak: 0 })).toBeNull();
  });
});

describe("the check-in card's modes", () => {
  it('asks for body fat on an unchanged card only once one has been logged', () => {
    expect(homeCheckInMode('combined', false)).toBe('weight');
    expect(homeCheckInMode('combined', true)).toBe('combined-single');
    // A mode picked in Customise stays as picked.
    expect(homeCheckInMode('combined-single', false)).toBe('combined-single');
    expect(homeCheckInMode('fat', false)).toBe('fat');
  });

  it('asks for both until today has a weight, then Body fat only saves body fat', () => {
    const before = bodyCheckInView({ mode: 'fat', todayBodyweight: null, todayBodyFat: null });
    expect(before).toMatchObject({ mode: 'combined-single', showWeight: true, showFat: true });
    const after = bodyCheckInView({ mode: 'fat', todayBodyweight: 80, todayBodyFat: null });
    expect(after).toMatchObject({
      fatOnly: true,
      showWeight: false,
      showFat: true,
      hasToday: false,
      saveKind: 'body fat',
    });
  });

  it('shows only weight in Weight only, and needs both for Combined to count as logged', () => {
    expect(
      bodyCheckInView({ mode: 'weight', todayBodyweight: 80, todayBodyFat: null }),
    ).toMatchObject({ showWeight: true, showFat: false, hasToday: true, saveKind: 'weight' });
    expect(
      bodyCheckInView({ mode: 'combined-single', todayBodyweight: 80, todayBodyFat: null }),
    ).toMatchObject({ singleButton: true, hasToday: false, saveKind: 'check-in' });
  });
});
