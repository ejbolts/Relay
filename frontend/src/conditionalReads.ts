// Conditional reads: asking the server "has this changed?" instead of reading it again.
//
// The server can label an answer with an ETag. A device that keeps the answer keeps the label
// with it, sends it back as If-None-Match the next time it reads the same URL, and reuses its
// copy when the server answers 304 Not Modified. A server that sends no ETag is read as before.
// Pure rules, shared by the web and the app; each keeps its copies in its own store.

/** The server's label for one saved answer: its ETag and the URL (path and query) it answered. */
export interface ReadTag {
  etag: string;
  path: string;
}

/** Longer labels are not kept; the server's are well under this. */
const MAX_ETAG_LENGTH = 200;
/** An entity tag as HTTP defines it: optionally weak, quoted, visible characters only. */
const ENTITY_TAG = /^(?:W\/)?"[\x21\x23-\x7e]*"$/;

/** A label for an answer to `path`, or null when the server sent none or one that can't be sent back. */
export function readTagFrom(etag: string | null | undefined, path: string): ReadTag | null {
  if (typeof etag !== 'string') return null;
  const trimmed = etag.trim();
  if (trimmed.length > MAX_ETAG_LENGTH || !ENTITY_TAG.test(trimmed)) return null;
  return { etag: trimmed, path };
}

export function isReadTag(value: unknown): value is ReadTag {
  if (typeof value !== 'object' || value === null) return false;
  const tag = value as Partial<ReadTag>;
  return (
    typeof tag.path === 'string' &&
    typeof tag.etag === 'string' &&
    readTagFrom(tag.etag, tag.path)?.etag === tag.etag
  );
}

export function sameReadTag(a: ReadTag | null | undefined, b: ReadTag | null | undefined): boolean {
  return !!a && !!b && a.etag === b.etag && a.path === b.path;
}

/**
 * The ETag to send as If-None-Match when reading `path`. A label only ever stands for the URL it
 * answered, so a copy saved for another URL (another day's dashboard, another window) is read in
 * full instead.
 */
export function ifNoneMatchFor(tag: ReadTag | null | undefined, path: string): string | null {
  return tag && tag.path === path ? tag.etag : null;
}
