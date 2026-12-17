import { Directory, File, Paths } from 'expo-file-system';
import { sessionEpoch } from '../session/sessionEpoch';

// Friends' photos (anything the API serves under /api/sharing/) are `private, no-cache`: a photo
// has to stop showing as soon as its owner stops sharing it. So they never go into expo-image's
// disk cache, which would show them without asking. Their bytes are kept here with their ETag
// instead, and every time a screen shows one it asks the server again with If-None-Match. Only a
// 304 (the kept file) or a fresh 200 lets it show. A 403 or 404 deletes it, and when the server
// can't be reached it stays hidden, as it would on the web.

type Headers = Record<string, string>;
export type SharedImage = { uri: string; cacheKey: string };
/** The image to show, `gone` when it is no longer shared with this account, or null: not now. */
export type SharedImageResult = SharedImage | 'gone' | null;

const FOLDER = 'shared-images';
const SHARED = /^https?:\/\/[^/]+\/api\/sharing\//;

const running = new Map<string, Promise<SharedImageResult>>();
/** Images confirmed with the server during this session, drawn as placeholders. */
const confirmed = new Map<string, SharedImage>();
let confirmedEpoch = sessionEpoch();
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
    currentConfirmed().set(uri, shown);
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
  currentConfirmed().set(uri, shown);
  return shown;
}

/**
 * Asks the server whether a friend's photo can still be shown, sending the kept copy's ETag, and
 * resolves to the file to draw. Calls for the same address at the same time share one request.
 */
export function revalidateSharedImage(uri: string, headers: Headers): Promise<SharedImageResult> {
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
  return currentConfirmed().get(uri) ?? null;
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
