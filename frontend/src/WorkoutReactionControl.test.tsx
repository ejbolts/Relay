// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from './api';
import { LAST_USER_KEY } from './deviceAccount';
import { clearPendingReactions, PENDING_REACTIONS_KEY } from './pendingReactions';
import type { CommentPage, WorkoutComment, WorkoutReactions } from './types';
import type { WorkoutFocus } from './workoutFocus';
import { WorkoutReactionControl } from './WorkoutReactionControl';

let root: Root;
let host: HTMLDivElement;
const others: WorkoutReactions = {
  counts: [
    { reaction: 'like', count: 2 },
    { reaction: 'love', count: 1 },
  ],
  yours: null,
};

function Harness({
  initial = others,
  ownWorkout = false,
}: {
  initial?: WorkoutReactions;
  ownWorkout?: boolean;
}) {
  const [reactions, setReactions] = useState(initial);
  const [open, setOpen] = useState(false);
  return (
    <WorkoutReactionControl
      workoutId="w1"
      subject="Upper body"
      reactions={reactions}
      open={open}
      onOpenChange={setOpen}
      onChange={setReactions}
      ownWorkout={ownWorkout}
    />
  );
}

function button(label: string) {
  return document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
}

/** An emoji in the open reaction sheet, by its Unicode name. */
function emoji(name: string) {
  return document.querySelector<HTMLButtonElement>(
    `.emoji-reaction-sheet button[aria-label="${name}"]`,
  )!;
}

const sheet = () => document.querySelector('.emoji-reaction-sheet');

/** The emojis that have dropped into the pile since it opened. */
const joining = () =>
  [...host.querySelectorAll('.reaction-pile > .is-joining')]
    .map((item) => item.textContent)
    .join('');

/** The piled emojis, front to back, leaving out any on their way out. */
const pile = () =>
  [...host.querySelectorAll<HTMLElement>('.reaction-pile > span:not(.is-leaving)')]
    .sort((left, right) => Number(right.style.zIndex) - Number(left.style.zIndex))
    .map((item) => item.textContent)
    .join('');

/** Opens the emoji sheet from a React button, waiting for it to load. */
async function openPicker(label = 'React to Upper body') {
  await act(async () => button(label).click());
  await vi.waitFor(() => expect(sheet()).not.toBeNull());
}

async function search(text: string) {
  const input = document.querySelector<HTMLInputElement>('.emoji-reaction-sheet input')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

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
  localStorage.setItem(LAST_USER_KEY, JSON.stringify({ id: 'A', display_name: 'Sample A' }));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  clearPendingReactions(localStorage);
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
  document.documentElement.removeAttribute('data-reduce-motion');
});

it.each([false, true])(
  'glides the real layout box when panels open and switch (contents: %s)',
  async (contents) => {
    vi.spyOn(api.sharing, 'comments').mockResolvedValue({ items: [], total: 0, next_offset: null });
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(320);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.querySelector('.workout-discussion-thread:not([hidden])') ? 240 : 44;
    });
    const animate = vi.fn(() => ({ onfinish: null, oncancel: null }));
    Object.assign(HTMLElement.prototype, { animate });
    const computed = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const style = computed(element);
      if (contents && element.classList.contains('workout-discussion')) {
        Object.defineProperty(style, 'display', { value: 'contents' });
      }
      return style;
    });
    await act(async () => root.render(<Harness />));
    await act(async () => button('0 comments on Upper body').click());
    const layout = contents ? host : host.querySelector('.workout-discussion');
    expect(animate.mock.contexts[0]).toBe(layout);
    expect(animate.mock.calls[0]).toEqual([
      [{ height: '44px' }, { height: '240px' }],
      expect.objectContaining({ duration: 340 }),
    ]);
    // Reacting swaps the thread for the emoji sheet, which opens over the page.
    await openPicker();
    expect(animate).toHaveBeenLastCalledWith(
      [{ height: '240px' }, { height: '44px' }],
      expect.anything(),
    );

    document.documentElement.setAttribute('data-reduce-motion', '');
    await act(async () => button('Close React to Upper body').click());
    expect(sheet()).toBeNull();
    animate.mockClear();
    await act(async () => button('0 comments on Upper body').click());
    expect(animate).not.toHaveBeenCalled();
  },
);

