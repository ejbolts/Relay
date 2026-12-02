import type { TrainingBlock, TrainingBlocks } from './types';

// Where a graph opens after a fresh start. Plain functions with no React or browser APIs: the web
// and the native app (mobile/) both import them, so every graph opens by one rule.

/**
 * Training fresh starts set new PR baselines and move exercise graphs; body fresh starts move only
 * body graphs. Each kind keeps its own dates, so one never resets the other's history.
 */
export type FreshStartKind = 'training' | 'body';

export const FRESH_START_KINDS: readonly FreshStartKind[] = ['training', 'body'];

/** A kind's fresh starts, oldest first. */
export function freshStartsOf(
  config: Pick<TrainingBlocks, 'fresh_starts' | 'body_fresh_starts'> | null | undefined,
  kind: FreshStartKind,
): string[] {
  return (kind === 'body' ? config?.body_fresh_starts : config?.fresh_starts) ?? [];
}

/** The API path that adds a kind's fresh start; a date after it removes one. */
export function freshStartPath(kind: FreshStartKind) {
  return kind === 'body'
    ? '/api/training-blocks/body-fresh-starts'
    : '/api/training-blocks/fresh-starts';
}

export const FRESH_START_KIND_LABELS: Record<FreshStartKind, string> = {
  training: 'Training',
  body: 'Body',
};

/** The latest fresh start on or before `today`, or null without one. */
export function latestFreshStart(
  freshStarts: readonly string[] | null | undefined,
  today: string,
): string | null {
  return (freshStarts ?? []).reduce<string | null>(
    (latest, start) => (start <= today && (!latest || start > latest) ? start : latest),
    null,
  );
}

/**
 * The first date a graph shows in its opening view: its usual first date (undefined for all of
 * its history), or the latest fresh start when that is later, even before the next entry is logged.
 */
export function freshStartOpeningDate(
  usualStart: string | undefined,
  freshStart: string | null,
): string | undefined {
  if (!freshStart || (usualStart && usualStart >= freshStart)) return usualStart;
  return freshStart;
}

/**
 * The fresh start to mark on a graph showing `firstDate` onwards (undefined for all of its
 * history), or null when it falls before what is shown.
 */
export function freshStartMarker(
  freshStart: string | null,
  firstDate: string | undefined,
  block?: Pick<TrainingBlock, 'start_date' | 'end_date'> | null,
): string | null {
  if (
    block &&
    freshStart &&
    (freshStart < block.start_date || (block.end_date && freshStart >= block.end_date))
  )
    return null;
  return freshStart && (!firstDate || freshStart >= firstDate) ? freshStart : null;
}

export const FRESH_START_MARKER_LABEL = 'Fresh start';
