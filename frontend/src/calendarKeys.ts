import {
  addDays,
  daysBetween,
  isoLocalDate,
  parseLocalDate,
  weekStartFor,
} from './trainingSummary';

// Which day the keyboard moves to in a calendar. Plain functions with no React or browser APIs.

/** The first and last day a calendar draws, as `YYYY-MM-DD`. */
export type DrawnDays = { first: string; last: string };

/** The same day `months` later (or earlier), or that month's last day when it is shorter. */
function addMonths(date: string, months: number): string {
  const day = parseLocalDate(date);
  const [year, month] = [day.getFullYear(), day.getMonth() + months];
  const length = new Date(year, month + 1, 0, 12).getDate();
  return isoLocalDate(new Date(year, month, Math.min(day.getDate(), length), 12));
}

/**
 * The day `key` moves to from `date`: arrows by day and week, Home and End to the ends of the
 * week, Page Up and Page Down by month. A step off the drawn days stays where it is, so it goes
 * on from the same weekday once older months are in. Null for a key the calendar has no use for,
 * which keeps what it normally does; that includes the vertical ones in a single row of days.
 */
export function calendarDayForKey(
  key: string,
  date: string,
  weekStartDay: number,
  { first, last }: DrawnDays,
): string | null {
  const step = (target: string) => (target < first || target > last ? date : target);
  const weekStart = weekStartFor(date, weekStartDay);
  if (key === 'ArrowLeft') return step(addDays(date, -1));
  if (key === 'ArrowRight') return step(addDays(date, 1));
  if (key === 'Home') return weekStart < first ? first : weekStart;
  if (key === 'End') {
    const weekEnd = addDays(weekStart, 6);
    return weekEnd > last ? last : weekEnd;
  }
  if (daysBetween(first, last) < 7) return null;
  if (key === 'ArrowUp') return step(addDays(date, -7));
  if (key === 'ArrowDown') return step(addDays(date, 7));
  if (key === 'PageUp') return step(addMonths(date, -1));
  if (key === 'PageDown') return step(addMonths(date, 1));
  return null;
}

/** The one day Tab reaches: the first of `candidates` that is drawn, or else the first day. */
export function calendarTabStop(
  candidates: ReadonlyArray<string | null | undefined>,
  { first, last }: DrawnDays,
): string {
  return candidates.find((date) => date && date >= first && date <= last) ?? first;
}
