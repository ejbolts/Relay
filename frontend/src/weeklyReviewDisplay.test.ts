import { expect, it } from 'vitest';
import { reviewDeloadText } from './weeklyReviewDisplay';

it('calls a deload week lighter only when its sets and volume were both lower', () => {
  const total = (sets: number, volumeKg: number) => ({
    workouts: 3,
    cardioSessions: 0,
    sets,
    volumeKg,
  });
  const line = (sets: number, volumeKg: number, deload = true) =>
    reviewDeloadText({
      deload,
      training: total(sets, volumeKg),
      previousTraining: total(20, 9000),
    });
  expect(line(12, 5000)).toBe('Deload week. Lighter on purpose.');
  expect(line(12, 9000)).toBe('Deload week.');
  expect(line(20, 5000)).toBe('Deload week.');
  // After a week off, for example.
  expect(line(24, 11000)).toBe('Deload week.');
  expect(line(12, 5000, false)).toBeNull();
});
