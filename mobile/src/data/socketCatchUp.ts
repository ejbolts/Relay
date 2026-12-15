import type { QueryState } from '@tanstack/react-query';
import { shouldCatchUpOnOpen } from '../../../frontend/src/socketCatchUp';

/**
 * True for a query that a presence socket opening at `now` should read again: pushes sent while
 * it was closed are lost. Not one being read right now, or read moments ago, as it is when the
 * app has just opened or come back to the foreground (the rule in `frontend/src/socketCatchUp.ts`).
 */
export function needsSocketCatchUp(
  query: { state: Pick<QueryState, 'fetchStatus' | 'dataUpdatedAt'> },
  now = Date.now(),
): boolean {
  if (query.state.fetchStatus === 'fetching') return false;
  return shouldCatchUpOnOpen(query.state.dataUpdatedAt, now);
}
