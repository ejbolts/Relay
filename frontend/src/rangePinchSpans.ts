import { dateRangeForDates, TIME_RANGE_OPTIONS, type TimeRange } from './dateRanges';

// How long each range chip is, so a pinched or panned chart can light the chip nearest its span
// (chartWindowRange in chartViewport.ts).

const DAY_MS = 86_400_000;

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
