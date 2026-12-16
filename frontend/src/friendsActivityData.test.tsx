// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { useFriendRequestCount, useOpenFeedbackCount } from './friendsActivityData';
import { setOpeningSettled } from './openingSettled';

afterEach(() => {
  setOpeningSettled(false);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Home friend and feedback counts', () => {
  it('refreshes request counts on return to Today and window focus, and clears private counts', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const choices = vi.spyOn(api.sharing, 'choices').mockResolvedValue({
      visibility: 'followers',
      pending_requests: 2,
      share_notes: false,
      share_body_weight: false,
      share_body_sizes: false,
      share_goals: false,
      share_machine_photos: false,
      share_online_status: true,
      share_live_workouts: true,
    });
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    function Badge({ active }: { active: boolean }) {
      return <span>{useFriendRequestCount(active, true)}</span>;
    }
    try {
      await act(async () => root.render(<Badge active />));
      expect(container.textContent).toBe('2');
      await act(async () => root.render(<Badge active={false} />));
      const settings = await api.sharing.choices();
      choices.mockResolvedValue({ ...settings, pending_requests: 0 });
      await act(async () => root.render(<Badge active />));
      expect(container.textContent).toBe('0');
      choices.mockResolvedValue({ ...settings, pending_requests: 3 });
      await act(async () => window.dispatchEvent(new Event('focus')));
      expect(container.textContent).toBe('3');
      choices.mockResolvedValue({ ...settings, visibility: 'private', pending_requests: 3 });
      await act(async () => window.dispatchEvent(new Event('focus')));
      expect(container.textContent).toBe('0');
    } finally {
      await act(async () => root.unmount());
      container.remove();
    }
    const calls = choices.mock.calls.length;
    window.dispatchEvent(new Event('focus'));
    expect(choices).toHaveBeenCalledTimes(calls);
  });

  it('counts open feedback for administrators only', async () => {
    const summary = vi.spyOn(api.admin, 'feedbackSummary').mockResolvedValue({ open: 4 });
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    function Badge({ isAdmin }: { isAdmin: boolean }) {
      return <span>{useOpenFeedbackCount(true, isAdmin)}</span>;
    }
    try {
      await act(async () => root.render(<Badge isAdmin={false} />));
      expect(container.textContent).toBe('0');
      expect(summary).not.toHaveBeenCalled();
      await act(async () => root.render(<Badge isAdmin />));
      // Home's opening reads come first.
      expect(summary).not.toHaveBeenCalled();
      await act(async () => setOpeningSettled(true));
      expect(container.textContent).toBe('4');
      summary.mockResolvedValue({ open: 1 });
      await act(async () => window.dispatchEvent(new Event('focus')));
      expect(container.textContent).toBe('1');
    } finally {
      await act(async () => root.unmount());
      container.remove();
      summary.mockRestore();
    }
  });
});
