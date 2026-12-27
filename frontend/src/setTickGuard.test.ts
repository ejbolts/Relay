import { describe, expect, it } from 'vitest';
import { isSecondHalf, SAME_PLACE_PX, SECOND_TAP_MS } from './setTickGuard';

describe('the second half of a double tap on a tick', () => {
  const ticked = { at: 1000, x: 350, y: 400 };

  it('lands in the same place within half a second, whatever has scrolled there', () => {
    expect(isSecondHalf(ticked, ticked)).toBe(true);
    expect(isSecondHalf(ticked, { at: 1120, x: 356, y: 391 })).toBe(true);
    expect(isSecondHalf(ticked, { ...ticked, at: 1000 + SECOND_TAP_MS - 1 })).toBe(true);
  });

  it('is never a later tap, one on the next set, or the first tap', () => {
    expect(isSecondHalf(ticked, { ...ticked, at: 1000 + SECOND_TAP_MS })).toBe(false);
    expect(isSecondHalf(ticked, { at: 1120, x: 350, y: 400 + SAME_PLACE_PX })).toBe(false);
    expect(isSecondHalf(ticked, { at: 1120, x: 350 - SAME_PLACE_PX, y: 400 })).toBe(false);
    expect(isSecondHalf(null, ticked)).toBe(false);
  });
});
