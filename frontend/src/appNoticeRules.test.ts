import { describe, expect, it } from 'vitest';
import {
  newerAppNotices,
  recordableRelease,
  releaseNoticeState,
  storedReviewWeek,
  weeklyReviewShownThisWeek,
  withAppNotices,
} from './appNoticeRules';
import { notificationCount, notificationRows } from './notificationInbox';
import type { Release } from './releaseMetadata';
import {
  blockProgressText,
  cardioReviewEmptyText,
  reviewBodyDelta,
  reviewDelta,
  reviewWeekName,
  reviewWeeksLimit,
} from './weeklyReviewDisplay';

const base = {
  version: '1.4.0',
  releaseDate: '2026-11-20',
  accountCreatedAt: '2026-01-02T09:00:00Z',
  releaseSeen: null,
  ready: true,
  seenOnDevice: false,
  noticeReadOnDevice: false,
};

describe('releaseNoticeState', () => {
  it('opens once the account has answered, and not after this device closed it', () => {
    expect(releaseNoticeState(base)).toEqual({
      nothingNew: false,
      automatic: true,
      noticeUnread: true,
    });
    expect(releaseNoticeState({ ...base, ready: false }).automatic).toBe(false);
    expect(releaseNoticeState({ ...base, seenOnDevice: true }).automatic).toBe(false);
    expect(releaseNoticeState({ ...base, noticeReadOnDevice: true }).noticeUnread).toBe(false);
  });

  it('has nothing new after another device saw this or a later release, or for newer accounts', () => {
    expect(releaseNoticeState({ ...base, releaseSeen: '1.4.0' }).nothingNew).toBe(true);
    expect(releaseNoticeState({ ...base, releaseSeen: '1.10.0' }).automatic).toBe(false);
    expect(releaseNoticeState({ ...base, releaseSeen: '1.3.9' }).automatic).toBe(true);
    expect(
      releaseNoticeState({ ...base, accountCreatedAt: '2026-11-20T08:00:00Z' }).noticeUnread,
    ).toBe(false);
  });
});

describe('weekly review memory', () => {
  it('counts the week as shown here or on a device that showed this week or later', () => {
    expect(weeklyReviewShownThisWeek('2026-11-23', null, '2026-11-23')).toBe(true);
    expect(weeklyReviewShownThisWeek('2026-11-16', '2026-11-23', '2026-11-23')).toBe(true);
    expect(weeklyReviewShownThisWeek('2026-11-16', '2026-11-16', '2026-11-23')).toBe(false);
    expect(storedReviewWeek('2026-11-23')).toBe('2026-11-23');
    expect(storedReviewWeek('soon')).toBeNull();
    expect(withAppNotices(null, { release_seen: '1.4.0' })).toEqual({
      release_seen: '1.4.0',
      weekly_review_seen: null,
    });
  });
});

describe('the bell’s app notices', () => {
  const release = { version: '1.4.0', title: 'Reviews', date: '2026-11-01' } as Release;
  const weeklyReview = { weekStart: '2026-11-16', weekEnd: '2026-11-22', unread: true };
  const reset = {
    user_id: 'u1',
    username: 'sam',
    display_name: 'Sam',
    requested_at: '2026-11-22T10:00:00Z',
  };
  const accepted = {
    id: 'f1',
    display_name: 'Alex',
    since: '2026-11-23T10:00:00Z',
    is_read: false,
  } as never;

  it('pins unread app notices above newer social rows and counts what is waiting', () => {
    const items = { requests: [], accepted: [accepted] };
    const notices = { release, releaseUnread: true, weeklyReview, resetRequests: [reset] };
    expect(notificationRows(items, notices).map((row) => row.kind)).toEqual([
      'weekly-review',
      'release',
      'accepted',
      'password-reset',
    ]);
    expect(notificationCount(items, notices)).toBe(4);
    expect(
      notificationRows(items, { release, weeklyReview: { ...weeklyReview, unread: false } }).map(
        (row) => row.kind,
      ),
    ).toEqual(['accepted', 'weekly-review', 'release']);
  });
});

