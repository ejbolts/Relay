import { describe, expect, it } from 'vitest';
import { lowerIsBetter, personalBestProgressPoint, progressPointsForChart } from './progressChart';
import type { ProgressPoint } from './types';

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
