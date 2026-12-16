import { describe, expect, it } from 'vitest';
import {
  CHART_DAY_MS,
  chartCirclesPath,
  chartDotsPath,
  chartGoalInWindow,
  chartIndexRange,
  chartLinePath,
  chartRecordIndexes,
  chartTimeAt,
  chartValueAt,
  chartViews,
  chartVisibleRange,
  chartWindowValues,
  chartWindowHas,
  chartWindowLabel,
  chartWindowRange,
  chartX,
  clampChartWindow,
  MIN_CHART_WINDOW_MS,
  nearestChartIndex,
  panChartWindow,
  pinchChartWindow,
  sameChartWindow,
  type ChartFrame,
} from './chartViewport';

const DAY = CHART_DAY_MS;
const domain = { start: 0, end: 100 * DAY };

describe('clampChartWindow', () => {
  it('keeps a window inside the domain without changing its width', () => {
    expect(clampChartWindow(-10 * DAY, 20 * DAY, domain.start, domain.end)).toEqual({
      start: 0,
      end: 30 * DAY,
    });
    expect(clampChartWindow(90 * DAY, 120 * DAY, domain.start, domain.end)).toEqual({
      start: 70 * DAY,
      end: 100 * DAY,
    });
  });

  it('is never narrower than a week nor wider than the domain', () => {
    expect(clampChartWindow(50 * DAY, 51 * DAY, domain.start, domain.end).end).toBe(
      50 * DAY + MIN_CHART_WINDOW_MS,
    );
    expect(clampChartWindow(-50 * DAY, 300 * DAY, domain.start, domain.end)).toEqual(domain);
    // A domain shorter than a week is shown whole.
    expect(clampChartWindow(0, DAY, 0, 3 * DAY)).toEqual({ start: 0, end: 3 * DAY });
  });
});

describe('pinchChartWindow', () => {
  it('zooms about the pinch centre', () => {
    // Spreading the fingers 2x at the middle of a 100-day window shows the middle 50 days.
    expect(pinchChartWindow(domain, 2, 0.5, 0.5, domain.start, domain.end)).toEqual({
      start: 25 * DAY,
      end: 75 * DAY,
    });
    // At the left quarter, the day under the fingers (day 25) stays a quarter across.
    const left = pinchChartWindow(domain, 2, 0.25, 0.25, domain.start, domain.end);
    expect(left.start + 0.25 * (left.end - left.start)).toBe(25 * DAY);
    expect(left.end - left.start).toBe(50 * DAY);
  });

  it('pans when the fingers move together', () => {
    const from = { start: 20 * DAY, end: 60 * DAY };
    // The day under the starting centre (day 40) follows the fingers to the left quarter.
    const moved = pinchChartWindow(from, 1, 0.5, 0.25, domain.start, domain.end);
    expect(moved).toEqual({ start: 30 * DAY, end: 70 * DAY });
  });

  it('stops at the data and at a week', () => {
    expect(pinchChartWindow(domain, 0.25, 0.5, 0.5, domain.start, domain.end)).toEqual(domain);
    const tight = pinchChartWindow(domain, 1000, 0.5, 0.5, domain.start, domain.end);
    expect(tight.end - tight.start).toBe(MIN_CHART_WINDOW_MS);
    // A bad scale changes nothing.
    expect(pinchChartWindow(domain, Number.NaN, 0.5, 0.5, domain.start, domain.end)).toEqual(
      domain,
    );
  });
});

describe('panChartWindow', () => {
  it('moves by a share of the window and stops at the ends', () => {
    const from = { start: 40 * DAY, end: 60 * DAY };
    expect(panChartWindow(from, 0.5, domain.start, domain.end)).toEqual({
      start: 50 * DAY,
      end: 70 * DAY,
    });
    expect(panChartWindow(from, -10, domain.start, domain.end)).toEqual({
      start: 0,
      end: 20 * DAY,
    });
  });
});

