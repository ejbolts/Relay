/** Dates as `YYYY-MM-DD` text, rounding as the server's Python does it, and refusals. */
// The stand-in passes the server's answers around as they are, so rows are not typed further.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

const DAY_MS = 86_400_000;
// Five years of training asks for the same few thousand days over and over.
const times = new Map<string, number>();
function at(day: string): number {
  let time = times.get(day);
  if (time === undefined) times.set(day, (time = Date.parse(`${day}T00:00:00Z`)));
  return time;
}
const names = new Map<number, string>();
export function addDays(day: string, days: number): string {
  const time = at(day) + days * DAY_MS;
  let name = names.get(time);
  if (name === undefined) names.set(time, (name = new Date(time).toISOString().slice(0, 10)));
  return name;
}
export const daysBetween = (from: string, to: string) => Math.round((at(to) - at(from)) / DAY_MS);
/** Monday is 0, as in Python. */
export const weekday = (day: string) => (((at(day) / DAY_MS + 3) % 7) + 7) % 7;

export function startOfWeek(day: string, preference = 'monday') {
  const wanted = { monday: 0, sunday: 6, saturday: 5 }[preference] ?? 0;
  return addDays(day, -((((weekday(day) - wanted) % 7) + 7) % 7));
}

/** The same day of an earlier month, or that month's last day. */
export function monthsBefore(day: string, months: number) {
  const [year, month, date] = day.split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 1 - months, 1));
  const last = new Date(Date.UTC(year, month - months, 0)).getUTCDate();
  first.setUTCDate(Math.min(date, last));
  return first.toISOString().slice(0, 10);
}

/**
 * The length of the longest run ending at each of these, oldest first, with at most `missed` left
 * out in the `span` up to any one of it: runs.py. Ones in a row have numbers in a row.
 */
export function runLengths(counted: number[], missed: number, span: number): number[] {
  let first = 0;
  return counted.map((number, last) => {
    const gaps = () => {
      const since = Math.max(counted[first], number - span + 1);
      let there = 0;
      for (let index = last; index >= first && counted[index] >= since; index -= 1) there += 1;
      return number - since + 1 - there;
    };
    while (gaps() > missed) first += 1;
    return last - first + 1;
  });
}

export const minDay = (...days: string[]) => days.reduce((a, b) => (b < a ? b : a));
export const maxDay = (...days: string[]) => days.reduce((a, b) => (b > a ? b : a));

/** Python's `round`: the exact value decides, and an exact tie goes to the even digit. */
export function round(value: number, places = 0): number {
  if (!Number.isFinite(value)) return value;
  const near = value.toFixed(places);
  const scaled = Math.abs(value) * 10 ** places;
  if (scaled < 1e15 && Math.abs((scaled % 1) - 0.5) < 1e-9) {
    const tail = Math.abs(value).toFixed(Math.min(100, places + 40)).split('.')[1].slice(places);
    if (/^50*$/.test(tail)) {
      const low = Math.floor(scaled);
      return (Math.sign(value) * (low % 2 === 0 ? low : low + 1)) / 10 ** places;
    }
  }
  return Number(near);
}

export const sum = (values: Iterable<number>) => {
  let total = 0;
  for (const value of values) total += value;
  return total;
};

export function groupBy<T, K>(items: Iterable<T>, key: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const name = key(item);
    const group = groups.get(name);
    if (group) group.push(item);
    else groups.set(name, [item]);
  }
  return groups;
}

export const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export const clone = <T>(value: T): T => structuredClone(value);

/** An answer other than success, in the server's shape. */
export class Refusal extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code = 'http_error',
    readonly extra: Row = {},
  ) {
    super(message);
  }
}

/** Something only the real server can do. The app shows the message and the shell a notice. It is
 * a 501: the app takes 502 to 504 as being offline and would keep trying. */
export class NeedsServer extends Refusal {
  constructor(readonly part: string) {
    super(
      501,
      `${part} needs the real Relay server, so it doesn't work in this preview.`,
      'preview_needs_server',
    );
  }
}
