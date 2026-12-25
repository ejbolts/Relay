/**
 * Account data kept on this device so Relay opens and keeps working without a connection.
 *
 * Each value is gzip-compressed and then AES-GCM encrypted with a non-extractable key held in the
 * same IndexedDB database. This does not protect an unlocked browser or against same-origin
 * script. Unsynced workout drafts use separate localStorage recovery records.
 * Every record is bound to the account that saved it, and clearing the store (sign-out or an
 * account change) also discards the key.
 */

import { isReadTag, sameReadTag, type ReadTag } from './conditionalReads';
import { isFromBeforeLastSave } from './lastSave';
import { isFromBeforeSave } from './savedCopyAge';

const DATABASE_NAME = 'gym-video-logger-cache';
const DATABASE_VERSION = 1;
const STORE_NAME = 'snapshots';
const DEVICE_KEY = 'device-key-v1';
const RECORD_FORMAT = 2;

export interface OfflineBackend {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
  delete(keys: string[]): Promise<void>;
  clear(): Promise<void>;
  /** Replaces the record for `key` with `change(record)` in one step; null leaves it. */
  update?(key: string, change: (record: unknown) => unknown): Promise<void>;
  keepDeviceKey?(created: CryptoKey): Promise<unknown>;
}

interface StoredRecord {
  format: typeof RECORD_FORMAT;
  owner: string;
  /** When the server was asked for this answer, or last confirmed it. */
  savedAt: number;
  compressed: boolean;
  /** Legacy records without encryption metadata are refused on read. */
  iv?: Uint8Array;
  bytes: ArrayBuffer;
  /**
   * The server's label (ETag) for exactly this answer, when it sent one. Kept beside the
   * ciphertext so it can be read without decrypting, and bound into it, so it can never be
   * paired with another copy.
   */
  tag?: ReadTag;
}

export interface SavedCopy<T> {
  value: T;
  /** When the server was asked for it, or last confirmed it: nothing saved since is in it. */
  savedAt: number;
  /** The server's label for this copy, when it is exactly a server answer that had one. */
  tag?: ReadTag;
}

/** A saved record whose label is known before it is decrypted. */
export interface PeekedCopy<T> {
  tag: ReadTag | null;
  /** Decrypts this very record; null when it can no longer be read (signed out, key gone). */
  open: () => Promise<SavedCopy<T> | null>;
}

let openDbPromise: Promise<IDBDatabase | null> | null = null;
let openDbFactory: IDBFactory | null = null;

function closeCachedDatabase(target?: IDBDatabase) {
  const current = openDbPromise;
  if (!target) {
    openDbPromise = null;
    openDbFactory = null;
    if (current) {
      void current.then((db) => db?.close()).catch(() => undefined);
    }
    return;
  }
  target.close();
  openDbPromise = null;
  openDbFactory = null;
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (openDbPromise && openDbFactory === indexedDB) return openDbPromise;
  closeCachedDatabase();
  const factory = indexedDB;
  openDbFactory = factory;
  const promise = new Promise<IDBDatabase | null>((resolve, reject) => {
    const request = factory.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) database.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        if (openDbPromise === promise) closeCachedDatabase(database);
      };
      database.onclose = () => {
        if (openDbPromise === promise) {
          openDbPromise = null;
          openDbFactory = null;
        }
      };
      resolve(database);
    };
    request.onerror = () => {
      if (openDbPromise === promise) {
        openDbPromise = null;
        openDbFactory = null;
      }
      reject(request.error);
    };
  });
  openDbPromise = promise;
  return promise;
}

async function runTransaction<T>(
  database: IDBDatabase,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    const request = run(transaction.objectStore(STORE_NAME));
    transaction.oncomplete = () => resolve(request ? request.result : undefined);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

async function transact<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const database = await openDatabase();
  if (!database) return undefined;
  try {
    return await runTransaction(database, mode, run);
  } catch (error) {
    // Re-open once if the browser closed an idle handle behind our back.
    if (error instanceof DOMException && error.name === 'InvalidStateError') {
      closeCachedDatabase();
      const reopened = await openDatabase();
      if (!reopened) return undefined;
      return runTransaction(reopened, mode, run);
    }
    throw error;
  }
}

async function runKeepDeviceKey(database: IDBDatabase, created: CryptoKey): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(DEVICE_KEY);
    let kept: unknown;
    request.onsuccess = () => {
      kept = isCryptoKey(request.result) ? request.result : created;
      if (kept === created) store.put(created, DEVICE_KEY);
    };
    transaction.oncomplete = () => resolve(kept);
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  });
}