describe('index helpers', () => {
  const times = [0, 10, 20, 30, 40].map((day) => day * DAY);

  it('draws the points in a window and one beyond each edge', () => {
    expect(chartIndexRange(times, 12 * DAY, 28 * DAY)).toEqual([1, 3]);
    expect(chartIndexRange(times, 10 * DAY, 30 * DAY)).toEqual([0, 4]);
    expect(chartIndexRange(times, 0, 40 * DAY)).toEqual([0, 4]);
    expect(chartIndexRange([], 0, 1)).toEqual([0, -1]);
  });

  it('reads only the points inside a window', () => {
    expect(chartVisibleRange(times, 12 * DAY, 28 * DAY)).toEqual([2, 2]);
    expect(chartVisibleRange(times, 10 * DAY, 30 * DAY)).toEqual([1, 3]);
    expect(chartVisibleRange(times, 41 * DAY, 50 * DAY)).toEqual([5, 4]);
  });

  it('finds the nearest point within bounds', () => {
    expect(nearestChartIndex(times, 14 * DAY)).toBe(1);
    expect(nearestChartIndex(times, 16 * DAY)).toBe(2);
    expect(nearestChartIndex(times, -5 * DAY)).toBe(0);
    expect(nearestChartIndex(times, 99 * DAY)).toBe(4);
    expect(nearestChartIndex(times, 99 * DAY, 1, 2)).toBe(2);
    expect(nearestChartIndex(times, 0, 2, 3)).toBe(2);
    expect(nearestChartIndex([], 0)).toBe(-1);
  });
});

describe('paths', () => {
  const frame: ChartFrame = {
    left: 40,
    width: 100,
    top: 10,
    height: 100,
    start: 0,
    end: 100 * DAY,
    yMin: 0,
    yMax: 100,
  };

  it('maps time and value to pixels and back', () => {
    expect(chartX(frame, 50 * DAY)).toBe(90);
    expect(chartTimeAt(frame, 90)).toBe(50 * DAY);
    // One reading with no width is drawn in the middle.
    expect(chartX({ ...frame, start: 5, end: 5 }, 5)).toBe(90);
  });

  it('draws every point while there is room', () => {
    expect(chartLinePath([0, 50 * DAY], [0, 100], 0, 1, frame)).toBe('M40,110L90,10');
    expect(chartLinePath([0], [0], 0, -1, frame)).toBe('');
  });

  it('keeps each pixel column’s first, lowest, highest and last point for long series', () => {
    // 1,000 points across 100 px: 10 per column, alternating high and low.
    const times = Array.from({ length: 1000 }, (_, index) => (index / 10) * DAY);
    const values = times.map((_, index) => (index % 2 ? 90 : 10 + (index % 7)));
    const path = chartLinePath(times, values, 0, 999, frame);
    const points = path.split(/[ML]/).filter(Boolean);
    expect(points.length).toBeLessThanOrEqual(400);
    expect(points.length).toBeGreaterThanOrEqual(200);
    // The envelope survives: the highs (value 90) and the lowest lows (value 10) are kept.
    expect(path).toContain(',20L');
    expect(path).toContain(',100L');
  });

  it('draws a dot once per pixel cell', () => {
    const times = [0, 0.001 * DAY, 50 * DAY];
    const values = [50, 50, 50];
    expect(chartDotsPath(times, values, 0, 2, frame)).toBe('M40,60h0.1M90,60h0.1');
  });

  it('draws circles as arcs', () => {
    expect(chartCirclesPath([0], [0], [0], frame, 4)).toBe('M36,110a4,4 0 1,0 8,0a4,4 0 1,0 -8,0');
  });
});

describe('chartRecordIndexes', () => {
  it('marks each new best from the first point shown', () => {
    expect(chartRecordIndexes([5, 3, 6, 6, 8, 2], 0, 5)).toEqual([0, 2, 4]);
    expect(chartRecordIndexes([5, 3, 6, 6, 8, 2], 1, 5)).toEqual([1, 2, 4]);
    expect(chartRecordIndexes([5, 3, 6, 2], 0, 3, 'down')).toEqual([0, 1, 3]);
  });
});

