import { nearestTimeRange, timeRangeSpans } from './rangePinchSpans';
import type { TimeRange } from './dateRanges';

// Zoom, pan and drawing for time charts, shared by the web's TrendChart and the app's charts.
//
// A chart shows a window of time (ms since the epoch) out of its data's domain. Pinching scales
// the window about the pinch centre and moving the fingers pans it; the window stays inside the
// domain and no narrower than a week. The functions marked 'worklet' also run on the app's UI
// thread (Reanimated), so they use plain numbers and arrays, and call only other worklets.

export const CHART_DAY_MS = 86_400_000;
/** The narrowest window a pinch reaches. */
export const MIN_CHART_WINDOW_MS = 7 * CHART_DAY_MS;

export interface ChartWindow {
  start: number;
  end: number;
}

/** Where a window sits on screen and which values its plot spans. */
export interface ChartFrame {
  /** The plot's left edge and width, in the chart's own pixels. */
  left: number;
  width: number;
  /** The plot's top and height. */
  top: number;
  height: number;
  /** The window shown (ms). Equal ends draw everything in the middle (a single reading). */
  start: number;
  end: number;
  /** The values at the bottom and top of the plot. */
  yMin: number;
  yMax: number;
}

export function chartX(frame: ChartFrame, time: number): number {
  'worklet';
  const span = frame.end - frame.start;
  if (span <= 0) return frame.left + frame.width / 2;
  return frame.left + ((time - frame.start) / span) * frame.width;
}

export function chartY(frame: ChartFrame, value: number): number {
  'worklet';
  const range = frame.yMax - frame.yMin || 1;
  return frame.top + (1 - (value - frame.yMin) / range) * frame.height;
}

/** The time under a point `x` pixels across the chart. */
export function chartTimeAt(frame: ChartFrame, x: number): number {
  'worklet';
  if (frame.width <= 0) return frame.start;
  return frame.start + ((x - frame.left) / frame.width) * (frame.end - frame.start);
}

/**
 * A window moved inside the domain: no wider than the domain and no narrower than `minSpan`
 * (or the whole domain when that is shorter).
 */
export function clampChartWindow(
  start: number,
  end: number,
  domainStart: number,
  domainEnd: number,
  minSpan = MIN_CHART_WINDOW_MS,
): ChartWindow {
  'worklet';
  const domainSpan = Math.max(domainEnd - domainStart, 0);
  const span = Math.min(Math.max(end - start, Math.min(minSpan, domainSpan)), domainSpan);
  const first = Math.min(Math.max(start, domainStart), domainEnd - span);
  return { start: first, end: first + span };
}

/**
 * The window during a pinch that began on `from`: `scale` is the finger spread since the start
 * (above 1 zooms in) and the anchors are the pinch centre's position across the plot (0 = left
 * edge, 1 = right edge) at the start and now. The moment under the starting centre stays under
 * the fingers, so moving both fingers pans.
 */
export function pinchChartWindow(
  from: ChartWindow,
  scale: number,
  anchorFrom: number,
  anchorTo: number,
  domainStart: number,
  domainEnd: number,
  minSpan = MIN_CHART_WINDOW_MS,
): ChartWindow {
  'worklet';
  const span = Math.max(from.end - from.start, 0);
  const safeScale = Number.isFinite(scale) && scale > 0 ? Math.max(scale, 0.01) : 1;
  const domainSpan = Math.max(domainEnd - domainStart, 0);
  const nextSpan = Math.min(Math.max(span / safeScale, Math.min(minSpan, domainSpan)), domainSpan);
  const anchorTime = from.start + anchorFrom * span;
  const start = anchorTime - anchorTo * nextSpan;
  return clampChartWindow(start, start + nextSpan, domainStart, domainEnd, minSpan);
}

/** The window moved by a fraction of its width (positive shows later dates). */
export function panChartWindow(
  from: ChartWindow,
  fraction: number,
  domainStart: number,
  domainEnd: number,
  minSpan = MIN_CHART_WINDOW_MS,
): ChartWindow {
  'worklet';
  const shift = (from.end - from.start) * fraction;
  return clampChartWindow(from.start + shift, from.end + shift, domainStart, domainEnd, minSpan);
}

