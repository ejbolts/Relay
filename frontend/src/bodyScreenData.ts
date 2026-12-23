import { api } from './api';
import type { BodySizeLog } from './bodySizes';
import {
  peekLatestRevisionCached,
  peekRevisionCached,
  readRevisionCached,
  rememberRevisionCached,
} from './revisionReadCache';
import type { BodyWeightGoal } from './types';

/**
 * Body's own reads: weight goals and body measurements (sizes). Everything else on Body comes
 * from the training data the app opens with, so without these Body would open with "Weight goal
 * –" and an empty measurements card that fills in and pushes the cards below it down.
 *
 * The app reads them ahead (this device's saved copies first, then the server once the opening
 * reads are done), so Body opens with them in place and only checks them again.
 */
export const BODY_GOALS_KEY = 'body-weight-goals';
export const BODY_SIZES_KEY = 'body-sizes';

export const readBodyWeightGoals = (revision: unknown, force = false) =>
  readRevisionCached(BODY_GOALS_KEY, revision, () => api.listBodyWeightGoals(), { force });

export const readBodySizes = (revision: unknown, force = false) =>
  readRevisionCached(BODY_SIZES_KEY, revision, () => api.listBodySizes(), { force });

/** The goals to show at once: read at `revision`, or else the latest copy known here. */
export function shownBodyWeightGoals(revision: unknown): BodyWeightGoal[] | undefined {
  return (
    peekRevisionCached<BodyWeightGoal[]>(BODY_GOALS_KEY, revision) ??
    peekLatestRevisionCached<BodyWeightGoal[]>(BODY_GOALS_KEY)
  );
}

/** The measurements to show at once: read at `revision`, or else the latest copy known here. */
export function shownBodySizes(revision: unknown): BodySizeLog[] | undefined {
  return (
    peekRevisionCached<BodySizeLog[]>(BODY_SIZES_KEY, revision) ??
    peekLatestRevisionCached<BodySizeLog[]>(BODY_SIZES_KEY)
  );
}

/** Keeps the measurements just changed here as the latest copy, until the next read. */
export function rememberBodySizes(logs: BodySizeLog[]): void {
  rememberRevisionCached(BODY_SIZES_KEY, logs, { replace: true });
}

/** Puts this device's saved copies in memory, so Body can show them on its first frame. */
export async function primeBodyScreenFromDevice(): Promise<void> {
  const [goals, sizes] = await Promise.all([
    api.saved.bodyWeightGoals().catch(() => null),
    api.saved.bodySizes().catch(() => null),
  ]);
  // A server answer that arrived meanwhile is kept.
  if (goals) rememberRevisionCached(BODY_GOALS_KEY, goals);
  if (sizes) rememberRevisionCached(BODY_SIZES_KEY, sizes);
}

/** Reads Body's data ahead of a visit; failures are left for Body's own read to report. */
export function prefetchBodyScreen(revision: unknown): void {
  void readBodyWeightGoals(revision).catch(() => undefined);
  void readBodySizes(revision).catch(() => undefined);
}
