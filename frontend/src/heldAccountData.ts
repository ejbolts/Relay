// Changes one account left unsent on a device, set aside while another account uses it, for the
// stores that keep a single queue with its owner: body check-ins and reactions, on the web
// (localStorage) and in the app (the phone's key-value store). Finished workouts follow the same
// rule in finishedWorkoutQueue.ts.

/** The device storage a queue is kept in. */
export interface HeldAccountStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The most accounts whose queue is kept per store; past it the longest-held goes. */
export const MAX_HELD_ACCOUNTS = 10;

interface Held {
  /** When it was set aside, in epoch milliseconds. */
  at: number;
  /** The queue exactly as it was stored. */
  value: string;
}

/** Where other accounts' copies of the queue stored under `key` wait. */
export const heldAccountDataKey = (key: string) => `${key}.held`;

function owner(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as { owner?: unknown } | null;
    return saved && typeof saved.owner === 'string' && saved.owner ? saved.owner : null;
  } catch {
    return null;
  }
}

function readHeld(storage: HeldAccountStorage, key: string): Record<string, Held> {
  try {
    const saved = JSON.parse(storage.getItem(heldAccountDataKey(key)) ?? 'null') as unknown;
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    return Object.fromEntries(
      Object.entries(saved as Record<string, Partial<Held>>).filter(
        ([, item]) => item && typeof item.value === 'string' && typeof item.at === 'number',
      ),
    ) as Record<string, Held>;
  } catch {
    return {};
  }
}

function writeHeld(storage: HeldAccountStorage, key: string, held: Record<string, Held>): boolean {
  const kept = Object.entries(held)
    .sort(([, left], [, right]) => right.at - left.at)
    .slice(0, MAX_HELD_ACCOUNTS);
  try {
    if (kept.length)
      storage.setItem(heldAccountDataKey(key), JSON.stringify(Object.fromEntries(kept)));
    else storage.removeItem(heldAccountDataKey(key));
    return true;
  } catch {
    return false;
  }
}

/**
 * Sets the stored queue aside for its own account, leaving `key` empty. A queue with no readable
 * owner can't be claimed by anyone, so it is dropped, as is one storage has no room to set aside.
 */
function setAside(storage: HeldAccountStorage, key: string, raw: string, now: number): void {
  const account = owner(raw);
  // Set aside before it leaves the store, so a failed write never loses it without cause.
  if (account)
    writeHeld(storage, key, { ...readHeld(storage, key), [account]: { at: now, value: raw } });
  storage.removeItem(key);
}

/**
 * Sets aside whatever account's queue is stored under `key`, before the device is cleared for
 * another account signing in. It waits for its own account's next sign-in here.
 */
export function holdAccountData(
  storage: HeldAccountStorage | null,
  key: string,
  now = Date.now(),
): void {
  if (!storage) return;
  try {
    const raw = storage.getItem(key);
    if (raw) setAside(storage, key, raw, now);
  } catch {
    // Storage is unavailable: nothing can be set aside.
  }
}

/**
 * Leaves `key` holding only `account`'s queue. Another account's is set aside, never deleted, and
 * comes back when that account next signs in here; this account's own comes back now. Nothing
 * reading `key` can then show or send another account's changes.
 */
export function keepAccountDataFor(
  storage: HeldAccountStorage | null,
  key: string,
  account: string,
  now = Date.now(),
): void {
  if (!storage) return;
  try {
    let raw = storage.getItem(key);
    if (raw && owner(raw) !== account) {
      setAside(storage, key, raw, now);
      raw = null;
    }
    const held = readHeld(storage, key);
    const mine = held[account];
    if (!mine) return;
    // What this account has queued since wins over an older copy that was set aside.
    if (!raw) storage.setItem(key, mine.value);
    const rest = { ...held };
    delete rest[account];
    writeHeld(storage, key, rest);
  } catch {
    // Storage is unavailable: the queue stays as it is.
  }
}

/**
 * Removes `account`'s queue, stored under `key` or set aside, once the account is deleted: it never
 * signs in here again. Every other account's stays.
 */
export function forgetAccountData(storage: HeldAccountStorage, key: string, account: string): void {
  if (owner(storage.getItem(key)) === account) storage.removeItem(key);
  const { [account]: gone, ...rest } = readHeld(storage, key);
  if (gone) writeHeld(storage, key, rest);
}
