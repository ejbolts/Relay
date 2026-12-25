// Plain functions with no React or browser APIs, so the native app (mobile/) can use them too.
import type { FinishSummary } from './finishSummary';
import { addDays, daysBetween, workoutVolumeKg } from './trainingSummary';
import type { ProfileBorder, ProfileCollection, TrackedWorkout } from './types';

/**
 * The one reward worth naming next. It is always one for turning up (workouts, hours, tonnes,
 * months trained, an open season), never a heavier lift, a time or a distance, and nothing that a
 * rest week can take back (a streak or a window). It is named only when the account's own pace of
 * the last eight weeks reaches it soon, so no reward asks for more training than usual.
 */
export interface NextReward {
  key: string;
  name: string;
  progress: NonNullable<ProfileBorder['progress']>;
}

/** How far back the pace reads, and the least it reads for someone who has just started. */
const PACE_DAYS = 56;
const NEW_PACE_DAYS = 14;
/**
 * A reward further away than about half a year is not named. Someone past First Steps who trains
 * twice a week, without logging times, still has a next one.
 */
const WITHIN_DAYS = 183;
const DAYS_A_MONTH = 365.25 / 12;
/** Training days that make a month count, as the server counts them. */
const TRAINED_MONTH_DAYS = 4;
/**
 * A season is named only while a week off would not lose it: the usual pace has to reach it in the
 * other days, and in this share of all of them. Five days a week have to be enough as well, so two
 * rest days stay free.
 */
const DAYS_OFF = 7;
const SEASON_ROOM = 0.75;
const TRAINING_DAYS_A_WEEK = 5;
/** The finish pop-up names a reward this far along, and at most about a month away. */
const NEARLY_THERE = 0.8;
const SOON_DAYS = 30;

/** What an account did a day lately. */
export interface TrainingPace {
  workouts: number;
  hours: number;
  tonnes: number;
  /** Days with training. */
  days: number;
  /** The day it was read on. */
  today: string;
}

/**
 * The daily pace of the last eight weeks. Someone newer is read from their first workout, over two
 * weeks at least, so a first busy week does not promise a year of them.
 */
export function trainingPace(workouts: readonly TrackedWorkout[], today: string): TrainingPace {
  const own = workouts.filter((workout) => !workout.is_sample && workout.workout_date <= today);
  const from = addDays(today, 1 - PACE_DAYS);
  const recent = own.filter((workout) => workout.workout_date >= from);
  const first = own.reduce(
    (earliest, { workout_date: day }) => (day < earliest ? day : earliest),
    today,
  );
  const days = Math.min(PACE_DAYS, Math.max(NEW_PACE_DAYS, daysBetween(first, today) + 1));
  const sum = (of: (workout: TrackedWorkout) => number) =>
    recent.reduce((total, workout) => total + of(workout), 0) / days;
  return {
    workouts: recent.length / days,
    hours: sum((workout) => (workout.duration_minutes ?? 0) / 60),
    tonnes: sum((workout) => workoutVolumeKg(workout) / 1000),
    days: new Set(recent.map((workout) => workout.workout_date)).size / days,
    today,
  };
}

/** The families that only ever add up, and what adds to them. */
const ADDS_UP: Record<string, 'workouts' | 'hours' | 'tonnes'> = {
  workouts: 'workouts',
  hours: 'hours',
  tonnes: 'tonnes',
};

/** Days until the account's own pace reaches a reward, or null when it is not one to name. */
function daysAway(border: ProfileBorder, pace: TrainingPace): number | null {
  const { progress } = border;
  if (!progress) return null;
  const left = progress.target - progress.current;
  const measure = ADDS_UP[border.family ?? ''];
  if (measure) return pace[measure] > 0 ? left / pace[measure] : null;
  // Months count while four days a month are trained. Four Seasons is a streak, so it can fall.
  if (border.family === 'seasons' && !border.streak)
    return pace.days * DAYS_A_MONTH >= TRAINED_MONTH_DAYS ? left * DAYS_A_MONTH : null;
  if (border.kind === 'event' && border.status === 'active' && border.ends_on) {
    // Counted from today: a kept Collection can be days old, and its own count of them too.
    const daysLeft = daysBetween(pace.today, border.ends_on) + 1;
    const spare = daysLeft - DAYS_OFF;
    const days = pace.days > 0 ? left / pace.days : Infinity;
    const reached = days <= Math.min(spare, daysLeft * SEASON_ROOM);
    return reached && left <= (spare * TRAINING_DAYS_A_WEEK) / 7 ? days : null;
  }
  return null;
}