describe('weekly review wording', () => {
  it('words changes, weeks and the block row as the popup shows them', () => {
    expect(reviewDelta(3)).toMatchObject({ text: '+3', tone: 'good' });
    expect(reviewDelta(-1.5, { unit: ' kg', better: null })).toMatchObject({
      text: '−1.5 kg',
      tone: 'neutral',
      label: 'down 1.5 kg on the week before',
    });
    expect(reviewDelta(0.01)).toMatchObject({
      text: '±0',
      tone: 'neutral',
      label: 'same as the week before',
    });
    expect(reviewDelta(null)).toBeNull();
    expect([0, 1, 4].map(reviewWeekName)).toEqual(['This week', 'Last week', '4 weeks ago']);
    expect(reviewWeeksLimit(0)).toBe(11);
    expect(reviewWeeksLimit(6)).toBe(5);
    expect(blockProgressText({ week: 3, weeks: 8 })).toBe('Week 3 of 8');
    expect(blockProgressText({ week: 9, weeks: 8 })).toBe('Week 9');
    expect(cardioReviewEmptyText(null)).toBe('No cardio data.');
    expect(cardioReviewEmptyText({ totalMinutes: 20, previousTotalMinutes: null, zones: [] })).toBe(
      'No zone goals set.',
    );
  });
});

describe('weekly review colours', () => {
  it('marks more as good and less as neutral, with the sign and the words saying which', () => {
    expect(reviewDelta(-37)).toEqual({
      direction: 'down',
      tone: 'neutral',
      text: '−37',
      label: 'down 37 on the week before',
    });
    expect(reviewDelta(2, { better: 'down' })).toMatchObject({ text: '+2', tone: 'neutral' });
    expect(reviewDelta(-2, { better: 'down' })).toMatchObject({ text: '−2', tone: 'good' });
  });

  it('marks a change of weight as good only towards the goal, up or down', () => {
    const body = (
      previousAverageKg: number | null,
      averageKg: number | null,
      towardsGoal = false,
    ) => reviewBodyDelta({ previousAverageKg, averageKg, towardsGoal, checkIns: 1 }, 'kg');
    expect(body(82, 81.6, true)).toMatchObject({
      text: '−0.4 kg',
      tone: 'good',
      label: 'down 0.4 kg on the week before, towards your goal',
    });
    expect(body(80, 80.5, true)).toMatchObject({ text: '+0.5 kg', tone: 'good' });
    expect(body(80, 80.5)).toMatchObject({
      text: '+0.5 kg',
      tone: 'neutral',
      label: 'up 0.5 kg on the week before',
    });
    // Too small a change to show is no change, whichever way it went.
    expect(body(80, 79.99, true)).toMatchObject({ text: '±0', tone: 'neutral' });
    expect(body(null, 80)).toBeNull();
    expect(
      reviewBodyDelta(
        { previousAverageKg: 80, averageKg: 81, towardsGoal: true, checkIns: 1 },
        'lb',
      ),
    ).toMatchObject({ text: '+2.2 lb', tone: 'good' });
  });
});

describe('recording notices', () => {
  it('keeps the later marker whichever answer arrives last', () => {
    expect(
      newerAppNotices(
        { release_seen: '1.10.0', weekly_review_seen: '2026-11-23' },
        { release_seen: '1.9.0', weekly_review_seen: '2026-11-16' },
      ),
    ).toEqual({ release_seen: '1.10.0', weekly_review_seen: '2026-11-23' });
    expect(newerAppNotices(null, { weekly_review_seen: '2026-11-16' })).toEqual({
      release_seen: null,
      weekly_review_seen: '2026-11-16',
    });
  });

  it('records no release newer than the app that saw it', () => {
    expect(recordableRelease('1.4.0', '1.3.2')).toBe('1.3.2');
    expect(recordableRelease('1.3.0', '1.3.2')).toBe('1.3.0');
    expect(recordableRelease('1.4.0', null)).toBe('1.4.0');
  });
});
