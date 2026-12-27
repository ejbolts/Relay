// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LaunchPrompt } from './launchPrompts';
import { AIMED_TAP_MS, popupShown } from './screenUse';
import { IN_USE_MS } from './useAppInUse';
import { useLaunchPrompt } from './useLaunchPrompt';

type Options = Parameters<typeof useLaunchPrompt>[0];

let root: Root;
let page: HTMLDivElement;
let turn: LaunchPrompt | null;
let options: Options;
const askAgain = vi.fn();

function Harness(props: Options) {
  turn = useLaunchPrompt(props);
  return null;
}
/** Draws the app with `change` on top of what it was. */
async function show(change: Partial<Options> = {}) {
  options = { ...options, ...change };
  await act(async () => root.render(<Harness {...options} />));
}
const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));
const notices = (ready: boolean, answered: boolean) => ({ ready, answered, askAgain });

const fire = (type: string, fields: object = {}, target: Element | Document = document) =>
  act(async () => {
    target.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), fields));
  });
const finger = (type: 'touchstart' | 'touchend', fingers: number) =>
  fire(type, { touches: { length: fingers } });
/** A mouse press and release on `target`, which ends in a click. */
async function tap(target: Element) {
  await fire('pointerdown', { pointerType: 'mouse' }, target);
  await fire('pointerup', { pointerType: 'mouse' }, target);
  await act(async () => (target as HTMLElement).click());
}
const returnToApp = (state: 'visible' | 'hidden') =>
  act(async () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
    document.dispatchEvent(new Event('visibilitychange'));
  });

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date('2026-11-09T08:00:00') });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  askAgain.mockClear();
  page = document.createElement('div');
  page.innerHTML = '<p>Words</p><button type="button">Start workout</button>';
  document.body.append(page);
  root = createRoot(document.createElement('div'));
  options = {
    userId: 'user-1',
    waiting: { 'weekly-review': true },
    place: 'home',
    covered: false,
    workoutRunning: false,
    workoutStartedAt: null,
    notices: notices(true, true),
  };
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useLaunchPrompt', () => {
  it('opens a moment after Home appears, and stays until it is closed', async () => {
    await show();
    await wait(599);
    expect(turn).toBeNull();
    await wait(1);
    expect(turn).toBe('weekly-review');

    // A message or another screen behind it does not take it away; a workout puts it aside.
    await show({ covered: true, place: null });
    expect(turn).toBe('weekly-review');
    await show({ place: 'workout' });
    expect(turn).toBeNull();
    await show({ covered: false, place: 'home' });
    expect(turn).toBe('weekly-review');

    await show({ waiting: { reward: true } });
    await wait(60_000);
    // One per visit: the reward waits for the next.
    expect(turn).toBeNull();
  });

  it('does not open on the screen that was opened while it waited', async () => {
    await show();
    await wait(500);
    await show({ place: null });
    await wait(5000);
    expect(turn).toBeNull();
    // Going back without a tap (a swipe) is Home at rest again, from the start.
    await show({ place: 'home' });
    await wait(599);
    expect(turn).toBeNull();
    await wait(1);
    expect(turn).toBe('weekly-review');
  });

  it('hears a finger lift from something Home replaced under it', async () => {
    await show();
    const outline = page.querySelector('p')!;
    await fire('touchstart', { touches: { length: 1 } }, outline);
    outline.remove();
    await fire('touchend', { touches: { length: 0 } }, outline);
    await wait(600);
    expect(turn).toBe('weekly-review');
  });

  it('never opens under a finger, nor until scrolling has stopped', async () => {
    await show();
    await finger('touchstart', 1);
    await wait(5000);
    expect(turn).toBeNull();
    // The finger scrolls: the browser takes its pointer away, and the page glides on after it.
    await fire('pointercancel', { pointerType: 'touch' });
    await wait(5000);
    expect(turn).toBeNull();
    await finger('touchend', 0);
    for (let glide = 0; glide < 5; glide += 1) {
      await wait(400);
      await fire('scroll');
    }
    await wait(599);
    expect(turn).toBeNull();
    await wait(1);
    expect(turn).toBe('weekly-review');
  });

  it('stays away for the visit once a control has been used, unlike a tap on nothing', async () => {
    await show();
    await tap(page.querySelector('p')!);
    await wait(300);
    await tap(page.querySelector('button')!);
    await wait(30_000);
    expect(turn).toBeNull();
    // A reward just earned is the answer to what was tapped.
    await show({ waiting: { 'weekly-review': true, 'earned-reward': true } });
    expect(turn).toBe('earned-reward');
  });

  it('lets a tap aimed at the screen below do nothing in what just opened', async () => {
    const pressed = vi.fn();
    const popup = document.createElement('dialog');
    popup.innerHTML = '<button type="button">Bench press</button>';
    const inside = popup.querySelector('button')!;
    inside.addEventListener('click', pressed);
    await show();
    await wait(600);
    expect(turn).toBe('weekly-review');
    // Its code comes in a second later, and only then does it show.
    await wait(1000);
    page.append(popup);
    popupShown();
    await wait(AIMED_TAP_MS - 100);
    // Pressed just after it opened, let go later.
    await fire('pointerdown', { pointerType: 'mouse' }, inside);
    await wait(300);
    await act(async () => inside.click());
    expect(pressed).not.toHaveBeenCalled();
    await tap(inside);
    expect(pressed).toHaveBeenCalledOnce();
    // A popup the person opens themselves takes the next tap at once.
    popupShown();
    await tap(inside);
    expect(pressed).toHaveBeenCalledTimes(2);
  });

  it('waits for the account, and leaves out what an answer that is late says nothing about', async () => {
    await show({
      waiting: { 'weekly-review': true, reward: true },
      notices: notices(false, false),
    });
    await wait(3000);
    expect(turn).toBeNull();
    // Home has been ready for four seconds: the review may have been seen, the reward has not.
    await show({ notices: notices(true, false) });
    expect(turn).toBe('reward');
  });

  it('does not open when the late answer comes after all', async () => {
    await show({ notices: notices(false, false) });
    await wait(4000);
    await show({ notices: notices(true, false) });
    await wait(2000);
    await show({ notices: notices(true, true) });
    await wait(60_000);
    expect(turn).toBeNull();
  });

  it('counts an answer that beat Home itself as in good time, however long both took', async () => {
    await show({ place: null, notices: notices(true, false) });
    await wait(9000);
    await show({ notices: notices(true, true) });
    await wait(1000);
    await show({ place: 'home' });
    await wait(600);
    expect(turn).toBe('weekly-review');
  });

  it('gives the review its turn before a reward that was waiting too', async () => {
    await show({ waiting: { reward: true, 'weekly-review': true } });
    await wait(600);
    expect(turn).toBe('weekly-review');
    await show({ waiting: { reward: true } });
    await wait(10_000);
    expect(turn).toBeNull();
  });

  it('starts a new visit when the app is come back to on another day', async () => {
    await show();
    await tap(page.querySelector('button')!);
    await wait(1000);
    expect(turn).toBeNull();
    // Away and back on the same day changes nothing.
    await returnToApp('hidden');
    await wait(60 * 60_000);
    await returnToApp('visible');
    await wait(1000);
    expect(turn).toBeNull();
    expect(askAgain).not.toHaveBeenCalled();

    await returnToApp('hidden');
    await wait(24 * 60 * 60_000);
    await returnToApp('visible');
    // The account is asked again: another device may have shown it this morning.
    expect(askAgain).toHaveBeenCalledOnce();
    await wait(600);
    expect(turn).toBe('weekly-review');
  });

  it('does not open on a screen nobody is in front of', async () => {
    await show({ place: null });
    await wait(IN_USE_MS + 1000);
    await show({ place: 'home' });
    await wait(5000);
    expect(turn).toBeNull();
    await fire('pointerdown', { pointerType: 'mouse' }, page.querySelector('p')!);
    await fire('pointerup', { pointerType: 'mouse' }, page.querySelector('p')!);
    await wait(600);
    expect(turn).toBe('weekly-review');
  });

  it('asks about rest alerts only in a workout that has not been touched since it started', async () => {
    const workout = { place: 'workout', workoutRunning: true, waiting: { 'rest-alerts': true } };
    await show({ place: 'home', waiting: {} });
    await tap(page.querySelector('button')!);
    const started = Date.now();
    await show({ ...workout, workoutStartedAt: started } as Partial<Options>);
    await wait(600);
    expect(turn).toBe('rest-alerts');

    await show({ waiting: {} });
    await act(async () => root.unmount());
    root = createRoot(document.createElement('div'));
    await show({ ...workout, workoutStartedAt: Date.now() } as Partial<Options>);
    await wait(300);
    await tap(page.querySelector('button')!);
    await wait(5000);
    expect(turn).toBeNull();
  });
});
