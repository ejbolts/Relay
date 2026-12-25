import { describe, expect, it } from 'vitest';
import {
  bestSetLabel,
  hasProgressValue,
  lowerIsBetter,
  personalBestProgressPoint,
  progressPointsForChart,
  weeklyProgressPoints,
} from './progressChart';
import type { ProgressPoint } from './types';
import { KG_TO_LB } from './weightUnits';

function point(workout_date: string, estimated_1rm: number): ProgressPoint {
  return {
    workout_date,
    workout_id: workout_date,
    best_weight_kg: estimated_1rm,
    best_reps: 8,
    estimated_1rm,
    volume_kg: estimated_1rm * 8,
    best_rpe: null,
  };
}

describe('exercise progress chart points', () => {
  it('removes missing zero values, sorts by date, and applies the selected range', () => {
    const points = [
      point('2026-09-20', 100),
      point('2022-08-05', 0),
      point('2026-08-19', 80),
      point('2026-09-01', 90),
    ];

    expect(
      progressPointsForChart(points, 'estimated_1rm', '1m').map(
        (progressPoint) => progressPoint.workout_date,
      ),
    ).toEqual(['2026-09-01', '2026-09-20']);
    expect(
      progressPointsForChart(points, 'estimated_1rm', 'all').map(
        (progressPoint) => progressPoint.workout_date,
      ),
    ).toEqual(['2026-08-19', '2026-09-01', '2026-09-20']);
  });

  it('starts from a pinch window instead of the range when one is given', () => {
    const points = [point('2026-08-19', 100), point('2026-09-01', 105), point('2026-09-20', 110)];
    expect(
      progressPointsForChart(points, 'estimated_1rm', 'all', '2026-09-10').map(
        (progressPoint) => progressPoint.workout_date,
      ),
    ).toEqual(['2026-09-20']);
  });

  it('finds the workout date for each personal best and uses the latest tied result', () => {
    const points = [point('2026-08-19', 80), point('2026-09-01', 100), point('2026-09-20', 100)];
    points[0].best_weight_kg = 120;

    expect(personalBestProgressPoint(points, 'best_weight_kg')?.workout_date).toBe('2026-08-19');
    expect(personalBestProgressPoint(points, 'estimated_1rm')?.workout_date).toBe('2026-09-20');
  });

  it('reads less weight as better only for the weight of an assisted lift', () => {
    const assisted = { name: 'Assisted Pull-up', equipment: 'Machine' };
    expect(lowerIsBetter(assisted, 'best_weight_kg')).toBe(true);
    // Its estimate is of the body less the help, so there more is better.
    expect(lowerIsBetter(assisted, 'estimated_1rm')).toBe(false);
    expect(lowerIsBetter({ name: 'Pull-up', equipment: 'Bodyweight' }, 'best_weight_kg')).toBe(
      false,
    );
    const points = [point('2026-08-19', 40), point('2026-09-01', 20), point('2026-09-20', 55)];
    expect(personalBestProgressPoint(points, 'best_weight_kg', true)?.workout_date).toBe(
      '2026-09-01',
    );
  });
});

describe('the best of a lift that logs help', () => {
  /** A session as the server sends it: `ratio` is null without a logged weight or a bodyweight. */
  const help = (date: string, kg: number, reps: number, ratio: number | null): ProgressPoint => ({
    ...point(date, 60),
    best_weight_kg: kg,
    best_reps: reps,
    relative_strength: ratio,
  });
  const best = (points: ProgressPoint[]) =>
    personalBestProgressPoint(points, 'best_weight_kg', true)?.workout_date;
  const charted = (points: ProgressPoint[]) =>
    progressPointsForChart(points, 'best_weight_kg', 'all').map((item) => item.best_weight_kg);

  it('takes a logged 0 as the best there is, and charts it', () => {
    const points = [
      help('2026-11-01', 20, 8, 0.75),
      help('2026-12-10', 0, 5, 1),
      help('2026-12-17', 10, 12, 0.88),
    ];
    expect(best(points)).toBe('2026-12-10');
    expect(charted(points)).toEqual([20, 0, 10]);
  });

  it('leaves out an empty weight, which the server sends as 0 too', () => {
    const points = [help('2026-11-01', 20, 8, 0.75), help('2026-12-10', 0, 12, null)];
    expect(best(points)).toBe('2026-11-01');
    expect(charted(points)).toEqual([20]);
    // Without a known bodyweight no session has a ratio, so a 0 could be either.
    const unweighed = points.map((item) => ({ ...item, relative_strength: null }));
    expect(best(unweighed)).toBe('2026-11-01');
    expect(charted(unweighed)).toEqual([20]);
    // Only extra reps, with no full one.
    expect(hasProgressValue(help('2026-12-10', 0, 0, 1), 'best_weight_kg')).toBe(false);
  });

  it('counts a 0 as nothing in the other metrics', () => {
    const none = { ...help('2026-12-10', 0, 5, 1), estimated_1rm: 0, volume_kg: 0 };
    expect(progressPointsForChart([none], 'volume_kg', 'all')).toEqual([]);
    expect(personalBestProgressPoint([none], 'estimated_1rm')).toBeNull();
  });

  it('lets more reps win at equal help, and then the latest', () => {
    expect(best([help('2026-01-02', 20, 12, 0.75), help('2026-01-03', 20, 8, 0.75)])).toBe(
      '2026-01-02',
    );
    expect(best([help('2026-01-02', 20, 8, 0.75), help('2026-01-03', 20, 8, 0.75)])).toBe(
      '2026-01-03',
    );
    // 44 lb typed and 44 lb imported are the same help, as the ranking has it.
    expect(
      best([help('2026-01-02', 44 / KG_TO_LB, 9, 0.75), help('2026-01-03', 19.958, 8, 0.75)]),
    ).toBe('2026-01-02');
    // On any other lift the latest session at the best weight still counts.
    const lifted = [help('2026-01-02', 20, 12, 0.25), help('2026-01-03', 20, 8, 0.25)];
    expect(personalBestProgressPoint(lifted, 'best_weight_kg')?.workout_date).toBe('2026-01-03');
  });

  it('charts the least help of each week, and the heaviest set of any other lift', () => {
    // Monday to Sunday, then the next Monday.
    const week = [
      help('2026-01-05', 20, 8, 0.75),
      help('2026-01-07', 10, 5, 0.9),
      help('2026-01-09', 10, 9, 0.9),
      help('2026-01-11', 30, 12, 0.6),
      help('2026-01-12', 40, 8, 0.5),
    ];
    const days = (lowest: boolean) =>
      weeklyProgressPoints(week, 'best_weight_kg', lowest).map((item) => item.workout_date);
    expect(days(true)).toEqual(['2026-01-09', '2026-01-12']);
    expect(days(false)).toEqual(['2026-01-11', '2026-01-12']);
  });

  it('says no help in words', () => {
    expect(bestSetLabel(help('2026-12-10', 0, 5, 1), true, '≈ ', 'kg')).toBe('No help × 5');
    expect(bestSetLabel(help('2026-12-10', 20, 8, 0.75), true, '≈ ', 'kg')).toBe('≈ 20 kg × 8');
    expect(bestSetLabel(help('2026-12-10', 100, 5, 1.2), false, '', 'kg')).toBe('100 kg × 5');
  });
});
