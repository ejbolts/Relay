import { Directory, File, Paths } from 'expo-file-system';
import { AppState } from 'react-native';
import { sessionEpoch } from '../session/sessionEpoch';

// Friends' photos (anything the API serves under /api/sharing/) are `private, no-cache`: a photo
// has to stop showing as soon as its owner stops sharing it. So they never go into expo-image's
// disk cache, which would show them without asking. Their bytes are kept here with their ETag
// instead, and a screen showing one asks the server again with If-None-Match. Only a 304 (the
// kept file) or a fresh 200 lets it show. A 403 or 404 deletes it, and when the server can't be
// reached it stays hidden, as it would on the web.
//
// Once confirmed, a photo shows at once on every screen without asking again until the app goes
// to the background, a friendship or a friend's shared activity changes, a page is pulled to
// refresh (`expireConfirmedSharedImages`), or two minutes pass: Home, the Social tab and a profile
// showing the same avatar ask once between them, and every launch and return to the app asks
// afresh.

type Headers = Record<string, string>;
export type SharedImage = { uri: string; cacheKey: string };
/** The image to show, `gone` when it is no longer shared with this account, or null: not now. */
export type SharedImageResult = SharedImage | 'gone' | null;

const FOLDER = 'shared-images';
const SHARED = /^https?:\/\/[^/]+\/api\/sharing\//;

const running = new Map<string, Promise<SharedImageResult>>();
/**
 * Images confirmed with the server during this session, drawn as placeholders, with the `round`
 * their request started in: confirmed in the current round, they show without asking again.
 */
const confirmed = new Map<string, { image: SharedImage; round: number }>();
let confirmedEpoch = sessionEpoch();
/** Moves on when the photos confirmed so far must be asked about again before they next show. */
let round = 0;
/**
 * Confirmations also expire this long after their round began, so a photo stays on screen without
 * asking for at most this long even while the app stays in the foreground.
 */
const ROUND_MS = 2 * 60_000;
let roundStarted = Date.now();
/** Moves on when the store is cleared, so an answer that arrives later is dropped. */
let generation = 0;

/** Whether an absolute image address is a friend's shared photo (see above). */
export function isSharedImage(uri: string): boolean {
  return SHARED.test(uri);
}

function folder() {
  return new Directory(Paths.cache, FOLDER);
}

