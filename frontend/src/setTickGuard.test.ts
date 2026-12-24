import { describe, expect, it } from 'vitest';
import { isAccidentalUntick, SECOND_TAP_MS } from './setTickGuard';

describe('an accidental second tap on a tick', () => {
  const ticked = { setKey: 'a', at: 1000 };

  it('is one on the same set within half a second', () => {
    expect(isAccidentalUntick(ticked, 'a', 1000)).toBe(true);
    expect(isAccidentalUntick(ticked, 'a', 1120)).toBe(true);
    expect(isAccidentalUntick(ticked, 'a', 1000 + SECOND_TAP_MS - 1)).toBe(true);
  });

  it('is never a later tap, one on another set, or the first tap', () => {
    expect(isAccidentalUntick(ticked, 'a', 1000 + SECOND_TAP_MS)).toBe(false);
    expect(isAccidentalUntick(ticked, 'b', 1120)).toBe(false);
    expect(isAccidentalUntick(null, 'a', 1120)).toBe(false);
  });
});
