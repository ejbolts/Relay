import * as SecureStore from 'expo-secure-store';

// The session token lives in the device's keychain or keystore, never in plain storage. Each is
// saved with the server it belongs to, so pointing the app at another server starts signed out.
const SESSION = 'relay.session';
// Sign-outs the server has not confirmed yet, one per session: a journal of numbered slots. The
// token is already gone from SESSION, so the app is signed out; these copies only let the app end
// each session on the server too, so its alerts stop. SecureStore can't list its keys, so the
// slots have fixed names that the app reads in turn: there is no index that could fail or be left
// behind. Earlier versions kept them all under LEGACY_PENDING.
const JOURNAL_SLOTS = 32;
const journalSlot = (slot: number) => `relay.sign-out-journal.${slot}`;
const LEGACY_PENDING = 'relay.pending-sign-out';

type Saved = { origin: string; token: string };

async function read(key: string, origin: string) {
  try {
    const saved = JSON.parse((await SecureStore.getItemAsync(key)) ?? 'null') as Saved | null;
    return saved?.origin === origin && saved.token ? saved.token : null;
  } catch {
    return null;
  }
}

const write = (key: string, origin: string, token: string) =>
  SecureStore.setItemAsync(key, JSON.stringify({ origin, token } satisfies Saved));

/**
 * Every change to the saved session runs in turn, so a read, compare and delete (or a sign-out's
 * read and delete) can't interleave with a sign-out or sign-in that changes the session between
 * its steps. A failed change doesn't hold up the ones after it.
 */
let changes: Promise<unknown> = Promise.resolve();
function inTurn<T>(change: () => Promise<T>): Promise<T> {
  const run = changes.then(change, change);
  changes = run.catch(() => undefined);
  return run;
}

/**
 * Moves on once when a change to the saved session begins and once when it ends: odd while one is
 * under way. A read compares it before and after, so it can tell whether the session it found is
 * still the one that was saved when it was asked for.
 */
let version = 0;
let inFlightToken: { origin: string; at: number; promise: Promise<string | null> } | null = null;
/**
 * The session read at `at`. Only this module changes the saved session, and every change moves
 * `version`, so while it hasn't moved the keychain needn't be read again (every request asks).
 */
let readToken: { origin: string; at: number; token: string | null } | null = null;
async function changeSession<T>(change: () => Promise<T>): Promise<T> {
  version += 1;
  inFlightToken = null;
  readToken = null;
  try {
    return await change();
  } finally {
    version += 1;
    inFlightToken = null;
    readToken = null;
  }
}

/** The saved session changed (signed out, or another account signed in) before it could be read. */
export class SessionChanged extends Error {
  constructor() {
    super('Your account changed before this could be sent. Try again.');
    this.name = 'SessionChanged';
  }
}

/**
 * The session saved at the moment of the call, bound to it: the moment is taken before any await,
 * and the read rejects with `SessionChanged` when the session changes (or was changing) before it
 * completes, so work asked for under one account is never sent as the next.
 */
export function sessionToken(origin: string): Promise<string | null> {
  const at = version;
  if (at % 2 === 1) return Promise.reject(new SessionChanged());
  if (readToken && readToken.origin === origin && readToken.at === at)
    return Promise.resolve(readToken.token);
  if (inFlightToken && inFlightToken.origin === origin && inFlightToken.at === at) {
    return inFlightToken.promise;
  }
  const promise = read(SESSION, origin)
    .then((token) => {
      if (version !== at) throw new SessionChanged();
      readToken = { origin, at, token };
      return token;
    })
    .finally(() => {
      if (inFlightToken?.promise === promise) inFlightToken = null;
    });
  inFlightToken = { origin, at, promise };
  return promise;
}
export const saveSessionToken = (origin: string, token: string) =>
  inTurn(() => changeSession(() => write(SESSION, origin, token)));
export const forgetSessionToken = () =>
  inTurn(() => changeSession(() => SecureStore.deleteItemAsync(SESSION)));

/**
 * What forgetting a refused session found: `forgotten` (it was the saved one), `other` (another
 * session is saved, so the refusal was an earlier account's) or `none` (nothing is saved, or it
 * couldn't be read).
 */
export type ForgetResult = 'forgotten' | 'other' | 'none';

/**
 * Forgets the saved session only while it is still `token`, and says what it found. A request
 * that was refused after another account signed in carries the old token; it mustn't delete the
 * new account's. A refusal of the token still saved clears it.
 */
export const forgetSessionTokenIf = (origin: string, token: string) =>
  inTurn(async (): Promise<ForgetResult> => {
    const saved = await read(SESSION, origin);
    // What is saved isn't what was read before: read it afresh from now on.
    if (readToken && readToken.token !== saved) readToken = null;
    if (saved === null) return 'none';
    if (saved !== token) return 'other';
    await changeSession(() => SecureStore.deleteItemAsync(SESSION));
    return 'forgotten';
  });

const isSaved = (item: unknown): item is Saved =>
  typeof (item as Saved | null)?.origin === 'string' && !!(item as Saved).token;

type Slot = { slot: number; item: Saved | null } | { slot: number; unreadable: true };

