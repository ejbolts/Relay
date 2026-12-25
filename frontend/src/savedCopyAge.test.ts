import { describe, expect, it } from 'vitest';
import { changesOwnData, isFromBeforeSave } from './savedCopyAge';

describe('a saved copy and the last confirmed save', () => {
  it('is from before the save only when the server was asked for it earlier', () => {
    expect(isFromBeforeSave(1000, 2000, 3000)).toBe(true);
    expect(isFromBeforeSave(2000, 2000, 3000)).toBe(false);
    expect(isFromBeforeSave(2500, 2000, 3000)).toBe(false);
  });

  it('says nothing without a save, or when the clock was put back since', () => {
    expect(isFromBeforeSave(1000, 0, 3000)).toBe(false);
    expect(isFromBeforeSave(1000, NaN, 3000)).toBe(false);
    expect(isFromBeforeSave(1000, 9000, 3000)).toBe(false);
  });

  it('counts changes of the account’s own data, not what the app sends by itself', () => {
    for (const path of [
      '/api/workouts/one',
      '/api/exercises/one/merge',
      '/api/cardio/one/metrics',
      '/api/body-measurements',
      '/api/training-split/position?on_date=2026-10-20',
      '/api/account-archive/restore',
    ])
      expect(changesOwnData(path), path).toBe(true);
    for (const path of [
      '/api/active-workout',
      '/api/auth/login',
      '/api/notifications/subscriptions',
      '/api/sharing/friends/one/kudos',
      '/api/train-together/one',
      '/api/tips?account=one&generation=0',
      '/api/app-notices',
      '/api/profile/unlocks/seen',
      '/api/workouts/import/preview',
      '/api/cardio/scan',
    ])
      expect(changesOwnData(path), path).toBe(false);
  });
});
