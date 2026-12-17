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
