import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addPendingComment,
  alreadyPosted,
  commentsWithPending,
  isPendingCommentId,
  pendingComment,
  readPendingComments,
  sendPendingComments,
  type PendingComment,
} from './pendingCommentQueue';
import type { WorkoutComment } from './types';
import type { DraftStorage } from './workoutDraft';

function memoryStorage(): DraftStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

const me = { id: 'me', display_name: 'Me', profile_photo_url: null };
const friend = { id: 'friend', display_name: 'Sam', profile_photo_url: null };

function comment(id: string, overrides: Partial<WorkoutComment> = {}): WorkoutComment {
  return {
    id,
    author: friend,
    body: `Comment ${id}`,
    parent_id: null,
    reply_to: null,
    created_at: '2026-12-17T10:00:00Z',
    edited_at: null,
    can_edit: false,
    can_delete: false,
    reactions: { counts: [], yours: null },
    ...overrides,
  };
}

const now = Date.parse('2026-12-17T11:00:00Z');
const offline = Object.assign(new TypeError('Failed to fetch'), { offline: true });
const connectionFailure = (reason: unknown) => reason instanceof TypeError;

let storage: DraftStorage;
beforeEach(() => {
  storage = memoryStorage();
});

function queue(id: string, body: string, reply: WorkoutComment | null = null, at = now) {
  const item = pendingComment({ id, userId: 'me', workoutId: 'w1', body, now: at }, reply);
  expect(addPendingComment(storage, item)).toBe(true);
  return item;
}

describe('comments written while Relay cannot be reached', () => {
  it('wait per account, oldest first, and show at the end of their thread', () => {
    const root = comment('c1');
    const reply = comment('c2', { parent_id: 'c1', reply_to: friend });
    queue('b', 'Second', null, now + 1);
    queue('a', 'Nice one!', reply, now);
    addPendingComment(storage, { ...queue('x', 'Other account'), userId: 'other' });
    expect(readPendingComments(storage, 'me').map((item) => item.body)).toEqual([
      'Nice one!',
      'Second',
    ]);
    const shown = commentsWithPending([root, reply], readPendingComments(storage, 'me'), me);
    expect(shown.map((item) => item.body)).toEqual([
      'Comment c1',
      'Comment c2',
      'Nice one!',
      'Second',
    ]);
    // A reply joins its thread and says whom it answers; neither can be changed yet.
    expect(shown[2]).toMatchObject({ parent_id: 'c1', reply_to: friend, author: me });
    expect(shown.slice(2).every((item) => isPendingCommentId(item.id) && !item.can_edit)).toBe(
      true,
    );
  });

  it('send in order once Relay answers, and stop at the first with no answer', async () => {
    queue('a', 'First', null, now);
    queue('b', 'Second', null, now + 1);
    const send = vi
      .fn<(item: PendingComment) => Promise<unknown>>()
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(offline);
    const read = vi.fn(async () => [] as WorkoutComment[]);
    const result = await sendPendingComments({
      storage,
      userId: 'me',
      send,
      read,
      connectionFailure,
    });
    expect(result.sent.map((item) => item.body)).toEqual(['First']);
    expect(result.waiting).toBe(1);
    expect(readPendingComments(storage, 'me')).toMatchObject([{ body: 'Second', tried: true }]);
    expect(read).not.toHaveBeenCalled();
  });

  it('remembers a send that was under way when the app was closed', async () => {
    queue('a', 'Great set ');
    // What the device holds during the request is all a closed app leaves behind.
    let waiting!: PendingComment;
    const send = async () => void ([waiting] = readPendingComments(storage, 'me'));
    await sendPendingComments({
      storage,
      userId: 'me',
      send,
      read: async () => [],
      connectionFailure,
    });
    expect(waiting).toMatchObject({ body: 'Great set ', tried: true });
    // The server trimmed what it stored; the thread shows it once.
    const posted = comment('c9', {
      author: me,
      body: 'Great set',
      created_at: new Date(now + 1000).toISOString(),
    });
    expect(alreadyPosted(waiting, [posted])).toBe(true);
    expect(commentsWithPending([posted], [waiting], me)).toEqual([posted]);
  });

  it('never posts a comment twice when an earlier send got there without an answer', async () => {
    const item = queue('a', 'Great set');
    addPendingComment(storage, { ...item, tried: true });
    const posted = comment('c9', {
      author: me,
      body: 'Great set',
      created_at: '2026-12-17T11:00:02Z',
    });
    const send = vi.fn(async () => ({}));
    const result = await sendPendingComments({
      storage,
      userId: 'me',
      send,
      read: async () => [comment('c1'), posted],
      connectionFailure,
    });
    expect(send).not.toHaveBeenCalled();
    expect(result.sent).toHaveLength(1);
    expect(readPendingComments(storage, 'me')).toEqual([]);
    // And the thread never shows it twice meanwhile.
    expect(commentsWithPending([posted], [item], me)).toEqual([posted]);
  });

  it('drops a comment Relay refuses and says which, then sends the rest', async () => {
    queue('a', 'On a deleted workout', null, now);
    queue('b', 'Fine', null, now + 1);
    const refusal = new Error('Workout not found');
    const send = vi
      .fn<(item: PendingComment) => Promise<unknown>>()
      .mockRejectedValueOnce(refusal)
      .mockResolvedValueOnce({});
    const result = await sendPendingComments({
      storage,
      userId: 'me',
      send,
      read: async () => [],
      connectionFailure,
    });
    expect(result.refused).toEqual([
      { comment: expect.objectContaining({ id: 'a' }), reason: refusal },
    ]);
    expect(result.sent.map((item) => item.id)).toEqual(['b']);
    expect(readPendingComments(storage, 'me')).toEqual([]);
  });

  it('runs one send at a time when asked again meanwhile', async () => {
    queue('a', 'Once');
    let answer!: () => void;
    const send = vi.fn(() => new Promise<void>((resolve) => (answer = resolve)));
    const deps = { storage, userId: 'me', send, read: async () => [], connectionFailure };
    const first = sendPendingComments(deps);
    const second = sendPendingComments(deps);
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    answer();
    expect(await second).toBe(await first);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
