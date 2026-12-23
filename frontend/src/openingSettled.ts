// Whether the app's opening reads have settled. Reads that nothing on Home needs, such as an
// administrator's counts, wait for it so they don't compete with Home's reads on a slow link.
import { useSyncExternalStore } from 'react';

let settled = false;
const listeners = new Set<() => void>();

/** Set by the app when its opening refresh finishes, and cleared when it closes. */
export function setOpeningSettled(next: boolean): void {
  if (settled === next) return;
  settled = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const current = () => settled;

/** True once the app's opening reads have settled. */
export function useOpeningSettled(): boolean {
  return useSyncExternalStore(subscribe, current, current);
}
