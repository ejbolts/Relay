/**
 * Friend activity hints, shared by the web and the app.
 *
 * The server sends `{ type: 'friend_activity', user_id }` over the presence socket when what this
 * account can see of that member changed: a workout saved, edited or deleted, a photo, a reaction
 * or comment on it, their name or photo, a friendship or their sharing choices. Screens that show
 * friends' workouts read again on it instead of waiting for their next timed read.
 *
 * Hints are gathered for a short, random moment first: one save can bring several, and every
 * friend's window hears it at the same time, so the reads are spread out rather than all landing
 * on the server in the same instant.
 */

/** Earliest a gathered batch is read again, after the first hint. */
export const FRIEND_ACTIVITY_MIN_DELAY_MS = 300;
/** Extra random wait, so friends' windows don't all read at once. */
export const FRIEND_ACTIVITY_JITTER_MS = 1_200;

/** The wait before reading again, for a random number in [0, 1). */
export function friendActivityDelay(random: number): number {
  const spread = Math.min(Math.max(random, 0), 1);
  return FRIEND_ACTIVITY_MIN_DELAY_MS + Math.round(spread * FRIEND_ACTIVITY_JITTER_MS);
}

export interface FriendActivityTimers<Handle> {
  set: (run: () => void, delayMs: number) => Handle;
  clear: (handle: Handle) => void;
}

/**
 * Gathers hints and hands over the members they were about once per batch. `add` starts the wait
 * when nothing is waiting yet; later hints join the same batch. `stop` drops anything waiting.
 */
export function createFriendActivityBatch<Handle>(
  deliver: (memberIds: ReadonlySet<string>) => void,
  timers: FriendActivityTimers<Handle>,
  random: () => number = Math.random,
) {
  let pending = new Set<string>();
  let waiting: { handle: Handle } | null = null;
  function flush() {
    waiting = null;
    const members = pending;
    pending = new Set();
    if (members.size) deliver(members);
  }
  return {
    add(memberId: string) {
      pending.add(memberId);
      if (!waiting) waiting = { handle: timers.set(flush, friendActivityDelay(random())) };
    },
    stop() {
      if (waiting) timers.clear(waiting.handle);
      waiting = null;
      pending = new Set();
    },
  };
}
