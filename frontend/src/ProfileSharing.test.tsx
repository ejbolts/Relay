// @vitest-environment jsdom
import { act } from 'react';
import type { Root } from 'react-dom/client';
import { createToastRoot, toastElement, toastText } from './toastTestUtils';
import { TOAST_MS } from './Toast';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { PanelShown } from './panelShown';
import { ProfileSharingPanel } from './ProfileSharing';
import type { SharingChoices, SharingSettings } from './types';
import { clearActiveWorkoutDraft, writeActiveWorkoutDraft } from './workoutDraft';

let root: Root;
let container: HTMLDivElement;

const friendsOnly: SharingSettings = {
  visibility: 'followers',
  share_notes: false,
  share_body_weight: false,
  share_body_sizes: false,
  share_goals: false,
  share_machine_photos: false,
  share_online_status: true,
  share_live_workouts: true,
  pending_requests: 0,
};

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(api.sharing, 'choices').mockResolvedValue(friendsOnly);
  vi.spyOn(api.sharing, 'updateChoices').mockImplementation(async (choices: SharingChoices) => ({
    ...choices,
    pending_requests: 0,
  }));
  container = document.createElement('div');
  document.body.append(container);
  root = createToastRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function render() {
  await act(async () => root.render(<ProfileSharingPanel />));
}

function radio(value: string) {
  return container.querySelector<HTMLInputElement>(`input[value="${value}"]`)!;
}

function button(text: string) {
  return [...container.querySelectorAll('button')].find((item) => item.textContent === text);
}

describe('profile sharing visibility', () => {
  it('shows its explanation in a help popup without changing sharing or folding the section', async () => {
    await render();
    const section = container.querySelector('.profile-sharing')!;
    const help = container.querySelector<HTMLButtonElement>(
      '[aria-label="About profile sharing"]',
    )!;
    const explanation =
      'Choose who can see your training. Only members who share their own profile can see or follow others.';
    expect(container.textContent).not.toContain('Choose who can see your training.');
    // PopupDialog returns focus to the control it opened from, as a browser focuses it.
    help.focus();
    await act(async () => help.click());
    const dialog = document.querySelector('dialog[open]')!;
    expect(dialog.textContent).toContain(explanation);
    expect(section.classList.contains('is-collapsed')).toBe(false);
    await act(async () =>
      dialog.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true })),
    );
    await act(async () => vi.advanceTimersByTime(20));
    expect(document.querySelector('dialog[open]')).toBeNull();
    expect(document.activeElement).toBe(help);
    await act(async () => section.querySelector<HTMLButtonElement>('.collapsible-toggle')!.click());
    expect(section.classList.contains('is-collapsed')).toBe(true);
    await act(async () => help.click());
    expect(section.classList.contains('is-collapsed')).toBe(true);
    expect(document.querySelector('dialog[open]')).not.toBeNull();
    await act(async () =>
      document.querySelector<HTMLButtonElement>('[aria-label="Close Profile sharing"]')!.click(),
    );
    expect(api.sharing.updateChoices).not.toHaveBeenCalled();
  });

  it('waits for the confirm button before changing who can see a shared profile', async () => {
    await render();
    await act(async () => radio('public').click());

    expect(api.sharing.updateChoices).not.toHaveBeenCalled();
    expect(radio('public').checked).toBe(true);

    await act(async () => button('Make my profile public')!.click());
    expect(api.sharing.updateChoices).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ visibility: 'public' }),
    );
    // Once saved there is nothing to confirm, so the button goes.
    expect(button('Make my profile public')).toBeUndefined();
  });

  it('shows one confirm button only while a change is waiting, and reselecting cancels it', async () => {
    await render();
    expect(container.querySelector('.sharing-start')).toBeNull();
    await act(async () => radio('private').click());
    expect(button('Make my profile private')!.disabled).toBe(false);

    await act(async () => radio('followers').click());
    expect(container.querySelector('.sharing-start')).toBeNull();
    expect(button('Make my profile private')).toBeUndefined();
    expect(api.sharing.updateChoices).not.toHaveBeenCalled();
  });

  it.each([
    ['followers', 'public', 'Not changed yet. Your profile is still friends only.'],
    ['public', 'private', 'Not changed yet. Your profile is still public.'],
    ['private', 'followers', 'Not changed yet. Your profile is still private.'],
  ] as const)('says a %s profile has not changed while %s waits', async (saved, next, text) => {
    vi.mocked(api.sharing.choices).mockResolvedValue({ ...friendsOnly, visibility: saved });
    await render();
    const unchanged = () => container.querySelector('.sharing-unchanged');
    expect(unchanged()).toBeNull();
    await act(async () => radio(next).click());
    expect(unchanged()?.textContent).toBe(text);
    // Read out with the button it belongs to, which comes straight after it.
    expect(unchanged()?.getAttribute('role')).toBe('status');
    expect(unchanged()?.nextElementSibling?.className).toContain('sharing-start');
    await act(async () => container.querySelector<HTMLButtonElement>('.sharing-start')!.click());
    expect(unchanged()).toBeNull();
  });

  describe('after a save that failed', () => {
    const lost = new TypeError('Failed to fetch');
    const badge = () => container.querySelector('.sharing-state')?.textContent;
    const unchanged = () => container.querySelector('.sharing-unchanged')?.textContent;
    const confirm = () =>
      act(async () => container.querySelector<HTMLButtonElement>('.sharing-start')!.click());

    it.each([
      ['private', 'public', 'Public', 'Your profile is still public.'],
      ['public', 'private', 'Private', 'Your profile is still private.'],
    ] as const)(
      'shows what the server holds when the answer to %s -> %s is lost',
      async (before, after, label, sentence) => {
        const settings = { ...friendsOnly, visibility: before };
        vi.mocked(api.sharing.choices).mockResolvedValue(settings);
        await render();
        let read!: (settings: SharingSettings) => void;
        vi.mocked(api.sharing.choices).mockReturnValue(new Promise((done) => (read = done)));
        vi.mocked(api.sharing.updateChoices).mockRejectedValueOnce(lost);
        await act(async () => radio(after).click());
        await confirm();
        // Until the server has said which one applies, neither is claimed.
        expect(badge()).toBeUndefined();
        expect(unchanged()).toBeUndefined();

        await act(async () => read({ ...settings, visibility: after }));
        expect(badge()).toBe(label);
        expect(radio(after).checked).toBe(true);
        expect(toastText()).toContain('Your profile is');
        expect(container.querySelector('.inline-error')).toBeNull();
        await act(async () => radio('followers').click());
        expect(unchanged()).toContain(sentence);
      },
    );

    it('goes back to the saved choice when the server refused the change', async () => {
      await render();
      vi.mocked(api.sharing.updateChoices).mockRejectedValueOnce(new Error('Not now.'));
      await act(async () => radio('public').click());
      await confirm();
      expect(badge()).toBe('Friends only');
      expect(radio('followers').checked).toBe(true);
      expect(container.querySelector('.inline-error')?.textContent).toBe('Not now.');
      expect(toastElement()).toBeNull();
    });

    it('claims nothing until the choices can be read again', async () => {
      await render();
      vi.mocked(api.sharing.updateChoices).mockRejectedValueOnce(lost);
      vi.mocked(api.sharing.choices).mockRejectedValueOnce(lost);
      await act(async () => radio('public').click());
      await confirm();
      expect(badge()).toBeUndefined();
      expect(container.querySelector('.sharing-visibility')).toBeNull();
      expect(container.querySelector('[role="alert"]')?.textContent).toContain(
        'Cannot reach the server.',
      );

      vi.mocked(api.sharing.choices).mockResolvedValue({ ...friendsOnly, visibility: 'public' });
      await act(async () => button('Try again')!.click());
      expect(badge()).toBe('Public');
      expect(radio('public').checked).toBe(true);
    });
  });

  it('goes back to the saved choice when the page is left without confirming', async () => {
    const show = (shown: boolean) =>
      act(async () =>
        root.render(
          <PanelShown.Provider value={shown}>
            <ProfileSharingPanel />
          </PanelShown.Provider>,
        ),
      );
    await show(true);
    await act(async () => radio('private').click());
    expect(radio('private').checked).toBe(true);
    await show(false);
    await show(true);
    expect(radio('followers').checked).toBe(true);
    expect(container.querySelector('.sharing-start')).toBeNull();
    expect(api.sharing.updateChoices).not.toHaveBeenCalled();
  });

  it('shows the saved message in a toast that clears itself', async () => {
    await render();
    await act(async () => radio('public').click());
    await act(async () => button('Make my profile public')!.click());

    expect(toastText()).toContain('Your profile is public to every member who shares.');
    await act(async () => vi.advanceTimersByTime(TOAST_MS.standard));
    expect(toastElement()).toBeNull();
  });
});

