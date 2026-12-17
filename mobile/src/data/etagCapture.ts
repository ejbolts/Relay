// The ETags of GET answers that a conditional read is waiting for (src/data/conditionalReads.ts),
// by path. Separate from api.ts (like requestOutcome.ts), so screen tests that replace the API
// module keep the real bookkeeping and simply never hear an ETag.

const waiting = new Map<string, { readers: number; etag: string | null }>();

/** Starts listening for the ETag of the next answer to a GET of `path`. */
export function listenForEtag(path: string) {
  const entry = waiting.get(path);
  if (entry) entry.readers += 1;
  else waiting.set(path, { readers: 1, etag: null });
}

/** Records the ETag an answer to a GET of `path` came with, if a read is listening for it. */
export function heardEtag(path: string, etag: string | null | undefined) {
  const entry = waiting.get(path);
  if (entry) entry.etag = etag || null;
}

/** Stops listening, and returns the ETag heard since `listenForEtag`, or null. */
export function takeEtag(path: string): string | null {
  const entry = waiting.get(path);
  if (!entry) return null;
  entry.readers -= 1;
  if (entry.readers <= 0) waiting.delete(path);
  return entry.etag;
}
