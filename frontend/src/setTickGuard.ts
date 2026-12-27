// Telling an accidental second tap on a set's tick from an intended one. Plain functions with no
// React or browser APIs, so the native app (mobile/) can use them too.

/** How long after a tick another tap in the same place is taken for the same tap bouncing. */
export const SECOND_TAP_MS = 500;
/** How far apart two taps of one bouncing thumb land; the next set's tick is 92 px away. */
export const SAME_PLACE_PX = 24;

/** A tap, timed by its own event, in screen coordinates. */
export interface Tap {
  at: number;
  x: number;
  y: number;
}

/**
 * Whether a tap is the second half of the tap that ticked a set. It goes by place, not by control:
 * after a tick, a superset scrolls its partner under the same thumb.
 */
export function isSecondHalf(lastTick: Tap | null, tap: Tap, within = SECOND_TAP_MS): boolean {
  return (
    lastTick !== null &&
    tap.at - lastTick.at < within &&
    Math.abs(tap.x - lastTick.x) < SAME_PLACE_PX &&
    Math.abs(tap.y - lastTick.y) < SAME_PLACE_PX
  );
}
