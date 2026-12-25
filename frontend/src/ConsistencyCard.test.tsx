import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { ConsistencyStats } from './ConsistencyCard';
import type { WeekStreak } from './types';

const stats = (streak: WeekStreak | null | undefined, own = false) =>
  renderToStaticMarkup(<ConsistencyStats streak={streak} own={own} trainingDays={18} weeks={12} />);
const streak = { weeks: 12, best: 12, this_week: true };

it('shows the streak in weeks, and the best one when none is open', () => {
  const open = stats(streak);
  expect(open).toContain('<span>Streak</span><b>12 <small>weeks</small></b>');
  expect(open).not.toContain('Best');
  const ended = stats({ ...streak, weeks: 0, this_week: false });
  expect(ended).toContain('<span>Best streak</span><b>12 <small>weeks</small></b>');
  expect(ended).not.toContain('<b>0');
});

it('keeps the best one in sight beside a shorter open streak', () => {
  expect(stats({ ...streak, weeks: 4, best: 32 })).toContain(
    '<span>Streak</span><b>4 <small>weeks</small></b><small>Best 32</small>',
  );
});

it('offers the rule on your own streak only', () => {
  for (const mine of [streak, { ...streak, weeks: 0 }]) {
    expect(stats(mine, true)).toContain('aria-label="About weekly streak"');
    expect(stats(mine)).not.toContain('<button');
  }
});

it('leaves the streak out for a new person and an older server', () => {
  for (const missing of [{ ...streak, weeks: 1, best: 1 }, undefined, null]) {
    const markup = stats(missing, true);
    expect(markup).not.toMatch(/streak/i);
    expect(markup).toContain('<span>Training days</span><b>18</b>');
    expect(markup).toContain('<span>Avg / week</span><b>1.5</b>');
  }
});
