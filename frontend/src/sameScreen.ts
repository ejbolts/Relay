import { isValidElement } from 'react';

/** How far into plain objects to look; anything deeper counts as a change. */
const MAX_DEPTH = 6;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype
  );
}

function sameFields(
  current: Record<string, unknown>,
  next: Record<string, unknown>,
  depth: number,
): boolean {
  const keys = Object.keys(next);
  return (
    keys.length === Object.keys(current).length &&
    keys.every((key) => key in current && sameValue(current[key], next[key], depth))
  );
}

function sameValue(current: unknown, next: unknown, depth: number): boolean {
  if (Object.is(current, next)) return true;
  if (typeof current === 'function' && typeof next === 'function') return true;
  if (depth === 0) return false;
  if (isValidElement(current) || isValidElement(next)) {
    return (
      isValidElement<Record<string, unknown>>(current) &&
      isValidElement<Record<string, unknown>>(next) &&
      current.type === next.type &&
      current.key === next.key &&
      sameFields(current.props, next.props, depth - 1)
    );
  }
  return isPlainObject(current) && isPlainObject(next) && sameFields(current, next, depth - 1);
}

/**
 * Whether a hidden screen would show the same thing if it were given `next`. Handlers are not
 * compared: the app makes new ones on every render, nobody can use a hidden screen's, and it is
 * given the latest ones as it is shown.
 */
export function sameScreen(current: unknown, next: unknown): boolean {
  return sameValue(current, next, MAX_DEPTH);
}
