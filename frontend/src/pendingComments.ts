import { useEffect } from 'react';
import { api, isConnectionFailure } from './api';
import {
  readPendingComments,
  sendPendingComments,
  type SendPendingResult,
} from './pendingCommentQueue';
import type { WorkoutComment } from './types';
import type { DraftStorage } from './workoutDraft';

// The web's side of the shared comment queue (pendingCommentQueue.ts): this browser's storage,
// the API, and when to send.

/** How long to wait before trying again while the browser says it is online but Relay is not. */
const RETRY_MS = 30_000;
/** A thread this long is not read in full just to check for a comment whose answer was lost. */
const MAX_CHECKED = 500;

export function commentStorage(): DraftStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const listeners = new Set<(result: SendPendingResult | null) => void>();

/** Hears when waiting comments were added, sent or refused. Returns the unsubscribe. */
export function onPendingComments(listener: (result: SendPendingResult | null) => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Tells open threads that waiting comments changed, with what a send did. */
export function announcePendingComments(result: SendPendingResult | null = null) {
  for (const listener of listeners) listener(result);
}

async function threadComments(workoutId: string): Promise<WorkoutComment[]> {
  const rows: WorkoutComment[] = [];
  let offset: number | null = 0;
  do {
    const page = await api.sharing.comments(workoutId, offset);
    rows.push(...page.items);
    offset = page.next_offset;
  } while (offset !== null && rows.length < MAX_CHECKED);
  return rows;
}

/** Sends the account's waiting comments, if any. Null when there were none. */
export async function sendWaitingComments(userId: string): Promise<SendPendingResult | null> {
  const storage = commentStorage();
  if (!storage || !readPendingComments(storage, userId).length) return null;
  const result = await sendPendingComments({
    storage,
    userId,
    send: (comment) =>
      api.sharing.addComment(comment.workoutId, comment.body, comment.replyToId, null),
    read: threadComments,
    connectionFailure: isConnectionFailure,
  });
  announcePendingComments(result);
  return result;
}

/**
 * Sends the account's waiting comments now, when the browser comes back online or the page is
 * shown again, and every 30 s while Relay can't be reached although the browser is online.
 */
export function usePendingCommentSender(userId: string | null) {
  useEffect(() => {
    if (!userId) return;
    let timer: number | undefined;
    let stopped = false;
    const send = () => {
      window.clearTimeout(timer);
      if (navigator.onLine === false) return;
      void sendWaitingComments(userId)
        .then((result) => {
          if (!stopped && result?.waiting) timer = window.setTimeout(send, RETRY_MS);
        })
        .catch(() => undefined);
    };
    const shown = () => {
      if (document.visibilityState === 'visible') send();
    };
    // A comment just queued from a thread got no answer: try again after the usual wait.
    const stop = onPendingComments((result) => {
      if (result) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(send, RETRY_MS);
    });
    send();
    window.addEventListener('online', send);
    document.addEventListener('visibilitychange', shown);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stop();
      window.removeEventListener('online', send);
      document.removeEventListener('visibilitychange', shown);
    };
  }, [userId]);
}
