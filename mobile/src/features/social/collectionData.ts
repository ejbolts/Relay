import {
  onlineManager,
  queryOptions,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import type {
  ProfileBadges,
  ProfileBorders,
  ProfileCollection,
} from '../../../../frontend/src/types';
import { ApiError, apiGet, apiOrigin } from '../../data/api';
import { readJson, writeJson } from '../../data/deviceStorage';
import { whenOpeningSettled } from '../../data/openingPhase';
import { collectionKeys } from '../../data/queries';
import { latestServerRevision } from '../../data/serverRevision';
import { useOptionalSession } from '../../session/SessionProvider';

// Your own borders and badges load in the background once the app has settled, and this phone
// keeps the last copy, so the Collection opens at once and refreshes behind the scenes. A copy
// read at the server's current training revision is kept without a background read for a while.

export type Collection = { frames: ProfileBorders; medals: ProfileBadges };

const COPY_KEY = 'relay.mobile.collection.v1';
type Copy = {
  origin: string;
  userId: string;
  savedAt: number;
  collection: Collection;
  /** The training revision known when it was saved. */
  revision?: string | null;
};

/** How long after signing in (or opening the app, once Home has opened) the background load waits. */
export const COLLECTION_SETTLE_MS = 3000;
/**
 * How long a copy saved at the current training revision needs no background read. Awards that
 * don't follow training (a challenge's) are read when the Collection opens, as always.
 */
const COPY_CURRENT_MS = 6 * 60 * 60_000;

function origin(): string | null {
  try {
    return apiOrigin ? new URL(apiOrigin).origin : null;
  } catch {
    return null;
  }
}

/** This phone's copy of the account's collection, for this server; null for any other account. */
export function readCollectionCopy(userId: string): Copy | null {
  const copy = readJson<Copy>(COPY_KEY);
  if (!copy || copy.userId !== userId || copy.origin !== origin()) return null;
  return copy.collection?.frames && copy.collection?.medals ? copy : null;
}

export function writeCollectionCopy(userId: string, collection: Collection) {
  const server = origin();
  if (server)
    writeJson(COPY_KEY, {
      origin: server,
      userId,
      savedAt: Date.now(),
      collection,
      revision: latestServerRevision(),
    } satisfies Copy);
}

/** Drops the copy, on sign-out or when another account signs in. */
export function forgetCollectionCopy(userId?: string) {
  const copy = readJson<Copy>(COPY_KEY);
  if (copy && (!userId || copy.userId !== userId)) writeJson(COPY_KEY, null);
}

/** One request for both lists; an older server without it answers 404, so ask for each. */
export async function loadOwnCollection(signal?: AbortSignal): Promise<Collection> {
  try {
    const both = await apiGet<ProfileCollection>('/api/profile/collection', signal);
    return { frames: both.borders, medals: both.badges };
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) throw error;
  }
  const [frames, medals] = await Promise.all([
    apiGet<ProfileBorders>('/api/profile/borders', signal),
    apiGet<ProfileBadges>('/api/profile/badges', signal),
  ]);
  return { frames, medals };
}

/**
 * The account's own collection. It starts from this phone's copy (as old as when it was saved,
 * so it is read again behind the scenes), and every answer replaces the copy. A failed refresh
 * leaves the copy showing.
 */
export function ownCollectionQuery(userId: string) {
  return queryOptions({
    // Typed loosely, as the Collection sheet reads a friend's under another key.
    queryKey: collectionKeys.mine(userId) as readonly unknown[],
    queryFn: async ({ signal }) => {
      const collection = await loadOwnCollection(signal);
      writeCollectionCopy(userId, collection);
      return collection;
    },
    initialData: () => readCollectionCopy(userId)?.collection,
    initialDataUpdatedAt: () => readCollectionCopy(userId)?.savedAt,
  });
}

/** Changes the cached collection after a wear, pin or challenge answer, and this phone's copy. */
export function updateOwnCollection(
  client: QueryClient,
  userId: string,
  patch: Partial<Collection>,
) {
  const next = client.setQueryData<Collection>(collectionKeys.mine(userId), (old) =>
    old ? { ...old, ...patch } : old,
  );
  if (next) writeCollectionCopy(userId, next);
}

/** Loads the collection in the background, unless the phone is offline or the app is away. */
export function prefetchOwnCollection(client: QueryClient, userId: string) {
  if (!onlineManager.isOnline() || AppState.currentState === 'background') return;
  const copy = readCollectionCopy(userId);
  const revision = latestServerRevision();
  if (copy && revision && copy.revision === revision && Date.now() - copy.savedAt < COPY_CURRENT_MS)
    return;
  void client.prefetchQuery(ownCollectionQuery(userId)).catch(() => undefined);
}

/**
 * Mounted once for the app: a short while after an account is signed in, loads its collection
 * in the background. Signing out (or another account signing in) drops this phone's copy.
 */
export function CollectionPrefetch() {
  const client = useQueryClient();
  const status = useOptionalSession()?.status;
  const userId = status?.kind === 'signed-in' ? status.user.id : null;
  const signedOut = status?.kind === 'signed-out';
  useEffect(() => {
    if (signedOut) forgetCollectionCopy();
  }, [signedOut]);
  useEffect(() => {
    if (!userId) return;
    forgetCollectionCopy(userId);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancel = whenOpeningSettled(() => {
      timer = setTimeout(() => prefetchOwnCollection(client, userId), COLLECTION_SETTLE_MS);
    });
    return () => {
      cancel();
      clearTimeout(timer);
    };
  }, [client, userId]);
  return null;
}
