import { Image, type ImageSource } from 'expo-image';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { sessionEpoch } from '../session/sessionEpoch';
import { apiOrigin, clientVersionHeaders } from './api';
import { sessionToken } from './session';

// Images the API serves only to signed-in members (profile, workout and machine photos). expo-image
// loads them natively with the session's bearer header and keeps them in memory and on disk, so a
// photo seen once shows at once on the next visit and after a restart, without asking the server
// again. Each upload gets a new URL (profile photos carry a version, other photos a new id), so a
// cached copy never goes stale. The cache key is the URL alone, never the token, and the whole
// cache is cleared when the account signs out or another signs in, so photos never cross accounts.

type Headers = Record<string, string>;
/** `missing` once the session turned out to have no token: nothing can load until the next. */
type HeaderState = { epoch: number; headers: Headers | null; missing?: boolean };

let state: HeaderState = { epoch: sessionEpoch(), headers: null };
let request: { epoch: number; promise: Promise<Headers | null> } | null = null;
const listeners = new Set<() => void>();

const MAX_PREVIEWS = 12;
let previewEpoch = sessionEpoch();
/** Photos picked on this phone and just uploaded, shown from the file until the next start. */
const previews = new Map<string, string>();

function setState(next: HeaderState) {
  state = next;
  for (const listener of listeners) listener();
}

function currentState(): HeaderState {
  const epoch = sessionEpoch();
  // Another session began since the headers were read: they belong to the previous one.
  if (state.epoch !== epoch) state = { epoch, headers: null };
  return state;
}

function currentPreviews() {
  const epoch = sessionEpoch();
  if (previewEpoch !== epoch) {
    previews.clear();
    previewEpoch = epoch;
  }
  return previews;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * The address an image is fetched from, and its cache key: the API origin plus its path. An
 * address on another server gets none, so the session token is never sent anywhere else.
 */
export function authorisedImageUri(url: string): string | null {
  if (!apiOrigin) return null;
  const origin = new URL(apiOrigin).origin;
  if (!/^https?:/.test(url)) return origin + url;
  return new URL(url).origin === origin ? url : null;
}

/**
 * The headers that authorise an image request for the current session, read once per session.
 * Resolves null when nobody is signed in, or the session changes before the token is read.
 */
export function authorisedImageHeaders(): Promise<Headers | null> {
  const { epoch, headers } = currentState();
  if (headers) return Promise.resolve(headers);
  if (request?.epoch === epoch) return request.promise;
  const promise = (async () => {
    if (!apiOrigin) return null;
    const token = await sessionToken(new URL(apiOrigin).origin).catch(() => null);
    if (!token || sessionEpoch() !== epoch) return null;
    const read = { Authorization: `Bearer ${token}`, ...clientVersionHeaders() };
    setState({ epoch, headers: read });
    return read;
  })();
  request = { epoch, promise };
  void promise.then((headers) => {
    if (headers || request?.promise !== promise) return;
    // Nothing to send (signed out, or mid-change). A sign-in starts a new session, which asks again.
    request = null;
    if (sessionEpoch() === epoch) setState({ epoch, headers: null, missing: true });
  });
  return promise;
}

/** Drops every cached image and the session's headers, as when the account signs out or switches. */
export function clearAuthorisedImageCache() {
  request = null;
  previews.clear();
  previewEpoch = sessionEpoch();
  setState({ epoch: sessionEpoch(), headers: null });
  // Best effort: a cache that can't be cleared now is cleared at the next sign-out.
  void Image.clearMemoryCache().catch(() => false);
  void Image.clearDiskCache().catch(() => false);
}

/** Shows a just-uploaded photo from the file it was picked from, without downloading it again. */
export function rememberAuthorisedImage(url: string, uri: string) {
  const shown = currentPreviews();
  shown.delete(url);
  shown.set(url, uri);
  while (shown.size > MAX_PREVIEWS) {
    const oldest = shown.keys().next().value;
    if (oldest === undefined) break;
    shown.delete(oldest);
  }
  setState({ ...currentState() });
}

/**
 * Loads images into the disk cache ahead of being shown, such as a friend's profile photo while
 * the feed is open. Resolves false when nobody is signed in or a download fails.
 */
export async function prefetchAuthorisedImages(urls: (string | null | undefined)[]) {
  const addresses = urls.flatMap((url) => {
    const uri = url && !currentPreviews().has(url) ? authorisedImageUri(url) : null;
    return uri ? [uri] : [];
  });
  if (!addresses.length) return true;
  const headers = await authorisedImageHeaders();
  if (!headers) return false;
  return Image.prefetch(addresses, { headers, cachePolicy: 'disk' }).catch(() => false);
}

/**
 * The expo-image source for a signed-in image, or null until the session's headers are read.
 * `unavailable` when it can't load at all: no server is set, or nobody is signed in. The cache
 * key is the image's address, so it is shared across screens and starts.
 */
export function useAuthorisedImageSource(url: string | null | undefined): {
  source: ImageSource | null;
  unavailable: boolean;
} {
  const { epoch, headers, missing } = useSyncExternalStore(subscribe, currentState, currentState);
  const preview = url ? currentPreviews().get(url) : undefined;
  const uri = url ? authorisedImageUri(url) : null;
  useEffect(() => {
    if (uri && !preview && !headers && !missing) void authorisedImageHeaders();
  }, [uri, preview, headers, missing, epoch]);
  const source = useMemo(() => {
    if (preview) return { uri: preview };
    if (!uri || !headers) return null;
    return { uri, headers, cacheKey: uri };
  }, [uri, preview, headers]);
  return { source, unavailable: !!url && !source && (!uri || !!missing) };
}

/** The source alone: see useAuthorisedImageSource. */
export const useAuthorisedImage = (url: string | null | undefined) =>
  useAuthorisedImageSource(url).source;
