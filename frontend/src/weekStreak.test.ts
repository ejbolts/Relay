import { describe, expect, it } from 'vitest';
import type { HeatmapDay, WeekStreak } from './types';
import {
  WEEK_STREAK_RULE,
  weekStreakLabel,
  weekStreakStat,
  weekStreakWithWorkout,
} from './weekStreak';

const streak = (overrides: Partial<WeekStreak> = {}): WeekStreak => ({
  weeks: 9,
  best: 12,
  this_week: true,
  ...overrides,
});

describe("the weekly streak's words", () => {
  it('names the open streak from its second week', () => {
    expect(weekStreakLabel(streak())).toBe('9-week streak');
    expect(weekStreakLabel(streak({ weeks: 2 }))).toBe('2-week streak');
    expect(weekStreakLabel(streak({ weeks: 1 }))).toBeNull();
    expect(weekStreakStat(streak({ best: 9 }))).toEqual({ label: 'Streak', weeks: 9, best: null });
  });

  it('keeps a longer earlier streak in sight above the calendar', () => {
    expect(weekStreakStat(streak({ weeks: 4, best: 32 }))).toEqual({
      label: 'Streak',
      weeks: 4,
      best: 32,
    });
  });

  it('says the same during weeks off', () => {
    const paused = streak({ this_week: false });
    expect(weekStreakLabel(paused)).toBe('9-week streak');
    expect(weekStreakStat(paused)).toEqual({ label: 'Streak', weeks: 9, best: 12 });
  });

  it('falls back to the best streak above the calendar, never to a zero', () => {
    const ended = streak({ weeks: 0, this_week: false });
    expect(weekStreakLabel(ended)).toBeNull();
    const best = { label: 'Best streak', weeks: 12, best: null };
    expect(weekStreakStat(ended)).toEqual(best);
    // Back for one week: not a streak of its own yet.
    expect(weekStreakStat(streak({ weeks: 1 }))).toEqual(best);
  });

  it('says nothing for a new person, or for a server that counts no weeks', () => {
    for (const none of [streak({ weeks: 0, best: 0 }), streak({ weeks: 1, best: 1 }), null]) {
      expect(weekStreakLabel(none)).toBeNull();
      expect(weekStreakStat(none)).toBeNull();
    }
    expect(weekStreakLabel(undefined)).toBeNull();
    expect(weekStreakStat(undefined)).toBeNull();
  });
});

describe('a workout the server has not counted yet', () => {
  // A week that starts on Sunday 18 October 2026.
  const weekStart = '2026-10-18';
  const day = (workout_date: string) => ({ workout_date, workout_count: 1 }) as HeatmapDay;
  const resting = streak({ this_week: false });

  it('adds this week once', () => {
    const next = weekStreakWithWorkout(resting, '2026-10-24', weekStart, [day('2026-10-17')]);
    expect(next).toEqual({ weeks: 10, best: 12, this_week: true });
    expect(weekStreakWithWorkout(next, '2026-10-24', weekStart, [])).toBe(next);
    // Already counted from cardio, which the calendar's days don't list.
    const trained = streak();
    expect(weekStreakWithWorkout(trained, '2026-10-19', weekStart, [])).toBe(trained);
  });

  it('starts a streak and can set a new best', () => {
    const none = streak({ weeks: 0, best: 0, this_week: false });
    expect(weekStreakWithWorkout(none, weekStart, weekStart, [])).toMatchObject({
      weeks: 1,
      best: 1,
    });
    const level = streak({ weeks: 12, this_week: false });
    expect(weekStreakWithWorkout(level, weekStart, weekStart, []).best).toBe(13);
  });

  it('leaves a workout dated in an earlier week to the server', () => {
    expect(weekStreakWithWorkout(resting, '2026-10-17', weekStart, [])).toBe(resting);
  });

  it('carries a dashboard saved last week into this one, once', () => {
    const monday = weekStreakWithWorkout(streak(), '2026-10-26', weekStart, [day('2026-10-20')]);
    expect(monday.weeks).toBe(10);
    const days = [day('2026-10-20'), day('2026-10-26')];
    expect(weekStreakWithWorkout(monday, '2026-10-27', weekStart, days)).toBe(monday);
    // Without training last week, whether the streak is still open is the server's to say.
    expect(weekStreakWithWorkout(resting, '2026-10-26', weekStart, [])).toBe(resting);
  });
});

it('says which weeks may be off: two of the seven before each trained one', () => {
  // Weeks 0, 2 to 6 and 9 make a streak of seven. The eight from 1 to 8 hold three off, 1, 7 and 8,
  // but the server looks back from trained weeks only: from 9 over 2 to 8, with two off.
  const before = streak({ weeks: 6, best: 6, this_week: false });
  const preview = weekStreakWithWorkout(before, '2026-12-21', '2026-12-21', []);
  expect(weekStreakLabel(preview)).toBe('7-week streak');
  expect(WEEK_STREAK_RULE).toContain('up to two weeks off in the seven before it');
});