it('saves online status and live workouts separately and previews what friends see', async () => {
  await render();
  const section = container.querySelector('.sharing-live')!;
  const toggle = (label: string) =>
    section.querySelector<HTMLButtonElement>(`[role="switch"][aria-label="${label}"]`)!;
  const preview = () => section.querySelector('.sharing-live-preview .friend-status')?.textContent;
  expect(section.querySelector('h3')?.textContent).toBe('Live activity');
  expect(toggle('Online status').getAttribute('aria-checked')).toBe('true');
  expect(toggle('Live workouts').getAttribute('aria-checked')).toBe('true');
  expect(preview()).toBe('Active now');

  await act(async () => toggle('Online status').click());
  expect(api.sharing.updateChoices).toHaveBeenLastCalledWith({
    ...choicesOf(friendsOnly),
    share_online_status: false,
  });
  expect(toggle('Online status').getAttribute('aria-checked')).toBe('false');
  expect(preview()).toBe('No live activity');

  const now = Date.now();
  writeActiveWorkoutDraft({
    version: 1,
    startedAt: now - 60_000,
    updatedAt: now,
    inactiveFinishAt: now + 3_600_000,
    name: 'Leg day',
    workoutDate: '2026-10-25',
    category: 'lower',
    notes: '',
    movements: [],
  });
  await act(async () => toggle('Live workouts').click());
  expect(api.sharing.updateChoices).toHaveBeenLastCalledWith({
    ...choicesOf(friendsOnly),
    share_online_status: false,
    share_live_workouts: false,
  });
  expect(preview()).toBe('No live activity');
  await act(async () => toggle('Live workouts').click());
  expect(preview()).toBe('Working out · Leg day');
  clearActiveWorkoutDraft();
});

it('keeps body measurements private until they are switched on', async () => {
  await render();
  const toggle = container.querySelector<HTMLButtonElement>(
    '[role="switch"][aria-label="Body measurements"]',
  )!;
  expect(toggle.getAttribute('aria-checked')).toBe('false');
  await act(async () => toggle.click());
  expect(api.sharing.updateChoices).toHaveBeenLastCalledWith({
    ...choicesOf(friendsOnly),
    share_body_sizes: true,
  });
  expect(toggle.getAttribute('aria-checked')).toBe('true');
});

function choicesOf(settings: SharingSettings): SharingChoices {
  const choices: Partial<SharingSettings> = { ...settings };
  delete choices.pending_requests;
  return choices as SharingChoices;
}
