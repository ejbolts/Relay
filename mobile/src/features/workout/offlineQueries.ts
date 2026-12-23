import type { InfiniteData, Query, QueryClient, QueryKey } from '@tanstack/react-query';
import {
  savedFriendConnections,
  savedTimelinePages,
} from '../../../../frontend/src/socialSavedCopy';
import { revisionChanged } from '../../../../frontend/src/trainingRevision';
import type { FriendConnections, Timeline } from '../../../../frontend/src/types';
import { etagOf, rememberEtag } from '../../data/conditionalReads';
import { readJson, writeJson } from '../../data/deviceStorage';
import { latestServerRevision } from '../../data/serverRevision';
import { sessionEpoch } from '../../session/sessionEpoch';

// The account data a workout and primary tabs need keeps a copy on the phone, so a workout
// started or restored offline after the app was closed still has its exercises, weight unit,
// workout types and last-session suggestions, and Home/Training/Body open without empty flashes.
// Social keeps its friends list and the feed's newest page, so it opens offline and while a slow
// refresh retries. Copies belong to one account and are refreshed whenever their data actually
// changes; they only fill in until the server answers.
//
// Each copy also notes when it was read and the training revision it was read at (the server's
// `workout_cache_revision`, which every change to training data moves). On opening, copies of
// reads that follow the revision show as current until the server reports its revision: those
// read at that revision stay, and only the others are read again. Other copies are as old as
// when they were read, so their queries read them again once they are older than they allow.

const INDEX = 'relay.mobile.query-cache.v1';
const entryKey = (queryKey: QueryKey) => `${INDEX}:${JSON.stringify(queryKey)}`;
/** When each copy was read, at which revision and with which ETag. Small, so cheap to rewrite. */
const STAMPS = `${INDEX}#stamps`;
/** How far a copy's noted read time may lag before it is written again. */
const STAMP_TIME_SLACK_MS = 60_000;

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
  'routines',
] as const;

/**
 * Reads whose data only changes when the account's training revision moves (the families
 * `refreshTrainingRevision` invalidates in src/data/queries.ts, and routines, whose changes move
 * it too). A copy of one of these read at the server's current revision is current.
 */
const REVISION_FAMILIES = new Set<unknown>([
  'dashboard',
  'workouts',
  'workout-types',
  'workout-type-exercises',
  'exercises',
  'training-preferences',
  'personal-records',
  'body',
  'routines',
]);
const followsRevision = (queryKey: QueryKey) => REVISION_FAMILIES.has(queryKey[0]);

/** Reads under `workouts` kept besides the history window itself (`['workouts', start]`). */
const KEPT_WORKOUT_READS = ['baselines', 'training-blocks', 'cardio'];

/**
 * Reads under `body` kept for instant Body & Home rendering. Body check-ins (`measurements`) keep
 * their own queue-aware device copy in `bodyCheckInQueue.ts`, so only when they were read is
 * noted here (see `keptCopyUpdatedAt`).
 */
const KEPT_BODY_READS = ['goals', 'sizes'];
const NOTED_ONLY = new Set(['body/measurements']);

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
    if (second === 'measurements' && queryKey.length === 2) return 'body/measurements';
    return typeof second === 'string' && KEPT_BODY_READS.includes(second) ? `body/${second}` : null;
  }
  if (first === 'settings') {
    return second === 'workout-auto-save' ? 'workout-auto-save' : null;
  }
  if (first === 'routines') return queryKey.length === 1 ? 'routines' : null;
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

interface Stamp {
  /** When it was read. */
  at: number;
  /** The training revision known when the read began, or null when none was known yet. */
  rev: string | null;
  etag?: string;
}

interface Stamps {
  userId: string;
  entries: Record<string, Stamp>;
}

// Incremented whenever `forgetOfflineQueries` runs so an active subscriber re-reads a clean index
// instead of re-inserting deleted keys from a stale in-memory copy.
let forgetGeneration = 0;

function readIndex(): Index | null {
  const index = readJson<Index>(INDEX);
  return index && typeof index.userId === 'string' && Array.isArray(index.keys) ? index : null;
}