it('shows a smiley-plus beside everyone’s reactions before reacting, with no default choice', async () => {
  const react = vi.spyOn(api.sharing, 'react');
  await act(async () => root.render(<Harness />));
  expect(button('React to Upper body').querySelector('svg')).not.toBeNull();
  expect(pile()).toBe('👍❤️');
  expect(button('View 3 reactions on Upper body').textContent).toBe('3');
  expect(host.querySelector('.is-yours')).toBeNull();
  const comments = button('0 comments on Upper body');
  // No comments yet: the icon alone, with the count kept in its label.
  expect(comments.textContent).toBe('');
  expect(comments.querySelector('svg')).not.toBeNull();
  await openPicker();
  expect(document.querySelector('[aria-pressed="true"]')).toBeNull();
  expect(document.querySelector('.emoji-reaction-remove')).toBeNull();
  expect(host.querySelector('.is-yours')).toBeNull();
  expect(react).not.toHaveBeenCalled();
});

it('shares a comment read on intent once, then reloads on reopening', async () => {
  const read = vi
    .spyOn(api.sharing, 'comments')
    .mockResolvedValue({ items: [], total: 1, next_offset: null });
  await act(async () => root.render(<Harness initial={{ ...others, comment_count: 1 }} />));
  const trigger = button('1 comment on Upper body');
  await act(async () => trigger.focus());
  expect(read).toHaveBeenCalledTimes(1);
  await act(async () => trigger.click());
  expect(read).toHaveBeenCalledTimes(1);
  await act(async () => trigger.click());
  await act(async () => trigger.click());
  expect(read).toHaveBeenCalledTimes(2);
});

it('discards a speculative comment read when the account changes or it fails', async () => {
  const read = vi
    .spyOn(api.sharing, 'comments')
    .mockResolvedValue({ items: [], total: 1, next_offset: null });
  await act(async () => root.render(<Harness initial={{ ...others, comment_count: 1 }} />));
  const trigger = button('1 comment on Upper body');
  await act(async () => trigger.focus());
  localStorage.setItem(LAST_USER_KEY, JSON.stringify({ id: 'B', display_name: 'Sample B' }));
  await act(async () => trigger.click());
  expect(read).toHaveBeenCalledTimes(2);
  await act(async () => trigger.click());
  read.mockRejectedValueOnce(new Error('Unavailable'));
  await act(async () => trigger.dispatchEvent(new Event('pointerdown', { bubbles: true })));
  await act(async () => trigger.click());
  expect(read).toHaveBeenCalledTimes(4);
  expect(host.textContent).not.toContain('Unavailable');
});

it('retargets an opening card from its current height when comments finish loading', async () => {
  let loaded!: (value: { items: []; total: number; next_offset: null }) => void;
  vi.spyOn(api.sharing, 'comments').mockReturnValue(new Promise((resolve) => (loaded = resolve)));
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(320);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    if (!this.querySelector('.workout-discussion-thread:not([hidden])')) return 44;
    return this.querySelector('[role="status"]') ? 240 : 150;
  });
  const running = new Map<HTMLElement, { id: string; playState: string; cancel: () => void }>();
  const animate = vi.fn(function (this: HTMLElement) {
    const animation = {
      id: 'height',
      playState: 'running',
      cancel: vi.fn(() => {
        animation.playState = 'idle';
      }),
    };
    running.set(this, animation);
    return animation;
  });
  Object.assign(HTMLElement.prototype, {
    animate,
    getAnimations(this: HTMLElement) {
      const animation = running.get(this);
      return animation?.playState === 'running' ? [animation] : [];
    },
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    height: 80,
  } as DOMRect);
  try {
    await act(async () => root.render(<Harness />));
    await act(async () => button('0 comments on Upper body').click());
    const initial = running.get(host.querySelector('.workout-discussion')!)!;
    expect(animate).toHaveBeenCalledWith(
      [{ height: '44px' }, { height: '240px' }],
      expect.anything(),
    );
    await act(async () => loaded({ items: [], total: 0, next_offset: null }));
    expect(initial.cancel).toHaveBeenCalledOnce();
    expect(animate).toHaveBeenLastCalledWith(
      [{ height: '80px' }, { height: '150px' }],
      expect.anything(),
    );
  } finally {
    delete (HTMLElement.prototype as Partial<HTMLElement>).getAnimations;
  }
});

