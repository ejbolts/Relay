// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { reportSavedDataUsed } from './connectionStatus';
import { clearOffline } from './offlineStore';
import {
  invalidateRevisionCache,
  peekLatestRevisionCached,
  peekRevisionCached,
  readRevisionCached,
  rememberRevisionCached,
} from './revisionReadCache';

// Vitest runs these tests in Node, but the app's tsconfig has no Node types.
declare const process: {
  on(event: 'unhandledRejection', listener: (reason: unknown) => void): void;
  off(event: 'unhandledRejection', listener: (reason: unknown) => void): void;
};

function signInAs(id: string) {
  window.localStorage.setItem('gym-logger-last-user', JSON.stringify({ id, display_name: id }));
}

beforeEach(async () => {
  window.localStorage.clear();
  invalidateRevisionCache();
  await clearOffline();
});

afterEach(() => {
  window.localStorage.clear();
  invalidateRevisionCache();
});

it('deduplicates concurrent reads and reuses cached data while revision is unchanged', async () => {
  signInAs('user-a');
  let resolveLoader!: (value: { ok: number }) => void;
  const loader = vi.fn(
    () =>
      new Promise<{ ok: number }>((resolve) => {
        resolveLoader = resolve;
      }),
  );

  const first = readRevisionCached('cardio-overview', 'rev-1', loader);
  const second = readRevisionCached('cardio-overview', 'rev-1', loader);
  expect(loader).toHaveBeenCalledTimes(1);

  resolveLoader({ ok: 42 });
  await expect(Promise.all([first, second])).resolves.toEqual([{ ok: 42 }, { ok: 42 }]);
  expect(peekRevisionCached('cardio-overview', 'rev-1')).toEqual({ ok: 42 });

  // Re-reading at the same revision returns cached value without invoking loader again.
  await expect(readRevisionCached('cardio-overview', 'rev-1', loader)).resolves.toEqual({ ok: 42 });
  expect(loader).toHaveBeenCalledTimes(1);

  // Moving to a new revision reloads and updates the cache.
  loader.mockResolvedValueOnce({ ok: 99 });
  await expect(readRevisionCached('cardio-overview', 'rev-2', loader)).resolves.toEqual({ ok: 99 });
  expect(loader).toHaveBeenCalledTimes(2);
  expect(peekRevisionCached('cardio-overview', 'rev-2')).toEqual({ ok: 99 });
});

it('isolates accounts and clears cached entries on account switch or offline clear', async () => {
  signInAs('user-a');
  const loader = vi.fn().mockResolvedValue({ owner: 'a' });
  await readRevisionCached('body-weight-goals', 'rev-1', loader);
  expect(peekRevisionCached('body-weight-goals', 'rev-1')).toEqual({ owner: 'a' });

  // Switching account purges user-a's entries immediately.
  signInAs('user-b');
  expect(peekRevisionCached('body-weight-goals', 'rev-1')).toBeUndefined();
  loader.mockResolvedValueOnce({ owner: 'b' });
  await expect(readRevisionCached('body-weight-goals', 'rev-1', loader)).resolves.toEqual({
    owner: 'b',
  });
  expect(loader).toHaveBeenCalledTimes(2);

  // Clearing offline storage bumps offlineGeneration and drops cached entries.
  await clearOffline();
  expect(peekRevisionCached('body-weight-goals', 'rev-1')).toBeUndefined();
});

it('supports prefix invalidation and bypasses cache when signed out or revision is null', async () => {
  const loader = vi.fn().mockResolvedValue('fresh');
  // Signed out -> always calls loader.
  await readRevisionCached('cardio-overview', 'rev-1', loader);
  await readRevisionCached('cardio-overview', 'rev-1', loader);
  expect(loader).toHaveBeenCalledTimes(2);

  signInAs('user-a');
  await readRevisionCached('exercise-progress:bench:all::', 'rev-1', loader);
  await readRevisionCached('exercise-progress:squat:all::', 'rev-1', loader);
  invalidateRevisionCache('exercise-progress:bench:');
  expect(peekRevisionCached('exercise-progress:bench:all::', 'rev-1')).toBeUndefined();
  expect(peekRevisionCached('exercise-progress:squat:all::', 'rev-1')).toBe('fresh');
});

