import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CLIENT_VERSION_HEADER, DAY_HEADER, withClientVersion } from './clientVersion';

const dayAt = (zone: string, moment: string) => {
  vi.stubEnv('TZ', zone);
  vi.setSystemTime(new Date(moment));
  return withClientVersion().get(DAY_HEADER);
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it.each([
  // One moment: a morning in Brisbane is still the evening before in London and Honolulu.
  ['Australia/Brisbane', '2026-12-23T21:30:00Z', '2026-12-24'],
  ['Europe/London', '2026-12-23T21:30:00Z', '2026-12-23'],
  ['Pacific/Honolulu', '2026-12-23T21:30:00Z', '2026-12-23'],
  ['Pacific/Kiritimati', '2026-12-31T10:00:00Z', '2027-01-01'],
  // Half an hour past midnight on the two days Sydney changes its clocks.
  ['Australia/Sydney', '2026-10-03T14:30:00Z', '2026-10-04'],
  ['Australia/Sydney', '2026-04-04T13:30:00Z', '2026-04-05'],
])('sends the day where the device is: %s at %s', (zone, moment, day) => {
  expect(dayAt(zone, moment)).toBe(day);
});

it('follows the calendar while the app stays open, and keeps the request’s own headers', () => {
  expect(dayAt('Australia/Brisbane', '2026-12-24T13:59:59Z')).toBe('2026-12-24');
  expect(dayAt('Australia/Brisbane', '2026-12-24T14:00:00Z')).toBe('2026-12-25');
  const headers = withClientVersion({ 'Content-Type': 'application/json' });
  expect(headers.get('Content-Type')).toBe('application/json');
  expect(headers.get(CLIENT_VERSION_HEADER)).toBeTruthy();
});
