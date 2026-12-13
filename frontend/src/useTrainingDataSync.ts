import { useEffect, useRef } from 'react';
import { pollIntervalMs } from './pollCadence';
import { isPresenceConnected, onPresenceConnectionChange } from './presence';
import { TRAINING_SYNC_INTERVAL_MS } from './trainingSync';

export { TRAINING_SYNC_INTERVAL_MS };

/**
 * Check quietly while visible, and immediately after returning or reconnecting. The check is
 * told which it is: `resumed` is true when the app came back to the foreground or online, and
 * false for the regular timed check, which is the one that may pause after unanswered attempts.
 *
 * While the live presence WebSocket is connected and pushing `training_revision` events, the
 * timed fallback relaxes from 5 s to 60 s via `pollCadence.ts`.
 */
export function useTrainingDataSync(check: (resumed: boolean) => Promise<void>, enabled: boolean) {
  const latestCheck = useRef(check);
  latestCheck.current = check;

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let checking = false;
    let interval: number | undefined;
    async function sync(resumed: boolean) {
      if (stopped || checking || document.visibilityState === 'hidden' || !navigator.onLine) return;
      checking = true;
      try {
        await latestCheck.current(resumed);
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
    schedule();
    const stopConnectionWatch = onPresenceConnectionChange(schedule);
    window.addEventListener('focus', resume);
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      stopped = true;
      if (interval !== undefined) window.clearInterval(interval);
      stopConnectionWatch();
      window.removeEventListener('focus', resume);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [enabled]);
}
