import { chartX, type ChartFrame } from '../../../../frontend/src/chartViewport';
import {
  CHART_AHEAD_REST_OPACITY,
  chartLayerOpacity,
  chartMotionDates,
  chartMotionExtent,
  chartPinnedShift,
  chartShift,
  type ChartDateLabel,
} from './chartMotion';

const DAY = 86_400_000;
const frame: ChartFrame = {
  left: 40,
  width: 288,
  top: 12,
  height: 162,
  start: 100 * DAY,
  end: 130 * DAY,
  yMin: 70,
  yMax: 90,
};

test('a point drawn for one window lands where the live window puts it', () => {
  const live = { start: 110 * DAY, end: 125 * DAY };
  const { k, e } = chartShift(frame.left, frame.width, frame.start, frame.end, live);
  expect(k).toBeCloseTo(2);
  for (const day of [100, 112.5, 120, 130]) {
    const drawn = chartX(frame, day * DAY);
    const wanted = chartX({ ...frame, ...live }, day * DAY);
    expect(k * drawn + e).toBeCloseTo(wanted, 6);
  }
});

test('with no live window (or an empty one) nothing moves', () => {
  expect(chartShift(40, 288, frame.start, frame.end, null)).toEqual({ k: 1, e: 0 });
  expect(chartShift(40, 288, frame.start, frame.end, { start: DAY, end: DAY })).toEqual({
    k: 1,
    e: 0,
  });
  const same = chartShift(40, 288, frame.start, frame.end, { start: frame.start, end: frame.end });
  expect(same.k).toBeCloseTo(1);
  expect(same.e).toBeCloseTo(0);
});

test('a moving layer draws a window more on each side, within the data', () => {
  const view = { start: 100 * DAY, end: 130 * DAY };
  expect(chartMotionExtent(view, { start: 0, end: 400 * DAY })).toEqual({
    start: 70 * DAY,
    end: 160 * DAY,
  });
  expect(chartMotionExtent(view, { start: 90 * DAY, end: 135 * DAY })).toEqual({
    start: 90 * DAY,
    end: 135 * DAY,
  });
  // A view reaching past the data (the usual view can) is kept whole.
  expect(chartMotionExtent(view, { start: 105 * DAY, end: 125 * DAY })).toEqual(view);
  expect(chartMotionExtent(view, null)).toEqual({ start: 70 * DAY, end: 160 * DAY });
});

test('the settled drawing shows while the view is still, and the one kept wider only while it moves', () => {
  const shown = (live: { start: number; end: number } | null) => {
    const { k, e } = chartShift(frame.left, frame.width, frame.start, frame.end, live);
    return {
      still: chartLayerOpacity('still', k, e),
      moving: chartLayerOpacity('moving', k, e),
      always: chartLayerOpacity('always', k, e),
    };
  };
  const rest = { still: 1, moving: CHART_AHEAD_REST_OPACITY, always: 1 };
  // No gesture, or one that hasn't moved the view yet (a new drawing settled where it was).
  expect(shown(null)).toEqual(rest);
  expect(shown({ start: frame.start, end: frame.end })).toEqual(rest);
  // Panned or pinched: the wider drawing takes over.
  const moved = { still: 0, moving: 1, always: 1 };
  expect(shown({ start: 103 * DAY, end: 133 * DAY })).toEqual(moved);
  expect(shown({ start: 110 * DAY, end: 125 * DAY })).toEqual(moved);
  expect(shown({ start: 90 * DAY, end: 140 * DAY })).toEqual(moved);
  // Kept drawn while still, but not so you'd see it.
  expect(CHART_AHEAD_REST_OPACITY).toBeGreaterThan(0);
  expect(CHART_AHEAD_REST_OPACITY).toBeLessThanOrEqual(0.01);
});

test('a goal label stays by the visible end of its line while the drawing moves', () => {
  // A falling goal line drawn past the plot's right edge (328).
  const pin = { x1: 100, y1: 40, x2: 500, y2: 140, right: 328 };
  const lineY = (x1: number, x2: number, at: number) => 40 + (100 * (at - x1)) / (x2 - x1);
  // Unmoved: nothing to do.
  expect(chartPinnedShift(pin, 1, 0)).toEqual({ dx: 0, dy: 0 });
  // Zoomed in: the line is longer on screen, so where it meets the edge it is higher.
  const zoomIn = chartPinnedShift(pin, 2, -40);
  expect(zoomIn.dx).toBe(0);
  expect(zoomIn.dy).toBeCloseTo(lineY(160, 960, 328) - lineY(100, 500, 328), 6);
  // Zoomed out until the line ends inside the plot: the label follows its end.
  const zoomOut = chartPinnedShift(pin, 0.5, 20);
  expect(zoomOut.dx).toBeCloseTo(270 - 328, 6);
  expect(zoomOut.dy).toBeCloseTo(140 - lineY(100, 500, 328), 6);
});

test('a moving layer labels the dates beside the view without crowding its own', () => {
  const view = { start: 100 * DAY, end: 130 * DAY };
  const x = (time: number) => chartX(frame, time);
  // Day labels at a window's ends and a third of the way in from each.
  const ticks = (window: { start: number; end: number }) =>
    [0, 1, 2, 3].map((step) => {
      const time = window.start + ((window.end - window.start) * step) / 3;
      return { x: x(time), label: `day ${time / DAY}` };
    });
  const dates: ChartDateLabel[] = ticks(view).map((tick, index) => ({
    ...tick,
    anchor: index === 0 ? 'start' : index === 3 ? 'end' : 'middle',
  }));
  const labels = chartMotionDates(view, dates, ticks, x(85 * DAY), x(145 * DAY));
  // The view's own labels come first, as they were.
  expect(labels.slice(0, 4)).toEqual(dates);
  // Beside them: centred labels within the span drawn (85 to 145), none on top of another (the
  // windows' shared ends are labelled once).
  expect(labels.slice(4).map((label) => label.label)).toEqual(['day 90', 'day 140']);
  expect(labels.slice(4).every((label) => label.anchor === 'middle')).toBe(true);
});

test('a wider span labels the windows further out, spaced as they show while pinching out', () => {
  const view = { start: 100 * DAY, end: 130 * DAY };
  const x = (time: number) => chartX(frame, time);
  const ticks = (window: { start: number; end: number }) =>
    [0, 1, 2, 3].map((step) => {
      const time = window.start + ((window.end - window.start) * step) / 3;
      return { x: x(time), label: `day ${time / DAY}` };
    });
  const dates: ChartDateLabel[] = ticks(view).map((tick, index) => ({
    ...tick,
    anchor: index === 0 ? 'start' : index === 3 ? 'end' : 'middle',
  }));
  // Two windows' worth before the view and one after: the windows further out are labelled too,
  // nearest first (each window's end is labelled once).
  const extent = { start: 40 * DAY, end: 160 * DAY };
  const wide = chartMotionDates(view, dates, ticks, x(40 * DAY), x(160 * DAY), extent);
  expect(wide.slice(4).map((label) => label.label)).toEqual([
    'day 90',
    'day 80',
    'day 70',
    'day 140',
    'day 150',
    'day 160',
    'day 60',
    'day 50',
    'day 40',
  ]);
  // Shown at under a third of the width (a pinch out), neighbours ten days apart would touch: some
  // give way, and the view's own stay.
  const out = chartMotionDates(view, dates, ticks, x(40 * DAY), x(160 * DAY), extent, 0.3);
  expect(out.slice(0, 4)).toEqual(dates);
  expect(out.length).toBeLessThan(wide.length);
  expect(wide).toEqual(expect.arrayContaining(out));
});
