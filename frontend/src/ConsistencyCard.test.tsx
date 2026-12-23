import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { ConsistencyStats } from './ConsistencyCard';
import type { WeekStreak } from './types';

const stats = (streak: WeekStreak | null | undefined, streakPending = false) =>
  renderToStaticMarkup(
    <ConsistencyStats
      streak={streak}
      streakPending={streakPending}
      trainingDays={streakPending ? null : 18}
      weeks={12}
    />,
  );
const streak = { weeks: 9, best: 12, weeks_off: 0, this_week: true };

it('shows the streak in weeks, and the best one when none is open', () => {
  expect(stats(streak)).toContain('<span>Streak</span><b>9 <small>weeks</small></b>');
  const ended = stats({ ...streak, weeks: 0, weeks_off: 5, this_week: false });
  expect(ended).toContain('<span>Best streak</span><b>12 <small>weeks</small></b>');
  expect(ended).not.toContain('<b>0');
});

it('leaves the streak out for a new person and an older server', () => {
  for (const markup of [stats({ ...streak, weeks: 1, best: 1 }), stats(undefined), stats(null)]) {
    expect(markup).not.toMatch(/streak/i);
    expect(markup).toContain('<span>Training days</span><b>18</b>');
    expect(markup).toContain('<span>Avg / week</span><b>1.5</b>');
  }
});

it('holds its place without a number while it loads', () => {
  const loading = stats(undefined, true);
  expect(loading).toContain('<span>Streak</span><b><span class="pending-value">');
  expect(loading).not.toMatch(/\d/);
});