export const indexedDbBackend: OfflineBackend = {
  keepDeviceKey: async (created) => {
    const database = await openDatabase();
    if (!database) return null;
    try {
      return await runKeepDeviceKey(database, created);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'InvalidStateError') {
        closeCachedDatabase();
        const reopened = await openDatabase();
        if (!reopened) return null;
        return runKeepDeviceKey(reopened, created);
      }
      throw error;
    }
  },
  get: (key) => transact('readonly', (store) => store.get(key)),
  put: async (key, value) => {
    await transact('readwrite', (store) => store.put(value, key));
  },
  delete: async (keys) => {
    await transact('readwrite', (store) => {
      for (const key of keys) store.delete(key);
    });
  },
  update: async (key, change) => {
    await transact('readwrite', (store) => {
      const request = store.get(key);
      request.onsuccess = () => {
        const next = change(request.result);
        if (next) store.put(next, key);
      };
    });
  },
  clear: async () => {
    await transact('readwrite', (store) => store.clear());
  },
};

let backend: OfflineBackend = indexedDbBackend;
let deviceKey: Promise<CryptoKey | null> | null = null;
let generation = 0;
let clearing: Promise<void> = Promise.resolve();
export const offlineGeneration = () => generation;

// Another tab can sign out and sign back into the same account while a request is pending.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    const ownerOf = (value: string | null) => {
      try {
        return value ? (JSON.parse(value) as { id?: string }).id : null;
      } catch {
        return null;
      }
    };
    if (
      event.key === null ||
      (event.key === 'gym-logger-last-user' && ownerOf(event.oldValue) !== ownerOf(event.newValue))
    ) {
      ++generation;
      deviceKey = null;
    }
  });
}

/** Tests swap in an in-memory backend; the app always uses IndexedDB. */
export function replaceOfflineBackend(next: OfflineBackend): void {
  closeCachedDatabase();
  backend = next;
  ++generation;
  deviceKey = null;
}

function subtleCrypto(): SubtleCrypto | null {
  return typeof crypto !== 'undefined' && crypto.subtle ? crypto.subtle : null;
}

function isCryptoKey(value: unknown): value is CryptoKey {
  return typeof CryptoKey !== 'undefined' && value instanceof CryptoKey;
}

async function loadDeviceKey(): Promise<CryptoKey | null> {
  const started = generation;
  const subtle = subtleCrypto();
  if (!subtle) return null;
  const stored = await backend.get(DEVICE_KEY);
  if (isCryptoKey(stored)) return stored;
  const created = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
  if (started !== generation) return null;
  if (backend.keepDeviceKey) {
    const kept = await backend.keepDeviceKey(created);
    return isCryptoKey(kept) ? kept : null;
  }
  await backend.put(DEVICE_KEY, created);
  // Another tab may have stored its key first; always use the one that was kept.
  const kept = await backend.get(DEVICE_KEY);
  return isCryptoKey(kept) ? kept : null;
}

function currentDeviceKey(): Promise<CryptoKey | null> {
  deviceKey ??= loadDeviceKey().catch(() => {
    deviceKey = null;
    return null;
  });
  return deviceKey;
}

async function pipeBytes(
  bytes: Uint8Array,
  transform: CompressionStream | DecompressionStream,
): Promise<ArrayBuffer> {
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
  return new Response(source.pipeThrough(transform)).arrayBuffer();
}

const canCompress = () =>
  typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

function associatedData(owner: string, key: string, tag?: ReadTag): Uint8Array {
  const label = tag ? `\n${tag.path}\n${tag.etag}` : '';
  return new TextEncoder().encode(`${owner}\n${key}${label}`);
}

export async function writeOffline(
  key: string,
  value: unknown,
  owner: string,
  isCurrent = () => true,
  required = false,
  /** The server's label for `value`, when it is exactly a server answer that had one. */
  tag: ReadTag | null = null,
  /** When the server was asked for `value`. */
  savedAt = Date.now(),
): Promise<void> {
  const started = generation;
  try {
    await clearing;
    if (started !== generation || !isCurrent()) throw new Error('The signed-in account changed.');
    const json = new TextEncoder().encode(JSON.stringify(value));
    const compressed = canCompress();
    const plain = compressed
      ? await pipeBytes(json, new CompressionStream('gzip'))
      : new Uint8Array(json).buffer;
    const cryptoKey = await currentDeviceKey();
    // Saved server copies are refetchable. Never silently persist plaintext if encryption fails.
    if (!cryptoKey || started !== generation || !isCurrent())
      throw new Error('Could not save on this device. Free some storage and try again.');
    const record: StoredRecord = {
      format: RECORD_FORMAT,
      owner,
      savedAt,
      compressed,
      bytes: plain,
    };
    if (tag) record.tag = { etag: tag.etag, path: tag.path };
    if (cryptoKey) {
      record.iv = crypto.getRandomValues(new Uint8Array(12));
      record.bytes = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: record.iv, additionalData: associatedData(owner, key, record.tag) },
        cryptoKey,
        new Uint8Array(plain),
      );
    }
    if (started !== generation || !isCurrent()) throw new Error('The signed-in account changed.');
    // Answers can come in another order than they were asked for: the later question wins.
    const isNewer = (kept: unknown) =>
      isStoredRecord(kept) &&
      kept.owner === owner &&
      isFromBeforeSave(savedAt, kept.savedAt, Date.now());
    if (backend.update) await backend.update(key, (kept) => (isNewer(kept) ? null : record));
    else await backend.put(key, record);
  } catch (reason) {
    if (required) throw reason;
    // IndexedDB can be unavailable or full. The server remains the source of truth.
  }
}

