// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from './api';
import { rememberUser } from './deviceAccount';
import {
  finishFirstHome,
  firstHomePainted,
  OPENING_READS,
  OPENING_READS_GRACE_MS,
  showFirstDashboard,
  startFirstHome,
  takeFirstLayout,
  takeOpeningRead,
  waitForFirstHome,
} from './firstHome';
import { initialHistoryStart } from './historyWindow';
import type { HomeLayout } from './homeLayout';
import type { DashboardData, User } from './types';

const dashboard = { total_cardio_sessions: 7 } as DashboardData;
const layout = { order: ['records'] } as HomeLayout;
const owner = { id: 'one', display_name: 'Sample' } as User;
const reads = {
  previewDashboard: vi.fn(async () => dashboard),
  getHomeLayout: vi.fn(async () => layout),
  openingRead: vi.fn<(path: string) => Promise<unknown>>(async () => ({})),
};

beforeEach(() => {
  rememberUser(owner);
  vi.clearAllMocks();
  reads.openingRead.mockImplementation(async () => ({}));
});
afterEach(() => {
  finishFirstHome();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('reads the layout once and shows real totals before background reads and the full refresh', async () => {
  expect(waitForFirstHome('/api/exercises')).toBeUndefined();
  startFirstHome('one', reads);
  startFirstHome('one', reads);
  expect(reads.previewDashboard).toHaveBeenCalledExactlyOnceWith(
    initialHistoryStart(),
    expect.any(AbortSignal),
  );
  expect(reads.getHomeLayout).toHaveBeenCalledTimes(1);
  expect(await takeFirstLayout()).toBe(layout);
  expect(takeFirstLayout()).toBeUndefined();
  expect(waitForFirstHome('/api/auth/me')).toBeUndefined();
  expect(waitForFirstHome('/api/active-workout')).toBeUndefined();
  expect(waitForFirstHome('/api/sharing/feed?limit=5')).toBeInstanceOf(Promise);
  expect(waitForFirstHome('/api/admin/password-reset-requests')).toBeInstanceOf(Promise);
  const send = vi.fn();
  const background = waitForFirstHome('/api/sharing/timeline?offset=0')!.then(send);
  const show = vi.fn();
  const refresh = vi.fn();
  const full = showFirstDashboard(initialHistoryStart(), show).then(refresh);
  await vi.waitFor(() => expect(show).toHaveBeenCalledWith(dashboard));
  expect(send).not.toHaveBeenCalled();
  expect(refresh).not.toHaveBeenCalled();
  firstHomePainted(async () => {});
  await Promise.all([background, full]);
  expect(refresh).toHaveBeenCalledOnce();
  expect(send).toHaveBeenCalledOnce();
});

it('does not give a preview or a queued request to another account', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  startFirstHome('one', reads);
  const show = vi.fn();
  const showing = showFirstDashboard(initialHistoryStart(), show);
  // A direct GET, so the request is already queued when the account changes. (The bell's
  // notifications read first checks this device's saved copy, so it is not direct.)
  const pending = api.admin.feedbackSummary();
  rememberUser({ ...owner, id: 'two' });
  expect(takeFirstLayout()).toBeUndefined();
  expect(takeOpeningRead('/api/training-blocks')).toBeUndefined();
  expect(waitForFirstHome('/api/exercises')).toBeUndefined();
  finishFirstHome();
  await showing;
  expect(show).not.toHaveBeenCalled();
  await expect(pending).rejects.toMatchObject({ code: 'account_changed' });
  expect(fetch).not.toHaveBeenCalled();
});

it('unblocks the normal refresh on failure or a stalled preview', async () => {
  const show = vi.fn();
  reads.previewDashboard.mockRejectedValueOnce(new Error('offline'));
  startFirstHome('one', reads);
  await showFirstDashboard(initialHistoryStart(), show);
  expect(waitForFirstHome('/api/exercises')).toBeUndefined();
  vi.useFakeTimers();
  reads.previewDashboard.mockReturnValueOnce(new Promise(() => {}));
  startFirstHome('one', reads);
  const full = showFirstDashboard(initialHistoryStart(), show);
  const [, stalled] = reads.previewDashboard.mock.lastCall as unknown as [string, AbortSignal];
  expect(stalled.aborted).toBe(false);
  await vi.advanceTimersByTimeAsync(10_000);
  await full;
  expect(show).not.toHaveBeenCalled();
  // The usual reads ask for the dashboard now, so the preview does not go on asking beside them.
  expect(stalled.aborted).toBe(true);
  expect(waitForFirstHome('/api/exercises')).toBeUndefined();
});

it('requests compact only for the preview and leaves the full dashboard request unchanged', async () => {
  const fetch = vi.fn<(path: string) => Promise<Response>>(async () => Response.json(dashboard));
  vi.stubGlobal('fetch', fetch);
  const start = initialHistoryStart();
  await api.previewDashboard(start);
  await api.dashboard(start);
  const queries = fetch.mock.calls.map(([path]) => new URL(path, location.origin).searchParams);
  expect(queries.map((query) => query.get('compact'))).toEqual(['1', null]);
  expect(queries.map((query) => query.get('calendar_start'))).toEqual([start, start]);
});

it("hands each opening read to the app's own read once, and shows Home once they have answered", async () => {
  const fetch = vi.fn(async () => Response.json({ weekly_muscle_set_goal: 12 }));
  vi.stubGlobal('fetch', fetch);
  let answer!: (value: unknown) => void;
  const preferences = new Promise((resolve) => {
    answer = resolve;
  });
  reads.openingRead.mockImplementation(async (path: string) =>
    path === '/api/training-preferences' ? preferences : {},
  );
  startFirstHome('one', reads);
  expect(reads.openingRead.mock.calls.map(([path]) => path)).toEqual(OPENING_READS);
  const show = vi.fn();
  void showFirstDashboard(initialHistoryStart(), show);
  // The preview has answered, but the preferences have not.
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(show).not.toHaveBeenCalled();
  const read = api.getTrainingPreferences();
  answer({ weekly_muscle_set_goal: 9 });
  await vi.waitFor(() => expect(show).toHaveBeenCalledWith(dashboard));
  expect(await read).toEqual({ weekly_muscle_set_goal: 9 });
  expect(fetch).not.toHaveBeenCalled();
  // Only once: a later read asks the server, as do reads that are not opening reads.
  expect(await api.getTrainingPreferences()).toEqual({ weekly_muscle_set_goal: 12 });
  expect(fetch).toHaveBeenCalledOnce();
  expect(takeOpeningRead('/api/exercises')).toBeUndefined();
  // Home has painted: the remaining early answers are dropped, not handed out later.
  firstHomePainted(async () => {});
  await vi.waitFor(() => expect(waitForFirstHome('/api/exercises')).toBeUndefined());
  expect(takeOpeningRead('/api/workout-types')).toBeUndefined();
});

it('shows the preview without waiting long for an opening read that is slow to answer', async () => {
  vi.useFakeTimers();
  reads.openingRead.mockReturnValue(new Promise(() => {}));
  startFirstHome('one', reads);
  const show = vi.fn();
  void showFirstDashboard(initialHistoryStart(), show);
  await vi.advanceTimersByTimeAsync(OPENING_READS_GRACE_MS - 1);
  expect(show).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(show).toHaveBeenCalledWith(dashboard);
});
