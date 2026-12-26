import type { ShownUnlock } from './profileUnlocks';

/**
 * The borders and badges this device has celebrated and the server does not know about yet, kept
 * per account. The server is told once, when the celebration ends or the app is hidden. If that
 * never arrives (the app was closed, or offline), the next check leaves these out and tells it.
 */
const storageKey = (account: string) => `relay:shown-unlocks:v1:${encodeURIComponent(account)}`;

/** Used instead of the device's storage while that cannot be written. */
const memory = new Map<string, ShownUnlock[]>();

function isShownUnlock(value: unknown): value is ShownUnlock {
  if (!value || typeof value !== 'object') return false;
  const { kind, key, unlocked_on } = value as Partial<ShownUnlock>;
  return (
    (kind === 'border' || kind === 'badge') &&
    typeof key === 'string' &&
    typeof unlocked_on === 'string'
  );
}

export function readShownUnlocks(account: string): ShownUnlock[] {
  const kept = memory.get(account);
  if (kept) return kept;
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(storageKey(account)) ?? '[]');
    return Array.isArray(saved) ? saved.filter(isShownUnlock) : [];
  } catch {
    return [];
  }
}

export function writeShownUnlocks(account: string, unlocks: ShownUnlock[]): void {
  const list = unlocks.map(({ kind, key, unlocked_on }) => ({ kind, key, unlocked_on }));
  try {
    if (list.length) window.localStorage.setItem(storageKey(account), JSON.stringify(list));
    else window.localStorage.removeItem(storageKey(account));
    memory.delete(account);
  } catch {
    memory.set(account, list);
  }
}
