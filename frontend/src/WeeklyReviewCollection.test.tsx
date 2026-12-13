// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, ApiError } from './api';
import { collectionProgressRows } from './collectionProgress';
import type { CollectionProgress, CollectionProgressItem } from './types';
import { WeeklyReviewCollection } from './WeeklyReviewCollection';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;

const item = (key: string, current: number, extra: Partial<CollectionProgressItem> = {}) => ({
  key,
  name: key,
  group: 'Strength',
  rarity: 'rare' as const,
  before: current - 10,
  current,
  target: 220,
  unit: 'kg',
  ...extra,
});

const week = (fields: Partial<CollectionProgress> = {}): CollectionProgress => ({
  start: '2026-12-07',
  end: '2026-12-13',
  earned: [],
  progressed: [],
  ...fields,
});

async function render(answer: Promise<CollectionProgress>) {
  vi.spyOn(api, 'collectionProgress').mockReturnValue(answer);
  await act(async () =>
    root.render(<WeeklyReviewCollection start="2026-12-07" end="2026-12-13" />),
  );
}

const section = () => host.querySelector('.weekly-review-collection');

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

it('lists what was earned, then up to four borders that moved closer', async () => {
  const progressed = [
    item('Deadlift Club IV', 180),
    item('Squat Club III', 170),
    item('Bench Club III', 120),
    item('Press Club II', 70),
    item('Gravity Defier', 30),
    item('Everest', 3120, { target: 8849, unit: 'm' }),
  ];
  const data = week({
    earned: [
      {
        type: 'badge',
        key: 'first-5k',
        name: 'First 5K',
        badge_kind: 'badge',
        earned_on: '2026-12-10',
      },
      {
        type: 'border',
        key: 'seven-straight',
        name: 'Seven Straight',
        rarity: 'common',
        earned_on: '2026-12-09',
      },
    ],
    progressed,
  });
  await render(Promise.resolve(data));

  expect(section()?.querySelector('h3')?.textContent).toBe('Collection2 earned');
  const earned = [...section()!.querySelectorAll('.weekly-review-earned li')];
  // Oldest first, each named with what it is.
  expect(earned.map((row) => row.querySelector(':scope > span:last-child')?.textContent)).toEqual([
    'Seven StraightBorder',
    'First 5KBadge',
  ]);
  expect(earned[0].querySelector('.profile-avatar')).not.toBeNull();
  expect(earned[1].querySelector('.badge-medal')).not.toBeNull();

  const { rows } = collectionProgressRows(data, 4);
  const shown = [...section()!.querySelectorAll('.weekly-review-closer li')];
  expect(shown).toHaveLength(4);
  expect(shown[0].querySelector('b')?.textContent).toBe('Deadlift Club IV');
  expect(shown[0].querySelector('.weekly-delta')?.textContent).toBe(rows[0].change);
  const bar = shown[0].querySelector('[role=progressbar]')!;
  expect(bar.getAttribute('aria-valuetext')).toBe(rows[0].progress);
  expect(bar.getAttribute('aria-valuenow')).toBe(String(rows[0].percent));
  expect(section()?.querySelector('.weekly-review-more')?.textContent).toBe('+2 more');
});

it('shows nothing while it loads, so the review never waits for it', async () => {
  await render(new Promise(() => undefined));
  expect(section()).toBeNull();
});

it('shows nothing for a week where nothing moved', async () => {
  await render(Promise.resolve(week()));
  expect(section()).toBeNull();
});

it('shows nothing when an older server cannot say', async () => {
  await render(Promise.reject(new ApiError('Not Found', 'not_found', 404)));
  expect(section()).toBeNull();
});

it('leaves out the earned list and the count when only progress moved', async () => {
  await render(Promise.resolve(week({ progressed: [item('Deadlift Club IV', 180)] })));
  expect(section()?.querySelector('h3')?.textContent).toBe('Collection');
  expect(section()?.querySelector('.weekly-review-earned')).toBeNull();
  expect(section()?.querySelector('.weekly-review-more')).toBeNull();
});
