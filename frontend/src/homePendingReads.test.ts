import { expect, it } from 'vitest';
import {
  HOME_READS_SHOWN,
  HOME_READS_WAITING,
  homeReadNotice,
  missingFigures,
  missingRead,
  readsOnScreen,
  SCREEN_READS,
  withHomeReads,
} from './homePendingReads';

const allFailed = withHomeReads(
  HOME_READS_WAITING,
  'failed',
  'dashboard',
  'exercises',
  'workouts',
  'checkIns',
  'records',
);

it('keeps the same object when nothing moves', () => {
  const some = withHomeReads(HOME_READS_WAITING, 'shown', 'records');
  expect(some).toEqual({ ...HOME_READS_WAITING, records: 'shown' });
  expect(withHomeReads(some, 'shown', 'records')).toBe(some);
  expect(withHomeReads(some, 'waiting', 'records', 'workouts')).toBe(some);
});

it('never lets a failed read replace one on screen', () => {
  const shown = withHomeReads(HOME_READS_WAITING, 'shown', 'records');
  expect(withHomeReads(shown, 'failed', 'records')).toBe(shown);
  // Nor does asking for everything again take it off the screen.
  expect(withHomeReads(shown, 'waiting', 'records')).toBe(shown);
});

it('shows an answer that comes after a failure, such as a saved copy', () => {
  expect(withHomeReads(allFailed, 'shown', 'workouts').workouts).toBe('shown');
});

it('waits again only for the reads that failed', () => {
  const reads = withHomeReads(allFailed, 'shown', 'dashboard');
  expect(withHomeReads(reads, 'waiting', 'dashboard', 'workouts', 'records')).toEqual({
    dashboard: 'shown',
    exercises: 'failed',
    workouts: 'waiting',
    checkIns: 'failed',
    records: 'waiting',
  });
});

it('says nothing once everything a screen draws from is on screen', () => {
  expect(homeReadNotice(HOME_READS_SHOWN, SCREEN_READS.dashboard, 'slow')).toBeNull();
  // Body draws only from the check-ins, whatever else is missing.
  const checkIns = withHomeReads(allFailed, 'shown', 'checkIns');
  expect(homeReadNotice(checkIns, SCREEN_READS.body, 'opening')).toBeNull();
});

it('names the one read that failed, and says one thing when several did', () => {
  const one = withHomeReads(HOME_READS_SHOWN, 'shown');
  expect(homeReadNotice(one, SCREEN_READS.dashboard, 'opening')).toBeNull();
  const failed = (read: 'dashboard' | 'exercises' | 'workouts' | 'checkIns' | 'records') =>
    ({ ...HOME_READS_SHOWN, [read]: 'failed' }) as typeof HOME_READS_SHOWN;
  const home = SCREEN_READS.dashboard;
  expect(homeReadNotice(failed('dashboard'), home, 'opening')).toEqual({
    kind: 'failed',
    message: 'Could not load your training.',
  });
  expect(homeReadNotice(failed('workouts'), home, 'opening')?.message).toBe(
    'Could not load your workouts.',
  );
  expect(homeReadNotice(failed('records'), home, 'opening')?.message).toBe(
    'Could not load your records.',
  );
  expect(homeReadNotice(failed('checkIns'), home, 'opening')?.message).toBe(
    'Could not load your check-ins.',
  );
  expect(homeReadNotice(failed('exercises'), SCREEN_READS.progress, 'opening')?.message).toBe(
    'Could not load your exercises.',
  );
  expect(homeReadNotice(allFailed, home, 'opening')?.message).toBe(
    'Could not load your training data.',
  );
});

it('says a load is still going once it is slow, and that it was asked for again', () => {
  const reads = { ...HOME_READS_SHOWN, records: 'waiting' } as const;
  const notice = (wait: 'opening' | 'again' | 'slow') =>
    homeReadNotice(reads, SCREEN_READS.dashboard, wait);
  expect(notice('opening')?.kind).toBe('waiting');
  expect(notice('again')).toEqual({ kind: 'again', message: 'Loading your records again…' });
  expect(notice('slow')).toEqual({ kind: 'slow', message: 'Still loading your records…' });
});

it('says a failure before a wait', () => {
  const reads = { ...HOME_READS_SHOWN, workouts: 'waiting', records: 'failed' } as const;
  expect(homeReadNotice(reads, SCREEN_READS.dashboard, 'slow')).toEqual({
    kind: 'failed',
    message: 'Could not load your records.',
  });
});

it('tells a missing read from one on screen', () => {
  const reads = { ...HOME_READS_SHOWN, workouts: 'waiting', records: 'failed' } as const;
  expect(missingRead(reads, 'dashboard')).toBeNull();
  expect(missingFigures(missingRead(reads, 'workouts')!, 'sets')).toBe('Loading your sets…');
  expect(missingFigures(missingRead(reads, 'records')!, 'records')).toBe(
    'Your records could not be loaded.',
  );
});

it('has a card only on the screens that draw from the reads', () => {
  expect(readsOnScreen('body')).toEqual(['checkIns']);
  expect(readsOnScreen('settings')).toEqual([]);
});
