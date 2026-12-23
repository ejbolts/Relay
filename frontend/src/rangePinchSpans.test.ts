import { describe, expect, it } from 'vitest';
import { nearestTimeRange, timeRangeSpans } from './rangePinchSpans';

describe('range chip spans', () => {
  const spans = timeRangeSpans('2025-01-10', '2026-11-16');

  it('measures each chip back from the latest date', () => {
    expect(spans['1m']).toBe(31);
    expect(spans['3m']).toBe(92);
    expect(spans['1y']).toBe(365);
    expect(spans.all).toBe(675);
  });

  it('gives "All" room beyond a year when the history is short', () => {
    expect(timeRangeSpans('2026-11-13', '2026-11-16').all).toBe(365 * 1.5);
  });

  it('selects the chip nearest a span', () => {
    expect(nearestTimeRange(25, spans)).toBe('1m');
    expect(nearestTimeRange(60, spans)).toBe('3m');
    expect(nearestTimeRange(200, spans)).toBe('9m');
    expect(nearestTimeRange(330, spans)).toBe('1y');
    expect(nearestTimeRange(600, spans)).toBe('all');
  });
});
