import { describe, expect, it } from 'vitest';
import {
  bodyGoalKind,
  bodyGoalOn,
  bodyGoalName,
  maintenanceStatus,
  movedTowardsGoal,
  bodyHistoryWithWeightChanges,
  summarizeBodyHistory,
  weightChangeAmount,
} from './bodyMeasurementHistory';
import { addDays } from './trainingSummary';

const measurements = [
  { measurement_date: '2026-10-01', weight_kg: 90, body_fat_pct: null },
  { measurement_date: '2026-09-30', weight_kg: 80, body_fat_pct: 12 },
  { measurement_date: '2026-09-28', weight_kg: 70, body_fat_pct: 14 },
  { measurement_date: '2026-09-27', weight_kg: 60, body_fat_pct: 16 },
];

describe('bodyweight history summaries', () => {
  it('groups weeks from Monday through Sunday and keeps the newest week first', () => {
    expect(summarizeBodyHistory(measurements, 'week', 'average')).toEqual([
      {
        start_date: '2026-09-28',
        end_date: '2026-10-04',
        weight_kg: 80,
        body_fat_pct: 13,
        count: 3,
      },
      {
        start_date: '2026-09-21',
        end_date: '2026-09-27',
        weight_kg: 60,
        body_fat_pct: 16,
        count: 1,
      },
    ]);
  });

  it('uses calendar months, median values, and only known body fat readings', () => {
    expect(summarizeBodyHistory(measurements, 'month', 'median')).toEqual([
      {
        start_date: '2026-10-01',
        end_date: '2026-10-31',
        weight_kg: 90,
        body_fat_pct: null,
        count: 1,
      },
      {
        start_date: '2026-09-01',
        end_date: '2026-09-30',
        weight_kg: 70,
        body_fat_pct: 14,
        count: 3,
      },
    ]);
  });
});

