import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query';
import {
  savedFriendConnections,
  savedTimelinePages,
} from '../../../../frontend/src/socialSavedCopy';
import type { FriendConnections, Timeline } from '../../../../frontend/src/types';
import { readJson, writeJson } from '../../data/deviceStorage';

// The account data a workout and primary tabs need keeps a copy on the phone, so a workout
// started or restored offline after the app was closed still has its exercises, weight unit,
// workout types and last-session suggestions, and Home/Training/Body open without empty flashes.
// Social keeps its friends list and the feed's newest page, so it opens offline and while a slow
// refresh retries. Copies belong to one account and are refreshed whenever their data actually
// changes; they only fill in until the server answers.

const INDEX = 'relay.mobile.query-cache.v1';
const entryKey = (queryKey: QueryKey) => `${INDEX}:${JSON.stringify(queryKey)}`;

/** Query key prefixes (see src/data/queries.ts) kept for offline use. */
export const OFFLINE_QUERIES = [
  'exercises',
  'workout-types',
  'workout-type-exercises',
  'training-preferences',
  'personal-records',
  'workouts',
  'dashboard',
  'body',
  'settings',
  'training-blocks',
  'workout-auto-save',
] as const;

/** Reads under `workouts` kept besides the history window itself (`['workouts', start]`). */
const KEPT_WORKOUT_READS = ['baselines', 'training-blocks', 'cardio'];

/**
 * Reads under `body` kept for instant Body & Home rendering. Body check-ins (`measurements`) keep
 * their own queue-aware device copy in `bodyCheckInQueue.ts` so they are intentionally excluded.
 */
const KEPT_BODY_READS = ['goals', 'sizes'];

/**
 * Social reads kept: the friends list, the feed and the bell's notifications, so the bell shows
 * its count from the first frame and offline (see socialKeys).
 */
const KEPT_SOCIAL_READS = ['friends', 'timeline', 'notifications'];

/**
 * The copy a query keeps, one per family so a newer day's dashboard replaces yesterday's, or null
 * for a query that is not kept (such as one saved workout, per-exercise detail, or a profile).
 */
function familyOf(queryKey: QueryKey): string | null {
  const [first, second, third] = queryKey;
  if (first === 'social') {
    return queryKey.length === 2 && typeof second === 'string' && KEPT_SOCIAL_READS.includes(second)
      ? `social/${second}`
      : null;
  }
  if (first === 'workouts') {
    if (typeof second === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(second)) return 'workouts';
    if (second === 'training-blocks') {
      // Keep the block list itself, not individual block summaries.
      return queryKey.length === 2 ? 'workouts/training-blocks' : null;
    }
    if (second === 'progress') {
      // Keep the exercise library summary, not individual exercise progress graphs.
      return third === 'library' ? 'workouts/progress-library' : null;
    }
    return typeof second === 'string' && KEPT_WORKOUT_READS.includes(second)
      ? `workouts/${second}`
      : null;
  }
  if (first === 'body') {
    return typeof second === 'string' && KEPT_BODY_READS.includes(second) ? `body/${second}` : null;
  }
  if (first === 'settings') {
    return second === 'workout-auto-save' ? 'workout-auto-save' : null;
  }
  return OFFLINE_QUERIES.includes(first as (typeof OFFLINE_QUERIES)[number]) ? String(first) : null;
}

/** What a query's copy keeps: the feed's newest page, and friends without live status. */
function keptData(queryKey: QueryKey, data: unknown): unknown {
  const family = familyOf(queryKey);
  if (family === 'social/timeline' && isPagedTimeline(data)) return savedTimelinePages(data);
  if (family === 'social/friends' && isFriendConnections(data)) return savedFriendConnections(data);
  return data;
}

function isPagedTimeline(data: unknown): data is InfiniteData<Timeline> {
  const value = data as Partial<InfiniteData<Timeline>> | null;
  return !!value && Array.isArray(value.pages) && Array.isArray(value.pageParams);
}