// Compare by tag: buffers from Web Crypto or IndexedDB can come from another realm.
const isArrayBuffer = (value: unknown): value is ArrayBuffer =>
  Object.prototype.toString.call(value) === '[object ArrayBuffer]';

function isStoredRecord(value: unknown): value is StoredRecord {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Partial<StoredRecord>;
  return (
    record.format === RECORD_FORMAT &&
    typeof record.owner === 'string' &&
    typeof record.savedAt === 'number' &&
    typeof record.compressed === 'boolean' &&
    isArrayBuffer(record.bytes) &&
    (record.tag === undefined || isReadTag(record.tag))
  );
}

/** Decrypts a record read for `owner`, unless the store was cleared since `started`. */
async function openRecord<T>(
  record: StoredRecord,
  key: string,
  owner: string,
  started: number,
): Promise<SavedCopy<T> | null> {
  let plain = record.bytes;
  if (record.iv) {
    const cryptoKey = await currentDeviceKey();
    if (!cryptoKey) return null;
    plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: record.iv, additionalData: associatedData(owner, key, record.tag) },
      cryptoKey,
      new Uint8Array(plain),
    );
  }
  if (record.compressed) {
    if (!canCompress()) return null;
    plain = await pipeBytes(new Uint8Array(plain), new DecompressionStream('gzip'));
  }
  if (started !== generation) return null;
  const copy: SavedCopy<T> = {
    value: JSON.parse(new TextDecoder().decode(plain)) as T,
    savedAt: record.savedAt,
  };
  if (record.tag) copy.tag = record.tag;
  return copy;
}

/** The stored record for `owner`, or null when missing, from another account, or malformed. */
async function ownRecord(key: string, owner: string): Promise<StoredRecord | null> {
  await clearing;
  const record = await backend.get(key);
  return isStoredRecord(record) && record.iv && record.owner === owner ? record : null;
}

/** The saved copy for `owner`, or null when missing, from another account, or unreadable. */
export async function readOffline<T>(key: string, owner: string): Promise<SavedCopy<T> | null> {
  const started = generation;
  try {
    const record = await ownRecord(key, owner);
    return record ? await openRecord<T>(record, key, owner, started) : null;
  } catch {
    return null;
  }
}

/**
 * The server's label for the copy saved for `owner`, without decrypting it, and a way to decrypt
 * that same record later. Null when there is no readable record.
 */
export async function peekOffline<T>(key: string, owner: string): Promise<PeekedCopy<T> | null> {
  const started = generation;
  try {
    const record = await ownRecord(key, owner);
    if (!record || started !== generation) return null;
    return {
      tag: record.tag ?? null,
      open: () => openRecord<T>(record, key, owner, started).catch(() => null),
    };
  } catch {
    return null;
  }
}

/**
 * Notes that the server, asked at `savedAt`, confirmed the copy saved for `owner`: the one it
 * labelled `tag`, or any when there is no label to compare. Only a copy from before the last
 * save made here needs it, so an ordinary "not modified" writes nothing.
 */
export async function confirmOffline(
  key: string,
  owner: string,
  savedAt: number,
  tag?: ReadTag,
): Promise<void> {
  try {
    await backend.update?.(key, (record) =>
      isStoredRecord(record) &&
      record.owner === owner &&
      record.savedAt < savedAt &&
      isFromBeforeLastSave(record.savedAt) &&
      (!tag || sameReadTag(record.tag, tag))
        ? { ...record, savedAt }
        : null,
    );
  } catch {
    // The copy only counts as older than it is.
  }
}

export async function deleteOffline(keys: string[]): Promise<void> {
  try {
    await backend.delete(keys);
  } catch {
    // Nothing to remove when IndexedDB is unavailable.
  }
}

/** Removes every saved record and the device key, so earlier ciphertext can never be read. */
export async function clearOffline(): Promise<void> {
  ++generation;
  deviceKey = null;
  clearing = clearing.then(() => backend.clear()).catch(() => undefined);
  await clearing;
}
