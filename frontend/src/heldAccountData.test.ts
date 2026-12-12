import { describe, expect, it } from 'vitest';
import {
  heldAccountDataKey,
  holdAccountData,
  keepAccountDataFor,
  MAX_HELD_ACCOUNTS,
  type HeldAccountStorage,
} from './heldAccountData';

class MemoryStorage implements HeldAccountStorage {
  values = new Map<string, string>();
  full = false;
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    if (this.full) throw new DOMException('Quota exceeded', 'QuotaExceededError');
    this.values.set(key, value);
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
}

const KEY = 'sample-queue';
const queue = (owner: string, note: string) => JSON.stringify({ owner, changes: [note] });
const heldFor = (storage: MemoryStorage) =>
  Object.keys(JSON.parse(storage.getItem(heldAccountDataKey(KEY)) ?? '{}') as object);

describe('another account’s unsent changes', () => {
  it('are set aside, not deleted, and come back when their account signs in again', () => {
    const storage = new MemoryStorage();
    storage.setItem(KEY, queue('a', 'weigh-in'));

    keepAccountDataFor(storage, KEY, 'b');
    expect(storage.getItem(KEY)).toBeNull();
    expect(heldFor(storage)).toEqual(['a']);

    storage.setItem(KEY, queue('b', 'reaction'));
    keepAccountDataFor(storage, KEY, 'a');
    expect(storage.getItem(KEY)).toBe(queue('a', 'weigh-in'));
    expect(heldFor(storage)).toEqual(['b']);

    keepAccountDataFor(storage, KEY, 'b');
    expect(storage.getItem(KEY)).toBe(queue('b', 'reaction'));
    expect(heldFor(storage)).toEqual(['a']);
  });

  it('stay set aside while a third account uses the device', () => {
    const storage = new MemoryStorage();
    storage.setItem(KEY, queue('a', 'weigh-in'));
    keepAccountDataFor(storage, KEY, 'b');
    keepAccountDataFor(storage, KEY, 'c');

    expect(storage.getItem(KEY)).toBeNull();
    expect(heldFor(storage)).toEqual(['a']);
  });

  it('are set aside whoever they belong to before a device is cleared', () => {
    const storage = new MemoryStorage();
    storage.setItem(KEY, queue('a', 'weigh-in'));

    holdAccountData(storage, KEY);
    expect(storage.getItem(KEY)).toBeNull();
    keepAccountDataFor(storage, KEY, 'a');
    expect(storage.getItem(KEY)).toBe(queue('a', 'weigh-in'));
    expect(storage.getItem(heldAccountDataKey(KEY))).toBeNull();
  });

  it('leave the signed-in account’s own queue alone', () => {
    const storage = new MemoryStorage();
    storage.setItem(KEY, queue('a', 'weigh-in'));

    keepAccountDataFor(storage, KEY, 'a');
    expect(storage.getItem(KEY)).toBe(queue('a', 'weigh-in'));
    expect(storage.getItem(heldAccountDataKey(KEY))).toBeNull();
  });

  it('never replace what the account has queued since', () => {
    const storage = new MemoryStorage();
    storage.setItem(KEY, queue('a', 'older'));
    holdAccountData(storage, KEY);
    storage.setItem(KEY, queue('a', 'newer'));

    keepAccountDataFor(storage, KEY, 'a');
    expect(storage.getItem(KEY)).toBe(queue('a', 'newer'));
    expect(storage.getItem(heldAccountDataKey(KEY))).toBeNull();
  });

  it('are dropped when no account is known to own them, or they cannot be read', () => {
    for (const raw of [JSON.stringify({ changes: ['x'] }), '{not json']) {
      const storage = new MemoryStorage();
      storage.setItem(KEY, raw);
      keepAccountDataFor(storage, KEY, 'b');
      expect(storage.getItem(KEY)).toBeNull();
      expect(storage.getItem(heldAccountDataKey(KEY))).toBeNull();
    }
  });

  it('are dropped rather than left in the queue when storage has no room to set them aside', () => {
    const storage = new MemoryStorage();
    storage.setItem(KEY, queue('a', 'weigh-in'));
    storage.full = true;

    keepAccountDataFor(storage, KEY, 'b');
    expect(storage.getItem(KEY)).toBeNull();
    expect(storage.getItem(heldAccountDataKey(KEY))).toBeNull();
  });

  it('keep the most recently set aside when more accounts wait than the device keeps', () => {
    const storage = new MemoryStorage();
    const total = MAX_HELD_ACCOUNTS + 2;
    for (let index = 0; index < total; index += 1) {
      storage.setItem(KEY, queue(`account-${index}`, 'weigh-in'));
      holdAccountData(storage, KEY, 1000 + index);
    }
    const kept = heldFor(storage);
    expect(kept).toHaveLength(MAX_HELD_ACCOUNTS);
    expect(kept).not.toContain('account-0');
    expect(kept).not.toContain('account-1');
    expect(kept).toContain(`account-${total - 1}`);
  });
});
