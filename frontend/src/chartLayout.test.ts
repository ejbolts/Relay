import { describe, expect, it } from 'vitest';
import {
  chartDateTicks,
  chartLabelWidth,
  chartPointerX,
  evenlySpacedChartIndexes,
  goalLabelPlacement,
  paddedChartRange,
  responsiveChartWidth,
} from './chartLayout';

describe('chart pointer coordinates', () => {
  it('accounts for scaling and an offset from the viewport', () => {
    expect(chartPointerX(230, 100, { a: 2, b: 0, c: 0, d: 2, e: 30, f: 20 })).toBe(100);
  });

  it('reads along the vertical screen axis in the rotated portrait viewer', () => {
    const rotated = { a: 0, b: 1, c: -1, d: 0, e: 330, f: 16 };
    expect(chartPointerX(105, 816, rotated)).toBe(800);
    expect(chartPointerX(318, 56, rotated)).toBe(40);
  });

  it('handles a counterclockwise rotation and ignores collapsed geometry', () => {
    expect(chartPointerX(100, 150, { a: 0, b: -2, c: 2, d: 0, e: 20, f: 350 })).toBe(100);
    expect(chartPointerX(100, 150, { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0 })).toBeNull();
  });
});

describe('responsive chart layout', () => {
  it('keeps the compact chart geometry in a normal card', () => {
    expect(responsiveChartWidth(340, 190)).toBe(340);
    expect(responsiveChartWidth(300, 300)).toBe(340);
  });

  it('widens the chart view box to match a landscape canvas', () => {
    expect(responsiveChartWidth(1200, 400)).toBe(570);
  });

  it('adds evenly spaced labels when there is room', () => {
    expect(evenlySpacedChartIndexes(12, 5)).toEqual([0, 3, 6, 8, 11]);
    expect(evenlySpacedChartIndexes(3, 5)).toEqual([0, 1, 2]);
  });

  it('pads chart values without forcing the scale down to zero', () => {
    expect(paddedChartRange([80, 90])).toEqual({ min: 78.5, max: 91.5 });
    expect(paddedChartRange([100, 100])).toEqual({ min: 99.7, max: 100.3 });
    expect(paddedChartRange([null, Number.NaN])).toBeNull();
  });
});

describe('chart date ticks', () => {
  const ticksFor = (start: Date, end: Date, plotWidth = 288) => {
    const tMin = start.getTime();
    const tMax = end.getTime();
    return chartDateTicks(
      tMin,
      tMax,
      plotWidth,
      (time) => 40 + ((time - tMin) / (tMax - tMin)) * plotWidth,
    );
  };

  it('spreads 2 to 4 day labels across a short span, from the first day to the last', () => {
    const ticks = ticksFor(new Date(2026, 10, 1, 12), new Date(2026, 10, 21, 12));
    expect(ticks.map((tick) => tick.label)).toEqual(['1 Nov', '11 Nov', '21 Nov']);
    expect(ticks[0].x).toBe(40);
    expect(ticks.at(-1)!.x).toBe(328);
  });

  it('labels each month over a long span, and adds the year past 400 days', () => {
    expect(
      ticksFor(new Date(2026, 7, 20, 12), new Date(2026, 10, 20, 12)).map((tick) => tick.label),
    ).toEqual(['Sep', 'Oct', 'Nov']);
    const year = ticksFor(new Date(2025, 0, 10, 12), new Date(2026, 3, 10, 12), 1200);
    expect(year[0].label).toBe('Feb ’25');
    expect(year.map((tick) => tick.label)).toContain('Jan ’26');
  });

  it('thins month labels to about one per 56px', () => {
    const ticks = ticksFor(new Date(2025, 0, 10, 12), new Date(2026, 0, 10, 12), 112);
    expect(ticks.length).toBeLessThanOrEqual(2);
  });
});

