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
  painted: Promise<void>;
  release: () => void;
}

let opening: FirstHome | undefined;

/** No saved copy to open. Use the connection for Home while the signed-in code downloads.
 * Start only after session reconciliation and its revision, just like the normal first refresh. */
export function startFirstHome(
  userId: string,
  api: {
    previewDashboard: (start: string) => Promise<DashboardData>;
    getHomeLayout: () => Promise<HomeLayout>;
  },
) {
  const scope = captureAccountCacheScope();
  if (scope.owner !== userId || opening) return;
  const date = localDate();
  const start = initialHistoryStart();
  const dashboard = api.previewDashboard(start);
  const layout = api.getHomeLayout();
  let release!: () => void;
  const painted = new Promise<void>((resolve) => {
    release = resolve;
  });
  const visit = { scope, date, start, dashboard, layout, painted, release };
  opening = visit;
  // A failure is handled by the usual reads. Don't hold up recovery or leave a rejected
  // promise unhandled if the app file fails, the page is hidden or the account changes.
  const timeout = setTimeout(() => finishFirstHome(visit), 10_000);
  void painted.then(() => clearTimeout(timeout));
  void dashboard.catch(() => finishFirstHome(visit));
  void layout.catch(() => {});
}

export function finishFirstHome(visit = opening) {
  if (!visit || opening !== visit) return;
  opening = undefined;
  visit.release();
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
  const data = await Promise.race([dashboard.catch(() => null), visit.painted.then(() => null)]);
  if (!data || opening !== visit || !visit.scope.isCurrent() || visit.date !== localDate()) return;
  show(data);
  await visit.painted;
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
