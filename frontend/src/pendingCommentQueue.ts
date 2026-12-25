import type { WorkoutComment } from './types';
import type { DraftStorage } from './workoutDraft';

// Comments written while Relay can't be reached wait on this device and send once it can, oldest
// first. Meanwhile each shows at the end of its thread, marked as waiting. Plain TypeScript with
// no browser APIs: the web's WorkoutComments and the app's comment thread both use it, each with
// its own storage and requests.

/** A comment written while Relay could not be reached. */
export interface PendingComment {
  /** This device's id for it, never sent to the server. */
  id: string;
  userId: string;
  workoutId: string;
  body: string;
  /** The comment it answers, if it is a reply. */
  replyToId: string | null;
  /** Who that comment is by, so the waiting reply can say whom it answers. */
  replyTo: WorkoutComment['author'] | null;
  /** The thread's top-level comment, for a reply. */
  parentId: string | null;
  createdAt: number;
  /** A send was started and no answer has arrived, so the server may already have it. */
  tried?: boolean;
}

const PENDING_COMMENTS_KEY = 'relay.pending-comments.v1';
const PENDING_PREFIX = 'pending-comment:';
/** How long before it was queued a posted copy can be dated (the server's and phone's clocks). */
const CLOCK_SLACK_MS = 5 * 60_000;

function isPendingComment(value: unknown): value is PendingComment {
  const item = value as PendingComment | null;
  return (
    !!item &&
    typeof item.id === 'string' &&
    typeof item.userId === 'string' &&
    typeof item.workoutId === 'string' &&
    typeof item.body === 'string' &&
    typeof item.createdAt === 'number'
  );
}

function readAll(storage: DraftStorage): PendingComment[] {
  try {
    const parsed = JSON.parse(storage.getItem(PENDING_COMMENTS_KEY) ?? '[]') as unknown;
    return Array.isArray(parsed) ? parsed.filter(isPendingComment) : [];
  } catch {
    return [];
  }
}

function writeAll(storage: DraftStorage, items: PendingComment[]): boolean {
  try {
    if (items.length) storage.setItem(PENDING_COMMENTS_KEY, JSON.stringify(items));
    else storage.removeItem(PENDING_COMMENTS_KEY);
    return true;
  } catch {
    return false;
  }
}

/** The account's waiting comments, oldest first; only one workout's when `workoutId` is given. */
export function readPendingComments(
  storage: DraftStorage,
  userId: string,
  workoutId?: string,
): PendingComment[] {
  return readAll(storage)
    .filter((item) => item.userId === userId && (!workoutId || item.workoutId === workoutId))
    .sort((left, right) => left.createdAt - right.createdAt);
}

/** Keeps a comment to send later. False when the device could not store it. */
export function addPendingComment(storage: DraftStorage, comment: PendingComment): boolean {
  return writeAll(storage, [...readAll(storage).filter((item) => item.id !== comment.id), comment]);
}

export function removePendingComment(storage: DraftStorage, id: string): void {
  writeAll(
    storage,
    readAll(storage).filter((item) => item.id !== id),
  );
}

/** Drops every waiting comment of an account that was deleted; other accounts' stay. */
export function forgetPendingComments(storage: DraftStorage, userId: string): void {
  writeAll(
    storage,
    readAll(storage).filter((item) => item.userId !== userId),
  );
}

function markTried(storage: DraftStorage, id: string): void {
  writeAll(
    storage,
    readAll(storage).map((item) => (item.id === id ? { ...item, tried: true } : item)),
  );
}

/** A comment `reply` (or a new top-level one) to wait on this device. */
export function pendingComment(
  values: { id: string; userId: string; workoutId: string; body: string; now: number },
  reply: WorkoutComment | null,
): PendingComment {
  return {
    id: values.id,
    userId: values.userId,
    workoutId: values.workoutId,
    body: values.body,
    replyToId: reply?.id ?? null,
    replyTo: reply?.author ?? null,
    parentId: reply ? (reply.parent_id ?? reply.id) : null,
    createdAt: values.now,
  };
}