describe('bodyweight history changes', () => {
  const goal = (start_date: string, start_weight_kg: number, target_weight_kg: number) => ({
    start_date,
    start_weight_kg,
    target_weight_kg,
  });
  const cut = [goal('2026-01-01', 90, 80)];
  const bulk = [goal('2026-01-01', 80, 90)];
  const dated = (weights: number[], first = '2026-10-20') =>
    weights.map((weight_kg, index) => {
      const day = new Date(`${first}T00:00:00Z`);
      day.setUTCDate(day.getUTCDate() - index);
      return { measurement_date: day.toISOString().slice(0, 10), weight_kg };
    });
  const byDate = (entry: { measurement_date: string }) => entry.measurement_date;
  const history = dated([82, 83, 82]);
  const down = { direction: 'down', current_kg: 82, previous_kg: 83 } as const;
  const up = { direction: 'up', current_kg: 83, previous_kg: 82 } as const;

  it('marks losses favorably and gains unfavorably for a cutting goal', () => {
    expect(
      bodyHistoryWithWeightChanges(history, cut, byDate).map((entry) => entry.weight_change),
    ).toEqual([
      { ...down, status: 'favorable', goalDirection: 'loss' },
      { ...up, status: 'unfavorable', goalDirection: 'loss' },
      null,
    ]);
  });

  it('reverses the goal status for a bulking goal without reversing arrow direction', () => {
    expect(
      bodyHistoryWithWeightChanges(history, bulk, byDate).map((entry) => entry.weight_change),
    ).toEqual([
      { ...down, status: 'unfavorable', goalDirection: 'gain' },
      { ...up, status: 'favorable', goalDirection: 'gain' },
      null,
    ]);
  });

  it('shows neutral direction before any goal has started', () => {
    for (const goals of [[], [goal('2026-12-01', 90, 80)]]) {
      expect(bodyHistoryWithWeightChanges(history, goals, byDate)[0].weight_change).toEqual({
        ...down,
        status: 'neutral',
        goalDirection: null,
      });
    }
  });

  it('judges each change by the goal in force on the newer row and marks where goals change', () => {
    const cutThenBulk = [goal('2026-09-01', 90, 82), goal('2026-10-18', 82, 86)];
    const rows = bodyHistoryWithWeightChanges(dated([84, 84.5, 84.2, 83.6]), cutThenBulk, byDate);
    // 20 and 19 Oct fall under the bulk, 18 Oct is its first day and 17 Oct is still the cut.
    expect(rows.map((row) => row.weight_change?.status ?? null)).toEqual([
      'unfavorable',
      'favorable',
      'favorable',
      null,
    ]);
    expect(rows.map((row) => row.weight_change?.goalDirection ?? null)).toEqual([
      'gain',
      'gain',
      'gain',
      null,
    ]);
    expect(rows.map((row) => row.goal_change)).toEqual([null, null, cutThenBulk[1], null]);
  });

  it('marks the first goal against earlier check-ins but not below the oldest row', () => {
    const first = [goal('2026-10-19', 84, 80)];
    const rows = bodyHistoryWithWeightChanges(dated([83, 84, 85]), first, byDate);
    expect(rows.map((row) => row.goal_change)).toEqual([null, first[0], null]);
    expect(rows[1].weight_change?.status).toBe('favorable');
    expect(rows[2].weight_change).toBeNull();
    const onlyGoalRows = bodyHistoryWithWeightChanges(dated([83, 84]), cut, byDate);
    expect(onlyGoalRows.map((row) => row.goal_change)).toEqual([null, null]);
  });

  it('uses the latest goal set on the same day', () => {
    const sameDay = [
      { ...goal('2026-10-01', 84, 80), created_at: '2026-10-01T08:00:00Z' },
      { ...goal('2026-10-01', 84, 88), created_at: '2026-10-01T09:00:00Z' },
    ];
    expect(bodyHistoryWithWeightChanges(history, sameDay, byDate)[0].weight_change).toMatchObject({
      status: 'unfavorable',
      goalDirection: 'gain',
    });
  });

  it('rewards moving back towards the target weight for a maintain goal', () => {
    const maintain = [goal('2026-01-01', 83, 83)];
    const rows = bodyHistoryWithWeightChanges(dated([83.2, 83.6, 82.5, 82.5]), maintain, byDate);
    expect(rows.map((row) => row.weight_change?.status ?? null)).toEqual([
      'favorable',
      'unfavorable',
      null,
      null,
    ]);
    expect(rows[0].weight_change?.goalDirection).toBe('maintain');
    // 83.5 and 82.5 kg are equally far from 83 kg, so crossing the target is neutral.
    const crossing = bodyHistoryWithWeightChanges(dated([83.5, 82.5]), maintain, byDate);
    expect(crossing[0].weight_change?.status).toBe('neutral');
  });

  it('is neither for nor against going further once a loss or gain goal is reached', () => {
    const statuses = (weights: number[], goals: typeof cut) =>
      bodyHistoryWithWeightChanges(dated(weights), goals, byDate).map(
        (row) => row.weight_change?.status ?? null,
      );
    // Newest first: past the goal, back up to just above it, further past it, and reaching it.
    expect(statuses([80.5, 79.4, 79, 79.6, 81], cut)).toEqual([
      'unfavorable',
      'neutral',
      'neutral',
      'favorable',
      null,
    ]);
    expect(statuses([91, 90.2, 89], bulk)).toEqual(['neutral', 'favorable', null]);
  });

  it('treats movement inside the band as neutral and rewards approaching it from either side', () => {
    const band = { ...goal('2026-01-01', 84, 84), maintenance_min_kg: 82, maintenance_max_kg: 86 };
    for (const [current, previous, status] of [
      [82, 86, 'neutral'],
      [84, 82, 'neutral'],
      [86, 87, 'favorable'],
      [82, 81, 'favorable'],
      [81, 82, 'unfavorable'],
      [87, 86, 'unfavorable'],
      [81, 87, 'neutral'],
      [88, 89, 'favorable'],
    ] as const) {
      const [row] = bodyHistoryWithWeightChanges(dated([current, previous]), [band], byDate);
      expect(row.weight_change?.status, `${previous} → ${current}`).toBe(status);
    }
    expect(bodyGoalName(band, 'kg')).toBe('Maintain 82–86 kg');
    expect(bodyGoalName(band, 'lb')).toBe('Maintain 180.8–189.6 lb');
    expect(
      bodyGoalName({ ...band, maintenance_min_kg: 82.01, maintenance_max_kg: 82.02 }, 'kg'),
    ).toBe('Maintain 82.01–82.02 kg');
    expect(maintenanceStatus(band, 82)).toBe('In range');
    expect(maintenanceStatus(band, 86)).toBe('In range');
    expect(maintenanceStatus(band, 81)).toBe('Below range');
    expect(maintenanceStatus(band, 87)).toBe('Above range');
  });

  it('omits arrows for ties, floating-point aggregate noise, missing or invalid comparisons', () => {
    const entries = dated([82, 82, 82 + Number.EPSILON * 82, Number.NaN, 80]);
    expect(
      bodyHistoryWithWeightChanges(entries, cut, byDate).map((entry) => entry.weight_change),
    ).toEqual([null, null, null, null, null]);
    expect(bodyHistoryWithWeightChanges([], cut, byDate)).toEqual([]);
  });

  it('compares adjacent available period statistics rather than individual measurements', () => {
    const entries = [
      { measurement_date: '2026-10-12', weight_kg: 80, body_fat_pct: null },
      { measurement_date: '2026-10-13', weight_kg: 90, body_fat_pct: null },
      { measurement_date: '2026-09-07', weight_kg: 84, body_fat_pct: null },
      { measurement_date: '2026-08-03', weight_kg: 86, body_fat_pct: null },
    ];
    for (const period of ['week', 'month'] as const) {
      for (const statistic of ['average', 'median'] as const) {
        const rows = bodyHistoryWithWeightChanges(
          summarizeBodyHistory(entries, period, statistic),
          cut,
          (summary) => summary.end_date,
        );
        expect(rows.map((row) => row.weight_kg)).toEqual([85, 84, 86]);
        expect(rows.map((row) => row.weight_change?.status ?? null)).toEqual([
          'unfavorable',
          'favorable',
          null,
        ]);
      }
    }
  });

  it('retains the comparison across a page boundary and does not modify source weights', () => {
    const entries = dated(Array.from({ length: 10 }, (_, index) => 80 + index / 10));
    const rows = bodyHistoryWithWeightChanges(entries, cut, byDate);
    expect(rows.slice(0, 8)[7].weight_change).toEqual({
      direction: 'down',
      current_kg: 80.7,
      previous_kg: 80.8,
      status: 'favorable',
      goalDirection: 'loss',
    });
    expect(rows.slice(8)[0].weight_change?.status).toBe('favorable');
    expect(rows.at(-1)?.weight_change).toBeNull();
    expect(entries[0]).toEqual({ measurement_date: '2026-10-20', weight_kg: 80 });
  });

  it('says nothing for or against a loss to a low weight in a history row', () => {
    const lose = [{ start_date: '2026-01-01', start_weight_kg: 66, target_weight_kg: 45 }];
    const rows = dated([59.5, 60.5, 61]);
    const statuses = (sex?: 'male' | 'female') =>
      bodyHistoryWithWeightChanges(rows, lose, byDate, sex).map(
        (row) => row.weight_change?.status ?? null,
      );
    expect(statuses('male')).toEqual(['neutral', 'favorable', null]);
    expect(statuses()).toEqual(['neutral', 'favorable', null]);
    expect(statuses('female')).toEqual(['favorable', 'favorable', null]);
    // Against a goal to gain, the same loss is still a step away from it.
    const gain = [{ start_date: '2026-01-01', start_weight_kg: 58, target_weight_kg: 70 }];
    expect(bodyHistoryWithWeightChanges(rows, gain, byDate, 'male')[0].weight_change?.status).toBe(
      'unfavorable',
    );
  });
});