describe('labels and range', () => {
  it('names the dates shown', () => {
    expect(
      chartWindowLabel({
        start: new Date(2026, 2, 3, 12).getTime(),
        end: new Date(2026, 5, 14, 12).getTime(),
      }),
    ).toBe('3 Mar – 14 Jun 2026');
    expect(
      chartWindowLabel({
        start: new Date(2025, 10, 3, 12).getTime(),
        end: new Date(2026, 5, 14, 12).getTime(),
      }),
    ).toBe('3 Nov 2025 – 14 Jun 2026');
  });

  it('follows a zoom with the nearest range chip', () => {
    const dates = ['2024-01-01', '2026-12-01'];
    const end = new Date(2026, 11, 1, 12).getTime();
    expect(chartWindowRange({ start: end - 32 * DAY, end }, dates)).toBe('1m');
    expect(chartWindowRange({ start: end - 100 * DAY, end }, dates)).toBe('3m');
    expect(chartWindowRange({ start: end - 360 * DAY, end }, dates)).toBe('1y');
    expect(chartWindowRange({ start: end - 1000 * DAY, end }, dates)).toBe('all');
  });

  it('tells whether a dated point is in view', () => {
    const window = {
      start: new Date(2026, 2, 3, 12).getTime(),
      end: new Date(2026, 5, 14, 12).getTime(),
    };
    expect(chartWindowHas(window, '2026-03-03')).toBe(true);
    expect(chartWindowHas(window, '2026-06-14')).toBe(true);
    expect(chartWindowHas(window, '2026-03-02')).toBe(false);
    expect(chartWindowHas(window, '2026-06-15')).toBe(false);
  });

  it('compares windows to within a minute', () => {
    expect(sameChartWindow({ start: 0, end: DAY }, { start: 1000, end: DAY - 1000 })).toBe(true);
    expect(sameChartWindow({ start: 0, end: DAY }, { start: 0, end: 2 * DAY })).toBe(false);
    expect(sameChartWindow(null, null)).toBe(true);
    expect(sameChartWindow(null, { start: 0, end: DAY })).toBe(false);
  });

  it('reads the line between points, and nothing beyond its ends', () => {
    const times = [10, 20, 40];
    const values = [1, 3, 7];
    expect(chartValueAt(times, values, 20)).toBe(3);
    expect(chartValueAt(times, values, 30)).toBe(5);
    expect(chartValueAt(times, values, 5)).toBeNull();
    expect(chartValueAt(times, values, 41)).toBeNull();
  });

  it('finds the domain and the usual view from a start date', () => {
    const times = [100, 200, 300];
    const background = [90, 310];
    expect(chartViews(times, background, null, null, null)).toEqual({
      domain: { start: 90, end: 310 },
      base: { start: 90, end: 310 },
    });
    // From 150: the first thing drawn there is the series point at 200.
    expect(chartViews(times, background, null, null, 150).base).toEqual({ start: 200, end: 310 });
    // A goal running into the range starts the view at the cut-off; a later marker does not.
    expect(chartViews(times, [], { start: 50, end: 400 }, 250, 150)).toEqual({
      domain: { start: 50, end: 400 },
      base: { start: 150, end: 400 },
    });
    // Nothing of the series in range: no usual view (the chart says it has no values).
    expect(chartViews(times, [], null, 350, 320).base).toBeNull();
  });

  it('holds the visible values and the line at the window edges on the axis', () => {
    const times = [0, 100, 200];
    const values = [10, 20, 40];
    const result = chartWindowValues(times, values, [150], [99], { start: 50, end: 150 });
    expect(result.first).toBe(1);
    expect(result.last).toBe(1);
    expect(result.values).toEqual([20, 99, 15, 30]);
    // No point inside: the neighbours either side.
    expect(chartWindowValues(times, values, [], [], { start: 110, end: 120 }).values).toEqual([
      20, 40, 22, 24,
    ]);
  });

  it('cuts a goal line to a window', () => {
    const goal = { start: 0, end: 100, startValue: 80, endValue: 70 };
    expect(chartGoalInWindow(goal, { start: 50, end: 200 })).toEqual({
      start: 50,
      end: 100,
      startValue: 75,
      endValue: 70,
    });
    expect(chartGoalInWindow(goal, { start: 150, end: 200 })).toBeNull();
  });
});
