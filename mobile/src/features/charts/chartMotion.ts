import { chartLabelWidth } from '../../../../frontend/src/chartLayout';
import type { ChartWindow } from '../../../../frontend/src/chartViewport';

// The arithmetic behind a chart's moving layer (ChartGestures.tsx), run on the UI thread.

/**
 * What a moving layer draws for `window` once the view leaves what the chart drew at rest: one
 * more window's width of time on each side (within the data), so the rest of a pinch out or a pan
 * finds readings already drawn.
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

/** True while a drawing shows its own window (`chartShift` gives no move): fingers aren't moving it. */
export function chartStill(k: number, e: number) {
  'worklet';
  return Math.abs(k - 1) < 1e-6 && Math.abs(e) < 0.01;
}

/**
 * How opaque something kept drawn for moving views is while the view is still: invisible, yet
 * drawn and on the GPU already when a gesture shows it (a fully transparent view can skip both).
 */
export const CHART_AHEAD_REST_OPACITY = 0.01;

/**
 * How opaque a chart layer is at `k`, `e` (chartShift): one shown 'always', one shown while the
 * view is 'still' (the settled drawing), or one shown while fingers are 'moving' it (the wider
 * drawing and the labels beside the view, kept ready for that).
 */
export function chartLayerOpacity(shows: 'always' | 'still' | 'moving', k: number, e: number) {
  'worklet';
  if (shows === 'always') return 1;
  const still = chartStill(k, e);
  if (shows === 'still') return still ? 1 : 0;
  return still ? CHART_AHEAD_REST_OPACITY : 1;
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

/** A date label on a chart's time axis (as an SVG text anchored at `x`). */
export interface ChartDateLabel {
  x: number;
  label: string;
  anchor: 'start' | 'middle' | 'end';
  /** Placed beside the view (for a moving view to bring in), not in it. */
  beside?: boolean;
}

function labelBox({ x, label, anchor }: ChartDateLabel) {
  const width = chartLabelWidth(label);
  const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
  return { left, right: left + width };
}

/**
 * The date labels while a view moves: the view's own (`dates`, as drawn at rest), then the ones
 * the windows a view's width apart on each side would show (`ticks` gives a window's labels, placed
 * as `dates` are), so the dates a pan or a pinch out brings in are already there. Windows are added
 * nearest first as far as `extent` (the span drawn, by default a view's width on each side), and
 * labels are kept between `from` and `to` (that span, placed the same way). A label is left out
 * where it would crowd one already placed at `scale` (how much wider the view shows than it is
 * drawn: below 1 while pinching out, when labels move closer together). The added ones are marked
 * `beside`.
 */
export function chartMotionDates(
  view: ChartWindow,
  dates: ChartDateLabel[],
  ticks: (window: ChartWindow) => { x: number; label: string }[],
  from: number,
  to: number,
  extent?: ChartWindow,
  scale = 1,
): ChartDateLabel[] {
  const span = view.end - view.start;
  if (!(span > 0)) return dates;
  const reach = extent ?? { start: view.start - span, end: view.end + span };
  // Boxes as they show at `scale` (the spacing changes, the text doesn't).
  const shown = (label: ChartDateLabel) => labelBox({ ...label, x: label.x * scale });
  const placed = dates.map(shown);
  const labels = [...dates];
  const before = Math.min(Math.ceil((view.start - reach.start) / span), 24);
  const after = Math.min(Math.ceil((reach.end - view.end) / span), 24);
  // Nearest the view first, so a crowded one gives way to the view's own and the nearer ones.
  for (let step = 1; step <= Math.max(before, after); step += 1) {
    const beside = [
      ...(step <= before
        ? ticks({ start: view.start - step * span, end: view.start - (step - 1) * span }).reverse()
        : []),
      ...(step <= after
        ? ticks({ start: view.end + (step - 1) * span, end: view.end + step * span })
        : []),
    ];
    for (const tick of beside) {
      if (tick.x < from || tick.x > to) continue;
      const label: ChartDateLabel = {
        x: tick.x,
        label: tick.label,
        anchor: 'middle',
        beside: true,
      };
      const box = shown(label);
      if (placed.some((other) => box.left < other.right + 8 && box.right > other.left - 8)) {
        continue;
      }
      placed.push(box);
      labels.push(label);
    }
  }
  return labels;
}
