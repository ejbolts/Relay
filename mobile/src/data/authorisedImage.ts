import { Image, type ImageSource } from 'expo-image';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { sessionEpoch } from '../session/sessionEpoch';
import { apiOrigin, clientVersionHeaders } from './api';
import { sessionToken } from './session';
import {
  type SharedImageResult,
  clearSharedImages,
  confirmedSharedImage,
  freshSharedImage,
  isSharedImage,
  revalidateSharedImage,
} from './sharedImages';

// Images the API serves only to signed-in members (profile, workout and machine photos). expo-image
// loads the account's own photos natively with the session's bearer header and keeps them in
// memory and on disk, so a photo seen once shows at once on the next visit and after a restart,
// without asking the server again. Each upload gets a new URL (profile photos carry a version,
// other photos a new id), so a cached copy never goes stale. Friends' shared photos are asked
// about again every time they show (see data/sharedImages), so they disappear as soon as their
// owner stops sharing them. The cache key is the URL alone, never the token, and everything is
// cleared when the account signs out or another signs in, so photos never cross accounts.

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
  clearSharedImages();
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
 * The expo-image source for a signed-in image, or null until it can be drawn. `unavailable` when
 * it can't load: no server is set, nobody is signed in, or a friend's photo is no longer shared or
 * couldn't be confirmed with the server. The cache key is the image's address, so it is shared
 * across screens and starts. `shared` marks a friend's photo, drawn from its confirmed file.
 */
export function useAuthorisedImageSource(url: string | null | undefined): {
  source: ImageSource | null;
  unavailable: boolean;
  shared: boolean;
} {
  const { epoch, headers, missing } = useSyncExternalStore(subscribe, currentState, currentState);
  const preview = url ? currentPreviews().get(url) : undefined;
  const uri = url ? authorisedImageUri(url) : null;
  const shared = !!uri && !preview && isSharedImage(uri);
  const [answer, setAnswer] = useState<{ uri: string; result: SharedImageResult } | null>(null);
  useEffect(() => {
    if (uri && !preview && !headers && !missing) void authorisedImageHeaders();
  }, [uri, preview, headers, missing, epoch]);
  useEffect(() => {
    if (!shared || !uri || !headers) return;
    let live = true;
    void revalidateSharedImage(uri, headers).then((result) => {
      if (live) setAnswer({ uri, result });
    });
    return () => {
      live = false;
    };
  }, [shared, uri, headers]);
  const answered = shared && answer?.uri === uri;
  // Confirmed on another screen since the app came to the foreground: drawn from the first frame.
  const fresh = shared && uri && !answered ? freshSharedImage(uri) : null;
  const confirmed = fresh ?? (answered && answer.result !== 'gone' ? answer.result : null);
  const source = useMemo(() => {
    if (preview) return { uri: preview };
    if (!uri || !headers) return null;
    if (shared) return confirmed && { uri: confirmed.uri, cacheKey: confirmed.cacheKey };
    return { uri, headers, cacheKey: uri };
  }, [uri, preview, headers, shared, confirmed]);
  const refused = answered && !confirmed;
  return { source, unavailable: !!url && !source && (!uri || !!missing || refused), shared };
}

/**
 * A source for a placeholder: a copy already on screen elsewhere. A friend's photo is drawn only
 * when it was confirmed with the server this session, and never asked about again for this.
 */
export function useAuthorisedImage(url: string | null | undefined): ImageSource | null {
  const uri = url ? authorisedImageUri(url) : null;
  const shared = !!uri && isSharedImage(uri) && !(url && currentPreviews().has(url));
  const { source } = useAuthorisedImageSource(shared ? null : url);
  if (!shared || !uri) return source;
  const kept = confirmedSharedImage(uri);
  return kept && { uri: kept.uri, cacheKey: kept.cacheKey };
}