// Once a full scan has confirmed all 32 slots and the legacy key are readable and empty,
// foreground resumes and reconnects can skip 33 Keychain reads until the next local sign-out.
// The phone also notes it, so the next launch skips them too; a sign-out removes the note
// before it is journaled (and keeps the token when it can't).
let journalKnownEmpty = false;

interface JournalNote {
  /** True when the phone has noted the journal as empty. */
  read: () => boolean;
  /** Notes it as empty, or removes the note; false when that couldn't be saved. */
  write: (empty: boolean) => boolean;
}
let journalNote: JournalNote | null = null;
/** Where the phone keeps that note between launches (set by the app at start). */
export function keepJournalNote(note: JournalNote) {
  journalNote = note;
}
const journalNotedEmpty = () => journalNote?.read() === true;

async function readJournalSlot(slot: number): Promise<Slot> {
  let raw: string | null;
  try {
    raw = await SecureStore.getItemAsync(journalSlot(slot));
  } catch {
    return { slot, unreadable: true };
  }
  let item: unknown = null;
  try {
    item = JSON.parse(raw ?? 'null');
  } catch {
    // Corrupt: nothing can be sent for it, so the slot counts as free.
  }
  return { slot, item: isSaved(item) ? item : null };
}

/** Every journal slot: what it holds, null when empty, or unreadable for now. */
async function readJournal(): Promise<Slot[]> {
  return Promise.all(Array.from({ length: JOURNAL_SLOTS }, (_, slot) => readJournalSlot(slot)));
}

/**
 * Saves a sign-out in a free slot, never over one that holds (or might hold) another. True once
 * it is saved: from then on the app can always find it.
 */
async function journal(item: Saved, slots: Slot[]): Promise<boolean> {
  if (slots.some((entry) => 'item' in entry && entry.item?.token === item.token)) return true;
  for (const entry of slots) {
    if (!('item' in entry) || entry.item) continue;
    try {
      await SecureStore.setItemAsync(journalSlot(entry.slot), JSON.stringify(item));
      // Mark the slot occupied in memory so migrating multiple legacy items never overwrites it.
      entry.item = item;
      return true;
    } catch {
      // Try the next free slot.
    }
  }
  return false;
}

/** Moves sign-outs an earlier version saved under one key into the journal. */
async function withLegacy(slots: Slot[]): Promise<{ slots: Slot[]; legacyClear: boolean }> {
  let raw: string | null;
  try {
    raw = await SecureStore.getItemAsync(LEGACY_PENDING);
  } catch {
    return { slots, legacyClear: false }; // Left where it is until it can be read.
  }
  if (!raw) return { slots, legacyClear: true };
  let saved: unknown = null;
  try {
    saved = JSON.parse(raw);
  } catch {
    // Unreadable: there is nothing to keep.
  }
  let moved = true;
  for (const item of (Array.isArray(saved) ? saved : [saved]).filter(isSaved))
    moved = (await journal(item, slots)) && moved;
  // Removed only once every sign-out in it is safe in the journal.
  let deleted = false;
  if (moved) {
    deleted = await SecureStore.deleteItemAsync(LEGACY_PENDING)
      .then(() => true)
      .catch(() => false);
  }
  return moved
    ? { slots: await readJournal(), legacyClear: deleted }
    : { slots, legacyClear: false };
}

/**
 * Signs out on this device, keeping the token to end its server session later. The token is only
 * removed once its sign-out is saved where the app will find it; when it can't be saved, it is
 * kept and `journaled` is false, so the caller ends the session on the server first.
 */
export const startSignOut = (origin: string) =>
  inTurn(async () => {
    journalKnownEmpty = false;
    const noteCleared = !journalNotedEmpty() || journalNote?.write(false) !== false;
    const token = await read(SESSION, origin);
    if (!token) {
      await changeSession(() => SecureStore.deleteItemAsync(SESSION));
      return { token: null, journaled: true };
    }
    const { slots } = await withLegacy(await readJournal());
    // While the phone still notes the journal as empty, a later launch wouldn't look in it.
    const journaled = noteCleared && (await journal({ origin, token }, slots));
    if (journaled) await changeSession(() => SecureStore.deleteItemAsync(SESSION));
    return { token, journaled };
  });

/** The sessions on `origin` signed out here that the server has not ended yet, oldest first. */
export const pendingSignOuts = (origin: string) =>
  inTurn(async () => {
    if (journalKnownEmpty || journalNotedEmpty()) {
      journalKnownEmpty = true;
      return [];
    }
    const { slots, legacyClear } = await withLegacy(await readJournal());
    const allEmpty = legacyClear && slots.every((entry) => 'item' in entry && entry.item === null);
    journalKnownEmpty = allEmpty;
    if (allEmpty) journalNote?.write(true);
    return slots.flatMap((entry) =>
      'item' in entry && entry.item?.origin === origin
        ? [{ id: String(entry.slot), token: entry.item.token }]
        : [],
    );
  });

/** The server has ended this session, or it had already ended. */
export const finishSignOut = (id: string) =>
  inTurn(() => SecureStore.deleteItemAsync(journalSlot(Number(id))));