function readStamps(userId: string): Stamps {
  const stamps = readJson<Stamps>(STAMPS);
  return stamps?.userId === userId && stamps.entries && typeof stamps.entries === 'object'
    ? stamps
    : { userId, entries: {} };
}

/**
 * This session's opening: the revision-following copies it showed before the server reported
 * its revision (null once it has), and the revision reported since.
 */
let opening: {
  epoch: number;
  userId: string;
  stamps: Stamps;
  waiting: Map<string, { queryKey: QueryKey; rev: string | null }> | null;
  confirmed: string | null;
} | null = null;

const currentOpening = () => (opening?.epoch === sessionEpoch() ? opening : null);

/** Removes every saved copy, as when the account signs out. */
export function forgetOfflineQueries() {
  forgetGeneration += 1;
  opening = null;
  for (const key of readIndex()?.keys ?? []) writeJson(key, null);
  writeJson(INDEX, null);
  writeJson(STAMPS, null);
}

/**
 * Fills the query cache from the copies saved for `userId`, leaving fresher data alone. Copies of
 * another account are removed. Call it before the queries first read the cache.
 */
export function seedOfflineQueries(client: QueryClient, userId: string) {
  const index = readIndex();
  if (index && index.userId !== userId) {
    forgetOfflineQueries();
    return;
  }
  const stamps = readStamps(userId);
  const waiting = new Map<string, { queryKey: QueryKey; rev: string | null }>();
  opening = { epoch: sessionEpoch(), userId, stamps, waiting, confirmed: null };
  const now = Date.now();
  for (const key of index?.keys ?? []) {
    const entry = readJson<Entry>(key);
    if (!entry || !Array.isArray(entry.queryKey)) continue;
    if (client.getQueryData(entry.queryKey) !== undefined) continue;
    const stamp = stamps.entries[key];
    if (followsRevision(entry.queryKey)) {
      // Current until the server's revision says otherwise (`confirmSavedCopies`), so nothing is
      // read again before the app knows whether anything changed.
      client.setQueryData(entry.queryKey, entry.data, { updatedAt: now });
      waiting.set(key, { queryKey: entry.queryKey, rev: stamp?.rev ?? null });
    } else {
      // As old as when it was read: its query reads it again once it is older than it allows.
      const at = stamp?.at ?? (Number.isFinite(entry.updatedAt) ? entry.updatedAt : 0);
      client.setQueryData(entry.queryKey, entry.data, { updatedAt: Math.min(at, now) });
    }
    rememberEtag(client.getQueryData(entry.queryKey), stamp?.etag);
  }
  // Copies kept elsewhere (Body's check-ins) wait for the revision the same way.
  for (const [key, stamp] of Object.entries(stamps.entries)) {
    if (waiting.has(key) || !NOTED_ONLY.has(familyOfEntry(key) ?? '')) continue;
    try {
      waiting.set(key, { queryKey: JSON.parse(key.slice(INDEX.length + 1)), rev: stamp.rev });
    } catch {
      // Unreadable: its query reads it as before.
    }
  }
  const known = latestServerRevision();
  if (known) confirmSavedCopies(client, known);
}

/**
 * The server reported its training revision: the revision-following copies shown since opening
 * that were read at another revision (or at an unknown one) are read again. Later revisions are
 * the revision sync's to follow (src/data/trainingRevisionSync.ts).
 */
export function confirmSavedCopies(client: QueryClient, revision: string) {
  const current = currentOpening();
  if (!current) return;
  current.confirmed = revision;
  const waiting = current.waiting;
  if (!waiting) return;
  current.waiting = null;
  for (const { queryKey, rev } of waiting.values()) {
    if (rev === null || revisionChanged(rev, revision))
      void client.invalidateQueries({ queryKey, exact: true });
  }
}

/**
 * The `initialDataUpdatedAt` for a copy kept outside these copies (Body's check-ins): now while
 * it was read at the server's revision (or the revision isn't known yet, when it is read again
 * if it turns out older), and 0, so it is read again, otherwise.
 */
