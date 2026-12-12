import { dateRangeForDates, TIME_RANGE_OPTIONS, type TimeRange } from './dateRanges';

// The pure rules behind pinch zoom on charts with range chips, shared by the web's
// useRangePinchZoom and the app's pinch gesture.

const DAY_MS = 86_400_000;
const RANGES: readonly TimeRange[] = TIME_RANGE_OPTIONS.map((option) => option.value);
const LAST_RANGE_INDEX = RANGES.length - 1;

/**
 * Finger-spread ratio for one full step between adjacent range chips (and its inverse for
 * pinching out). Keeping every step equal in finger travel avoids the huge dead zones that
 * occurred on log-day boundaries (especially leaving a multi-year "All" view).
 */
const STEP_SCALE = 1.32;
/**
 * Fraction of a step from the active chip before the next chip takes over, and the extra distance
 * a pinch must reverse before flipping back. Crossing below 0.5 ensures the chip changes before a
 * visible resize looks halfway done, while hysteresis stops small hand wobble from reverting it.
 */
const ADVANCE_OFFSET = 0.42;
const HYSTERESIS = 0.16;
/**
 * Duration (ms) before finger lift-off during which a sudden pullback toward the starting range is
 * treated as uneven finger release rather than an intentional change of mind.
 */
const RELEASE_GUARD_MS = 100;
const MAX_RECENT_SAMPLES = 32;