/** Whether two windows show the same dates, to within a minute. */
export function sameChartWindow(a: ChartWindow | null, b: ChartWindow | null): boolean {
  if (!a || !b) return a === b;
  return Math.abs(a.start - b.start) < 60_000 && Math.abs(a.end - b.end) < 60_000;
}

/** The first index whose time is at or after `time` (times ascending); `times.length` if none. */
export function chartLowerBound(times: readonly number[], time: number): number {
  'worklet';
  let low = 0;
  let high = times.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (times[middle] < time) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** The line's value at a time, between the points either side; null beyond its ends. */
export function chartValueAt(
  times: readonly number[],
  values: readonly number[],
  time: number,
): number | null {
  'worklet';
  const index = chartLowerBound(times, time);
  if (index >= times.length) return null;
  if (times[index] === time) return values[index];
  if (index === 0) return null;
  const before = times[index - 1];
  const share = (time - before) / (times[index] - before);
  return values[index - 1] + share * (values[index] - values[index - 1]);
}

/**
 * The indexes to draw for a window: every point inside it plus the neighbour just outside each
 * edge, so the line runs on to the plot's edges. `[0, -1]` when there are no points.
 */
export function chartIndexRange(
  times: readonly number[],
  start: number,
  end: number,
): [number, number] {
  'worklet';
  if (!times.length) return [0, -1];
  const first = Math.max(chartLowerBound(times, start) - 1, 0);
  let last = chartLowerBound(times, end);
  while (last < times.length && times[last] <= end) last += 1;
  return [first, Math.min(last, times.length - 1)];
}

/** The index (between `first` and `last`) whose time is nearest to `time`. */
export function nearestChartIndex(
  times: readonly number[],
  time: number,
  first = 0,
  last = times.length - 1,
): number {
  'worklet';
  if (last < first) return -1;
  let index = Math.min(Math.max(chartLowerBound(times, time), first), last);
  if (index > first && Math.abs(times[index - 1] - time) <= Math.abs(times[index] - time)) {
    index -= 1;
  }
  return index;
}

/** The indexes inside a window (no neighbours), for reading values a user can see. */
export function chartVisibleRange(
  times: readonly number[],
  start: number,
  end: number,
): [number, number] {
  'worklet';
  const first = chartLowerBound(times, start);
  let last = chartLowerBound(times, end);
  while (last < times.length && times[last] <= end) last += 1;
  return [first, last - 1];
}

function pathNumber(value: number): string {
  'worklet';
  return (Math.round(value * 10) / 10).toString();
}

/**
 * The line through points `first`..`last`. When there are more points than pixel columns it keeps
 * only the first, lowest, highest and last point of each column, which draws the same picture
 * (a long history drawn small); zoomed in, every point is drawn.
 */
export function chartLinePath(
  times: readonly number[],
  values: readonly number[],
  first: number,
  last: number,
  frame: ChartFrame,
): string {
  'worklet';
  if (last < first) return '';
  let path = '';
  const add = (index: number) => {
    path += `${path ? 'L' : 'M'}${pathNumber(chartX(frame, times[index]))},${pathNumber(chartY(frame, values[index]))}`;
  };
  if (last - first + 1 <= frame.width * 2) {
    for (let index = first; index <= last; index += 1) add(index);
    return path;
  }
  let column = Math.floor(chartX(frame, times[first]));
  let columnFirst = first;
  let low = first;
  let high = first;
  let columnLast = first;
  const flush = () => {
    const kept = [columnFirst, low, high, columnLast].sort((a, b) => a - b);
    let previous = -1;
    for (const index of kept) {
      if (index !== previous) add(index);
      previous = index;
    }
  };
  for (let index = first + 1; index <= last; index += 1) {
    const x = Math.floor(chartX(frame, times[index]));
    if (x !== column) {
      flush();
      column = x;
      columnFirst = index;
      low = index;
      high = index;
    } else {
      if (values[index] < values[low]) low = index;
      if (values[index] > values[high]) high = index;
    }
    columnLast = index;
  }
  flush();
  return path;
}

/** The area under a line path built by `chartLinePath`, closed along `baseline`. */
export function chartAreaPath(
  times: readonly number[],
  first: number,
  last: number,
  frame: ChartFrame,
  line: string,
  baseline: number,
): string {
  'worklet';
  if (!line || last <= first) return '';
  const left = pathNumber(chartX(frame, times[first]));
  const right = pathNumber(chartX(frame, times[last]));
  const bottom = pathNumber(baseline);
  return `${line}L${right},${bottom}L${left},${bottom}Z`;
}

/**
 * Dots for points `first`..`last` as one path of zero-length, round-capped segments (draw it with
 * `stroke-linecap: round` and a stroke as wide as a dot). Dots sharing a `cell`-pixel square are
 * drawn once, so years of daily readings stay light to draw.
 */
export function chartDotsPath(
  times: readonly number[],
  values: readonly number[],
  first: number,
  last: number,
  frame: ChartFrame,
  cell = 1,
): string {
  'worklet';
  let path = '';
  let previousColumn = Number.NaN;
  const rows: number[] = [];
  for (let index = first; index <= last; index += 1) {
    const x = chartX(frame, times[index]);
    const y = chartY(frame, values[index]);
    const column = Math.round(x / cell);
    const row = Math.round(y / cell);
    if (column !== previousColumn) {
      previousColumn = column;
      rows.length = 0;
    } else if (rows.includes(row)) {
      continue;
    }
    rows.push(row);
    path += `M${pathNumber(x)},${pathNumber(y)}h0`;
  }
  return path;
}

/** Circles of radius `r` at points' indexes, as one filled path (for record markers). */
export function chartCirclesPath(
  times: readonly number[],
  values: readonly number[],
  indexes: readonly number[],
  frame: ChartFrame,
  r: number,
): string {
  'worklet';
  let path = '';
  for (const index of indexes) {
    const x = chartX(frame, times[index]);
    const y = chartY(frame, values[index]);
    path += `M${pathNumber(x - r)},${pathNumber(y)}a${r},${r} 0 1,0 ${r * 2},0a${r},${r} 0 1,0 ${-r * 2},0`;
  }
  return path;
}

/**
 * Indexes of each new running best from `first` on (records within a window): the highest so far
 * (`up`) or the lowest (`down`).
 */
export function chartRecordIndexes(
  values: readonly number[],
  first: number,
  last: number,
  direction: 'up' | 'down' = 'up',
): number[] {
  const records: number[] = [];
  let best = direction === 'up' ? -Infinity : Infinity;
  for (let index = first; index <= last; index += 1) {
    if (direction === 'up' ? values[index] > best : values[index] < best) {
      best = values[index];
      records.push(index);
    }
  }
  return records;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** "3 Mar – 14 Jun 2026", or across years "3 Nov 2025 – 14 Jun 2026": the dates a window shows. */
export function chartWindowLabel(window: ChartWindow): string {
  const start = new Date(window.start);
  const end = new Date(window.end);
  const day = (date: Date) => `${date.getDate()} ${SHORT_MONTHS[date.getMonth()]}`;
  if (start.getFullYear() === end.getFullYear()) {
    return `${day(start)} – ${day(end)} ${end.getFullYear()}`;
  }
  return `${day(start)} ${start.getFullYear()} – ${day(end)} ${end.getFullYear()}`;
}

/** Whether a dated point (YYYY-MM-DD, drawn at local noon as the charts do) is in a window. */
export function chartWindowHas(window: ChartWindow, date: string): boolean {
  const [year, month, day] = date.split('-').map(Number);
  const time = new Date(year, month - 1, day, 12).getTime();
  return time >= window.start && time <= window.end;
}

/**
 * The range chip a zoomed window is nearest to (in span, on a log scale), so the range control
 * follows a pinch. `dates` are the chart's data dates.
 */
export function chartWindowRange(window: ChartWindow, dates: string[]): TimeRange {
  let earliest = '';
  let latest = '';
  for (const date of dates) {
    if (!earliest || date < earliest) earliest = date;
    if (!latest || date > latest) latest = date;
  }
  const spanDays = Math.max((window.end - window.start) / CHART_DAY_MS, 1);
  return nearestTimeRange(spanDays, timeRangeSpans(earliest, latest));
}
