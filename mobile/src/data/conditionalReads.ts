import type { QueryClient, QueryFunctionContext, QueryKey } from '@tanstack/react-query';
import { apiGet, apiGetConditional } from './api';
import { listenForEtag, takeEtag } from './etagCapture';

// Reads the server answers with an ETag are asked for again with `If-None-Match`, so an unchanged
// answer costs a `304 Not Modified` with no body, and the app keeps the data it already has. A
// server without ETags answers in full every time, exactly as before.

/** The ETag each cached answer came with, by the answer's identity (as the cache holds it). */
const etags = new WeakMap<object, string>();
/** The ETag of the latest answer to each query, until the cache has stored that answer. */
const answered = new Map<string, string | null>();

/** Remembers the ETag a cached answer came with (or a saved copy of it was kept with). */
export function rememberEtag(data: unknown, etag: string | null | undefined) {
  if (data === null || typeof data !== 'object') return;
  if (etag) etags.set(data, etag);
  else etags.delete(data);
}

/** The ETag the cached answer `data` came with, or null. */
export function etagOf(data: unknown): string | null {
  return data !== null && typeof data === 'object' ? (etags.get(data) ?? null) : null;
}

/**
 * Ties each answer's ETag to the data the cache keeps for it. The cache may keep the previous
 * object when an answer is equal to it, so the ETag is attached once the cache has stored it.
 * Changes made on the phone (`setQueryData`) carry no ETag, so the next read asks in full.
 */
export function trackEtags(client: QueryClient): () => void {
  return client.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success') return;
    const hash = event.query.queryHash;
    if (!answered.has(hash)) return;
    const etag = answered.get(hash);
    answered.delete(hash);
    if (!event.action.manual) rememberEtag(event.query.state.data, etag);
  });
}

/**
 * A query function for `path` that sends the ETag of the data the query already holds, and
 * keeps that data when the server says it hasn't changed.
 */
export async function conditionalGet<T>(
  {
    client,
    queryKey,
    signal,
  }: Pick<QueryFunctionContext<QueryKey>, 'client' | 'queryKey' | 'signal'>,
  path: string,
): Promise<T> {
  const current = client.getQueryData<T>(queryKey);
  const etag = current === undefined ? null : etagOf(current);
  const hash = client.getQueryCache().find({ queryKey, exact: true })?.queryHash;
  if (!etag) {
    // Nothing to compare with: a plain read, noting the ETag its answer comes with.
    listenForEtag(path);
    let data: T;
    try {
      data = await apiGet<T>(path, signal);
    } finally {
      const heard = takeEtag(path);
      if (hash) answered.set(hash, heard);
    }
    return data;
  }
  const answer = await apiGetConditional<T>(path, etag, signal);
  if (answer.notModified) {
    if (hash) answered.set(hash, etag);
    return current as T;
  }
  if (hash) answered.set(hash, answer.etag);
  return answer.data;
}