function isFriendConnections(data: unknown): data is FriendConnections {
  return !!data && Array.isArray((data as Partial<FriendConnections>).friends);
}

const familyOfEntry = (key: string) => {
  try {
    return familyOf(JSON.parse(key.slice(INDEX.length + 1)) as QueryKey);
  } catch {
    return null;
  }
};

interface Index {
  userId: string;
  keys: string[];
}

interface Entry {
  queryKey: QueryKey;
  data: unknown;
  updatedAt: number;
}

// Incremented whenever `forgetOfflineQueries` runs so an active subscriber re-reads a clean index
// instead of re-inserting deleted keys from a stale in-memory copy.
let forgetGeneration = 0;

function readIndex(): Index | null {
  const index = readJson<Index>(INDEX);
  return index && typeof index.userId === 'string' && Array.isArray(index.keys) ? index : null;
}

/** Removes every saved copy, as when the account signs out. */
export function forgetOfflineQueries() {
  forgetGeneration += 1;
  for (const key of readIndex()?.keys ?? []) writeJson(key, null);
  writeJson(INDEX, null);
}

/**
 * Fills the query cache from the copies saved for `userId`, leaving fresher data alone. Copies of
 * another account are removed. Call it before the queries first read the cache.
 */
export function seedOfflineQueries(client: QueryClient, userId: string) {
  const index = readIndex();
  if (!index) return;
  if (index.userId !== userId) {
    forgetOfflineQueries();
    return;
  }
  for (const key of index.keys) {
    const entry = readJson<Entry>(key);
    if (!entry || !Array.isArray(entry.queryKey)) continue;
    if (client.getQueryData(entry.queryKey) !== undefined) continue;
    // Saved copies are old by definition: the queries still refetch when they can.
    client.setQueryData(entry.queryKey, entry.data, { updatedAt: 0 });
  }
}

/** Saves each kept query for `userId` whenever its data actually changes. Returns unsubscribe. */
export function saveOfflineQueries(client: QueryClient, userId: string): () => void {
  let seenGeneration = forgetGeneration;
  let existing = readIndex();
  let index: Index = existing?.userId === userId ? existing : { userId, keys: [] };
  // React Query's structural sharing preserves the exact `state.data` reference when a refetch
  // returns unchanged JSON. Tracking the last saved reference skips JSON.stringify + SQLite I/O.
  let lastSavedData = new WeakMap<object, unknown>();
  return client.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success') return;
    if (seenGeneration !== forgetGeneration) {
      seenGeneration = forgetGeneration;
      existing = readIndex();
      index = existing?.userId === userId ? existing : { userId, keys: [] };
      lastSavedData = new WeakMap<object, unknown>();
    }
    const { queryKey, state } = event.query;
    const family = familyOf(queryKey);
    if (!family || state.data === undefined || state.dataUpdatedAt === 0) return;
    const key = entryKey(queryKey);
    const alreadyIndexed = index.keys.includes(key);
    // Only skip if the key is still present in the persisted index AND the data reference matches.
    if (
      alreadyIndexed &&
      lastSavedData.has(event.query) &&
      lastSavedData.get(event.query) === state.data
    ) {
      return;
    }
    const stale = index.keys.filter((item) => item !== key && familyOfEntry(item) === family);
    for (const item of stale) writeJson(item, null);
    if (
      !writeJson(key, {
        queryKey,
        data: keptData(queryKey, state.data),
        updatedAt: state.dataUpdatedAt,
      })
    )
      return;
    const nextKeys = [...index.keys.filter((item) => !stale.includes(item) && item !== key), key];
    if (stale.length > 0 || !alreadyIndexed) {
      const nextIndex: Index = { userId: index.userId, keys: nextKeys };
      if (!writeJson(INDEX, nextIndex)) {
        // Avoid leaving an unindexed entry behind that sign-out would not know to delete.
        writeJson(key, null);
        return;
      }
      index.keys = nextKeys;
    }
    lastSavedData.set(event.query, state.data);
  });
}