/** The nearest of these within so many days, or null. */
function nearest(
  borders: readonly ProfileBorder[],
  pace: TrainingPace,
  within: number,
): NextReward | null {
  let next: NextReward | null = null;
  let closest = within;
  for (const border of borders) {
    const days = daysAway(border, pace);
    if (days === null || days > closest || (next && days === closest)) continue;
    next = asNext(border);
    closest = days;
  }
  return next;
}

const asNext = ({ key, name, progress }: ProfileBorder): NextReward | null =>
  progress && { key, name, progress };

/** The levels still ahead: in each family, only those above the highest one earned. */
function ahead(borders: readonly ProfileBorder[]): ProfileBorder[] {
  const reached = new Map<string, number>();
  for (const { family, tier, unlocked } of borders)
    if (family && unlocked) reached.set(family, Math.max(reached.get(family) ?? 0, tier ?? 0));
  return borders.filter(
    ({ family, tier, unlocked }) =>
      !unlocked && (!family || (tier ?? 0) > (reached.get(family) ?? 0)),
  );
}

/** First Steps, the reward everybody earns first, while it is still ahead. */
export function firstReward(borders: readonly ProfileBorder[]): ProfileBorder | null {
  return borders.find((b) => b.family === 'workouts' && b.tier === 1 && !b.unlocked) ?? null;
}

/** The nearest reward for turning up, or null when none is within reach at the account's pace. */
export function nextReward(
  borders: readonly ProfileBorder[],
  pace: TrainingPace,
): NextReward | null {
  const first = firstReward(borders);
  return first ? asNext(first) : nearest(ahead(borders), pace, WITHIN_DAYS);
}

/** The level after the highest one earned in this border's family, for an earned border. */
export function nextLevel(
  borders: readonly ProfileBorder[],
  border: ProfileBorder,
): NextReward | null {
  if (!border.unlocked || !border.family) return null;
  const levels = ahead(borders).filter(({ family }) => family === border.family);
  levels.sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0));
  return levels.length ? asNext(levels[0]) : null;
}

/**
 * The reward a workout finished just now brought nearly within reach, worked out on the device
 * from the Collection as it stood before. Null when the workout earned one, as the reward pop-up
 * that follows says so.
 */
export function rewardAfterWorkout(
  borders: readonly ProfileBorder[],
  workout: { durationMinutes: number | null; volumeKg: number },
  pace: TrainingPace,
): NextReward | null {
  const added = {
    workouts: 1,
    hours: (workout.durationMinutes ?? 0) / 60,
    tonnes: workout.volumeKg / 1000,
  };
  const moved: ProfileBorder[] = [];
  for (const border of ahead(borders)) {
    const measure = ADDS_UP[border.family ?? ''];
    if (!measure || !border.progress || !(added[measure] > 0)) continue;
    const { target } = border.progress;
    // One decimal, never rounded up, as the server shows it.
    const current = Math.floor((border.progress.current + added[measure]) * 10 + 1e-6) / 10;
    if (current >= target) return null;
    if (current / target >= NEARLY_THERE)
      moved.push({ ...border, progress: { ...border.progress, current } });
  }
  return nearest(moved, pace, SOON_DAYS);
}

/**
 * The nearest reward, for a workout whose pop-up has nothing else to say: no record and no tip.
 * `borders` are the kept Collection's from before it, so only a workout done today counts on top.
 */
export function finishReward(
  summary: FinishSummary,
  borders: readonly ProfileBorder[],
  workouts: readonly TrackedWorkout[],
  today: string,
): NextReward | null {
  if (summary.workoutDate !== today || summary.workoutId) return null;
  if (summary.machineChanges.length || summary.plateaus.length) return null;
  return rewardAfterWorkout(borders, summary, trainingPace(workouts, today));
}

/** How many borders and badges the account has. */
export const collectedCount = ({ borders, badges }: ProfileCollection) =>
  borders.borders.filter((border) => border.unlocked).length +
  badges.badges.filter((badge) => badge.earned_on).length;
