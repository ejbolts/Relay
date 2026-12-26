import { addDays, daysBetween } from './trainingSummary';
import type { HeatmapDay, WeekStreak } from './types';

// The weekly streak's words, and a finished workout counted in it before the server has it. Which
// weeks off a streak allows is the server's rule (backend/app/week_streak.py). Plain TypeScript,
// so the native app (mobile/) can use it too.

/** One trained week is not a streak yet. */
const SHORTEST_STREAK = 2;

/** "9-week streak" on Home's This week card; null while no streak is open. */
export function weekStreakLabel(streak: WeekStreak | null | undefined): string | null {
  return streak && streak.weeks >= SHORTEST_STREAK ? `${streak.weeks}-week streak` : null;
}

/** What makes a streak, for someone whose own has changed. */
export const WEEK_STREAK_RULE =
  'A streak counts weeks with a workout or cardio. Once it starts, you can miss up to two of the seven before each one.';

/**
 * The streak above a training calendar: the open one, with a longer earlier one as `best`, or the
 * best so far while none is open. Null for someone who has had none, and for a server or saved
 * dashboard that doesn't count weeks.
 */
export function weekStreakStat(
  streak: WeekStreak | null | undefined,
): { label: string; weeks: number; best: number | null } | null {
  if (!streak) return null;
  const { weeks, best } = streak;
  if (weeks >= SHORTEST_STREAK) return { label: 'Streak', weeks, best: best > weeks ? best : null };
  return best >= SHORTEST_STREAK ? { label: 'Best streak', weeks: best, best: null } : null;
}

/**
 * The streak with a new workout the server hasn't counted. A week counts once, so only the first
 * workout in it adds one. `weekStart` is the first day of the week the dashboard was read in, and
 * `heatmap` the training days known without this workout.
 *
 * One dated in an earlier week may mend a streak, which only the server can tell, so it changes
 * nothing here. A dashboard saved last week can also gain the week after it.
 */
export function weekStreakWithWorkout(
  streak: WeekStreak,
  workoutDate: string,
  weekStart: string,
  heatmap: HeatmapDay[],
): WeekStreak {
  const week = Math.floor(daysBetween(weekStart, workoutDate) / 7);
  const from = addDays(weekStart, week * 7);
  const to = addDays(from, 6);
  const alreadyCounted =
    (week === 0 && streak.this_week) ||
    heatmap.some(
      (day) => day.workout_count > 0 && day.workout_date >= from && day.workout_date <= to,
    );
  const carriesOn = week === 0 || (week === 1 && streak.this_week);
  if (alreadyCounted || !carriesOn) return streak;
  const weeks = streak.weeks + 1;
  return { weeks, best: Math.max(streak.best, weeks), this_week: true };
}
