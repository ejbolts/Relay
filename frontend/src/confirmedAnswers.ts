import { sameReadTag, type ReadTag } from './conditionalReads';
import { isSavedCopy } from './connectionStatus';
import { offlineGeneration } from './offlineStore';

/**
 * The newest labelled answer this page holds for each saved read, keyed like the device copy.
 *
 * When the server answers "not modified", the read hands back this very object: it is usually
 * already on screen (the saved copy the app opened with, or the last answer), so nothing is
 * decrypted or parsed again and React keeps the screen as it is. Answers stay for one account and
 * one life of the device store (sign-out and account changes drop them), and only a few are kept.
 */

const LIMIT = 40;

interface Entry {
  owner: string;
  generation: number;
  tag: ReadTag;
  value: object;
}

const entries = new Map<string, Entry>();

/** The answer held for `key`, with its label, when it belongs to `owner` and is still valid. */
export function recallAnswer<T>(key: string, owner: string): { tag: ReadTag; value: T } | null {
  const entry = entries.get(key);
  if (!entry) return null;
  entries.delete(key);
  // A copy shown because the server was slow or unreachable never stands for a server answer.
  if (entry.owner !== owner || entry.generation !== offlineGeneration() || isSavedCopy(entry.value))
    return null;
  entries.set(key, entry);
  return { tag: entry.tag, value: entry.value as T };
}

/**
 * Holds `value` as the answer labelled `tag`. Without a label (a server that sends none) the
 * read keeps nothing here, as before.
 */
export function rememberAnswer(
  key: string,
  owner: string,
  tag: ReadTag | null | undefined,
  value: unknown,
): void {
  entries.delete(key);
  if (!tag || typeof value !== 'object' || value === null) return;
  entries.set(key, { owner, generation: offlineGeneration(), tag, value });
  while (entries.size > LIMIT) entries.delete(entries.keys().next().value!);
}

/**
 * Holds a labelled copy read from this device, unless an answer is already held for `key` (one
 * that arrived meanwhile is newer than the copy).
 */
export function offerSavedAnswer(
  key: string,
  owner: string,
  tag: ReadTag | null | undefined,
  value: unknown,
): void {
  if (tag && !recallAnswer(key, owner)) rememberAnswer(key, owner, tag, value);
}

/** The held answer for `key` when it carries exactly `tag`. */
export function answerTagged<T>(key: string, owner: string, tag: ReadTag): T | undefined {
  const held = recallAnswer<T>(key, owner);
  return held && sameReadTag(held.tag, tag) ? held.value : undefined;
}

/** Forgets every held answer (tests, and a store cleared outside the generation counter). */
export function forgetAnswers(): void {
  entries.clear();
}
