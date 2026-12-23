import { useEffect, useRef } from 'react';
import { pollIntervalMs } from './pollCadence';
import { isPresenceConnected, onPresenceConnectionChange } from './presence';
import { shouldCatchUpOnOpen } from './socketCatchUp';
import { TRAINING_SYNC_INTERVAL_MS } from './trainingSync';

export { TRAINING_SYNC_INTERVAL_MS };

/**
 * Check quietly while visible, and immediately after returning or reconnecting. The check is
 * told which it is: `resumed` is true when the app came back to the foreground or online, and
 * false for the regular timed check, which is the one that may pause after unanswered attempts.
 *
 * While the live presence WebSocket is connected and pushing `training_revision` events, the
 * timed fallback relaxes from 5 s to ten minutes via `pollCadence.ts`. A socket that opens again
 * checks at once, since revisions pushed while it was closed are lost.
 *
 * `outstanding` says that this device already knows it is behind: a refresh the server did not
 * fully answer, or a pushed revision that arrived while the app was busy. Nothing will push that
 * again, so the timed check keeps to 5 s until it is settled, socket or not.
 */
export function useTrainingDataSync(
  check: (resumed: boolean) => Promise<void>,
  enabled: boolean,
  outstanding: () => boolean = () => false,
) {
  const latestCheck = useRef(check);
  latestCheck.current = check;
  const latestOutstanding = useRef(outstanding);
  latestOutstanding.current = outstanding;

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let checking = false;
    let interval: number | undefined;
    // When a check last succeeded. The app reads its training data as it opens, so a socket
    // opening then, or just after a check, needs no check of its own.
    let checkedAt = Date.now();
    async function sync(resumed: boolean) {
      if (stopped || checking || document.visibilityState === 'hidden' || !navigator.onLine) return;
      checking = true;
      try {
        await latestCheck.current(resumed);
        checkedAt = Date.now();
      } catch {
        // Keep the current screen and retry on the next tick or reconnect.
      } finally {
        checking = false;
      }
    }
    const schedule = () => {
      if (interval !== undefined) window.clearInterval(interval);
      if (stopped) return;
      const cadence = pollIntervalMs('training_revision', isPresenceConnected());
      interval = window.setInterval(() => void sync(false), cadence);
    };
    const resume = () => void sync(true);
    const connectionChanged = () => {
      schedule();
      if (isPresenceConnected() && shouldCatchUpOnOpen(checkedAt, Date.now())) resume();
    };
    schedule();
    const catchUp = window.setInterval(() => {
      if (isPresenceConnected() && latestOutstanding.current()) void sync(false);
    }, TRAINING_SYNC_INTERVAL_MS);
    const stopConnectionWatch = onPresenceConnectionChange(connectionChanged);
    window.addEventListener('focus', resume);
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      stopped = true;
      if (interval !== undefined) window.clearInterval(interval);
      window.clearInterval(catchUp);
      stopConnectionWatch();
      window.removeEventListener('focus', resume);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [enabled]);
}