function dateOnlyUtc(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function daysBetween(start: string, end: string): number {
  return Math.round((dateOnlyUtc(end).getTime() - dateOnlyUtc(start).getTime()) / DAY_MS);
}

/**
 * How many days each range chip shows, measured back from the latest date. "All" is at least
 * half again as long as a year, so pinching out past a year still reaches it.
 */
export function timeRangeSpans(earliest: string, latest: string): Record<TimeRange, number> {
  const spans = {} as Record<TimeRange, number>;
  for (const option of TIME_RANGE_OPTIONS) {
    if (option.months === null) continue;
    const { start_date: start } = dateRangeForDates(latest ? [latest] : [], option.value);
    spans[option.value] = start ? daysBetween(start, latest) : option.months * 30.4;
  }
  spans.all = Math.max(latest ? daysBetween(earliest, latest) : 0, spans['1y'] * 1.5);
  return spans;
}

/** The chip whose span is closest on a log scale, so each chip owns an equal zoom band. */
export function nearestTimeRange(spanDays: number, spans: Record<TimeRange, number>): TimeRange {
  let nearest: TimeRange = TIME_RANGE_OPTIONS[0].value;
  for (const option of TIME_RANGE_OPTIONS) {
    const distance = Math.abs(Math.log(spanDays / spans[option.value]));
    if (distance < Math.abs(Math.log(spanDays / spans[nearest]))) nearest = option.value;
  }
  return nearest;
}

/**
 * Shrinking or widening a span by a pinch factor, kept between a few weeks and "All". The
 * span changes faster than the finger distance, so one pinch can cross from a month to "All".
 */
export function pinchedSpan(
  baseSpanDays: number,
  scale: number,
  spans: Record<TimeRange, number>,
): number {
  const minimum = spans['1m'] * 0.7;
  const span = baseSpanDays / Math.max(scale, 0.01) ** 1.5;
  return Math.min(spans.all, Math.max(minimum, span));
}

/** Smoothly maps a continuous chip position (0 = 1m .. 4 = all) onto a span in days. */
export function spanAtPosition(pos: number, spans: Record<TimeRange, number>): number {
  if (pos <= 0) {
    // Allow a gentle rubber-band zoom past 1m down to 70% of 1m.
    const extra = Math.max(pos, -0.5);
    return Math.max(spans['1m'] * 0.7, spans['1m'] * 0.7 ** (-extra / 0.5));
  }
  if (pos >= LAST_RANGE_INDEX) return spans.all;
  const lower = Math.floor(pos);
  const fraction = pos - lower;
  const lowerSpan = spans[RANGES[lower]];
  const upperSpan = spans[RANGES[lower + 1]];
  return lowerSpan * (upperSpan / Math.max(lowerSpan, 1)) ** fraction;
}

/** The first date inside a window of `spanDays` ending on `latest`. */
export function spanStartDate(latest: string, spanDays: number): string {
  const start = dateOnlyUtc(latest);
  start.setUTCDate(start.getUTCDate() - Math.round(spanDays));
  return start.toISOString().slice(0, 10);
}

/** The earliest and latest of some dates, or empty strings when there are none. */
export function dateBounds(dates: string[]): { earliest: string; latest: string } {
  let earliest = dates[0] ?? '';
  let latest = earliest;
  for (const date of dates) {
    if (date < earliest) earliest = date;
    if (date > latest) latest = date;
  }
  return { earliest, latest };
}

/**
 * One step of a pinch that began showing `baseSpanDays` (captured when the pinch starts, so a
 * refresh mid-gesture can't move it): the span it shows now and the chip it would snap to.
 */
export function pinchStep(
  baseSpanDays: number,
  scale: number,
  spans: Record<TimeRange, number>,
): { spanDays: number; range: TimeRange } {
  const spanDays = pinchedSpan(baseSpanDays, scale, spans);
  return { spanDays, range: nearestTimeRange(spanDays, spans) };
}

interface PinchSample {
  time: number;
  pos: number;
  index: number;
}

/**
 * Mutable gesture session for one pinch across the discrete range chips. Captures the starting
 * chip and span table so a background refresh mid-gesture can't shift the live window.
 */
export interface RangePinchSession {
  startIndex: number;
  currentIndex: number;
  backDirection: -1 | 0 | 1;
  backThreshold: number;
  spans: Record<TimeRange, number>;
  startTime: number;
  lastPos: number;
  recent: PinchSample[];
}

export function startRangePinch(
  range: TimeRange,
  spans: Record<TimeRange, number>,
  nowMs = 0,
): RangePinchSession {
  const startIndex = Math.max(0, RANGES.indexOf(range));
  return {
    startIndex,
    currentIndex: startIndex,
    backDirection: 0,
    backThreshold: startIndex,
    spans: { ...spans },
    startTime: nowMs,
    lastPos: startIndex,
    recent: [{ time: nowMs, pos: startIndex, index: startIndex }],
  };
}

/**
 * Advances an active range pinch by its current finger scale (above 1 spreads fingers to zoom in;
 * below 1 squeezes fingers to zoom out). Every adjacent chip takes the same pinch travel, with
 * hysteresis so small hand movement does not bounce back to the previous chip.
 */
export function stepRangePinch(
  session: RangePinchSession,
  scale: number,
  nowMs = session.startTime,
): { spanDays: number; range: TimeRange } {
  const safeScale = Number.isFinite(scale) && scale > 0 ? Math.max(scale, 0.01) : 1;
  const rawPos = session.startIndex - Math.log(safeScale) / Math.log(STEP_SCALE);
  const pos = Math.min(LAST_RANGE_INDEX, Math.max(-0.5, rawPos));

  while (session.currentIndex < LAST_RANGE_INDEX) {
    const threshold =
      session.backDirection === 1 ? session.backThreshold : session.currentIndex + ADVANCE_OFFSET;
    if (pos < threshold) break;
    session.currentIndex += 1;
    session.backDirection = -1;
    session.backThreshold = threshold - HYSTERESIS;
  }

  while (session.currentIndex > 0) {
    const threshold =
      session.backDirection === -1 ? session.backThreshold : session.currentIndex - ADVANCE_OFFSET;
    if (pos > threshold) break;
    session.currentIndex -= 1;
    session.backDirection = 1;
    session.backThreshold = threshold + HYSTERESIS;
  }

  session.lastPos = pos;
  const lastSample = session.recent[session.recent.length - 1];
  if (lastSample && lastSample.time === nowMs) {
    lastSample.pos = pos;
    lastSample.index = session.currentIndex;
  } else {
    session.recent.push({ time: nowMs, pos, index: session.currentIndex });
    if (session.recent.length > MAX_RECENT_SAMPLES) {
      // Keep the most recent tail plus one sample before the guard window.
      session.recent.splice(0, session.recent.length - MAX_RECENT_SAMPLES);
    }
  }

  return {
    spanDays: spanAtPosition(pos, session.spans),
    range: RANGES[session.currentIndex],
  };
}

/**
 * Resolves the final range when fingers lift. If the final ~100 ms before release recoiled back
 * toward the starting chip (as commonly happens when one finger leaves the glass slightly before
 * the other), keeps the settled range held immediately before lift-off.
 */
export function finishRangePinch(session: RangePinchSession, nowMs = session.startTime): TimeRange {
  const { startIndex, currentIndex, lastPos, recent } = session;
  const latestSample = recent[recent.length - 1];
  // Synchronous calls with no elapsed time reflect explicit final state (e.g. unit tests).
  if (!latestSample || nowMs <= session.startTime) {
    return RANGES[currentIndex];
  }

  const windowStart = nowMs - RELEASE_GUARD_MS;
  const currentDistance = Math.abs(currentIndex - startIndex);
  const currentSide = Math.sign(currentIndex - startIndex);
  let bestIndex = currentIndex;
  let bestDistance = currentDistance;

  for (let i = 0; i < recent.length; i += 1) {
    const sample = recent[i];
    const activeUntil = i + 1 < recent.length ? recent[i + 1].time : nowMs;
    if (activeUntil < windowStart) continue;
    const distance = Math.abs(sample.index - startIndex);
    if (distance <= bestDistance) continue;
    const sampleSide = Math.sign(sample.index - startIndex);
    // Only protect against recoil back toward the start, never override an opposite-direction zoom.
    if (currentSide !== 0 && sampleSide !== currentSide) continue;
    if (currentSide === 0 && (lastPos - startIndex) * sampleSide < -0.2) continue;
    if (Math.abs(lastPos - startIndex) >= Math.abs(sample.pos - startIndex)) continue;
    bestIndex = sample.index;
    bestDistance = distance;
  }

  return RANGES[bestIndex];
}