it('puts your reaction in front of everyone’s, changes it there, and restores the smiley on removal', async () => {
  const react = vi
    .spyOn(api.sharing, 'react')
    .mockResolvedValueOnce({
      counts: [
        { reaction: 'like', count: 3 },
        { reaction: 'love', count: 1 },
      ],
      yours: 'like',
    })
    .mockResolvedValueOnce({
      counts: [
        { reaction: 'like', count: 2 },
        { reaction: 'love', count: 2 },
      ],
      yours: 'love',
    });
  const remove = vi.spyOn(api.sharing, 'removeReaction').mockResolvedValue(others);
  await act(async () => root.render(<Harness />));
  await openPicker();
  await act(async () => emoji('thumbs up').click());
  expect(react).toHaveBeenLastCalledWith('w1', 'like');
  expect(sheet()).toBeNull();
  expect(host.querySelectorAll('.is-yours')).toHaveLength(1);
  // The emoji others also chose shows once; the total counts everyone.
  expect(pile()).toBe('👍❤️');
  expect(button('View 4 reactions on Upper body').textContent).toBe('4');
  expect(button('React to Upper body')).toBeNull();

  const mine = button('Your reaction to Upper body: Like. Change reaction');
  expect(document.activeElement).toBe(mine);
  await openPicker('Your reaction to Upper body: Like. Change reaction');
  expect(emoji('thumbs up').getAttribute('aria-pressed')).toBe('true');
  await act(async () => emoji('red heart').click());
  expect(react).toHaveBeenLastCalledWith('w1', 'love');
  expect(pile()).toBe('❤️👍');
  expect(host.querySelectorAll('.is-yours')).toHaveLength(1);

  await openPicker('Your reaction to Upper body: Love. Change reaction');
  // Choosing your reaction again takes it away, as does the Remove button.
  expect(document.querySelector('.emoji-reaction-remove')?.textContent).toBe('❤️ Remove reaction');
  await act(async () => emoji('red heart').click());
  expect(remove).toHaveBeenCalledWith('w1');
  expect(host.querySelector('.is-yours')).toBeNull();
  expect(button('React to Upper body').querySelector('svg')).not.toBeNull();
  expect(pile()).toBe('👍❤️');
  expect(document.activeElement).toBe(button('React to Upper body'));
});

it('removes your reaction from the sheet’s Remove button', async () => {
  const remove = vi.spyOn(api.sharing, 'removeReaction').mockResolvedValue(others);
  await act(async () =>
    root.render(
      <Harness
        initial={{
          counts: [
            { reaction: 'like', count: 2 },
            { reaction: '🫡', count: 1 },
          ],
          yours: '🫡',
        }}
      />,
    ),
  );
  await openPicker('Your reaction to Upper body: 🫡. Change reaction');
  await act(async () =>
    document.querySelector<HTMLButtonElement>('.emoji-reaction-remove')!.click(),
  );
  expect(remove).toHaveBeenCalledWith('w1');
  expect(sheet()).toBeNull();
  expect(host.querySelector('.is-yours')).toBeNull();
});

