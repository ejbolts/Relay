// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EMOJI_GROUPS } from './emojiCatalog';
import { recentEmojisKey } from './emojiPicker';
import EmojiReactionSheet from './EmojiReactionSheet';
import type { User, WorkoutReactionKind } from './types';
import { UserContext } from './userContext';

let host: HTMLDivElement;
let root: Root;

async function open(id: string, yours: WorkoutReactionKind | null = null) {
  const onChoose = vi.fn();
  await act(async () => root.render(null));
  await act(async () =>
    root.render(
      <UserContext.Provider
        value={{
          user: { id } as User,
          updateUser: vi.fn(),
          signOut: vi.fn(),
          accountDeleted: vi.fn(),
        }}
      >
        <EmojiReactionSheet
          subject="Alex’s Leg day"
          yours={yours}
          onChoose={onChoose}
          onClose={vi.fn()}
        />
      </UserContext.Provider>,
    ),
  );
  return onChoose;
}
const sheet = () => document.querySelector<HTMLElement>('.emoji-reaction-sheet')!;
const quick = () => ({
  title: sheet().querySelector('.emoji-reaction-quick h3')!.textContent,
  emojis: [...sheet().querySelectorAll('.emoji-reaction-quick button')].map(
    (button) => button.textContent,
  ),
});
const press = (name: string) =>
  act(async () =>
    sheet().querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!.click(),
  );

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  localStorage.clear();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  localStorage.clear();
  vi.unstubAllGlobals();
});

it('puts the emojis an account used last on top, on this device', async () => {
  let onChoose = await open('ann');
  expect(quick()).toEqual({
    title: 'Quick reactions',
    emojis: ['👍', '❤️', '💪', '🔥', '👏', '🏃', '🏆'],
  });
  await press('star-struck');
  expect(onChoose).toHaveBeenCalledWith('🤩');
  // The open row stays as it is, so nothing moves under a finger while the choice saves.
  expect(quick().title).toBe('Quick reactions');

  onChoose = await open('ann');
  await press('fire');
  expect(onChoose).toHaveBeenCalledWith('fire');
  onChoose = await open('ann', 'fire');
  expect(quick()).toEqual({
    title: 'Recently used',
    emojis: ['🔥', '🤩', '👍', '❤️', '💪', '👏', '🏃', '🏆'],
  });
  // Taking a reaction away isn't using it again.
  await press('fire');
  expect(onChoose).toHaveBeenCalledWith(null);
  expect(JSON.parse(localStorage.getItem(recentEmojisKey('ann'))!)).toEqual(['🔥', '🤩']);

  // Another account on this device has its own.
  await open('ben');
  expect(quick().title).toBe('Quick reactions');
});

it('names whose workout it is, on a line of its own when both do not fit', async () => {
  await open('ann');
  const title = sheet().querySelector('h2')!;
  expect(title.textContent).toBe('React to Alex’s Leg day');
  expect(title.querySelector('.whole-part')?.textContent).toBe('Alex’s Leg day');
  expect(sheet().querySelector('[aria-label="Close React to Alex’s Leg day"]')).not.toBeNull();
});

it('shows five rows that scroll sideways, by wheel or by category', async () => {
  await open('ann');
  const scroller = sheet().querySelector<HTMLElement>('.emoji-reaction-scroll')!;
  const grids = [...scroller.querySelectorAll<HTMLElement>('.emoji-reaction-grid')];
  expect(grids).toHaveLength(EMOJI_GROUPS.length);
  expect(grids.every((grid) => grid.style.getPropertyValue('--emoji-rows') === '5')).toBe(true);

  const wheel = (deltaY: number, more = {}) => {
    const event = new WheelEvent('wheel', { deltaY, cancelable: true, bubbles: true, ...more });
    scroller.dispatchEvent(event);
    return event.defaultPrevented;
  };
  expect(wheel(120)).toBe(true);
  expect(scroller.scrollLeft).toBe(120);
  // A sideways swipe and a pinch are left to the browser.
  expect(wheel(5, { deltaX: 40 })).toBe(false);
  expect(wheel(120, { ctrlKey: true })).toBe(false);
  expect(scroller.scrollLeft).toBe(120);

  const sections = [...scroller.querySelectorAll('section')];
  sections.forEach((section, index) =>
    Object.defineProperty(section, 'offsetLeft', { value: 16 + index * 1000 }),
  );
  const tab = (index: number) =>
    sheet().querySelectorAll<HTMLButtonElement>('.emoji-reaction-tabs button')[index];
  await act(async () => tab(3).click());
  expect(scroller.scrollLeft).toBe(3000);
  await act(async () => {
    scroller.scrollLeft = 1200;
    scroller.dispatchEvent(new Event('scroll'));
  });
  expect(tab(1).getAttribute('aria-current')).toBe('true');
});

it('sits above the phone’s keyboard', async () => {
  const viewport = Object.assign(new EventTarget(), { offsetTop: 0, height: 844, scale: 1 });
  vi.stubGlobal('visualViewport', viewport);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(844);
  await open('ann');
  const inset = () => sheet().style.getPropertyValue('--emoji-keyboard');
  const resize = (change: Partial<typeof viewport>) =>
    act(async () => {
      Object.assign(viewport, change);
      viewport.dispatchEvent(new Event('resize'));
    });
  expect(inset()).toBe('0px');
  await resize({ height: 508 });
  expect(inset()).toBe('336px');
  // iPhone also slides the page up behind the keyboard.
  await resize({ offsetTop: 100 });
  expect(inset()).toBe('236px');
  // A browser bar or a pinch zoom is not a keyboard.
  await resize({ height: 790, offsetTop: 0 });
  expect(inset()).toBe('0px');
  await resize({ height: 422, scale: 2 });
  expect(inset()).toBe('0px');
});
