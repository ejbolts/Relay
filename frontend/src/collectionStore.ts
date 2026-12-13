import { captureAccountCacheScope } from './accountCacheScope';
import { api } from './api';
import { offlineGeneration, readOffline, writeOffline } from './offlineStore';
import type { ProfileCollection } from './types';

/**
 * The signed-in account's last Collection (borders and badges), kept so the Collection opens on
 * it at once and refreshes behind it. A copy lives in memory for this page and, encrypted, in the
 * device cache for the next start. Both belong to the account that read them and the cache
 * lifetime they were read in, so a sign-out or account change (which clears the device cache)
 * leaves nothing another account could see.
 */
const CACHE_KEY = 'profile-collection-v1';

interface Copy {
  owner: string;
  generation: number;
  value: ProfileCollection;
}

let memory: Copy | null = null;
let refreshing: {
  owner: string;
  generation: number;
  started: number;
  promise: Promise<ProfileCollection>;
} | null = null;
/** Counts changes saved from the Collection, so a read that began before one can't undo it. */
let edits = 0;
/** Device writes run one after another, so an older copy can't land after a newer one. */
let writing: Promise<unknown> = Promise.resolve();
const listeners = new Set<(collection: ProfileCollection) => void>();

function currentOwner(): string | null {
  return captureAccountCacheScope().owner ?? null;
}

function isCollection(value: unknown): value is ProfileCollection {
  if (!value || typeof value !== 'object') return false;
  const { borders, badges } = value as Partial<ProfileCollection>;
  return Array.isArray(borders?.borders) && Array.isArray(badges?.badges);
}

function remember(owner: string, generation: number, value: ProfileCollection) {
  memory = { owner, generation, value };
}

function persist(value: ProfileCollection) {
  const scope = captureAccountCacheScope();
  if (!scope.owner) return;
  const owner = scope.owner;
  writing = writing
    .then(() => writeOffline(CACHE_KEY, value, owner, scope.isCurrent))
    .catch(() => undefined);
}

/** The copy in memory for the signed-in account, or null. Never waits. */
export function cachedCollection(): ProfileCollection | null {
  const owner = currentOwner();
  if (!memory || !owner || memory.owner !== owner || memory.generation !== offlineGeneration())
    return null;
  return memory.value;
}

/** The copy in memory, else the one saved on this device, for the signed-in account. */
export async function savedCollection(): Promise<ProfileCollection | null> {
  const inMemory = cachedCollection();
  if (inMemory) return inMemory;
  const scope = captureAccountCacheScope();
  const owner = scope.owner;
  if (!owner) return null;
  const generation = offlineGeneration();
  const saved = await readOffline<unknown>(CACHE_KEY, owner);
  if (!scope.isCurrent() || generation !== offlineGeneration() || !isCollection(saved?.value))
    return null;
  // A refresh that finished meanwhile is newer than the device copy.
  const fresher = cachedCollection();
  if (fresher) return fresher;
  remember(owner, generation, saved.value);
  return saved.value;
}

/**
 * Reads the Collection from the server and keeps it. Calls while a read is under way share it.
 * A read that began before a change saved from the Collection answers with the changed copy.
 */
export function refreshCollection(): Promise<ProfileCollection> {
  const scope = captureAccountCacheScope();
  const owner = scope.owner;
  const generation = offlineGeneration();
  if (!owner) return api.profileCollection();
  // A read that began before a change can't answer for after it, so a new one starts.
  if (
    refreshing &&
    refreshing.owner === owner &&
    refreshing.generation === generation &&
    refreshing.started === edits
  )
    return refreshing.promise;
  const started = edits;
  const promise = api
    .profileCollection()
    .then((value) => {
      if (!scope.isCurrent() || generation !== offlineGeneration()) return value;
      if (started !== edits) return cachedCollection() ?? value;
      remember(owner, generation, value);
      persist(value);
      for (const listener of listeners) listener(value);
      return value;
    })
    .finally(() => {
      if (refreshing?.promise === promise) refreshing = null;
    });
  refreshing = { owner, generation, started, promise };
  return promise;
}

/**
 * Loads the device copy into memory and refreshes it from the server, without reporting a
 * failure: the Collection still reads it when opened.
 */
export async function prefetchCollection(): Promise<void> {
  try {
    await savedCollection();
    await refreshCollection();
  } catch {
    // Offline or the server is busy; the copy kept is used until the next refresh.
  }
}

/** Applies a change saved from the Collection (a border worn, badges pinned) to the kept copy. */
export function updateCollection(change: (collection: ProfileCollection) => ProfileCollection) {
  edits += 1;
  const current = cachedCollection();
  if (!current || !memory) return;
  const next = change(current);
  remember(memory.owner, memory.generation, next);
  persist(next);
}

/** Told each time a refresh brings a newer Collection. */
export function subscribeCollection(listener: (collection: ProfileCollection) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Forgets the memory copy and any read under way. For tests. */
export function resetCollectionStore() {
  memory = null;
  refreshing = null;
  edits = 0;
  writing = Promise.resolve();
  listeners.clear();
}