it('keeps the default control and counts when saving fails, and permits retry', async () => {
  const react = vi
    .spyOn(api.sharing, 'react')
    .mockRejectedValueOnce(new Error('Connection lost'))
    .mockResolvedValueOnce({ counts: [{ reaction: 'fire', count: 1 }], yours: 'fire' });
  await act(async () => root.render(<Harness initial={{ counts: [], yours: null }} />));
  await openPicker();
  await act(async () => emoji('fire').click());
  expect(document.querySelector('[role="alert"]')?.textContent).toContain('Connection lost');
  expect(host.querySelector('.is-yours')).toBeNull();
  expect(button('React to Upper body')).not.toBeNull();
  await act(async () => emoji('fire').click());
  expect(react).toHaveBeenCalledTimes(2);
  expect(host.querySelector('.is-yours')?.textContent).toBe('🔥1');
  expect(document.querySelector('[role="alert"]')).toBeNull();
});

it('grays out an offline reaction and sends it when the connection returns', async () => {
  const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const react = vi
    .spyOn(api.sharing, 'react')
    .mockResolvedValue({ counts: [{ reaction: 'fire', count: 1 }], yours: 'fire' });
  await act(async () => root.render(<Harness initial={{ counts: [], yours: null }} />));
  await openPicker();
  await act(async () => emoji('fire').click());
  expect(react).not.toHaveBeenCalled();
  const waiting = button("Fire reaction to Upper body sends when you're back online");
  expect(waiting.disabled).toBe(true);
  expect(waiting.closest('.discussion-reaction-summary')!.classList).toContain('is-pending');
  expect(pile()).toBe('🔥');
  expect(sheet()).toBeNull();
  expect(JSON.parse(localStorage.getItem(PENDING_REACTIONS_KEY)!)).toEqual({
    owner: 'A',
    items: { w1: 'fire' },
  });

  onLine.mockReturnValue(true);
  await act(async () => window.dispatchEvent(new Event('online')));
  expect(react).toHaveBeenCalledWith('w1', 'fire');
  expect(host.querySelector('.is-pending')).toBeNull();
  expect(host.querySelector('.is-yours')?.textContent).toBe('🔥1');
  expect(localStorage.getItem(PENDING_REACTIONS_KEY)).toBeNull();
});

it('queues a reaction when the server cannot be reached, then retries', async () => {
  vi.useFakeTimers();
  try {
    const react = vi
      .spyOn(api.sharing, 'react')
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ counts: [{ reaction: 'like', count: 1 }], yours: 'like' });
    await act(async () => root.render(<Harness initial={{ counts: [], yours: null }} />));
    await act(async () => button('React to Upper body').click());
    // The sheet loads on first use; fake timers need a nudge for it to arrive.
    for (let tries = 0; !sheet() && tries < 50; tries += 1) {
      await act(async () => vi.advanceTimersByTimeAsync(10));
    }
    await act(async () => emoji('thumbs up').click());
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(host.querySelector<HTMLButtonElement>('button.is-pending')?.disabled).toBe(true);
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(react).toHaveBeenCalledTimes(3);
    expect(host.querySelector('.is-pending')).toBeNull();
    expect(host.querySelector('.is-yours')?.textContent).toBe('👍1');
  } finally {
    vi.useRealTimers();
  }
});

it('keeps comments open while tapping or scrolling elsewhere, until the button or Escape closes them', async () => {
  vi.spyOn(api.sharing, 'comments').mockResolvedValue({ items: [], total: 0, next_offset: null });
  await act(async () => root.render(<Harness />));
  const comments = button('0 comments on Upper body');
  const thread = () => host.querySelector('.workout-discussion-thread');

  await act(async () => comments.click());
  const draft = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Comment"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
      draft,
      'Strong session',
    );
    draft.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })));
  await act(async () => window.dispatchEvent(new Event('scroll')));
  expect(comments.getAttribute('aria-expanded')).toBe('true');
  expect(thread()?.hasAttribute('hidden')).toBe(false);
  expect(draft.value).toBe('Strong session');

  await act(async () =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
  );
  expect(thread()?.hasAttribute('hidden')).toBe(true);
  expect(document.activeElement).toBe(comments);

  await act(async () => comments.click());
  expect(thread()?.hasAttribute('hidden')).toBe(false);
  expect(host.querySelector<HTMLTextAreaElement>('textarea')?.value).toBe('Strong session');
  await act(async () => comments.click());
  expect(thread()?.hasAttribute('hidden')).toBe(true);
});

