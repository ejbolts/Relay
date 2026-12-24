// Telling an accidental second tap on a set's tick from an intended one. Plain functions with no
// React or browser APIs, so the native app (mobile/) can use them too.

/** How long after a tick another tap on it is taken for the same tap bouncing. */
export const SECOND_TAP_MS = 500;

/** The last tap that left a set logged and folded, timed by its own event. */
export interface SetTickTap {
  setKey: string;
  at: number;
}

/**
 * Whether a tap that would untick a logged set is the second half of the tap that ticked it. Both
 * times come from the taps themselves, so a phone that is slow to answer never stretches the wait.
 */
export function isAccidentalUntick(last: SetTickTap | null, setKey: string, at: number): boolean {
  return last !== null && last.setKey === setKey && at - last.at < SECOND_TAP_MS;
}
