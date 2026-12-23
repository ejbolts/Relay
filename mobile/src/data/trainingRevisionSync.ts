import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { pollIntervalMs, shouldRunResumedCheck } from '../../../frontend/src/pollCadence';
import { needsTrainingRefresh, revisionChanged } from '../../../frontend/src/trainingRevision';
import { localDate } from '../../../frontend/src/utils';
import { sessionEpoch } from '../session/sessionEpoch';
import { apiGet } from './api';
import { onSocketResume, presenceEngineRunning } from './livePresence';
import { isPresenceSocketOpen, onPresenceSocketState } from './presenceSocketState';
import { refreshTrainingRevision } from './queries';
import {
  latestServerRevision,
  onServerRevision,
  reportServerRevision,
  revisionHeardAt,
} from './serverRevision';

/**
 * How long a resume or reconnect waits before asking for the revision: the session check that
 * runs then reports it with its answer, and makes asking unnecessary.
 */
export const RESUMED_CHECK_DELAY_MS = 2500;

export interface TrainingRevisionSync {
  /** Records a revision received over WebSocket or another push source, refreshing if it moved. */
  noteRevision: (revision: string) => void;
  /** Checks `GET /api/workouts/revision` and date rollover (coalesced unless `force` is set). */
  checkNow: (options?: { force?: boolean }) => Promise<void>;
  /**
   * Checks the date now, and the revision shortly unless the server reports it meanwhile (as the
   * session check on resume and reconnect does).
   */
  checkSoon: () => void;
  stop: () => void;
}

/**
 * Keeps mobile's revision-governed training queries in sync with the server without refetching
 * unchanged data on every tab switch or foreground resume:
 * - Reacts instantaneously to WebSocket `training_revision` events and `X-Workout-Revision`
 *   response headers.
 * - Checks `GET /api/workouts/revision` on foreground return, reconnect and a socket-aware
 *   fallback cadence (5 min while the presence socket is open, 20 s while disconnected).
 * - Invalidates cached queries only when the revision actually changes or the calendar date rolls.
 */
export function createTrainingRevisionSync(client: QueryClient): TrainingRevisionSync {
  const epoch = sessionEpoch();
  let knownRevision: string | null = latestServerRevision();
  let lastDate = localDate();
  let lastCheckedAt = 0;
  let inFlight = false;
  let stopped = false;
  let wasActive = AppState.currentState == null || AppState.currentState === 'active';
  let timer: ReturnType<typeof setInterval> | undefined;
  let soon: ReturnType<typeof setTimeout> | undefined;

  const isCurrent = () => !stopped && sessionEpoch() === epoch;

  function checkDateRollover(): boolean {
    const today = localDate();
    if (today === lastDate) return false;
    lastDate = today;
    void client.invalidateQueries({ queryKey: ['dashboard'] });
    void client.invalidateQueries({ queryKey: ['workouts'] });
    return true;
  }

  function noteRevision(revision: string, fromLocalWrite = false) {
    const cleaned = revision.trim();
    if (!cleaned || !isCurrent()) return;
    if (knownRevision === null) {
      knownRevision = cleaned;
      reportServerRevision(cleaned, epoch);
      return;
    }
    if (!revisionChanged(knownRevision, cleaned)) return;
    knownRevision = cleaned;
    reportServerRevision(cleaned, epoch, fromLocalWrite ? { fromLocalWrite: true } : undefined);
    // A local write already runs its own targeted invalidation; advancing `knownRevision`
    // suppresses both a redundant full refresh now and the WebSocket echo that follows.
    if (!fromLocalWrite) void refreshTrainingRevision(client);
  }

  async function checkNow(options?: { force?: boolean }) {
    if (!isCurrent()) return;
    checkDateRollover();
    if (!onlineManager.isOnline() || inFlight) return;
    const now = Date.now();
    if (!options?.force && !shouldRunResumedCheck(lastCheckedAt, now)) return;
    lastCheckedAt = now;
    inFlight = true;
    try {
      const result = await apiGet<{ revision?: unknown }>('/api/workouts/revision');
      if (!isCurrent()) return;
      const serverRevision =
        typeof result?.revision === 'string' && result.revision.trim()
          ? result.revision.trim()
          : null;
      if (!serverRevision) return;
      const today = localDate();
      if (knownRevision === null) {
        knownRevision = serverRevision;
        reportServerRevision(serverRevision, epoch);
        return;
      }
      if (
        needsTrainingRefresh({
          knownRevision,
          serverRevision,
          cachedDate: lastDate,
          today,
        })
      ) {
        const revMoved = revisionChanged(knownRevision, serverRevision);
        knownRevision = serverRevision;
        lastDate = today;
        reportServerRevision(serverRevision, epoch);
        if (revMoved) void refreshTrainingRevision(client);
        else {
          void client.invalidateQueries({ queryKey: ['dashboard'] });
          void client.invalidateQueries({ queryKey: ['workouts'] });
        }
      }
    } catch {
      // Older servers or transient network failures retry on the next check.
    } finally {
      inFlight = false;
    }
  }

  function checkSoon() {
    if (!isCurrent()) return;
    checkDateRollover();
    if (soon !== undefined) return;
    const since = Date.now();
    soon = setTimeout(() => {
      soon = undefined;
      if (revisionHeardAt() >= since || lastCheckedAt >= since) return;
      void checkNow();
    }, RESUMED_CHECK_DELAY_MS);
  }

  function rescheduleTimer() {
    if (timer !== undefined) clearInterval(timer);
    if (!isCurrent()) return;
    const cadence = pollIntervalMs('training_revision_mobile', isPresenceSocketOpen());
    timer = setInterval(() => {
      if (AppState.currentState === 'active' && onlineManager.isOnline()) {
        void checkNow();
      }
    }, cadence);
  }

  const unsubRevision = onServerRevision((revision, meta) =>
    noteRevision(revision, meta?.fromLocalWrite === true),
  );
  const unsubSocket = onPresenceSocketState(rescheduleTimer);
  const app = AppState.addEventListener('change', (state) => {
    const active = state === 'active';
    // While signed in, the presence socket says whether it pushed every revision meanwhile.
    const resumed = active && !wasActive && !presenceEngineRunning();
    wasActive = active;
    if (resumed) checkSoon();
  });
  const resume = onSocketResume((verdict) => {
    if (verdict === 'lost') void checkNow();
  });
  const net = onlineManager.subscribe((online) => {
    if (online) checkSoon();
  });

  rescheduleTimer();

  return {
    noteRevision,
    checkNow,
    checkSoon,
    stop() {
      stopped = true;
      if (timer !== undefined) clearInterval(timer);
      clearTimeout(soon);
      unsubRevision();
      unsubSocket();
      app?.remove();
      resume();
      net();
    },
  };
}
