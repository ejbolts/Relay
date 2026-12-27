import { describe, expect, it } from 'vitest';
import {
  lastWeekReview,
  reviewHasActivity,
  weeklyReview,
  type WeeklyReviewInput,
} from './weeklyReview';
import { reviewCardioWeek, reviewRecord, reviewSet, reviewWorkout } from './weeklyReviewFixtures';
import type { TrainingBlock } from './types';

// Sunday 8 Nov 2026, with Monday-start weeks: this week is 2–8 Nov, last week 26 Oct – 1 Nov.
const base: WeeklyReviewInput = {
  workouts: [],
  records: [],
  measurements: [],
  muscleWeeks: [],
  muscleGoal: 10,
  cardioWeeks: [],
  today: '2026-11-08',
  weekStartDay: 1,
  weeksAgo: 0,
};
const week = (muscle_groups: Array<[string, number]>, week_start = '2026-11-02') => ({
  week_start,
  week_end: week_start === '2026-11-02' ? '2026-11-08' : '2026-11-01',
  muscle_groups: muscle_groups.map(([muscle_group, raw_sets]) => ({
    muscle_group,
    raw_sets,
    contributions: [],
  })),
});

describe('weeklyReview', () => {
  it('counts muscles against their individual goals in both compared weeks', () => {
    const review = weeklyReview({
      ...base,
      muscleGoals: { Chest: 18, Quads: 6 },
      muscleWeeks: [
        week([
          ['Chest', 12],
          ['Quads', 6],
          ['Calves', 10],
        ]),
        week(
          [
            ['Chest', 18],
            ['Quads', 5],
            ['Calves', 8],
          ],
          '2026-10-26',
        ),
      ],
    });
    expect(review.muscles).toMatchObject({ atGoal: 2, previousAtGoal: 1 });
  });
  it('totals performed sets for the week against the week before', () => {
    const review = weeklyReview({
      ...base,
      workouts: [
        reviewWorkout('this', '2026-11-03', [
          reviewSet(100, 5),
          reviewSet(100, 5),
          reviewSet(40, 10, { warmup: true, set_type: 'warmup' }),
          reviewSet(100, 5, { completed: false }),
        ]),
        reviewWorkout('last', '2026-10-28', [reviewSet(90, 5)]),
        reviewWorkout('future', '2026-11-09', [reviewSet(100, 5)]),
        reviewWorkout('older', '2026-10-20', [reviewSet(100, 5)]),
      ],
    });
    expect(review.weekStart).toBe('2026-11-02');
    expect(review.weekEnd).toBe('2026-11-08');
    expect(review.complete).toBe(true);
    expect(review.training).toMatchObject({ workouts: 1, sets: 2, volumeKg: 1000 });
    expect(review.previousTraining).toMatchObject({ workouts: 1, sets: 1, volumeKg: 450 });
  });

  it('steps back a week and marks the running week as incomplete', () => {
    const workouts = [reviewWorkout('last', '2026-10-28', [reviewSet(90, 5)])];
    expect(weeklyReview({ ...base, today: '2026-11-05', workouts }).complete).toBe(false);
    const earlier = weeklyReview({ ...base, workouts, weeksAgo: 1 });
    expect(earlier.weekStart).toBe('2026-10-26');
    expect(earlier.training.workouts).toBe(1);
    expect(earlier.previousTraining.workouts).toBe(0);
  });

  it('lists each strength record once and compares the count', () => {
    const review = weeklyReview({
      ...base,
      records: [
        reviewRecord('a', '2026-11-03', { value: 100 }),
        reviewRecord('b', '2026-11-05', { value: 105 }),
        reviewRecord('c', '2026-11-05', { record_type: 'estimated_1rm', value: 130 }),
        reviewRecord('d', '2026-11-04', { exercise_id: 'squat', exercise_name: 'Squat' }),
        reviewRecord('e', '2026-10-29'),
        reviewRecord('f', '2026-10-30', { exercise_id: 'row' }),
        reviewRecord('g', '2026-10-20'),
      ],
    });
    // An estimated 1RM record, from a set without a known bodyweight, counts as well.
    expect(review.records.map((record) => record.id).sort()).toEqual(['b', 'c', 'd']);
    expect(review.previousRecordCount).toBe(2);
  });

  it('counts muscles at goal and surfaces the biggest changes', () => {
    const review = weeklyReview({
      ...base,
      muscleWeeks: [
        week([
          ['Chest', 12],
          ['Back', 10],
          ['Calves', 2],
        ]),
        week(
          [
            ['Chest', 6],
            ['Back', 14],
            ['Biceps', 4],
          ],
          '2026-10-26',
        ),
      ],
    });
    expect(review.muscles).toMatchObject({
      goal: 10,
      atGoal: 2,
      previousAtGoal: 1,
      totalSets: 24,
      previousTotalSets: 24,
    });
    expect(review.muscles?.movers).toEqual([
      { muscle: 'Chest', sets: 12, change: 6 },
      { muscle: 'Back', sets: 10, change: -4 },
      { muscle: 'Biceps', sets: 0, change: -4 },
    ]);
  });

  it('has no muscle review without set data, and no comparison without an earlier week', () => {
    expect(weeklyReview(base).muscles).toBeNull();
    const only = weeklyReview({ ...base, muscleWeeks: [week([['Chest', 10]])] }).muscles;
    expect(only).toMatchObject({ atGoal: 1, previousAtGoal: null, previousTotalSets: null });
    expect(only?.movers).toEqual([]);
  });

  it('reads zone minutes against each goal from the dashboard weeks', () => {
    expect(weeklyReview(base).cardio).toBeNull();
    const review = weeklyReview({
      ...base,
      cardioWeeks: [
        reviewCardioWeek('2026-11-02', 110, { 4: [15, 20], 2: [70, 150] }),
        reviewCardioWeek('2026-10-26', 60, { 2: [60, 150] }),
      ],
    });
    expect(review.cardio).toEqual({
      totalMinutes: 110,
      previousTotalMinutes: 60,
      zones: [
        { zone: 2, minutes: 70, previousMinutes: 60, goalMinutes: 150 },
        { zone: 4, minutes: 15, previousMinutes: 0, goalMinutes: 20 },
      ],
    });
  });

  it('says zone minutes are not known while no heart-rate zones are set', () => {
    const cardioWeek = reviewCardioWeek('2026-11-02', 75, { 2: [0, 150] });
    cardioWeek.goals[0].zones_set = false;
    expect(weeklyReview({ ...base, cardioWeeks: [cardioWeek] }).cardio?.zones).toEqual([
      { zone: 2, minutes: 0, previousMinutes: null, goalMinutes: 150, unknown: true },
    ]);
  });

  it('follows the selected week through the cardio weeks, with no comparison past the data', () => {
    const cardioWeeks = [
      reviewCardioWeek('2026-11-02', 110, { 2: [70, 150] }),
      reviewCardioWeek('2026-10-26', 60, { 2: [60, 150] }),
    ];
    expect(weeklyReview({ ...base, cardioWeeks, weeksAgo: 1 }).cardio).toEqual({
      totalMinutes: 60,
      previousTotalMinutes: null,
      zones: [{ zone: 2, minutes: 60, previousMinutes: null, goalMinutes: 150 }],
    });
    expect(weeklyReview({ ...base, cardioWeeks, weeksAgo: 2 }).cardio).toBeNull();
  });

  it('matches dashboard weeks by start date, so an older cached dashboard is not misread', () => {
    const stale = weeklyReview({
      ...base,
      muscleWeeks: [week([['Chest', 12]], '2026-10-26')],
      cardioWeeks: [reviewCardioWeek('2026-10-26', 60, { 2: [60, 150] })],
    });
    expect(stale.muscles).toBeNull();
    expect(stale.cardio).toBeNull();
    const lastWeek = weeklyReview({
      ...base,
      weeksAgo: 1,
      muscleWeeks: [week([['Chest', 12]], '2026-10-26')],
      cardioWeeks: [reviewCardioWeek('2026-10-26', 60, { 2: [60, 150] })],
    });
    expect(lastWeek.muscles).toMatchObject({ atGoal: 1, previousAtGoal: null });
    expect(lastWeek.cardio?.totalMinutes).toBe(60);
  });

  it('reports whether a week has anything to review', () => {
    expect(reviewHasActivity(weeklyReview(base))).toBe(false);
    expect(
      reviewHasActivity(
        weeklyReview({ ...base, workouts: [reviewWorkout('w', '2026-11-03', [reviewSet(60, 5)])] }),
      ),
    ).toBe(true);
    expect(
      reviewHasActivity(
        weeklyReview({
          ...base,
          cardioWeeks: [reviewCardioWeek('2026-11-02', 30, {})],
        }),
      ),
    ).toBe(true);
  });

  it('averages body weight per week', () => {
    const review = weeklyReview({
      ...base,
      measurements: [
        { measurement_date: '2026-11-03', weight_kg: 80 },
        { measurement_date: '2026-11-07', weight_kg: 81 },
        { measurement_date: '2026-10-29', weight_kg: 82 },
      ],
    });
    expect(review.body).toEqual({
      averageKg: 80.5,
      previousAverageKg: 82,
      checkIns: 2,
      towardsGoal: false,
    });
    expect(weeklyReview(base).body).toEqual({
      averageKg: null,
      previousAverageKg: null,
      checkIns: 0,
      towardsGoal: false,
    });
  });

  it('judges a change of weight by the goal in force that week', () => {
    const measurements = [
      { measurement_date: '2026-11-03', weight_kg: 83 },
      { measurement_date: '2026-10-29', weight_kg: 82 },
      { measurement_date: '2026-10-20', weight_kg: 84 },
    ];
    const cut = { start_date: '2026-09-01', start_weight_kg: 90, target_weight_kg: 80 };
    const gain = { start_date: '2026-11-02', start_weight_kg: 82, target_weight_kg: 86 };
    const towardsGoal = (bodyGoals: Array<typeof cut>, weeksAgo: number) =>
      weeklyReview({ ...base, measurements, bodyGoals, weeksAgo }).body.towardsGoal;
    // Down 2 kg last week while cutting, then up 1 kg this week while gaining.
    expect(towardsGoal([cut, gain], 1)).toBe(true);
    expect(towardsGoal([cut, gain], 0)).toBe(true);
    // Up 1 kg this week is not towards a goal to lose.
    expect(towardsGoal([cut], 0)).toBe(false);
    // The goal to gain had not started last week.
    expect(towardsGoal([gain], 1)).toBe(false);
  });

  it('judges a week in which the goal was set or changed by the goal it ended with', () => {
    const cut = { start_date: '2026-09-01', start_weight_kg: 90, target_weight_kg: 80 };
    const from = (start_date: string, target_weight_kg: number) => ({
      start_date,
      start_weight_kg: 82,
      target_weight_kg,
    });
    const towardsGoal = (weightKg: number, ...bodyGoals: Array<typeof cut>) =>
      weeklyReview({
        ...base,
        measurements: [
          { measurement_date: '2026-11-03', weight_kg: weightKg },
          { measurement_date: '2026-10-29', weight_kg: 82 },
        ],
        bodyGoals,
      }).body.towardsGoal;
    // The first goal, set on Friday or on the week's last day.
    expect(towardsGoal(81, from('2026-11-06', 78))).toBe(true);
    expect(towardsGoal(81, from('2026-11-08', 78))).toBe(true);
    expect(towardsGoal(81, from('2026-11-09', 78))).toBe(false);
    // From losing to gaining on Friday, without having reached the first goal.
    expect(towardsGoal(81, cut, from('2026-11-06', 86))).toBe(false);
    expect(towardsGoal(83, cut, from('2026-11-06', 86))).toBe(true);
  });

  it('does not show a loss to a low weight as good, by the sex of the account', () => {
    const lose = { start_date: '2026-09-01', start_weight_kg: 66, target_weight_kg: 50 };
    const towardsGoal = (sex?: 'male' | 'female') =>
      weeklyReview({
        ...base,
        measurements: [
          { measurement_date: '2026-11-03', weight_kg: 58 },
          { measurement_date: '2026-10-29', weight_kg: 59 },
        ],
        bodyGoals: [lose],
        sex,
      }).body.towardsGoal;
    expect(towardsGoal('male')).toBe(false);
    expect(towardsGoal()).toBe(false);
    expect(towardsGoal('female')).toBe(true);
  });

  it('counts reaching a goal that was replaced later the same week', () => {
    const cut = { start_date: '2026-09-01', start_weight_kg: 90, target_weight_kg: 80 };
    const gain = { start_date: '2026-11-06', start_weight_kg: 80, target_weight_kg: 86 };
    const hold = { ...gain, maintenance_min_kg: 79, maintenance_max_kg: 81, target_weight_kg: 80 };
    const towardsGoal = (day: string, next: typeof gain, before = 82) =>
      weeklyReview({
        ...base,
        measurements: [
          { measurement_date: day, weight_kg: 79.8 },
          { measurement_date: '2026-10-29', weight_kg: before },
        ],
        bodyGoals: [cut, next],
      }).body.towardsGoal;
    // Reached on Tuesday, or on the Friday the next goal was set.
    expect(towardsGoal('2026-11-03', gain)).toBe(true);
    expect(towardsGoal('2026-11-06', gain)).toBe(true);
    expect(towardsGoal('2026-11-03', hold)).toBe(true);
    // Already reached the week before, or only after the goal to gain had replaced it.
    expect(towardsGoal('2026-11-03', gain, 79.9)).toBe(false);
    expect(towardsGoal('2026-11-07', gain)).toBe(false);
  });

  it('knows a planned deload week, and that a block runs on after its planned end', () => {
    const block = (start: string, extra: Partial<TrainingBlock> = {}): TrainingBlock => ({
      id: start,
      name: 'Deload week',
      start_date: start,
      end_date: null,
      deload: true,
      ...extra,
    });
    const deloads = (...blocks: TrainingBlock[]) =>
      [0, 1, 2].map((weeksAgo) => weeklyReview({ ...base, blocks, weeksAgo }).deload);

    // Planned for the whole of last week, and still the running block this week.
    expect(deloads(block('2026-10-26', { planned_end_date: '2026-11-01' }))).toEqual([
      false,
      true,
      false,
    ]);
    // Thursday to Wednesday: four days of last week, three of this one.
    expect(deloads(block('2026-10-29', { planned_end_date: '2026-11-04' }))).toEqual([
      false,
      true,
      false,
    ]);
    // Friday to Thursday: three days of last week, four of this one.
    expect(deloads(block('2026-10-30', { planned_end_date: '2026-11-05' }))).toEqual([
      true,
      false,
      false,
    ]);
    // Two planned weeks are both deload weeks.
    expect(deloads(block('2026-10-26', { planned_end_date: '2026-11-08' }))).toEqual([
      true,
      true,
      false,
    ]);
    // The next block started after three days, whatever had been planned.
    expect(
      deloads(
        block('2026-10-26', { planned_end_date: '2026-11-08', end_date: '2026-10-29' }),
        block('2026-10-29', { deload: false }),
      ),
    ).toEqual([false, false, false]);
    // No planned end, or not a deload at all.
    expect(deloads(block('2026-10-26'))).toEqual([false, false, false]);
    expect(deloads(block('2026-10-26', { planned_end_date: '2026-11-08', deload: false }))).toEqual(
      [false, false, false],
    );
    expect(deloads()).toEqual([false, false, false]);
  });
});

