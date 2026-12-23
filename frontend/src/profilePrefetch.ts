import { byLiveActivity } from './presenceStatus';
import type { FriendActivity, TimelineItem } from './types';

// Which friends' profiles load in the background while Social's feed is on screen, so opening
// one of the first few is instant. Shared by the web and the app.

/** Friends warmed in the background from the start of the feed's row of friends. */
export const PREFETCH_LIMIT = 5;
/**
 * Background warming leaves a copy alone until it is this old or the friend logs a session, and
 * the first profiles are warmed again this often while the feed stays open.
 */
export const PREFETCH_REFRESH_MS = 5 * 60_000;

/** Changes when a friend logs a session, so their background copy is loaded again. */
export function profileSignature(
  friend: Pick<FriendActivity, 'latest' | 'recent_workout_count'>,
): string {
  return `${friend.latest?.workout.id ?? ''}:${friend.recent_workout_count}`;
}

/** Prioritise friends on the first few feed cards, then fill the same budget in rail order. */
export function profilePrefetchTargets(
  friends: FriendActivity[],
  limit = PREFETCH_LIMIT,
  feed: readonly Pick<TimelineItem, 'member'>[] = [],
): { id: string; signature: string }[] {
  const ordered = byLiveActivity(friends, (friend) => friend.presence);
  const first = new Set(
    feed
      .slice(0, 3)
      .filter(({ member }) => !member.is_you)
      .map(({ member }) => member.id),
  );
  const authors = [...first].flatMap((id) => ordered.filter((friend) => friend.id === id));
  return [...authors, ...ordered.filter((friend) => !first.has(friend.id))]
    .slice(0, limit)
    .map((friend) => ({ id: friend.id, signature: profileSignature(friend) }));
}

/** Whether a background copy can be kept rather than loaded again. */
export function prefetchedCopyIsCurrent(
  copy: { fetchedAt: number; signature: string | null } | null | undefined,
  signature: string | null,
  now: number,
): boolean {
  return (
    !!copy &&
    now - copy.fetchedAt < PREFETCH_REFRESH_MS &&
    (signature === null || copy.signature === signature)
  );
}
