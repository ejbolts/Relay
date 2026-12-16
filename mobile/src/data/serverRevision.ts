import { useSyncExternalStore } from 'react';
import { sessionEpoch } from '../session/sessionEpoch';

// Latest server X-Workout-Revision observed for the active session, bound to sessionEpoch so a
// late reply from a previous account never leaks into the next one. Separate from api.ts (like
// requestOutcome.ts) so consumers never break partial data/api mocks in tests.

export interface RevisionObservationMeta {
  /** True when the revision came from this device's own write response (avoid self-echo refetch). */
  fromLocalWrite?: boolean;
}

let observed: { epoch: number; revision: string } | null = null;
/** When the current session last heard the revision, changed or not. */
let heard: { epoch: number; at: number } | null = null;
const listeners = new Set<(revision: string, meta?: RevisionObservationMeta) => void>();
const storeListeners = new Set<() => void>();

/** Latest server training revision observed in the current session, or null. */
export function latestServerRevision(): string | null {
  return observed && observed.epoch === sessionEpoch() ? observed.revision : null;
}

/** When the current session last heard the server's revision (changed or not), or 0. */
export function revisionHeardAt(): number {
  return heard && heard.epoch === sessionEpoch() ? heard.at : 0;
}

/** Subscribes to newly observed server training revisions in the current session. */
export function onServerRevision(
  listener: (revision: string, meta?: RevisionObservationMeta) => void,
): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const subscribeStore = (listener: () => void) => {
  storeListeners.add(listener);
  return () => void storeListeners.delete(listener);
};

/** React hook returning the latest observed training revision for the active session. */
export function useObservedTrainingRevision(): string | null {
  return useSyncExternalStore(subscribeStore, latestServerRevision, () => null);
}

/** Records a server revision reported by an HTTP header, snapshot payload, or presence event. */
export function reportServerRevision(
  revision: string | null | undefined,
  requestEpoch: number = sessionEpoch(),
  meta?: RevisionObservationMeta,
): void {
  const cleaned = revision?.trim();
  if (!cleaned || sessionEpoch() !== requestEpoch) return;
  heard = { epoch: requestEpoch, at: Date.now() };
  if (observed?.epoch === requestEpoch && observed.revision === cleaned) return;
  observed = { epoch: requestEpoch, revision: cleaned };
  listeners.forEach((listener) => listener(cleaned, meta));
  storeListeners.forEach((listener) => listener());
}