export function keptCopyUpdatedAt(queryKey: QueryKey): number {
  const current = currentOpening();
  const key = entryKey(queryKey);
  const stamp = current?.stamps.entries[key];
  if (!current || !stamp) return 0;
  if (current.waiting) return current.waiting.has(key) ? Date.now() : 0;
  return stamp.rev !== null && current.confirmed !== null && stamp.rev === current.confirmed
    ? Date.now()
    : 0;
}

/** Saves each kept query for `userId` whenever its data actually changes. Returns unsubscribe. */
export function saveOfflineQueries(client: QueryClient, userId: string): () => void {
  let seenGeneration = forgetGeneration;
  let existing = readIndex();
  let index: Index = existing?.userId === userId ? existing : { userId, keys: [] };
  let stamps = readStamps(userId);
  // React Query's structural sharing preserves the exact `state.data` reference when a refetch
  // returns unchanged JSON. Tracking the last saved reference skips JSON.stringify + SQLite I/O.
  let lastSavedData = new WeakMap<object, unknown>();
  // The revision known as each read began: its answer is at least that new.
  const startedAt = new WeakMap<Query, string | null>();
  return client.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated') return;
    if (event.action.type === 'fetch') {
      startedAt.set(event.query, latestServerRevision());
      return;
    }
    if (event.action.type !== 'success') return;
    if (seenGeneration !== forgetGeneration) {
      seenGeneration = forgetGeneration;
      existing = readIndex();
      index = existing?.userId === userId ? existing : { userId, keys: [] };
      stamps = readStamps(userId);
      lastSavedData = new WeakMap<object, unknown>();
    }
    const { queryKey, state } = event.query;
    const family = familyOf(queryKey);
    if (!family || state.data === undefined || state.dataUpdatedAt === 0) return;
    const key = entryKey(queryKey);
    // A change made on the phone (setQueryData) is read again before it counts as current.
    const stamp: Stamp = {
      at: state.dataUpdatedAt,
      rev: event.action.manual ? null : (startedAt.get(event.query) ?? null),
      ...(etagOf(state.data) && { etag: etagOf(state.data)! }),
    };
    const stale = NOTED_ONLY.has(family)
      ? []
      : index.keys.filter((item) => item !== key && familyOfEntry(item) === family);
    if (!NOTED_ONLY.has(family) && !saveEntry(event.query, key, stale)) return;
    const previous = stamps.entries[key];
    if (
      stale.length === 0 &&
      previous?.rev === stamp.rev &&
      previous.etag === stamp.etag &&
      // A revision-following copy's time doesn't matter; others' only roughly.
      (followsRevision(queryKey) || Math.abs(stamp.at - previous.at) < STAMP_TIME_SLACK_MS)
    )
      return;
    // Written after the data, so a stamp never vouches for a copy older than it.
    const entries = Object.fromEntries(
      Object.entries(stamps.entries).filter(([item]) => !stale.includes(item)),
    );
    entries[key] = stamp;
    if (writeJson(STAMPS, { userId, entries } satisfies Stamps)) stamps = { userId, entries };
  });

  /** Writes the copy (unless it is unchanged) and its index entry; false when it couldn't. */
  function saveEntry(query: Query, key: string, stale: string[]): boolean {
    const { queryKey, state } = query;
    const alreadyIndexed = index.keys.includes(key);
    // Only skip if the key is still present in the persisted index AND the data reference matches.
    if (alreadyIndexed && lastSavedData.has(query) && lastSavedData.get(query) === state.data)
      return true;
    for (const item of stale) writeJson(item, null);
    if (
      !writeJson(key, {
        queryKey,
        data: keptData(queryKey, state.data),
        updatedAt: state.dataUpdatedAt,
      })
    )
      return false;
    const nextKeys = [...index.keys.filter((item) => !stale.includes(item) && item !== key), key];
    if (stale.length > 0 || !alreadyIndexed) {
      const nextIndex: Index = { userId: index.userId, keys: nextKeys };
      if (!writeJson(INDEX, nextIndex)) {
        // Avoid leaving an unindexed entry behind that sign-out would not know to delete.
        writeJson(key, null);
        return false;
      }
      index.keys = nextKeys;
    }
    lastSavedData.set(query, state.data);
    return true;
  }
}
