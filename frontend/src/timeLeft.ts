// Plain functions with no React or browser APIs, so the native app (mobile/) can use them too.

const HOUR = 3_600_000;
const MINUTE = 60_000;

/** Milliseconds until the local midnight after `day` (YYYY-MM-DD), or null when unreadable. */
function untilEndOf(day: string | null | undefined, now: Date): number | null {
  const match = typeof day === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(day) : null;
  if (!match) return null;
  const [, year, month, date] = match.map(Number);
  return new Date(year, month - 1, date + 1).getTime() - now.getTime();
}

type Left = { amount: number; unit: 'day' | 'hour' | 'minute' } | null;

/**
 * How long is left until the end of `endsOn`: whole days while more than one is left (the
 * server's count, which includes today), then hours on the last day and minutes in its last
 * hour. Null once it has ended.
 */
function timeLeft(endsOn: string | null | undefined, daysLeft: number, now: Date): Left {
  if (daysLeft > 1) return { amount: daysLeft, unit: 'day' };
  const left = untilEndOf(endsOn, now);
  if (left === null) return daysLeft === 1 ? { amount: 1, unit: 'day' } : null;
  if (left <= 0) return null;
  // The phone's clock can run a day ahead of the server's: never more than a day on the last.
  if (left >= 24 * HOUR) return { amount: 1, unit: 'day' };
  if (left >= HOUR) return { amount: Math.floor(left / HOUR), unit: 'hour' };
  return { amount: Math.max(1, Math.ceil(left / MINUTE)), unit: 'minute' };
}

/** "5 days left", then "5 hours left" on the last day and "42 minutes left" in its last hour. */
export function timeLeftLabel(
  endsOn: string | null | undefined,
  daysLeft: number,
  now: Date = new Date(),
): string {
  const left = timeLeft(endsOn, daysLeft, now);
  if (!left) return 'Ending now';
  return `${left.amount} ${left.unit}${left.amount === 1 ? '' : 's'} left`;
}

/** The same, short enough for a tile: "5d", "5h", "42m". */
export function timeLeftShort(
  endsOn: string | null | undefined,
  daysLeft: number,
  now: Date = new Date(),
): string {
  const left = timeLeft(endsOn, daysLeft, now);
  return left ? `${left.amount}${left.unit[0]}` : '0m';
}
