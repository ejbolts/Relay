import { captureAccountCacheScope, type AccountCacheScope } from './accountCacheScope';
import { initialHistoryStart } from './historyWindow';
import type { HomeLayout } from './homeLayout';
import type { DashboardData } from './types';
import { localDate } from './utils';

interface FirstHome {
  scope: AccountCacheScope;
  date: string;
  start: string;
  dashboard?: Promise<DashboardData>;
  layout?: Promise<HomeLayout>;
  /** Early answers for OPENING_READS, each handed to the first read that asks for it. */
  reads: Map<string, Promise<unknown>>;
  /** Settles once every opening read has answered or failed. */
  readsDone: Promise<unknown>;
  painted: Promise<void>;
  release: () => void;
  /** Ends the preview: nothing shows it once the usual reads have taken over. */
  endPreview: () => void;
}

let opening: FirstHome | undefined;

/**
 * Small reads the signed-in app makes as soon as it mounts, which decide which cards Home shows
 * and what they say. Asked for with the preview while the app file downloads, so Home paints
 * whole instead of adding cards a round trip later and pushing the ones below them down.
 */
export const OPENING_READS = [
  '/api/training-blocks',
  '/api/training-preferences',
  '/api/workout-types',
  '/api/workout-type-exercises',
];

/** No saved copy to open. Use the connection for Home while the signed-in code downloads.
 * Start only after session reconciliation and its revision, just like the normal first refresh. */
export function startFirstHome(
  userId: string,
  api: {
    previewDashboard: (start: string, signal: AbortSignal) => Promise<DashboardData>;
    getHomeLayout: () => Promise<HomeLayout>;
    /** A plain GET through the usual request, which keeps its account and session checks. */
    openingRead: (path: string) => Promise<unknown>;
  },
) {
  const scope = captureAccountCacheScope();
  if (scope.owner !== userId || opening) return;
  const date = localDate();
  const start = initialHistoryStart();
  const preview = new AbortController();
  const endPreview = () => preview.abort(new Error('Home no longer needs its preview.'));
  const dashboard = api.previewDashboard(start, preview.signal);
  const layout = api.getHomeLayout();
  // Started before `opening` is set, so these requests cannot take their own answers.
  const reads = new Map(OPENING_READS.map((path) => [path, api.openingRead(path)]));
  const readsDone = Promise.allSettled(reads.values());
  let release!: () => void;
  const painted = new Promise<void>((resolve) => {
    release = resolve;
  });
  const visit = {
    scope,
    date,
    start,
    dashboard,
    layout,
    reads,
    readsDone,
    painted,
    release,
    endPreview,
  };
  opening = visit;
  // A failure is handled by the usual reads. Don't hold up recovery or leave a rejected
  // promise unhandled if the app file fails, the page is hidden or the account changes.
  const timeout = setTimeout(() => finishFirstHome(visit), 10_000);
  void painted.then(() => clearTimeout(timeout));
  void dashboard.catch(() => finishFirstHome(visit));
  void layout.catch(() => {});
}

/** The early answer for an opening read, once. Afterwards, or for another account, the caller
 * asks the server itself. A failed early read fails that caller, as its own request would. */
export function takeOpeningRead(path: string) {
  if (!opening?.scope.isCurrent()) return;
  const read = opening.reads.get(path);
  opening.reads.delete(path);
  return read;
}

export function finishFirstHome(visit = opening) {
  if (!visit || opening !== visit) return;
  opening = undefined;
  visit.release();
  visit.endPreview();
}

export function firstHomePainted(afterPaint: () => Promise<void>) {
  const visit = opening;
  if (visit) void afterPaint().then(() => finishFirstHome(visit));
}

/** Show totals as soon as possible, but leave revision and offline bookkeeping to the
 * ordinary full refresh. A timeout or failed preview must never hold that refresh up. */
export async function showFirstDashboard(start: string, show: (data: DashboardData) => void) {
  const visit = opening;
  if (!visit?.dashboard || visit.start !== start || !visit.scope.isCurrent()) return;
  const dashboard = visit.dashboard;
  visit.dashboard = undefined;
  const data = await Promise.race([
    withOpeningReads(visit, dashboard).catch(() => null),
    visit.painted.then(() => null),
  ]);
  if (!data || opening !== visit || !visit.scope.isCurrent() || visit.date !== localDate()) return;
  show(data);
  await visit.painted;
}

/** How much longer than the preview Home waits for the opening reads. */
export const OPENING_READS_GRACE_MS = 1000;

/** The preview, once the opening reads have answered too. They were asked for with it and are
 * much smaller, so this rarely waits, and Home then shows its block, targets and types with the
 * totals. A slow read gets a moment, then its card arrives late as it always did. */
async function withOpeningReads(visit: FirstHome, dashboard: Promise<DashboardData>) {
  const data = await dashboard;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const grace = new Promise((resolve) => {
    timer = setTimeout(resolve, OPENING_READS_GRACE_MS);
  });
  await Promise.race([visit.readsDone, grace]);
  clearTimeout(timer);
  return data;
}

export function takeFirstLayout() {
  if (!opening?.scope.isCurrent()) return;
  const result = opening.layout;
  opening.layout = undefined;
  return result;
}

/** Only background GETs wait. Session checks, sync, writes and direct navigation stay live. */
const background = new Set([
  '/api/workouts/snapshot',
  '/api/personal-records',
  '/api/body-measurements',
  '/api/exercises',
  '/api/exercise-history-baselines',
  '/api/progress',
  '/api/sharing/timeline',
  '/api/sharing/friends',
  '/api/sharing/feed',
  '/api/sharing/notifications',
  '/api/tips',
  '/api/app-notices',
  '/api/admin/feedback/summary',
  '/api/admin/password-reset-requests',
  '/api/admin/username-reminder-requests',
]);

export function waitForFirstHome(path: string) {
  if (opening && background.has(path.split('?')[0]) && opening.scope.isCurrent())
    return opening.painted;
}
