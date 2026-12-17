import type { FriendConnections, FriendFeed, Timeline } from './types';

// Social keeps its last friends list and newest feed page on the device, so it opens offline and
// while a slow refresh retries instead of showing an error. Plain functions with no React or
// browser APIs: the web (api.ts) and the native app (mobile/) both shape their saved copies here.

/**
 * A saved friends list as it can be shown later. A copy cannot know who is online or training now,
 * so live status is left out until the server or the presence socket says; when each friend was
 * last active stays, since "Active 2h ago" is still true of it.
 */
export function savedFriendConnections(connections: FriendConnections): FriendConnections {
  return {
    ...connections,
    friends: connections.friends.map((friend) =>
      friend.presence
        ? { ...friend, presence: { ...friend.presence, online: null, workout: null } }
        : friend,
    ),
  };
}

/** The part of a feed worth keeping: its newest page, so the copy stays small. */
export function savedTimelinePages<T extends { pages: Timeline[]; pageParams: unknown[] }>(
  data: T,
): T {
  return data.pages.length <= 1
    ? data
    : { ...data, pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) };
}

/** Sessions Home's friends card shows before "Show more", and so the most it keeps on the device. */
export const SAVED_FRIEND_FEED_ITEMS = 5;

/**
 * A saved copy of Home's friends card as it can be shown later: its first sessions, without who is
 * online or training now, which a copy cannot know. Live status comes back with the first refresh
 * or presence message.
 */
export function savedFriendFeed(feed: FriendFeed): FriendFeed {
  return {
    ...feed,
    items: feed.items.slice(0, SAVED_FRIEND_FEED_ITEMS).map((item) =>
      item.friend.presence
        ? {
            ...item,
            friend: {
              ...item.friend,
              presence: { ...item.friend.presence, online: null, workout: null },
            },
          }
        : item,
    ),
  };
}
