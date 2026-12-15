import { captureAccountCacheScope } from './accountCacheScope';
import { isSavedCopy } from './connectionStatus';
import { offlineGeneration } from './offlineStore';

/**
 * Account-scoped, training-revision-keyed in-memory read cache with in-flight deduplication for
 * web screens and Home cards that read the same server endpoints (for example `cardioOverview`,
 * `listBodyWeightGoals`, `exerciseProgress`, and `getWeightMapping`).
 *
 * Entries are bounded (LRU) and automatically purged whenever the signed-in account or offline
 * cache generation changes, preventing any cross-account leakage.
 */

const MAX_ENTRIES = 60;

interface CacheEntry {
  owner: string;
  revision: string;
  value: unknown;
}

interface PendingEntry {
  owner: string;
  revision: string;
  promise: Promise<unknown>;
}

let cacheOwner: string | undefined;
let cacheGeneration = offlineGeneration();
const entries = new Map<string, CacheEntry>();
const inFlight = new Map<string, PendingEntry>();

function ensureScope(): { owner: string | undefined; generation: number } {
  const scope = captureAccountCacheScope();
  const generation = offlineGeneration();
  if (scope.owner !== cacheOwner || generation !== cacheGeneration) {
    entries.clear();
    inFlight.clear();
    cacheOwner = scope.owner;
    cacheGeneration = generation;
  }
  return { owner: scope.owner, generation };
}

function normalizeRevision(revision: unknown): string | null {
  if (typeof revision === 'string') {
    const trimmed = revision.trim();
    return trimmed ? trimmed : null;
  }
  if (typeof revision === 'number' && Number.isFinite(revision)) return String(revision);
  return null;
}

/** Synchronously returns a cached value matching the current account and revision, if present. */
export function peekRevisionCached<T>(key: string, revision: unknown): T | undefined {
  const { owner } = ensureScope();
  const rev = normalizeRevision(revision);
  if (!owner || !rev) return undefined;
  const hit = entries.get(key);
  if (!hit || hit.owner !== owner || hit.revision !== rev) return undefined;
  // Refresh LRU recency.
  entries.delete(key);
  entries.set(key, hit);
  return hit.value as T;
}

/** Marks a value that was not confirmed at any revision: shown at once, but always read again. */
const UNCONFIRMED = '';

/**
 * The newest value read for `key` by the current account, whatever revision it was read at, or a
 * copy given to `rememberRevisionCached`. For showing a screen in its final shape at once while
 * the usual read (which only reuses a value of the same revision) checks it.
 */
export function peekLatestRevisionCached<T>(key: string): T | undefined {
  const { owner } = ensureScope();
  if (!owner) return undefined;
  const hit = entries.get(key);
  return hit && hit.owner === owner ? (hit.value as T) : undefined;
}

/**
 * Keeps `value` as the latest known copy of `key` without confirming it for any revision, such as
 * this device's saved copy, or a list just changed here. Unless `replace`, a value already read
 * from the server is kept.
 */
export function rememberRevisionCached(
  key: string,
  value: unknown,
  { replace = false }: { replace?: boolean } = {},
): void {
  const { owner } = ensureScope();
  if (!owner) return;
  if (!replace && entries.get(key)?.owner === owner) return;
  entries.delete(key);
  entries.set(key, { owner, revision: UNCONFIRMED, value });
  while (entries.size > MAX_ENTRIES) {
    const oldest = entries.keys().next().value;
    if (!oldest) break;
    entries.delete(oldest);
  }
}

/**
 * Reads `key` for the current account and `revision`, deduplicating concurrent in-flight requests
 * and reusing resolved values while the training revision has not moved. Bypasses the cache when
 * signed out, when `revision` is unknown, or when `force` is true.
 */
export function readRevisionCached<T>(
  key: string,
  revision: unknown,
  loader: () => Promise<T>,
  options?: { force?: boolean },
): Promise<T> {
  const scope = captureAccountCacheScope();
  const { owner, generation } = ensureScope();
  const rev = normalizeRevision(revision);
  if (!owner || !rev) return loader();

  if (!options?.force) {
    const hit = entries.get(key);
    if (hit && hit.owner === owner && hit.revision === rev) {
      entries.delete(key);
      entries.set(key, hit);
      return Promise.resolve(hit.value as T);
    }
    const pending = inFlight.get(key);
    if (pending && pending.owner === owner && pending.revision === rev) {
      return pending.promise as Promise<T>;
    }
  }

  let entry: PendingEntry | null = null;
  const promise = loader().then((value) => {
    // Only publish if this exact request is still the active in-flight entry for the same
    // account/generation and returned live server data (never promote an offline fallback copy
    // to confirmed revision data).
    if (
      entry &&
      inFlight.get(key) === entry &&
      scope.isCurrent() &&
      cacheOwner === owner &&
      cacheGeneration === generation &&
      !isSavedCopy(value)
    ) {
      entries.delete(key);
      entries.set(key, { owner, revision: rev, value });
      while (entries.size > MAX_ENTRIES) {
        const oldest = entries.keys().next().value;
        if (!oldest) break;
        entries.delete(oldest);
      }
    }
    return value;
  });

  entry = { owner, revision: rev, promise };
  inFlight.set(key, entry);
  const cleanup = () => {
    if (inFlight.get(key) === entry) inFlight.delete(key);
  };
  void promise.then(cleanup, cleanup);
  return promise;
}

/** Drops cached entries (all, or those starting with `prefix`) after a local mutation. */
export function invalidateRevisionCache(prefix?: string): void {
  if (!prefix) {
    entries.clear();
    inFlight.clear();
    return;
  }
  for (const key of entries.keys()) {
    if (key === prefix || key.startsWith(prefix)) entries.delete(key);
  }
  for (const key of inFlight.keys()) {
    if (key === prefix || key.startsWith(prefix)) inFlight.delete(key);
  }
}
