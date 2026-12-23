import { describe, expect, it } from 'vitest';
import {
  BODY_TREND_DURATION_OPTIONS,
  bodyTrendCutoffDate,
  clipBodyWeightGoalPath,
  filterMeasurementsByRange,
  nearestChartPointIndex,
  summarizeBodyWeightTrend,
  trailingWeekAverageKg,
  trailingWeekAveragesKg,
} from './bodyTrend';

describe('body-composition chart ranges and scrubbing', () => {
  const measurements = [
    { measurement_date: '2025-07-31', weight_kg: 90 },
    { measurement_date: '2025-10-30', weight_kg: 89 },
    { measurement_date: '2025-10-31', weight_kg: 88 },
    { measurement_date: '2026-04-29', weight_kg: 87 },
    { measurement_date: '2026-04-30', weight_kg: 86 },
    { measurement_date: '2026-07-31', weight_kg: 85 },
  ];

  it('filters calendar ranges relative to the latest measurement', () => {
    expect(
      filterMeasurementsByRange(
        [
          { measurement_date: '2026-06-29' },
          { measurement_date: '2026-06-30' },
          { measurement_date: '2026-07-31' },
        ],
        '1m',
      ).map((item) => item.measurement_date),
    ).toEqual(['2026-06-30', '2026-07-31']);
    expect(
      filterMeasurementsByRange(measurements, '3m').map((item) => item.measurement_date),
    ).toEqual(['2026-04-30', '2026-07-31']);
    expect(
      filterMeasurementsByRange(measurements, '9m').map((item) => item.measurement_date),
    ).toEqual(['2025-10-31', '2026-04-29', '2026-04-30', '2026-07-31']);
    expect(filterMeasurementsByRange(measurements, '1y')).toEqual(measurements);
    expect(filterMeasurementsByRange(measurements, 'all')).toEqual(measurements);
  });

  it('selects and clamps the nearest point while scrubbing', () => {
    expect(nearestChartPointIndex(42, 42, 302, 4)).toBe(0);
    expect(nearestChartPointIndex(175, 42, 302, 4)).toBe(2);
    expect(nearestChartPointIndex(999, 42, 302, 4)).toBe(3);
  });

  it('clips a goal path to the selected chart window', () => {
    const clipped = clipBodyWeightGoalPath(
      {
        start_date: '2026-07-31',
        target_date: '2026-09-25',
        start_weight_kg: 87,
        target_weight_kg: 82,
      },
      '2026-08-23',
      '2026-09-23',
    );

    expect(clipped?.start_date).toBe('2026-08-23');
    expect(clipped?.target_date).toBe('2026-09-23');
    expect(clipped?.start_weight_kg).toBeCloseTo(84.946, 3);
    expect(clipped?.target_weight_kg).toBeCloseTo(82.179, 3);
  });

  it('omits goal paths that do not overlap the selected chart window', () => {
    expect(
      clipBodyWeightGoalPath(
        {
          start_date: '2026-07-01',
          target_date: '2026-07-31',
          start_weight_kg: 87,
          target_weight_kg: 85,
        },
        '2026-08-23',
        '2026-09-23',
      ),
    ).toBeNull();
  });
});

describe('bodyweight trend summary', () => {
  it('offers every requested duration', () => {
    expect(BODY_TREND_DURATION_OPTIONS.map((option) => option.value)).toEqual([
      '7d',
      '14d',
      '30d',
      '60d',
      '90d',
      '6m',
      '1y',
    ]);
  });

  it('calculates average and median inside an inclusive day window', () => {
    const summary = summarizeBodyWeightTrend(
      [
        { measurement_date: '2026-08-26', weight_kg: 60 },
        { measurement_date: '2026-08-27', weight_kg: 80 },
        { measurement_date: '2026-08-30', weight_kg: 90 },
        { measurement_date: '2026-09-02', weight_kg: 100 },
      ],
      '7d',
    );

    expect(summary).toEqual({ average: 90, median: 90, count: 3 });
  });

  it('uses calendar months and clamps month-end dates', () => {
    expect(bodyTrendCutoffDate('2026-08-31', '6m')).toBe('2026-02-28');
    expect(bodyTrendCutoffDate('2024-08-31', '6m')).toBe('2024-02-29');
    expect(bodyTrendCutoffDate('2026-09-02', '1y')).toBe('2025-09-02');
  });
});

it('works out every point’s trailing week average as one point at a time does', () => {
  const checkIns = [
    { measurement_date: '2026-03-01', weight_kg: 80.1 },
    { measurement_date: '2026-03-03', weight_kg: 79.7 },
    { measurement_date: '2026-03-03', weight_kg: 79.9 },
    { measurement_date: '2026-03-08', weight_kg: 79.3 },
    { measurement_date: '2026-03-20', weight_kg: 78.8 },
  ];
  const dates = [
    '2026-02-27',
    '2026-03-01',
    '2026-03-03',
    '2026-03-08',
    '2026-03-09',
    '2026-03-20',
  ];
  expect(trailingWeekAveragesKg(checkIns, dates)).toEqual(
    dates.map((date) => trailingWeekAverageKg(checkIns, date)),
  );
});

describe('trailingWeekAveragesKg', () => {
  it('matches trailingWeekAverageKg for every date, including repeated dates and gaps', () => {
    const measurements: Array<{ id: string; measurement_date: string; weight_kg: number }> = [];
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const day = new Date(2025, 9, 20, 12);
    for (let index = 0; index < 160; index += 1) {
      day.setDate(day.getDate() + (random() < 0.2 ? 3 : 1));
      const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
      measurements.push({ id: `m${index}`, measurement_date: date, weight_kg: 80 + random() * 5 });
      if (random() < 0.1) {
        measurements.push({ id: `d${index}`, measurement_date: date, weight_kg: 81.15 });
      }
    }
    // The app keeps check-ins newest first.
    measurements.reverse();
    // Every check-in date, plus days between them and after the last.
    const dates = [
      ...measurements.map((item) => item.measurement_date),
      '2026-03-01',
      '2027-01-01',
    ];
    const averages = trailingWeekAveragesKg(measurements, dates);
    dates.forEach((date, index) => {
      expect(averages[index]).toBe(trailingWeekAverageKg(measurements, date));
    });
  });
});
