import { chartX, type ChartFrame } from '../../../../frontend/src/chartViewport';
import { chartMotionExtent, chartShift } from './chartMotion';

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