it('does not let an invalidated in-flight load overwrite fresh data or reject unhandled', async () => {
  signInAs('user-a');
  let resolveStale!: (value: { version: string }) => void;
  const stalePromise = readRevisionCached(
    'cardio-overview:2026-12-13',
    'rev-1',
    () =>
      new Promise<{ version: string }>((resolve) => {
        resolveStale = resolve;
      }),
  );

  // Invalidate and replace with a newer forced load before the stale request resolves.
  invalidateRevisionCache('cardio-overview');
  const fresh = await readRevisionCached(
    'cardio-overview:2026-12-13',
    'rev-1',
    async () => ({ version: 'fresh' }),
    { force: true },
  );
  expect(fresh).toEqual({ version: 'fresh' });

  // Stale request completes late: must not overwrite the fresh cache entry.
  resolveStale({ version: 'stale' });
  await stalePromise;
  expect(peekRevisionCached('cardio-overview:2026-12-13', 'rev-1')).toEqual({ version: 'fresh' });

  // Rejected loads must not trigger unhandled promise rejections from internal cleanup.
  const unhandled = vi.fn();
  process.on('unhandledRejection', unhandled);
  try {
    await expect(
      readRevisionCached('cardio-overview:2026-12-13', 'rev-2', async () => {
        throw new Error('network failed');
      }),
    ).rejects.toThrow('network failed');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(unhandled).not.toHaveBeenCalled();
  } finally {
    process.off('unhandledRejection', unhandled);
  }
});

it('never promotes an offline saved copy into confirmed revision cache', async () => {
  signInAs('user-a');
  const savedFallback = { sessions: [], source: 'offline' };
  reportSavedDataUsed(savedFallback);
  const result = await readRevisionCached(
    'cardio-overview:2026-12-13',
    'rev-1',
    async () => savedFallback,
  );
  expect(result).toBe(savedFallback);
  expect(peekRevisionCached('cardio-overview:2026-12-13', 'rev-1')).toBeUndefined();
});

it('keeps the latest copy across revisions without confirming it for a new one', async () => {
  signInAs('user-a');
  expect(peekLatestRevisionCached('body-sizes')).toBeUndefined();
  // A copy saved on this device is shown at once, but never counts as read at a revision.
  rememberRevisionCached('body-sizes', ['saved']);
  expect(peekLatestRevisionCached('body-sizes')).toEqual(['saved']);
  expect(peekRevisionCached('body-sizes', 'rev-1')).toBeUndefined();
  const loader = vi.fn().mockResolvedValue(['server']);
  await expect(readRevisionCached('body-sizes', 'rev-1', loader)).resolves.toEqual(['server']);
  expect(loader).toHaveBeenCalledOnce();

  // A later saved copy does not replace the server's answer unless asked to.
  rememberRevisionCached('body-sizes', ['older saved']);
  expect(peekRevisionCached('body-sizes', 'rev-1')).toEqual(['server']);
  // At the next revision the server's answer is still the latest copy to show.
  expect(peekRevisionCached('body-sizes', 'rev-2')).toBeUndefined();
  expect(peekLatestRevisionCached('body-sizes')).toEqual(['server']);

  // A change made here replaces it, and the next read asks the server again.
  rememberRevisionCached('body-sizes', ['edited'], { replace: true });
  expect(peekLatestRevisionCached('body-sizes')).toEqual(['edited']);
  expect(peekRevisionCached('body-sizes', 'rev-1')).toBeUndefined();

  // Another account never sees it.
  signInAs('user-b');
  expect(peekLatestRevisionCached('body-sizes')).toBeUndefined();
});
