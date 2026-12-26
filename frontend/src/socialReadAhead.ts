import { api } from './api';
import { readAhead } from './readAhead';

// What Social reads as soon as the app opens, before its own file is in (`readAhead.ts`).

/** How many workouts a page of the feed has. */
export const TIMELINE_PAGE_SIZE = 10;
export const TIMELINE_READ_AHEAD = 'timeline';
export const FRIENDS_READ_AHEAD = 'friend-connections';

/** Starts the feed's first read; `useTimeline` takes it. */
export function readTimelineAhead(): void {
  readAhead(TIMELINE_READ_AHEAD, () => api.sharing.timeline(0, TIMELINE_PAGE_SIZE));
}

/** Starts the first read of the friends list; `useFriendConnections` takes it. */
export function readFriendConnectionsAhead(): void {
  readAhead(FRIENDS_READ_AHEAD, () => api.sharing.friends());
}