export function isPendingCommentId(id: string): boolean {
  return id.startsWith(PENDING_PREFIX);
}

/** The waiting comment as a row of its thread, by `author` (the signed-in account). */
export function pendingCommentRow(
  comment: PendingComment,
  author: WorkoutComment['author'],
): WorkoutComment {
  return {
    id: `${PENDING_PREFIX}${comment.id}`,
    author,
    body: comment.body,
    reaction: null,
    parent_id: comment.parentId,
    reply_to: comment.replyTo,
    created_at: new Date(comment.createdAt).toISOString(),
    edited_at: null,
    can_edit: false,
    can_delete: false,
    reactions: { counts: [], yours: null },
  };
}

/**
 * The thread with the account's waiting comments after the loaded ones. A waiting reply to a
 * comment that is no longer there is left out of the list (it still sends).
 */
export function commentsWithPending(
  items: WorkoutComment[],
  pending: readonly PendingComment[],
  author: WorkoutComment['author'],
): WorkoutComment[] {
  if (!pending.length) return items;
  const ids = new Set(items.map((item) => item.id));
  const rows = pending
    .filter((comment) => !comment.parentId || ids.has(comment.parentId))
    .filter((comment) => !alreadyPosted(comment, items))
    .map((comment) => pendingCommentRow(comment, author));
  return rows.length ? [...items, ...rows] : items;
}

/** Whether `items` already holds the comment: an earlier send got there, but its answer didn't. */
export function alreadyPosted(comment: PendingComment, items: readonly WorkoutComment[]): boolean {
  return items.some(
    (item) =>
      item.author.id === comment.userId &&
      // The server trims what it stores; a phone keyboard often leaves a space at the end.
      item.body === comment.body.trim() &&
      (item.parent_id ?? null) === comment.parentId &&
      Date.parse(item.created_at) >= comment.createdAt - CLOCK_SLACK_MS,
  );
}

export interface SendPendingDependencies {
  storage: DraftStorage;
  userId: string;
  send: (comment: PendingComment) => Promise<unknown>;
  /** The workout's comments as the server has them, to check a comment whose answer was lost. */
  read: (workoutId: string) => Promise<WorkoutComment[]>;
  /** No answer from Relay (offline, timed out, a proxy's 502–504): the comment keeps waiting. */
  connectionFailure: (reason: unknown) => boolean;
}

export interface SendPendingResult {
  sent: PendingComment[];
  /** Comments Relay refused (the workout is gone, or no longer shared): dropped, with why. */
  refused: Array<{ comment: PendingComment; reason: unknown }>;
  /** Still waiting for a connection. */
  waiting: number;
}

const running = new Map<string, Promise<SendPendingResult>>();

/**
 * Sends the account's waiting comments, oldest first, one at a time, and stops at the first that
 * gets no answer. A comment whose earlier send got no answer is first looked for in its thread, so
 * it is never posted twice. Calls made while one is running share it.
 */
export function sendPendingComments(deps: SendPendingDependencies): Promise<SendPendingResult> {
  const current = running.get(deps.userId);
  if (current) return current;
  const next = drain(deps).finally(() => running.delete(deps.userId));
  running.set(deps.userId, next);
  return next;
}

async function drain(deps: SendPendingDependencies): Promise<SendPendingResult> {
  const result: SendPendingResult = { sent: [], refused: [], waiting: 0 };
  for (const comment of readPendingComments(deps.storage, deps.userId)) {
    try {
      if (comment.tried && alreadyPosted(comment, await deps.read(comment.workoutId))) {
        removePendingComment(deps.storage, comment.id);
        result.sent.push(comment);
        continue;
      }
      // Before the request: the app can be closed after the server has it, before the answer.
      markTried(deps.storage, comment.id);
      await deps.send(comment);
      removePendingComment(deps.storage, comment.id);
      result.sent.push(comment);
    } catch (reason) {
      if (deps.connectionFailure(reason)) {
        result.waiting = readPendingComments(deps.storage, deps.userId).length;
        return result;
      }
      removePendingComment(deps.storage, comment.id);
      result.refused.push({ comment, reason });
    }
  }
  return result;
}