describe('bodyweight goal kinds', () => {
  it('treats an unchanged target as maintaining and finds the goal in force on a date', () => {
    expect(bodyGoalKind({ start_weight_kg: 84, target_weight_kg: 84 })).toBe('maintain');
    expect(bodyGoalKind({ start_weight_kg: 84, target_weight_kg: 80 })).toBe('loss');
    expect(bodyGoalKind({ start_weight_kg: 80, target_weight_kg: 84 })).toBe('gain');
    const goals = [
      { start_date: '2026-09-01', start_weight_kg: 90, target_weight_kg: 82 },
      { start_date: '2026-10-17', start_weight_kg: 82, target_weight_kg: 86 },
    ];
    expect(bodyGoalOn(goals, '2026-08-31')).toBeNull();
    expect(bodyGoalOn(goals, '2026-10-16')).toBe(goals[0]);
    expect(bodyGoalOn(goals, '2026-10-17')).toBe(goals[1]);
  });

  const goalFrom = (start: number, target: number, range?: [number, number]) => ({
    start_date: '2026-01-01',
    start_weight_kg: start,
    target_weight_kg: target,
    maintenance_min_kg: range?.[0] ?? null,
    maintenance_max_kg: range?.[1] ?? null,
  });
  /** From one weight to another in `days`, ending 20 October. */
  const moved = (
    goal: Parameters<typeof movedTowardsGoal>[0],
    from: number,
    to: number,
    { days = 30, sex = 'male' }: { days?: number; sex?: 'male' | 'female' | null } = {},
  ) =>
    movedTowardsGoal(
      goal,
      from,
      { measurement_date: '2026-10-20', weight_kg: to },
      [{ measurement_date: addDays('2026-10-20', -days), weight_kg: from }],
      sex,
    );

  it('knows a change towards the goal, whichever way the goal goes', () => {
    const lose = goalFrom(90, 82);
    expect(moved(lose, 86, 85)).toBe(true);
    expect(moved(lose, 85, 86)).toBe(false);
    // The check-in that reaches the goal still counts; losing more after it does not.
    expect(moved(lose, 82.4, 81.8)).toBe(true);
    expect(moved(lose, 81.8, 81)).toBe(false);

    const gain = goalFrom(80, 84);
    expect(moved(gain, 81, 82)).toBe(true);
    expect(moved(gain, 82, 81)).toBe(false);
    expect(moved(gain, 84.2, 85)).toBe(false);

    expect(moved(lose, 85, 85)).toBe(false);
    expect(moved(null, 86, 85)).toBe(false);
  });

  it('counts coming back to a range, but not falling out on its other side', () => {
    const keep = goalFrom(83, 83, [82, 84]);
    expect(moved(keep, 85, 84.4)).toBe(true);
    expect(moved(keep, 85, 82)).toBe(true);
    expect(moved(keep, 81, 81.6)).toBe(true);
    expect(moved(keep, 81, 84)).toBe(true);
    expect(moved(keep, 82.5, 83.5)).toBe(false);
    expect(moved(keep, 83, 85)).toBe(false);
    // Nearer to the range than before, but past it.
    expect(moved(keep, 87, 81)).toBe(false);
    expect(moved(keep, 78, 84.5)).toBe(false);
    // A goal from before ranges keeps one weight.
    expect(moved(goalFrom(80, 80), 82, 80)).toBe(true);
    expect(moved(goalFrom(80, 80), 82, 78.5)).toBe(false);
    expect(moved(goalFrom(80, 80), 77, 81)).toBe(false);
  });

  it('never praises a loss that ends at a low weight, whatever the goal', () => {
    const lose = goalFrom(66, 45);
    // 60 kg for a man or an unset sex, 50 kg for a woman: the limits "Goal reached" uses.
    expect(moved(lose, 61, 60)).toBe(true);
    expect(moved(lose, 61, 59.9)).toBe(false);
    expect(moved(lose, 61, 59.9, { sex: null })).toBe(false);
    expect(moved(lose, 61, 59.9, { sex: 'female' })).toBe(true);
    expect(moved(lose, 51, 50, { sex: 'female' })).toBe(true);
    expect(moved(lose, 51, 49.9, { sex: 'female' })).toBe(false);
    // Down into a range that is itself low.
    expect(moved(goalFrom(56, 56, [55, 57]), 59, 58)).toBe(false);
    // Gaining from a low weight is still good news.
    expect(moved(goalFrom(45, 60), 46, 47)).toBe(true);
    expect(moved(goalFrom(56, 56, [55, 57]), 53, 54)).toBe(true);
  });

  it('does not praise a loss far past the target or a fast one', () => {
    // More than 3% below the target of 80 kg, in one step from above it.
    expect(moved(goalFrom(90, 80), 82, 77.6)).toBe(true);
    expect(moved(goalFrom(90, 80), 82, 77.5)).toBe(false);
    // 2.5% for water and 1% a week: 4 kg of 100 in two weeks is fine, 5 kg is not.
    expect(moved(goalFrom(110, 80), 100, 96, { days: 14 })).toBe(true);
    expect(moved(goalFrom(110, 80), 100, 95, { days: 14 })).toBe(false);
    expect(moved(goalFrom(110, 80), 100, 95, { days: 21 })).toBe(true);
    // Gaining fast is not a loss.
    expect(moved(goalFrom(70, 90), 72, 80, { days: 7 })).toBe(true);
  });

  it('praises a loss back into a maintenance range by the same rule', () => {
    const keep = goalFrom(83, 83, [82, 84]);
    expect(moved(keep, 90, 83, { days: 1 })).toBe(false);
    // 2.5% for water and 1% a week, as for a goal to lose.
    expect(moved(keep, 85, 83.5, { days: 1 })).toBe(true);
    expect(moved(keep, 90, 84, { days: 28 })).toBe(false);
    expect(moved(keep, 90, 84, { days: 35 })).toBe(true);
    // A wide range is good down to its lower end, however far that is from its middle.
    const wide = goalFrom(85, 85, [80, 90]);
    expect(moved(wide, 91, 80.5, { days: 90 })).toBe(true);
    // Up into the range has no such limit.
    expect(moved(keep, 76, 83, { days: 7 })).toBe(true);
  });

  it('keeps a rapid loss grey even when it returns to the maintenance band', () => {
    const history = [
      { measurement_date: '2026-10-20', weight_kg: 83 },
      { measurement_date: '2026-10-19', weight_kg: 90 },
    ];
    const goal = { ...goalFrom(83, 83, [82, 84]), start_date: '2026-01-01' };
    const [row] = bodyHistoryWithWeightChanges(history, [goal], (item) => item.measurement_date);
    expect(row.weight_change?.status).toBe('neutral');
  });

  it('measures a fast loss against every check-in before it, not only the last one', () => {
    const lose = goalFrom(110, 80);
    const weighIn = (measurement_date: string, weight_kg: number) => ({
      measurement_date,
      weight_kg,
    });
    const day = weighIn('2026-10-20', 94);
    const slow = [weighIn('2026-10-13', 94.5), weighIn('2026-09-01', 98)];
    expect(movedTowardsGoal(lose, 94.5, day, slow, 'male')).toBe(true);
    const fast = [weighIn('2026-10-13', 94.5), weighIn('2026-10-06', 100)];
    expect(movedTowardsGoal(lose, 94.5, day, fast, 'male')).toBe(false);
    // Later check-ins don't change what was said about an earlier one.
    expect(movedTowardsGoal(lose, 94.5, day, [...slow, weighIn('2026-10-27', 120)], 'male')).toBe(
      true,
    );
  });
});