describe('last week’s review', () => {
  const offered = (input: Partial<Parameters<typeof lastWeekReview>[0]>) =>
    lastWeekReview({
      loaded: true,
      dashboardWeekStart: '2026-12-21',
      workouts: [],
      records: [],
      measurements: [],
      muscleWeeks: [],
      muscleGoal: 10,
      cardioWeeks: [
        { week_start: '2026-12-21', total_minutes: 0, goals: [] },
        { week_start: '2026-12-14', total_minutes: 45, goals: [] },
      ],
      today: '2026-12-26',
      ...input,
    });

  it('is there after a week of cardio saved without a workout', () => {
    const { available, review } = offered({ cardioDates: ['2026-12-16'] });
    expect(available).toBe(true);
    expect(review?.cardio?.totalMinutes).toBe(45);
    // Cardio of this week or the week before that one is not last week's.
    expect(offered({ cardioDates: ['2026-12-13', '2026-12-21'] }).available).toBe(false);
    expect(offered({}).available).toBe(false);
    // Never drawn from an older dashboard.
    expect(
      offered({ cardioDates: ['2026-12-16'], dashboardWeekStart: '2026-12-14' }).available,
    ).toBe(false);
  });

  it('still leaves out a week of sample workouts only', () => {
    const lifted = reviewWorkout('own', '2026-12-16', [reviewSet(100, 5)]);
    expect(offered({ workouts: [lifted] }).available).toBe(true);
    expect(offered({ workouts: [{ ...lifted, is_sample: true }] }).available).toBe(false);
  });
});
