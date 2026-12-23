import { onlineManager, useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import {
  addPendingComment,
  readPendingComments,
  sendPendingComments,
  type PendingComment,
  type SendPendingResult,
} from '../../../../frontend/src/pendingCommentQueue';
import type { WorkoutComment } from '../../../../frontend/src/types';
import { ApiError } from '../../data/api';
import { deviceStorage } from '../../data/deviceStorage';
import { socialApi } from './socialApi';
import { socialKeys } from './socialQueries';

// The app's side of the shared comment queue (frontend/src/pendingCommentQueue.ts), as the web's
// pendingComments.ts: this phone's storage, the API, and when to send.

/** How long to wait before trying again while the phone is online but Relay doesn't answer. */
const RETRY_MS = 30_000;
/** A thread this long is not read in full just to check for a comment whose answer was lost. */
const MAX_CHECKED = 500;

/** No answer from Relay itself: offline, timed out, or a proxy's 502–504. */
export function commentUnreachable(reason: unknown): boolean {
  return !(reason instanceof ApiError) || [502, 503, 504].includes(reason.status);
}

let version = 0;
const listeners = new Set<(result: SendPendingResult | null) => void>();

function subscribe(listener: () => void) {
  const wrapped = () => listener();
  listeners.add(wrapped);
  return () => void listeners.delete(wrapped);
}

/** Hears when waiting comments were added, sent or refused. Returns the unsubscribe. */
export function onPendingComments(listener: (result: SendPendingResult | null) => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function announce(result: SendPendingResult | null) {
  version += 1;
  for (const listener of listeners) listener(result);
}

/** Keeps a comment to send once Relay answers; false if the phone couldn't store it. */
export function keepComment(comment: PendingComment): boolean {
  if (!addPendingComment(deviceStorage, comment)) return false;
  announce(null);
  return true;
}

// Read from storage once per change, so the same list comes back until something changes.
const snapshots = new Map<string, { version: number; items: PendingComment[] }>();
function pendingSnapshot(userId: string, workoutId: string): PendingComment[] {
  const id = `${userId}:${workoutId}`;
  const cached = snapshots.get(id);
  if (cached?.version === version) return cached.items;
  const items = readPendingComments(deviceStorage, userId, workoutId);
  snapshots.set(id, { version, items });
  return items;
}

/** The account's waiting comments on one workout, read again whenever they change. */
export function usePendingComments(userId: string, workoutId: string): PendingComment[] {
  return useSyncExternalStore(subscribe, () => pendingSnapshot(userId, workoutId));
}

async function threadComments(workoutId: string): Promise<WorkoutComment[]> {
  const rows: WorkoutComment[] = [];
  let offset: number | null = 0;
  do {
    const page = await socialApi.comments(workoutId, offset);
    rows.push(...page.items);
    offset = page.next_offset;
  } while (offset !== null && rows.length < MAX_CHECKED);
  return rows;
}

/**
 * Sends the account's waiting comments, if any. Null when there were none. `reread` reads the
 * threads that got one again before the waiting copies go, so a sent comment swaps for the
 * thread's own copy without disappearing in between.
 */
export async function sendWaitingComments(
  userId: string,
  reread?: (workoutIds: string[]) => Promise<unknown>,
): Promise<SendPendingResult | null> {
  if (!readPendingComments(deviceStorage, userId).length) return null;
  const result = await sendPendingComments({
    storage: deviceStorage,
    userId,
    send: (comment) => socialApi.addComment(comment.workoutId, comment.body, comment.replyToId),
    read: threadComments,
    connectionFailure: commentUnreachable,
  });
  const sentTo = [...new Set(result.sent.map((comment) => comment.workoutId))];
  if (sentTo.length) await reread?.(sentTo).catch(() => undefined);
  announce(result);
  return result;
}

/**
 * Sends the account's waiting comments now, when the phone comes back online or the app comes
 * back to the foreground, and every 30 s while Relay doesn't answer although the phone is online.
 */
export function PendingCommentSender({ userId }: { userId: string }) {
  const client = useQueryClient();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const send = () => {
      clearTimeout(timer);
      if (!onlineManager.isOnline()) return;
      void sendWaitingComments(userId, (workoutIds) =>
        Promise.all(
          workoutIds.map((workoutId) =>
            client.invalidateQueries({ queryKey: socialKeys.comments(workoutId) }),
          ),
        ),
      )
        .then((result) => {
          if (!stopped && result?.waiting) timer = setTimeout(send, RETRY_MS);
        })
        .catch(() => undefined);
    };
    // A comment just kept got no answer, or was written offline: try at the usual wait.
    const stopKept = onPendingComments((result) => {
      if (result) return;
      clearTimeout(timer);
      timer = setTimeout(send, RETRY_MS);
    });
    const stopOnline = onlineManager.subscribe((online) => {
      if (online) send();
    });
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') send();
    });
    send();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stopKept();
      stopOnline();
      app.remove();
    };
  }, [client, userId]);
  return null;
}
