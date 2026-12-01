// Where a graph opens after a fresh start. Plain functions with no React or browser APIs: the web
// and the native app (mobile/) both import them, so every graph opens by one rule.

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
 * its history), or the latest fresh start when that is later, so a graph never opens on data from
 * before it. A fresh start with none of the graph's dates on or after it leaves the usual view.
 */
export function freshStartOpeningDate(
  dates: readonly string[],
  usualStart: string | undefined,
  freshStart: string | null,
): string | undefined {
  if (!freshStart || (usualStart && usualStart >= freshStart)) return usualStart;
  return dates.some((date) => date >= freshStart) ? freshStart : usualStart;
}

/**
 * The fresh start to mark on a graph showing `firstDate` onwards (undefined for all of its
 * history), or null when it falls before what is shown.
 */
export function freshStartMarker(
  freshStart: string | null,
  firstDate: string | undefined,
): string | null {
  return freshStart && (!firstDate || freshStart >= firstDate) ? freshStart : null;
}

export const FRESH_START_MARKER_LABEL = 'Fresh start';
