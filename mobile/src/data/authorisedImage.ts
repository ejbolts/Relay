import { useEffect, useState } from 'react';
import { sessionEpoch } from '../session/sessionEpoch';
import { apiOrigin, clientVersionHeaders } from './api';
import { sessionToken } from './session';

// Images the API serves only to signed-in members (profile and workout photos), as data URIs.
// Android's <Image> drops the bearer header of an image request, so the server answers 401;
// React Native's XMLHttpRequest sends it. Each upload gets a new URL, so a cached image never
// goes stale. The cache is bound to the active session epoch and bounded by entry count and
// total size so photos never cross accounts or bloat memory.
const MAX_CACHED = 60;
const MAX_TOTAL_CHARS = 12 * 1024 * 1024;
let cacheEpoch = sessionEpoch();
let totalChars = 0;
const loaded = new Map<string, Promise<string | null>>();
/** Synchronous mirror of resolved images so remounting an Avatar never flashes initials. */
const resolved = new Map<string, string>();

function ensureSessionCache() {
  const current = sessionEpoch();
  if (cacheEpoch === current) return;
  loaded.clear();
  resolved.clear();
  totalChars = 0;
  cacheEpoch = current;
}

/** Drops every cached image, as when the account signs out or switches. */
export function clearAuthorisedImageCache() {
  loaded.clear();
  resolved.clear();
  totalChars = 0;
  cacheEpoch = sessionEpoch();
}

function evictOne(url: string) {
  loaded.delete(url);
  const existing = resolved.get(url);
  if (existing !== undefined) {
    totalChars = Math.max(0, totalChars - existing.length);
    resolved.delete(url);
  }
}

function trimCache(keepUrl?: string) {
  while (loaded.size > MAX_CACHED || totalChars > MAX_TOTAL_CHARS) {
    const oldest = loaded.keys().next().value;
    if (!oldest || (oldest === keepUrl && loaded.size === 1)) break;
    evictOne(oldest);
  }
}

function remember(url: string, promise: Promise<string | null>) {
  loaded.delete(url);
  loaded.set(url, promise);
  trimCache(url);
}

function storeResolved(url: string, uri: string) {
  const previous = resolved.get(url);
  if (previous !== undefined) totalChars = Math.max(0, totalChars - previous.length);
  resolved.set(url, uri);
  totalChars += uri.length;
  trimCache(url);
}

/** Seeds a freshly uploaded image URL with its local preview URI so views show it at once. */
export function rememberAuthorisedImage(url: string, uri: string) {
  ensureSessionCache();
  remember(url, Promise.resolve(uri));
  storeResolved(url, uri);
}

/** Reads a signed-in image as a data URI, or null when it can't be read. */
export function loadAuthorisedImage(url: string): Promise<string | null> {
  ensureSessionCache();
  const cached = loaded.get(url);
  if (cached) {
    remember(url, cached);
    return cached;
  }
  const requestEpoch = cacheEpoch;
  const promise = (async () => {
    if (!apiOrigin) return null;
    const origin = new URL(apiOrigin).origin;
    // Bound to the session when asked for: none, or a change before it was read, loads nothing.
    const token = await sessionToken(origin).catch(() => null);
    if (!token || sessionEpoch() !== requestEpoch) return null;
    return new Promise<string | null>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', /^https?:/.test(url) ? url : origin + url);
      xhr.responseType = 'blob';
      xhr.timeout = 15_000;
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      for (const [name, value] of Object.entries(clientVersionHeaders()))
        xhr.setRequestHeader(name, value);
      xhr.onerror = xhr.ontimeout = () => resolve(null);
      xhr.onload = () => {
        if (sessionEpoch() !== requestEpoch || xhr.status !== 200) {
          resolve(null);
          return;
        }
        const reader = new FileReader();
        reader.onload = () =>
          resolve(
            sessionEpoch() === requestEpoch && typeof reader.result === 'string'
              ? reader.result
              : null,
          );
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(xhr.response);
      };
      xhr.send();
    });
  })();
  remember(url, promise);
  // A failure or late answer from a previous session is discarded rather than remembered.
  void promise.then((result) => {
    if (sessionEpoch() !== requestEpoch || cacheEpoch !== requestEpoch) return;
    if (loaded.get(url) !== promise) return;
    if (result) storeResolved(url, result);
    else evictOne(url);
  });
  return promise;
}

/** The image at `url` as a data URI once it has loaded, else null. */
export function useAuthorisedImage(url: string | null | undefined): string | null {
  ensureSessionCache();
  const epoch = cacheEpoch;
  const cached = url ? (resolved.get(url) ?? null) : null;
  const [image, setImage] = useState<{ epoch: number; url: string; uri: string | null } | null>(
    () => (url && cached ? { epoch, url, uri: cached } : null),
  );
  useEffect(() => {
    ensureSessionCache();
    if (!url) return;
    const currentEpoch = cacheEpoch;
    let cancelled = false;
    // Always resolve through loadAuthorisedImage (which returns a resolved promise immediately on
    // a cache hit) so mounted views retain their URI in epoch-bound state even after LRU eviction.
    void loadAuthorisedImage(url).then((uri) => {
      if (!cancelled && sessionEpoch() === currentEpoch) {
        setImage((prev) =>
          prev?.epoch === currentEpoch && prev.url === url && prev.uri === uri
            ? prev
            : { epoch: currentEpoch, url, uri },
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [url, epoch]);
  if (!url) return null;
  if (cached) return cached;
  return image?.epoch === epoch && image.url === url ? image.uri : null;
}
