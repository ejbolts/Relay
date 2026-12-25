import { captureAccountCacheScope, type AccountCacheScope } from './accountCacheScope';
import { offerSavedAnswer } from './confirmedAnswers';
import {
  clearOffline,
  confirmOffline,
  deleteOffline,
  readOffline,
  writeOffline,
  type SavedCopy,
} from './offlineStore';
import type { DashboardData, TrackedWorkout } from './types';

export const WORKOUT_CACHE_KEY = 'workouts-v2';
export const DASHBOARD_CACHE_KEY = 'dashboard-v2';
/** Unencrypted snapshots written by earlier releases. */
const LEGACY_CACHE_KEYS = ['workouts-v1', 'dashboard-v1'];

export interface CachedWorkoutSnapshot {
  revision: string;
  workouts: TrackedWorkout[];
  /** The oldest workout date the snapshot covers. */
  since: string;
}

let legacyRemoved = false;

async function readAccountCopy<T>(key: string): Promise<SavedCopy<T> | null> {
  const scope = captureAccountCacheScope();
  const owner = scope.owner;
  if (!owner) return null;
  const saved = await readOffline<T>(key, owner);
  if (!saved || !scope.isCurrent()) return null;
  // A copy shown first: a "not modified" answer for it hands back this same object.
  offerSavedAnswer(key, owner, saved.tag, saved.value);
  return saved;
}

async function writeAccountValue(
  key: string,
  value: unknown,
  scope: AccountCacheScope,
  savedAt?: number,
): Promise<void> {
  const owner = scope.owner;
  if (!owner || !scope.isCurrent()) return;
  if (!legacyRemoved) {
    legacyRemoved = true;
    await deleteOffline(LEGACY_CACHE_KEYS);
  }
  await writeOffline(key, value, owner, scope.isCurrent, false, null, savedAt);
}

function isWorkoutSnapshot(value: unknown): value is CachedWorkoutSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const snapshot = value as Partial<CachedWorkoutSnapshot>;
  return (
    typeof snapshot.revision === 'string' &&
    typeof snapshot.since === 'string' &&
    Array.isArray(snapshot.workouts)
  );
}

/** The saved workouts, with when the server was asked for them. */
export async function readWorkoutCopy(): Promise<SavedCopy<CachedWorkoutSnapshot> | null> {
  const copy = await readAccountCopy<CachedWorkoutSnapshot>(WORKOUT_CACHE_KEY);
  return copy && isWorkoutSnapshot(copy.value) ? copy : null;
}

export async function readWorkoutCache(): Promise<CachedWorkoutSnapshot | null> {
  return (await readWorkoutCopy())?.value ?? null;
}

export async function writeWorkoutCache(
  snapshot: CachedWorkoutSnapshot,
  scope = captureAccountCacheScope(),
  /** When the server was asked for it. */
  savedAt?: number,
): Promise<void> {
  return writeAccountValue(WORKOUT_CACHE_KEY, snapshot, scope, savedAt);
}

/** Notes that the server, asked at `savedAt`, was still at the snapshot's revision. */
export async function confirmWorkoutCache(savedAt: number, scope: AccountCacheScope) {
  if (scope.owner && scope.isCurrent())
    await confirmOffline(WORKOUT_CACHE_KEY, scope.owner, savedAt);
}

export async function readDashboardCache(): Promise<DashboardData | null> {
  return (await readAccountCopy<DashboardData>(DASHBOARD_CACHE_KEY))?.value ?? null;
}

export async function writeDashboardCache(
  dashboard: DashboardData,
  scope = captureAccountCacheScope(),
): Promise<void> {
  return writeAccountValue(DASHBOARD_CACHE_KEY, dashboard, scope);
}

/** Removes every saved record and its key. Used on sign-out and when the account changes. */
export async function clearWorkoutCache(): Promise<void> {
  return clearOffline();
}

/** Cached workouts from `since` onwards, whatever their revision, when the cache reaches that far. */
export function cachedWorkoutsSince(
  cached: CachedWorkoutSnapshot | null,
  since: string,
): TrackedWorkout[] | null {
  if (!cached || cached.since > since) return null;
  return cached.workouts.filter((workout) => workout.workout_date >= since);
}

/** Cached workouts from `since` onwards, when the cache is current and reaches back that far. */
export function cachedWorkoutsForRevision(
  cached: CachedWorkoutSnapshot | null,
  revision: string,
  since: string,
): TrackedWorkout[] | null {
  return cached?.revision === revision ? cachedWorkoutsSince(cached, since) : null;
}