describe('bodyweight change amounts', () => {
  const change = (current_kg: number, previous_kg: number) => ({
    direction: current_kg > previous_kg ? ('up' as const) : ('down' as const),
    current_kg,
    previous_kg,
    status: 'neutral' as const,
    goalDirection: null,
  });

  it('matches the difference between the rounded weights shown in each row', () => {
    // 84.14 and 83.36 kg are shown as 84.1 and 83.4 kg, a 0.7 kg change.
    expect(weightChangeAmount(change(84.14, 83.36), 'kg', 1)).toBe('0.7');
    expect(weightChangeAmount(change(84.15, 83.4), 'kg', 2)).toBe('0.75');
    expect(weightChangeAmount(change(90, 80), 'kg', 1)).toBe('10');
    expect(weightChangeAmount(change(90, 80), 'kg', 1, true)).toBe('10.0');
    expect(weightChangeAmount(change(80.5, 80.3), 'kg', 2)).toBe('0.2');
    expect(weightChangeAmount(change(80, 79), 'lb', 1)).toBe('2.2');
  });

  it('shows the smallest visible step rather than zero for changes hidden by rounding', () => {
    expect(weightChangeAmount(change(80.02, 80.01), 'kg', 1)).toBe('<0.1');
    expect(weightChangeAmount(change(80.004, 80.001), 'kg', 2)).toBe('<0.01');
  });
});