describe('goal label placement', () => {
  const chart = { width: 352, height: 200, plotRight: 340, plotBottom: 174 };
  const line = { x1: 40, y1: 40, x2: 330, y2: 120, label: 'Goal 80 kg' };

  it('ends the label at the line end, as the web does, when it fits', () => {
    expect(goalLabelPlacement(line, chart)).toEqual({ x: 326, y: 134, anchor: 'end' });
  });

  it('starts the label at the end when the goal is clipped to the start of the range', () => {
    const placed = goalLabelPlacement({ ...line, x1: 40, x2: 40 }, chart);
    expect(placed.anchor).toBe('start');
    expect(placed.x).toBeGreaterThanOrEqual(0);
    expect(placed.x + chartLabelWidth(line.label)).toBeLessThanOrEqual(chart.width);
  });

  it('keeps a goal on the top tick inside the chart', () => {
    const rising = goalLabelPlacement({ ...line, y1: 120, y2: 12 }, chart);
    expect(rising.y - 9).toBeGreaterThanOrEqual(0);
    const band = goalLabelPlacement(line, chart, 12);
    expect(band.y - 9).toBeGreaterThanOrEqual(0);
    expect(band.y).toBeLessThanOrEqual(chart.plotBottom);
  });

  it('moves the label to the opposite side of the goal line when the plotted series runs through it', () => {
    const falling = { x1: 180, y1: 50, x2: 330, y2: 100, label: 'Goal 75 kg' };
    // Plotted line below the falling goal passes right through the default below-line label.
    const series = [
      { x: 250, y: 112 },
      { x: 300, y: 108 },
      { x: 330, y: 120 },
    ];
    const withoutSeries = goalLabelPlacement(falling, chart);
    expect(withoutSeries.y).toBeGreaterThan(falling.y2);
    const withSeries = goalLabelPlacement(falling, chart, null, series);
    expect(withSeries.y).toBeLessThan(falling.y2);
    expect(withSeries.y - 9).toBeGreaterThanOrEqual(0);
  });

  it('moves further from the goal line when the plotted series runs through both sides of it', () => {
    const falling = { x1: 180, y1: 80, x2: 330, y2: 100, label: 'Goal 81.3 kg' };
    // A day above the goal's line, then the last days below it.
    const series = [
      { x: 250, y: 118 },
      { x: 290, y: 78 },
      { x: 330, y: 114 },
    ];
    const label = goalLabelPlacement(falling, chart, null, series);
    const left = label.x - chartLabelWidth(falling.label);
    for (let x = left; x <= label.x; x += 1) {
      const [from, to] = x <= 290 ? [series[0], series[1]] : [series[1], series[2]];
      const line = from.y + ((to.y - from.y) * (x - from.x)) / (to.x - from.x);
      expect(line < label.y - 9 || line > label.y + 3).toBe(true);
    }
    expect(label.y - 9).toBeGreaterThanOrEqual(0);
    expect(label.y + 3).toBeLessThanOrEqual(chart.plotBottom);
  });

  it('goes in front of a steep line when nothing beside its end is clear', () => {
    const steep = { x1: 204, y1: 133, x2: 286, y2: 72, label: 'Goal 85.2 kg' };
    const narrow = { width: 298, height: 170, plotRight: 286, plotBottom: 142 };
    const series = [
      { x: 40, y: 60 },
      { x: 120, y: 100 },
      { x: 220, y: 10 },
      { x: 250, y: 70 },
      { x: 286, y: 88 },
    ];
    expect(goalLabelPlacement(steep, narrow, null, series)).toEqual({
      x: 200,
      y: 137,
      anchor: 'end',
    });
  });

  it('keeps its usual place when no spot near the line is clear', () => {
    const falling = { x1: 180, y1: 80, x2: 330, y2: 100, label: 'Goal 81.3 kg' };
    const zigzag = Array.from({ length: 60 }, (_, index) => ({
      x: 40 + index * 5,
      y: index % 2 ? 0 : 160,
    }));
    expect(goalLabelPlacement(falling, chart, null, zigzag)).toEqual(
      goalLabelPlacement(falling, chart),
    );
  });
});
