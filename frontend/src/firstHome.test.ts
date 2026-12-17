// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from './api';
import { rememberUser } from './deviceAccount';
import {
  finishFirstHome,
  firstHomePainted,
  showFirstDashboard,
  startFirstHome,
  takeFirstLayout,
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
};

beforeEach(() => {
  rememberUser(owner);
  vi.clearAllMocks();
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
  expect(reads.previewDashboard).toHaveBeenCalledExactlyOnceWith(initialHistoryStart());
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
  await vi.advanceTimersByTimeAsync(10_000);
  await full;
  expect(show).not.toHaveBeenCalled();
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