it('closes the emoji sheet without reacting', async () => {
  document.documentElement.setAttribute('data-reduce-motion', '');
  const react = vi.spyOn(api.sharing, 'react');
  await act(async () => root.render(<Harness />));
  await openPicker();
  await act(async () => button('Close React to Upper body').click());
  expect(sheet()).toBeNull();
  expect(button('React to Upper body').getAttribute('aria-expanded')).toBe('false');
  expect(react).not.toHaveBeenCalled();
});

it('reacts with any emoji found by name, and shows emojis others chose', async () => {
  const react = vi.spyOn(api.sharing, 'react').mockResolvedValue({
    counts: [
      { reaction: 'like', count: 2 },
      { reaction: '🫡', count: 2 },
    ],
    yours: '🫡',
  });
  await act(async () =>
    root.render(
      <Harness
        initial={{
          counts: [
            { reaction: 'like', count: 2 },
            { reaction: '🫡', count: 1 },
          ],
          yours: null,
        }}
      />,
    ),
  );
  expect(pile()).toBe('👍🫡');
  await openPicker();
  await search('salut');
  expect(document.querySelector('.emoji-reaction-tabs')).toBeNull();
  await act(async () => emoji('saluting face').click());
  expect(react).toHaveBeenCalledWith('w1', '🫡');
  expect(pile()).toBe('🫡👍');
  expect(button('Your reaction to Upper body: 🫡. Change reaction')).not.toBeNull();
});

it('reacts with an emoji typed from the keyboard, such as one with a skin tone', async () => {
  const react = vi
    .spyOn(api.sharing, 'react')
    .mockResolvedValue({ counts: [{ reaction: '👍🏽', count: 1 }], yours: '👍🏽' });
  await act(async () => root.render(<Harness initial={{ counts: [], yours: null }} />));
  await openPicker();
  await search('👍🏽');
  await act(async () => emoji('👍🏽').click());
  expect(react).toHaveBeenCalledWith('w1', '👍🏽');
  await openPicker('Your reaction to Upper body: 👍🏽. Change reaction');
  await search('nothing like this');
  expect(document.querySelector('.emoji-reaction-empty')?.textContent).toBe('No emoji found');
});

it('shows counts without an add button or personal highlight on your own workout', async () => {
  await act(async () => root.render(<Harness ownWorkout />));
  expect(pile()).toBe('👍❤️');
  expect(host.querySelector('.friend-react-button')).toBeNull();
  expect(host.querySelector('.is-yours')).toBeNull();
});

it('piles three emojis at most, and lets one that drops out lift away before it goes', async () => {
  vi.useFakeTimers();
  try {
    const counts: WorkoutReactions['counts'] = [
      { reaction: 'like', count: 1 },
      { reaction: 'fire', count: 3 },
      { reaction: 'strong', count: 2 },
      { reaction: 'clap', count: 1 },
    ];
    const show = (reactions: WorkoutReactions) =>
      act(async () =>
        root.render(
          <WorkoutReactionControl
            workoutId="w1"
            subject="Upper body"
            reactions={reactions}
            open={false}
            onOpenChange={() => undefined}
            onChange={() => undefined}
          />,
        ),
      );
    await show({ counts, yours: null });
    expect(pile()).toBe('🔥💪👍');
    expect(button('View 7 reactions on Upper body').textContent).toBe('7');
    // At rest when the feed opens; only a change moves it.
    expect(joining()).toBe('');

    await show({ counts: [...counts, { reaction: '🫡', count: 1 }], yours: '🫡' });
    expect(pile()).toBe('🫡🔥💪');
    // Only yours drops in: the rest are already there, so they slide.
    expect(joining()).toBe('🫡');
    expect(host.querySelector('.reaction-pile > .is-leaving')?.textContent).toBe('👍');
    await act(async () => vi.advanceTimersByTime(200));
    expect(host.querySelector('.reaction-pile > .is-leaving')).toBeNull();

    // Taken back before the first one has gone: it is part of the pile again, not leaving.
    await show({ counts, yours: null });
    await show({ counts: [...counts, { reaction: '🫡', count: 1 }], yours: '🫡' });
    expect(pile()).toBe('🫡🔥💪');
    expect(host.querySelectorAll('.reaction-pile > span')).toHaveLength(4);
  } finally {
    vi.useRealTimers();
  }
});