/** A short, stable file name for an address (two 32-bit hashes). */
export function sharedImageFileName(uri: string): string {
  let a = 0x811c9dc5;
  let b = 5381;
  for (let i = 0; i < uri.length; i++) {
    const c = uri.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = (Math.imul(b, 33) ^ c) | 0;
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return `${hex(a)}${hex(b)}`;
}

function files(uri: string) {
  const name = sharedImageFileName(uri);
  return { image: new File(folder(), name), tag: new File(folder(), `${name}.etag`) };
}

function remove(file: File) {
  try {
    if (file.exists) file.delete();
  } catch {
    // Best effort: a file that can't be deleted is never shown without asking first.
  }
}

function currentConfirmed() {
  const epoch = sessionEpoch();
  if (confirmedEpoch !== epoch) {
    confirmed.clear();
    confirmedEpoch = epoch;
  }
  return confirmed;
}

/**
 * The photos confirmed so far are asked about again before they next show: the app came back from
 * the background, a friendship or a friend's shared activity changed, or a page was pulled to
 * refresh. Their kept files and ETags stay, so an unchanged photo costs a 304, and they stay usable
 * as placeholders.
 */
export function expireConfirmedSharedImages() {
  round += 1;
  roundStarted = Date.now();
}

function currentRound() {
  if (Date.now() - roundStarted >= ROUND_MS) expireConfirmedSharedImages();
  return round;
}

let watchingForeground = false;
/** Expires the confirmations whenever the app returns from the background (from the first ask). */
function watchForeground() {
  if (watchingForeground) return;
  watchingForeground = true;
  let away = false;
  AppState.addEventListener?.('change', (state) => {
    if (state === 'background') away = true;
    else if (state === 'active' && away) {
      away = false;
      expireConfirmedSharedImages();
    }
  });
}

/** Deletes an image that is no longer shared, with the other copies of it seen this session. */
function forget(uri: string) {
  const photo = uri.split('?')[0];
  const shown = currentConfirmed();
  const copies = [uri, ...[...shown.keys()].filter((key) => key.split('?')[0] === photo)];
  for (const copy of copies) {
    shown.delete(copy);
    const { image, tag } = files(copy);
    remove(image);
    remove(tag);
  }
}

async function ask(uri: string, headers: Headers): Promise<SharedImageResult> {
  const epoch = sessionEpoch();
  const started = generation;
  const askedIn = currentRound();
  const current = () => sessionEpoch() === epoch && generation === started;
  const { image, tag } = files(uri);
  let etag: string | null = null;
  try {
    etag = image.exists && tag.exists ? (await tag.text()).trim() || null : null;
  } catch {
    etag = null;
  }
  let response: Response;
  try {
    response = await fetch(uri, {
      headers: etag ? { ...headers, 'If-None-Match': etag } : headers,
    });
  } catch {
    return null; // Offline or unreachable: not shown, the kept file stays for next time.
  }
  if (!current()) return null;
  if (response.status === 304 && etag && image.exists) {
    const shown = { uri: image.uri, cacheKey: `${uri}#${etag}` };
    currentConfirmed().set(uri, { image: shown, round: askedIn });
    return shown;
  }
  if (response.status === 403 || response.status === 404 || response.status === 410) {
    forget(uri);
    return 'gone';
  }
  if (response.status !== 200) return null;
  let bytes: ArrayBuffer;
  try {
    bytes = await response.arrayBuffer();
  } catch {
    return null;
  }
  if (!current()) return null;
  const next = response.headers.get('ETag');
  try {
    const dir = folder();
    if (!dir.exists) dir.create({ intermediates: true });
    await image.write(new Uint8Array(bytes));
    if (next) await tag.write(next);
    else remove(tag);
  } catch {
    remove(image);
    remove(tag);
    return null;
  }
  if (!current()) {
    remove(image);
    remove(tag);
    return null;
  }
  const shown = { uri: image.uri, cacheKey: `${uri}#${next ?? Date.now()}` };
  currentConfirmed().set(uri, { image: shown, round: askedIn });
  return shown;
}

/**
 * Asks the server whether a friend's photo can still be shown, sending the kept copy's ETag, and
 * resolves to the file to draw. Calls for the same address at the same time share one request,
 * and a photo confirmed since the confirmations last expired resolves at once without asking.
 */
export function revalidateSharedImage(uri: string, headers: Headers): Promise<SharedImageResult> {
  watchForeground();
  const fresh = freshSharedImage(uri);
  if (fresh) return Promise.resolve(fresh);
  const pending = running.get(uri);
  if (pending) return pending;
  const promise = ask(uri, headers).finally(() => {
    if (running.get(uri) === promise) running.delete(uri);
  });
  running.set(uri, promise);
  return promise;
}

/** The copy of a friend's photo confirmed earlier this session, for a placeholder; else null. */
export function confirmedSharedImage(uri: string): SharedImage | null {
  return currentConfirmed().get(uri)?.image ?? null;
}

/** A friend's photo confirmed since the confirmations last expired, to draw at once; else null. */
export function freshSharedImage(uri: string): SharedImage | null {
  const entry = currentConfirmed().get(uri);
  return entry && entry.round === currentRound() ? entry.image : null;
}

/** Deletes every kept friend's photo, as when the account signs out or another signs in. */
export function clearSharedImages() {
  generation += 1;
  running.clear();
  confirmed.clear();
  confirmedEpoch = sessionEpoch();
  try {
    const dir = folder();
    if (dir.exists) dir.delete();
  } catch {
    // Best effort, like the image cache: the next sign-out tries again.
  }
}
