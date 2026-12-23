/**
 * Reads started before the screen that shows them has downloaded its file, so they need not wait
 * for it. The screen's first read takes the result, once. A read started more than a minute ago is
 * dropped and the screen reads again. Held in memory while the signed-in app is open; it clears
 * them when it closes (`clearReadAheads`).
 */
const MAX_AGE_MS = 60_000;

const reads = new Map<string, { startedAt: number; result: Promise<unknown> }>();

/** Starts `read` now under `key`, unless a read under that key is already waiting. */
export function readAhead(key: string, read: () => Promise<unknown>): void {
  if (reads.has(key)) return;
  const result = read();
  // The screen's own read reports a failure when it takes the result.
  result.catch(() => {});
  reads.set(key, { startedAt: Date.now(), result });
}

/** The waiting read under `key`, once, if it started within the last minute. */
export function takeReadAhead<T>(key: string): Promise<T> | undefined {
  const entry = reads.get(key);
  reads.delete(key);
  if (!entry || Date.now() - entry.startedAt > MAX_AGE_MS) return undefined;
  return entry.result as Promise<T>;
}

/** Drops every waiting read, so none reaches another account. */
export function clearReadAheads(): void {
  reads.clear();
}
