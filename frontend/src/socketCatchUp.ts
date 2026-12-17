/**
 * When a presence socket that just opened should make screens read their data again.
 *
 * Pushes sent while the socket was closed are lost, so an opening socket used to make every
 * screen read again. Right after the app starts, returns to the foreground or comes back online,
 * the screens are already reading (or have just read) the same data, so the socket's catch-up
 * only doubled those requests. Within this grace the catch-up is skipped; a socket that opens
 * later, after a dropped connection, still catches up.
 *
 * Pure module (no packages, no browser or native APIs) shared by web and mobile.
 */
export const SOCKET_CATCH_UP_GRACE_MS = 5_000;

/** True when a socket opening at `now` should catch up on data last read at `lastReadAt`. */
export function shouldCatchUpOnOpen(
  lastReadAt: number,
  now: number,
  graceMs = SOCKET_CATCH_UP_GRACE_MS,
): boolean {
  if (lastReadAt <= 0) return true;
  return now - lastReadAt > graceMs;
}
