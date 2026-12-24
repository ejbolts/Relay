// Plain functions with no React or browser APIs, so the native app (mobile/) can use them too.
import { addDays, dayMonth, daysBetween } from './trainingSummary';
import type { BadgeGoal, BorderAttempt, ChallengeRun, ProfileBorder } from './types';

/**
 * Whether a time-limited border or challenge will be reached in time.
 *
 * "on-track": on schedule so far (at least the even share of the target for the days gone), or
 * the pace so far reaches the target by the last day. "behind": neither, but it can still be
 * done. "out-of-reach": training days are needed on more days than are left.
 */
export type PaceStatus = 'on-track' | 'behind' | 'out-of-reach';

export interface AwardPace {
  status: PaceStatus;
  /** A short chip: "On track", "5 days behind", "10 hours behind", "Not started", "Out of reach". */
  label: string;
  /** One line: where the pace so far ends up, and what is needed now. */
  detail: string;
  /** When starting over is the better move, what that means; else null. */
  restart: string | null;
}

/** One go at a target inside a fixed run of days, `startsOn` to `endsOn` (both included). */
export interface Chase {
  current: number;
  target: number;
  unit: string;
  startsOn: string;
  endsOn: string;
  /** Today's date as YYYY-MM-DD on the device. */
  today: string;
  /** Counted at most once a day (training days), so needing more than are left is out of reach. */
  daily?: boolean;
  /** The pace reads at least this many days, so one big day doesn't project a whole window. */
  minPaceDays?: number;
  /** What starting over means, shown only while not on track. */
  restart?: string | null;
  /** Which go the pace reads, when it isn't the whole award: "This week", "Since 18 Nov". */
  scope?: string;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// A rolling window's pace reads at least a week of it.
const ROLLING_PACE_DAYS = 7;
const EPSILON = 1e-9;
// Keeps a number on the same line as its unit.
const NBSP = '\u00a0';

const places = (unit: string) => (unit === 'km' ? 1 : 0);

function amount(value: number, unit: string): string {
  const digits = places(unit);
  const scale = 10 ** digits;
  const rounded = Math.round(value * scale) / scale;
  return rounded.toLocaleString('en-GB', { maximumFractionDigits: digits });
}

/** "5 km", "1 day", "3 days", with the unit held to its number. */
function withUnit(value: number, unit: string): string {
  const word = unit === 'days' ? (Math.round(value) === 1 ? 'day' : 'days') : unit;
  return `${amount(value, unit)}${NBSP}${word}`;
}

/** A requirement such as "50 workouts within 60 days", with each number held to the word after it. */
export const holdUnits = (text: string) => text.replace(/(\d) (?=\p{L})/gu, `$1${NBSP}`);

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

function weekday(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return WEEKDAYS[new Date(year, month - 1, date, 12).getDay()];
}

/** Where one go stands: null when it is done, not open yet, over, or can't be read. */
export function chasePace(chase: Chase): AwardPace | null {
  const { current, target, unit, startsOn, endsOn, today } = chase;
  if (!(target > 0) || current + EPSILON >= target) return null;
  const total = daysBetween(startsOn, endsOn) + 1;
  if (!Number.isFinite(total) || total <= 0 || today < startsOn || today > endsOn) return null;
  // Whole days gone before today, and the days still open including today.
  const before = daysBetween(startsOn, today);
  const left = total - before;
  const remaining = target - current;
  const restart = chase.restart ?? null;
  const atPace = chase.scope ? `${chase.scope}, at your pace` : 'At your pace';

  if (chase.daily && Math.ceil(remaining - EPSILON) > left) {
    const more = Math.ceil(remaining - EPSILON);
    return {
      status: 'out-of-reach',
      label: 'Out of reach',
      detail: `Needs ${more} more ${more === 1 ? 'day' : 'days'}, ${left} left`,
      restart,
    };
  }

  const neededDays = Math.ceil(remaining - EPSILON);
  const needed = chase.daily
    ? left === 1
      ? 'Train today'
      : neededDays === left
        ? `Train all ${left} days left`
        : `Train ${neededDays} of the next ${plural(left, 'day')}`
    : left === 1
      ? `Needs ${withUnit(remaining, unit)} today`
      : `Needs ${withUnit(remaining / left, unit)} a day`;
  if (current <= EPSILON && before === 0) {
    return {
      status: 'behind',
      label: 'Not started',
      detail: chase.daily || left === 1 ? needed : `${needed} for ${plural(left, 'day')}`,
      restart: null,
    };
  }

  // Today's training counts, so the pace reads the days gone and today.
  const paceDays = Math.min(total, Math.max(before + 1, chase.minPaceDays ?? 1));
  const pace = current / paceDays;
  const projected = current + pace * (left - 1);
  const expected = (target * before) / total;
  const reaches = projected + EPSILON >= target;
  if (reaches || current + EPSILON >= expected) {
    return {
      status: 'on-track',
      label: 'On track',
      // On schedule so far but the pace (today still to come) falls short: say what keeps it.
      detail: reaches ? `${atPace}: ~${withUnit(projected, unit)} by ${dayMonth(endsOn)}` : needed,
      restart: null,
    };
  }

  // How far behind an even schedule, in the days that schedule would take to cover it.
  const behindDays = before - (current * total) / target;
  const behindHours = Math.max(1, Math.ceil(behindDays * 24 - EPSILON));
  const label =
    behindHours < 24
      ? `${plural(behindHours, 'hour')} behind`
      : `${plural(Math.ceil(behindDays - EPSILON), 'day')} behind`;
  return {
    status: 'behind',
    label,
    detail: `${atPace}: ~${amount(projected, unit)} of ${withUnit(target, unit)} · ${needed}`,
    restart,
  };
}

/**
 * A rolling window's best go: climbing older than the window drops off, so each day with some
 * in the window could start one. The start whose pace reaches furthest is the one to read.
 */
export function rollingChase(
  attempt: BorderAttempt,
  target: number,
  unit: string,
  today: string,
): Chase {
  // Only climbing inside today's window counts, even when the attempt was read on an earlier day.
  const windowStart = addDays(today, -(attempt.days - 1));
  const from = attempt.starts_on > windowStart ? attempt.starts_on : windowStart;
  const entries = (attempt.entries ?? [])
    .filter(([day, value]) => day >= from && day <= today && value > 0)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
  const restart = `Or start fresh: any ${attempt.days} days in a row count`;
  const fresh: Chase = {
    current: 0,
    target,
    unit,
    startsOn: today,
    endsOn: addDays(today, attempt.days - 1),
    today,
    minPaceDays: ROLLING_PACE_DAYS,
    restart,
  };
  let best = fresh;
  let bestReach = -1;
  let total = entries.reduce((sum, [, value]) => sum + value, 0);
  for (const [day, value] of entries) {
    const startsOn = day;
    const endsOn = addDays(day, attempt.days - 1);
    const gone = daysBetween(startsOn, today) + 1;
    const paceDays = Math.min(attempt.days, Math.max(gone, ROLLING_PACE_DAYS));
    const reach = total + (total / paceDays) * (attempt.days - gone);
    if (reach > bestReach + EPSILON) {
      best = { ...fresh, current: total, startsOn, endsOn, scope: `Since ${dayMonth(startsOn)}` };
      bestReach = reach;
    }
    total -= value;
  }
  return best;
}

/** What starting a period over means: "A new week starts Mon", "A new month starts 1 Jan". */
function periodRestart(attempt: BorderAttempt): string {
  const next = addDays(attempt.ends_on, 1);
  return attempt.days <= 7
    ? `A new week starts ${weekday(next)}`
    : `A new month starts ${dayMonth(next)}`;
}

/**
 * A locked border's pace while its time limit runs: an open event, a rolling window (Everest,
 * Seven Summits) or this month or week (Marathon Month, Cardiomaniac). Null for every other
 * border, an earned one, or one waiting on the account's sex.
 */
export function borderPace(border: ProfileBorder, today: string): AwardPace | null {
  const progress = border.progress;
  if (border.unlocked || !progress || progress.kind === 'time') return null;
  if (border.kind === 'event') {
    if (border.status !== 'active' || !border.starts_on || !border.ends_on) return null;
    return chasePace({
      current: progress.current,
      target: progress.target,
      unit: progress.unit,
      startsOn: border.starts_on,
      endsOn: border.ends_on,
      today,
      daily: true,
    });
  }
  const attempt = border.attempt;
  if (!attempt || !(attempt.days > 0)) return null;
  if (attempt.kind === 'rolling') {
    return chasePace(rollingChase(attempt, progress.target, progress.unit, today));
  }
  if (attempt.kind === 'period') {
    return chasePace({
      current: attempt.current,
      target: progress.target,
      unit: progress.unit,
      startsOn: attempt.starts_on,
      endsOn: attempt.ends_on,
      today,
      restart: periodRestart(attempt),
      scope: attempt.days <= 7 ? 'This week' : 'This month',
    });
  }
  return null;
}

/**
 * One goal of a running challenge: a total to build up over the run (a single timed effort has
 * no pace). Starting over is offered only while the run hasn't reached a tier, as one that has
 * runs to its end.
 */
export function challengePace(run: ChallengeRun, goal: BadgeGoal, today: string): AwardPace | null {
  if (run.status !== 'active' || goal.kind === 'time') return null;
  const days = daysBetween(run.started_on, run.ends_on) + 1;
  return chasePace({
    current: goal.current,
    target: goal.target,
    unit: goal.unit,
    startsOn: run.started_on,
    endsOn: run.ends_on,
    today,
    restart: run.tiers_reached ? null : `Start again for a full ${plural(days, 'day')}`,
  });
}

/** The restart line to show once for a challenge: the first goal's that offers one. */
export function challengeRestart(paces: readonly (AwardPace | null)[]): string | null {
  return paces.find((pace) => pace && pace.status !== 'on-track' && pace.restart)?.restart ?? null;
}
