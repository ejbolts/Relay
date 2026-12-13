import { describe, expect, it } from 'vitest';
import {
  collectionEarnedRows,
  collectionProgressRows,
  hasCollectionProgress,
  progressChangeLabel,
} from './collectionProgress';
import { pinnedCountLabel, pinnedSlots } from './profileBadges';
import type { CollectionProgress, CollectionProgressItem, ProfileBadge } from './types';

const item = (fields: Partial<CollectionProgressItem>): CollectionProgressItem => ({
  key: 'deadlift-club-4',
  name: 'Deadlift Club IV',
  group: 'Strength',
  rarity: 'legendary',
  family: 'deadlift',
  tier: 4,
  before: 170,
  current: 180,
  target: 220,
  unit: 'kg',
  ...fields,
});

const week = (fields: Partial<CollectionProgress> = {}): CollectionProgress => ({
  start: '2026-12-07',
  end: '2026-12-13',
  earned: [],
  progressed: [],
  ...fields,
});

describe('collectionProgressRows', () => {
  it('labels each border with its bar and what the week added', () => {
    const { rows, more } = collectionProgressRows(
      week({
        progressed: [
          item({}),
          item({
            key: 'regular',
            name: 'Regular',
            before: 40,
            current: 43,
            target: 50,
            unit: 'workouts',
          }),
        ],
      }),
    );
    expect(more).toBe(0);
    expect(
      rows.map(({ name, progress, percent, change }) => [name, progress, percent, change]),
    ).toEqual([
      ['Deadlift Club IV', '180 / 220 kg', 81.8, '+10 kg'],
      ['Regular', '43 / 50 workouts', 86, '+3 workouts'],
    ]);
  });

  it('keeps the closest few and counts the rest', () => {
    const progressed = ['a', 'b', 'c', 'd', 'e', 'f'].map((key) => item({ key }));
    const { rows, more } = collectionProgressRows(week({ progressed }), 4);
    expect(rows.map((row) => row.key)).toEqual(['a', 'b', 'c', 'd']);
    expect(more).toBe(2);
    expect(collectionProgressRows(null)).toEqual({ rows: [], more: 0 });
  });

  it('reads times as faster, and a first time as its time', () => {
    const time = { unit: 's', kind: 'time' as const, target: 1500 };
    expect(progressChangeLabel(item({ ...time, before: 1700, current: 1620 }))).toBe('1:20 faster');
    expect(progressChangeLabel(item({ ...time, before: 0, current: 1650 }))).toBe('First 27:30');
    const [row] = collectionProgressRows(
      week({ progressed: [item({ ...time, before: 0, current: 1650 })] }),
    ).rows;
    expect(row.progress).toBe('27:30 / 25:00');
  });

  it('never counts past the target, and keeps ratios to two places', () => {
    expect(progressChangeLabel(item({ before: 210, current: 230 }))).toBe('+10 kg');
    expect(
      progressChangeLabel(item({ before: 3.91, current: 4.05, target: 5, unit: '× body weight' })),
    ).toBe('+0.14 × body weight');
  });

  it('reads a single one in the singular', () => {
    const counted = { target: 50, unit: 'workouts' };
    expect(progressChangeLabel(item({ ...counted, before: 9, current: 10 }))).toBe('+1 workout');
    expect(progressChangeLabel(item({ ...counted, before: 8, current: 10 }))).toBe('+2 workouts');
    expect(progressChangeLabel(item({ before: 99, current: 100, target: 200, unit: 'kg' }))).toBe(
      '+1 kg',
    );
  });
});

describe('collectionEarnedRows', () => {
  it('lists what was earned oldest first, borders and badges by type', () => {
    const earned = collectionEarnedRows(
      week({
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
          { type: 'medal', key: 'new', name: 'Something new', earned_on: '2026-12-11' },
        ],
      }),
    );
    expect(earned.map(({ name, type }) => [name, type])).toEqual([
      ['Seven Straight', 'Border'],
      ['First 5K', 'Badge'],
      ['Something new', 'Badge'],
    ]);
  });

  it('knows when the week has nothing to show', () => {
    expect(hasCollectionProgress(week())).toBe(false);
    expect(hasCollectionProgress(undefined)).toBe(false);
    expect(hasCollectionProgress(week({ progressed: [item({})] }))).toBe(true);
  });
});

describe('pinned badges', () => {
  const badge = (key: string, earned = true): ProfileBadge => ({
    key,
    name: key,
    kind: 'badge',
    requirement: '',
    earned_on: earned ? '2026-12-01' : null,
    pinned: false,
  });

  it('counts pins out of four and fills the empty slots', () => {
    const data = { badges: [badge('a'), badge('b'), badge('c', false)], pinned: ['a', 'b'] };
    expect(pinnedCountLabel(data.pinned)).toBe('2/4');
    expect(pinnedCountLabel([])).toBe('0/4');
    expect(pinnedSlots(data).map((slot) => slot?.key ?? null)).toEqual(['a', 'b', null, null]);
  });
});