it('drops in the first reaction a workout gets', async () => {
  vi.spyOn(api.sharing, 'react').mockResolvedValue({
    counts: [{ reaction: 'fire', count: 1 }],
    yours: 'fire',
  });
  await act(async () => root.render(<Harness initial={{ counts: [], yours: null }} />));
  await openPicker();
  await act(async () => emoji('fire').click());
  expect(joining()).toBe('🔥');
});

it('opens the people list from your combined count without opening the picker', async () => {
  const people = vi.spyOn(api.sharing, 'reactionPeople').mockResolvedValue({
    items: [
      { id: 'sample', display_name: 'Taylor Sample', profile_photo_url: null, reaction: 'like' },
    ],
    total: 1,
    next_offset: null,
  });
  await act(async () =>
    root.render(
      <Harness
        initial={{
          counts: [{ reaction: 'like', count: 1 }],
          yours: 'like',
        }}
      />,
    ),
  );
  await act(async () => button('View 1 reaction on Upper body').click());
  expect(people).toHaveBeenCalledExactlyOnceWith('w1');
  expect(document.querySelector('dialog[open]')?.textContent).toContain('Taylor Sample');
  expect(sheet()).toBeNull();
  expect(host.querySelectorAll('.is-yours')).toHaveLength(1);
});

it('brings the comment field into view when opened by its button, without taking focus', async () => {
  const scrolled: string[] = [];
  const scrollIntoView = vi.fn(function (this: HTMLElement) {
    scrolled.push(this.className);
  });
  Object.assign(HTMLElement.prototype, { scrollIntoView });
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 40)));
  let answer: (page: CommentPage) => void = () => {};
  vi.spyOn(api.sharing, 'comments').mockImplementation(
    () =>
      new Promise((resolve) => {
        answer = resolve;
      }),
  );
  const toggle = () => act(async () => button('0 comments on Upper body').click());
  const answered = async () => {
    await act(async () => answer({ items: [], total: 0, next_offset: null }));
    await settle();
  };
  try {
    await act(async () => root.render(<Harness />));
    await toggle();
    await settle();
    // Nothing moves while the comments are on their way.
    expect(scrolled).toEqual([]);
    await answered();
    expect(scrolled).toEqual(['workout-comments']);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' });
    expect(document.activeElement?.tagName).not.toBe('TEXTAREA');

    // Closing them keeps their button on the screen.
    await toggle();
    await settle();
    expect(scrolled).toHaveLength(2);
    expect(scrolled[1]).toContain('discussion-comments-button');

    // Nothing moves for someone who scrolled on while they loaded.
    await act(async () => root.render(<Harness key="again" />));
    await toggle();
    document.dispatchEvent(new Event('touchmove'));
    await answered();
    expect(host.querySelector('.comment-composer')).not.toBeNull();
    expect(scrolled).toHaveLength(2);
  } finally {
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
  }
});

