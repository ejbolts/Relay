import { afterEach, expect, it, vi } from 'vitest';
import { motionReduced } from './motion';

function stubDevice(reduced: boolean) {
  vi.stubGlobal('window', {
    // Left by releases that had a Reduce animations setting.
    localStorage: { getItem: () => 'reduced' },
    matchMedia: (query: string) => ({
      matches: reduced && query.includes('prefers-reduced-motion: reduce'),
    }),
  });
  vi.stubGlobal('document', { documentElement: { hasAttribute: () => false } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it("follows the device's setting, not the choice an older release saved", () => {
  stubDevice(false);
  expect(motionReduced()).toBe(false);

  stubDevice(true);
  expect(motionReduced()).toBe(true);
});
