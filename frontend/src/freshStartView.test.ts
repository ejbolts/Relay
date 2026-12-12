import { describe, expect, it } from 'vitest';
import { freshStartMarker, freshStartOpeningDate, latestFreshStart } from './freshStartView';

describe('latest fresh start', () => {
  it('is the newest one on or before today', () => {
    expect(latestFreshStart(['2025-01-06', '2026-10-01', '2027-01-01'], '2026-12-01')).toBe(
      '2026-10-01',
    );
    expect(latestFreshStart(['2026-12-01'], '2026-12-01')).toBe('2026-12-01');
  });

  it('is null without one', () => {
    expect(latestFreshStart(undefined, '2026-12-01')).toBeNull();
    expect(latestFreshStart([], '2026-12-01')).toBeNull();
    expect(latestFreshStart(['2027-01-01'], '2026-12-01')).toBeNull();
  });
});

describe('where a graph opens after a fresh start', () => {
  it('opens an all-history graph at the fresh start', () => {
    expect(freshStartOpeningDate(undefined, '2026-10-01')).toBe('2026-10-01');
  });

  it('shortens a range that reaches back before the fresh start', () => {
    expect(freshStartOpeningDate('2026-09-01', '2026-10-01')).toBe('2026-10-01');
  });

  it('keeps a range that starts after an older fresh start', () => {
    expect(freshStartOpeningDate('2026-09-01', '2025-01-06')).toBe('2026-09-01');
  });

  it('keeps the usual view without a fresh start', () => {
    expect(freshStartOpeningDate(undefined, null)).toBeUndefined();
    expect(freshStartOpeningDate('2026-09-01', null)).toBe('2026-09-01');
  });

  it('keeps a new fresh start as the cutoff before the next workout is logged', () => {
    expect(freshStartOpeningDate('2026-09-01', '2026-11-30')).toBe('2026-11-30');
  });
});

describe('the fresh start line', () => {
  it('shows when the fresh start is within what is shown', () => {
    expect(freshStartMarker('2026-10-01', undefined)).toBe('2026-10-01');
    expect(freshStartMarker('2026-10-01', '2026-10-01')).toBe('2026-10-01');
    expect(freshStartMarker('2026-10-01', '2026-09-01')).toBe('2026-10-01');
  });

  it('only marks a fresh start inside the selected training block', () => {
    const block = { start_date: '2026-09-01', end_date: '2026-10-01' };
    expect(freshStartMarker('2026-08-31', undefined, block)).toBeNull();
    expect(freshStartMarker('2026-09-01', undefined, block)).toBe('2026-09-01');
    expect(freshStartMarker('2026-10-01', undefined, block)).toBeNull();
  });

  it('hides when the fresh start is before what is shown, or there is none', () => {
    expect(freshStartMarker('2025-01-06', '2026-09-01')).toBeNull();
    expect(freshStartMarker(null, undefined)).toBeNull();
  });
});