it.each([1, 8, 24])(
  'opens %i comments at the first one or whole, and closes with their button in view',
  async (count) => {
    // A stand-in for the layout: the button low on an 800px screen, 100px a comment, 100px the field.
    const screen = 800;
    let scrollY = 0;
    const box = (element: Element) => {
      if (element.matches('.discussion-comments-button')) return [650, 700];
      const start = 700 + 100 * [...host.querySelectorAll('.workout-comment')].indexOf(element);
      if (element.matches('.workout-comment')) return [start, start + 100];
      const end = 700 + 100 * count;
      if (element.matches('.comment-composer')) return [end, end + 100];
      return element.matches('.workout-comments') ? [700, end + 100] : [0, 0];
    };
    const place = (element: Element) => box(element).map((edge) => edge - scrollY);
    const at = (selector: string) => place(host.querySelector(selector)!);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const [top, bottom] = place(this);
      return { top, bottom, height: bottom - top } as DOMRect;
    });
    Object.assign(HTMLElement.prototype, {
      // "nearest" as browsers define it: https://drafts.csswg.org/cssom-view/#determine-the-scroll-into-view-position
      scrollIntoView(this: HTMLElement, { block }: ScrollIntoViewOptions) {
        const [top, bottom] = place(this);
        const taller = bottom - top > screen;
        if (block === 'start') scrollY += top;
        else if (top < 0 && bottom > screen) return;
        else if (taller ? bottom > screen : top < 0) scrollY += top;
        else if (taller ? top < 0 : bottom > screen) scrollY += bottom - screen;
      },
    });
    const comment = (index: number): WorkoutComment => ({
      id: `c${index}`,
      author: {
        id: 'u1',
        username: 'taylor',
        display_name: 'Taylor Sample',
        profile_photo_url: null,
      },
      body: `Comment ${index}`,
      parent_id: null,
      reply_to: null,
      created_at: '2026-07-01T10:00:00Z',
      edited_at: null,
      can_edit: false,
      can_delete: false,
      reactions: { counts: [], yours: null },
    });
    vi.spyOn(api.sharing, 'comments').mockResolvedValue({
      items: Array.from({ length: count }, (_, index) => comment(index)),
      total: count,
      next_offset: null,
    });
    const commentsButton = () =>
      host.querySelector<HTMLButtonElement>('.discussion-comments-button')!;
    const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 40)));
    try {
      await act(async () => root.render(<Harness />));
      await act(async () => commentsButton().click());
      await settle();
      expect(host.querySelectorAll('.workout-comment')).toHaveLength(count);
      expect(at('.workout-comment')[0]).toBeGreaterThanOrEqual(0);
      expect(at('.workout-comment')[1]).toBeLessThanOrEqual(screen);
      if (count === 1) expect(at('.comment-composer')[1]).toBe(screen);

      // Read to the end, then close them there.
      scrollY = 100 * count;
      await act(async () => commentsButton().click());
      expect(at('.discussion-comments-button')[0]).toBeGreaterThanOrEqual(0);
      expect(at('.discussion-comments-button')[1]).toBeLessThanOrEqual(screen);
    } finally {
      vi.restoreAllMocks();
      delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
    }
  },
);

it('leaves the scrolling to the highlighted comment when a notification opened it', async () => {
  const scrolled: string[] = [];
  Object.assign(HTMLElement.prototype, {
    scrollIntoView(this: HTMLElement) {
      scrolled.push(this.className);
    },
  });
  vi.spyOn(api.sharing, 'comments').mockResolvedValue({ items: [], total: 0, next_offset: null });
  try {
    await act(async () =>
      root.render(
        <WorkoutReactionControl
          workoutId="w1"
          subject="Upper body"
          reactions={others}
          open
          focus={{ workoutId: 'w1', panel: 'comments', commentId: 'c1', key: 1 } as WorkoutFocus}
          onOpenChange={vi.fn()}
          onChange={vi.fn()}
        />,
      ),
    );
    await act(async () => new Promise((resolve) => setTimeout(resolve, 60)));
    expect(host.querySelector('.comment-composer')).not.toBeNull();
    expect(scrolled).toEqual([]);
  } finally {
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
  }
});
