import type { ChartWindow } from '../../../../frontend/src/chartViewport';

// The arithmetic behind a chart's moving layer (ChartGestures.tsx), run on the UI thread.

/**
 * What a moving layer draws for `window`: one more window's width of time on each side (within
 * the data), so a pinch out or a pan finds readings already drawn.
 */
export function chartMotionExtent(window: ChartWindow, domain: ChartWindow | null): ChartWindow {
  'worklet';
  const span = window.end - window.start;
  if (!domain) return { start: window.start - span, end: window.end + span };
  return {
    start: Math.max(window.start - span, Math.min(domain.start, window.start)),
    end: Math.min(window.end + span, Math.max(domain.end, window.end)),
  };
}

/**
 * Where something drawn at `x` for the window `start`–`end` (across a plot at `left`, `width`
 * wide) sits while `live` shows: at `k * x + e`.
 */
export function chartShift(
  left: number,
  width: number,
  start: number,
  end: number,
  live: ChartWindow | null,
) {
  'worklet';
  const span = live ? live.end - live.start : 0;
  if (!live || !(span > 0)) return { k: 1, e: 0 };
  const k = (end - start) / span;
  return { k, e: left - left * k + ((start - live.start) * width) / span };
}

/** A line a label stays beside: its ends as drawn, and the plot's right edge it never passes. */
export interface ChartLabelPin {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  right: number;
}

/**
 * How far a label placed by the visible end of `pin` (a goal line) moves while the drawing moves by
 * `k`, `e` (chartShift): it keeps its place beside the line's end, and that end stops at the
 * plot's right edge, as when the chart is drawn at rest.
 */
export function chartPinnedShift(pin: ChartLabelPin, k: number, e: number) {
  'worklet';
  const { x1, y1, x2, y2, right } = pin;
  const restEnd = Math.min(x2, right);
  const restY = x2 === x1 ? y2 : y1 + ((y2 - y1) * (restEnd - x1)) / (x2 - x1);
  const liveX1 = x1 * k + e;
  const liveX2 = x2 * k + e;
  const liveEnd = Math.min(liveX2, right);
  const liveY = liveX2 === liveX1 ? y2 : y1 + ((y2 - y1) * (liveEnd - liveX1)) / (liveX2 - liveX1);
  return { dx: liveEnd - restEnd, dy: liveY - restY };
}
