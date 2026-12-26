// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { api } from './api';
import { WorkoutComments } from './WorkoutComments';
import { sendWaitingComments } from './pendingComments';
import { UserContext, type UserSession } from './userContext';
import {
  unreadNotificationReferences,
  markNotificationSnapshotRead,
} from './notificationReadState';
import type { WorkoutComment, SharingNotifications } from './types';

const alex = { id: 'alex', display_name: 'Alex Sample', profile_photo_url: null };
const jamie = { id: 'jamie', display_name: 'Jamie Sample', profile_photo_url: null };
const rootComment: WorkoutComment = {
  id: 'c1',
  author: alex,
  body: 'Great bench PR!',
  parent_id: null,
  reply_to: null,
  created_at: '2026-10-24T01:00:00Z',
  edited_at: null,
  can_edit: false,
  can_delete: false,
  reactions: { counts: [], yours: null },
};
const replyComment: WorkoutComment = {
  ...rootComment,
  id: 'c2',
  author: jamie,
  body: 'Thanks!',
  parent_id: 'c1',
  reply_to: alex,
  can_edit: true,
  can_delete: true,
};
let root: Root;
let host: HTMLDivElement;

it('sends JSON comment mutations to the server with its required content type', async () => {
  const fetcher = vi
    .fn()
    .mockImplementation(async () => new Response(JSON.stringify(replyComment), { status: 200 }));
  vi.stubGlobal('fetch', fetcher);
  await api.sharing.addComment('workout', 'Thanks!', 'c1', 'strong');
  await api.sharing.editComment('c2', 'Updated');
  await api.sharing.reactToComment('c2', 'love');
  for (const [, options] of fetcher.mock.calls) {
    expect(new Headers(options.headers).get('Content-Type')).toBe('application/json');
  }
});
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
async function click(text: string) {
  const button = [...host.querySelectorAll('button')].find(
    (b) => b.textContent === text || b.getAttribute('aria-label') === text,
  );
  expect(button).toBeTruthy();
  await act(async () => button!.click());
}
/** Opens a comment's emoji sheet and chooses an emoji by its Unicode name. */
async function reactWith(name: string) {
  await click('React');
  await vi.waitFor(() => expect(document.querySelector('.emoji-reaction-sheet')).not.toBeNull());
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>(`.emoji-reaction-sheet button[aria-label="${name}"]`)!
      .click(),
  );
}
async function type(body: string) {
  await act(async () => {
    const input = host.querySelector('textarea')!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, body);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

it('shows inline replies, opens mention profiles, posts replies, and toggles reactions', async () => {
  vi.spyOn(api.sharing, 'comments').mockResolvedValue({
    items: [rootComment, replyComment],
    total: 2,
    next_offset: null,
  });
  const add = vi.spyOn(api.sharing, 'addComment').mockResolvedValue(replyComment);
  const react = vi.spyOn(api.sharing, 'reactToComment').mockResolvedValue({
    ...rootComment,
    reactions: { counts: [{ reaction: 'run', count: 1 }], yours: 'run' },
  });
  const open = vi.fn();
  const count = vi.fn();
  await act(async () =>
    root.render(<WorkoutComments workoutId="w1" onOpenMember={open} onCountChange={count} />),
  );
  expect(host.querySelector('.comment-replies')?.textContent).toContain('Thanks!');
  await click('@Alex Sample');
  expect(open).toHaveBeenCalledWith(alex);
  await click('Reply');
  expect(document.activeElement).toBe(host.querySelector('textarea'));
  await type('What was your warm-up?');
  // From the keyboard, Send has focus, and turns off with the field empty again.
  host.querySelector<HTMLButtonElement>('button[type="submit"]')!.focus();
  await click('Send');
  expect(add).toHaveBeenCalledWith('w1', 'What was your warm-up?', 'c1', null);
  await act(async () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
  expect(document.activeElement).toBe(host.querySelector('textarea'));
  await reactWith('person running');
  expect(react).toHaveBeenCalledWith('c1', 'run');
  expect(document.querySelector('.emoji-reaction-sheet')).toBeNull();
  expect(host.querySelector('[aria-label="Run, 1"]')?.getAttribute('aria-pressed')).toBe('true');
  await click('Run, 1');
  expect(react).toHaveBeenLastCalledWith('c1', null);
});

it('reacts to a comment with any emoji and shows emojis others chose', async () => {
  vi.spyOn(api.sharing, 'comments').mockResolvedValue({
    items: [
      {
        ...rootComment,
        reaction: '😮‍💨',
        reactions: { counts: [{ reaction: '🫠', count: 1 }], yours: null },
      },
    ],
    total: 1,
    next_offset: null,
  });
  const react = vi.spyOn(api.sharing, 'reactToComment').mockResolvedValue({
    ...rootComment,
    reactions: {
      counts: [
        { reaction: '🫠', count: 1 },
        { reaction: '🫡', count: 1 },
      ],
      yours: '🫡',
    },
  });
  await act(async () => root.render(<WorkoutComments workoutId="w1" onCountChange={vi.fn()} />));
  expect(host.querySelector('.comment-attached-reaction')?.textContent).toBe('reacted 😮‍💨');
  expect(host.querySelector('[aria-label="🫠, 1"]')?.textContent).toBe('🫠 1');
  await reactWith('saluting face');
  expect(react).toHaveBeenCalledWith('c1', '🫡');
  expect(host.querySelector('[aria-label="🫡, 1"]')?.getAttribute('aria-pressed')).toBe('true');
});

it('counts Unicode characters, retains failed edits, and retries', async () => {
  vi.spyOn(api.sharing, 'comments').mockResolvedValue({
    items: [replyComment],
    total: 1,
    next_offset: null,
  });
  // Use a root so its own edit control is rendered.
  vi.mocked(api.sharing.comments).mockResolvedValue({
    items: [{ ...replyComment, parent_id: null }],
    total: 1,
    next_offset: null,
  });
  const edit = vi
    .spyOn(api.sharing, 'editComment')
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValue(replyComment);
  await act(async () =>
    root.render(<WorkoutComments workoutId="w1" onOpenMember={vi.fn()} onCountChange={vi.fn()} />),
  );
  await click('Edit');
  await type('💪'.repeat(281));
  expect(Array.from(host.querySelector('textarea')!.value)).toHaveLength(280);
  expect(host.textContent).toContain('280/280');
  await click('Save');
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('Offline');
  expect(Array.from(host.querySelector('textarea')!.value)).toHaveLength(280);
  await click('Save');
  expect(edit).toHaveBeenCalledTimes(2);
});

it('acknowledges exact reply and reaction notices without reading newer events', () => {
  const items: SharingNotifications = {
    requests: [],
    accepted: [],
    comments: [
      {
        ...alex,
        notice_id: 'n1',
        kind: 'reply',
        since: '2026-10-24T01:00:00Z',
        is_read: false,
        comment_id: 'c1',
        workout_id: 'w1',
        workout_name: 'Bench',
        body: 'Great!',
        reaction: null,
      },
    ],
  };
  const refs = unreadNotificationReferences(items);
  expect(refs).toEqual([{ kind: 'comment', id: 'n1', since: '2026-10-24T01:00:00Z' }]);
  expect(markNotificationSnapshotRead(items, refs).comments![0].is_read).toBe(true);
  expect(
    markNotificationSnapshotRead(
      { ...items, comments: [{ ...items.comments![0], since: '2026-10-24T01:00:01Z' }] },
      refs,
    ).comments![0].is_read,
  ).toBe(false);
});

it('confirms deletion and shows a failed deletion inside the dialog for retry', async () => {
  vi.spyOn(api.sharing, 'comments')
    .mockResolvedValueOnce({
      items: [{ ...replyComment, parent_id: null }],
      total: 1,
      next_offset: null,
    })
    .mockResolvedValue({ items: [], total: 0, next_offset: null });
  const remove = vi
    .spyOn(api.sharing, 'deleteComment')
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValue(undefined);
  await act(async () =>
    root.render(<WorkoutComments workoutId="w1" onOpenMember={vi.fn()} onCountChange={vi.fn()} />),
  );
  await click('Delete');
  expect(remove).not.toHaveBeenCalled();
  const dialog = document.querySelector('dialog')!;
  // It has no replies, so none are mentioned.
  expect(dialog.querySelector('p')?.textContent).toBe('This comment will be permanently deleted.');
  expect(dialog.querySelector('.popup-dialog-actions')).not.toBeNull();
  const confirm = [...dialog.querySelectorAll('button')].find(
    (button) => button.textContent === 'Delete',
  )!;
  expect(confirm.classList.contains('comment-delete-confirm')).toBe(true);
  await act(async () => confirm.click());
  expect(dialog.querySelector('[role="alert"]')?.textContent).toBe('Offline');
  await act(async () => confirm.click());
  expect(remove).toHaveBeenCalledTimes(2);
  expect(document.querySelector('dialog')).toBeNull();
  expect(host.querySelector('.workout-comment')).toBeNull();
});

it('mentions replies only when the comment being deleted has some', async () => {
  vi.spyOn(api.sharing, 'comments').mockResolvedValue({
    items: [
      { ...rootComment, can_delete: true },
      { ...replyComment, can_delete: true },
    ],
    total: 2,
    next_offset: null,
  });
  await act(async () =>
    root.render(<WorkoutComments workoutId="w1" onOpenMember={vi.fn()} onCountChange={vi.fn()} />),
  );
  const [rootDelete, replyDelete] = [...host.querySelectorAll('button')].filter(
    (button) => button.textContent === 'Delete',
  );
  await act(async () => rootDelete.click());
  expect(document.querySelector('dialog p')?.textContent).toBe(
    'This comment and its replies will be permanently deleted.',
  );
  const cancel = [...document.querySelectorAll('dialog button')].find(
    (button) => button.textContent === 'Cancel',
  ) as HTMLButtonElement;
  await act(async () => cancel.click());
  expect(document.querySelector('dialog')).toBeNull();
  await act(async () => replyDelete.click());
  expect(document.querySelector('dialog p')?.textContent).toBe(
    'This comment will be permanently deleted.',
  );
});

it('shows the day for comments not posted today', async () => {
  const now = new Date();
  const earlier = new Date(now.getTime() - 3 * 86_400_000);
  vi.spyOn(api.sharing, 'comments').mockResolvedValue({
    items: [
      { ...rootComment, id: 'old', created_at: earlier.toISOString() },
      { ...rootComment, id: 'new', created_at: now.toISOString() },
    ],
    total: 2,
    next_offset: null,
  });
  await act(async () =>
    root.render(<WorkoutComments workoutId="w1" onOpenMember={vi.fn()} onCountChange={vi.fn()} />),
  );
  const times = [...host.querySelectorAll('.comment-actions time')].map((item) => item.textContent);
  const clock = (date: Date) => date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const day = earlier.toLocaleDateString([], { day: 'numeric', month: 'short' });
  expect(times).toEqual([`${day}, ${clock(earlier)}`, clock(now)]);
});

it('shows two replies under a comment and folds the rest behind +N replies', async () => {
  const replies = ['Sheesh', 'Lol', 'Gg', 'Pop'].map((body, index) => ({
    ...replyComment,
    id: `r${index}`,
    body,
  }));
  vi.spyOn(api.sharing, 'comments').mockResolvedValue({
    items: [rootComment, ...replies],
    total: 5,
    next_offset: null,
  });
  await act(async () => root.render(<WorkoutComments workoutId="w1" onCountChange={vi.fn()} />));
  const shownReplies = () =>
    [...host.querySelectorAll('.comment-replies .comment-bubble p')].map((p) => p.textContent);
  expect(shownReplies()).toEqual(['@Alex Sample Sheesh', '@Alex Sample Lol']);
  await click("Show 2 more replies to Alex Sample's comment");
  expect(shownReplies()).toEqual([
    '@Alex Sample Sheesh',
    '@Alex Sample Lol',
    '@Alex Sample Gg',
    '@Alex Sample Pop',
  ]);
  expect(host.querySelector('.comment-more-replies')).toBeNull();
});

it('opens a folded thread when you reply to it', async () => {
  const replies = ['One', 'Two', 'Three'].map((body, index) => ({
    ...replyComment,
    id: `r${index}`,
    body,
  }));
  vi.spyOn(api.sharing, 'comments').mockResolvedValue({
    items: [rootComment, ...replies],
    total: 4,
    next_offset: null,
  });
  await act(async () => root.render(<WorkoutComments workoutId="w1" onCountChange={vi.fn()} />));
  expect(host.querySelector('.comment-more-replies')?.textContent).toBe('+1 reply');
  const rootReply = host.querySelector<HTMLButtonElement>(
    '.workout-comment .comment-actions button:nth-of-type(2)',
  )!;
  expect(rootReply.textContent).toBe('Reply');
  await act(async () => rootReply.click());
  expect(host.querySelector('.comment-more-replies')).toBeNull();
  expect(host.querySelectorAll('.comment-replies .workout-comment')).toHaveLength(3);
});

it('keeps a comment written offline, shows it waiting, and sends it once Relay answers', async () => {
  const session = {
    user: { id: 'me', display_name: 'Me Sample', profile_photo_url: null },
  } as unknown as UserSession;
  let thread = [rootComment];
  vi.spyOn(api.sharing, 'comments').mockImplementation(async () => ({
    items: thread,
    total: thread.length,
    next_offset: null,
  }));
  const add = vi
    .spyOn(api.sharing, 'addComment')
    .mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await act(async () =>
    root.render(
      <UserContext.Provider value={session}>
        <WorkoutComments workoutId="w1" onCountChange={vi.fn()} />
      </UserContext.Provider>,
    ),
  );
  await click('Reply');
  await type('Written on the train');
  await click('Send');
  // No answer: the reply waits in its thread, the composer is free, and nothing is shown twice.
  const waiting = host.querySelector('.workout-comment.is-waiting');
  expect(waiting?.textContent).toContain('@Alex Sample Written on the train');
  expect(waiting?.textContent).toContain('Waiting to send');
  expect(host.querySelector('textarea')?.value).toBe('');
  expect(host.querySelector('[role="alert"]')).toBeNull();

  // Back online: the earlier send never arrived, so it is sent once, and the thread reads again.
  const posted = {
    ...rootComment,
    id: 'c3',
    author: { id: 'me', display_name: 'Me Sample', profile_photo_url: null },
    body: 'Written on the train',
    parent_id: 'c1',
    reply_to: alex,
    created_at: new Date().toISOString(),
  };
  add.mockImplementation(async () => {
    thread = [rootComment, posted];
    return posted;
  });
  await act(async () => {
    await sendWaitingComments('me');
  });
  expect(add).toHaveBeenLastCalledWith('w1', 'Written on the train', 'c1', null);
  expect(add).toHaveBeenCalledTimes(2);
  await vi.waitFor(() => expect(host.querySelector('.workout-comment.is-waiting')).toBeNull());
  expect(host.querySelector('.comment-replies')?.textContent).toContain('Written on the train');
  expect(localStorage.getItem('relay.pending-comments.v1')).toBeNull();
});

it('finds a comment posted before the phone slept through its answer', async () => {
  const session = {
    user: { id: 'me', display_name: 'Me Sample', profile_photo_url: null },
  } as unknown as UserSession;
  const sentAt = Date.parse('2026-12-17T10:00:00Z');
  const clock = vi.spyOn(Date, 'now').mockReturnValue(sentAt);
  vi.spyOn(api.sharing, 'comments').mockResolvedValue({
    items: [
      rootComment,
      {
        ...rootComment,
        id: 'c3',
        author: { id: 'me', display_name: 'Me Sample', profile_photo_url: null },
        body: 'Sent, then locked',
        created_at: new Date(sentAt + 1000).toISOString(),
      },
    ],
    total: 2,
    next_offset: null,
  });
  const add = vi.spyOn(api.sharing, 'addComment').mockImplementation(async () => {
    // Its connection is only found dead when the phone is picked up again.
    clock.mockReturnValue(sentAt + 60 * 60_000);
    throw new TypeError('Failed to fetch');
  });
  await act(async () =>
    root.render(
      <UserContext.Provider value={session}>
        <WorkoutComments workoutId="w1" onCountChange={vi.fn()} />
      </UserContext.Provider>,
    ),
  );
  await type('Sent, then locked');
  await click('Send');
  await act(async () => {
    await sendWaitingComments('me');
  });
  expect(add).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem('relay.pending-comments.v1')).toBeNull();
  clock.mockRestore();
});
