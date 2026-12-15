import { describe, expect, it } from 'vitest';
import { SOCKET_CATCH_UP_GRACE_MS, shouldCatchUpOnOpen } from './socketCatchUp';

describe('socket catch-up on open', () => {
  it('skips the catch-up while the screens have just read the same data', () => {
    expect(shouldCatchUpOnOpen(10_000, 10_300)).toBe(false);
    expect(shouldCatchUpOnOpen(10_000, 10_000 + SOCKET_CATCH_UP_GRACE_MS)).toBe(false);
  });

  it('catches up after the grace, or when nothing was read yet', () => {
    expect(shouldCatchUpOnOpen(10_000, 10_001 + SOCKET_CATCH_UP_GRACE_MS)).toBe(true);
    expect(shouldCatchUpOnOpen(0, 10_000)).toBe(true);
    expect(shouldCatchUpOnOpen(10_000, 12_000, 1_000)).toBe(true);
  });
});
