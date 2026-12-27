import { useEffect, useId, useRef, useState } from 'react';
import { captureAccountCacheScope } from './accountCacheScope';
import { api, ApiError } from './api';
import { isSavedCopy } from './connectionStatus';
import { friendSession, loggedTime, relativeDay } from './friendFeedData';
import {
  friendsCardShowsSavedShape,
  rememberedFriendsCardHeight,
  rememberFriendsCardHeight,
} from './friendsCardSize';
import { WorkoutReactionControl } from './WorkoutReactionControl';
import { PresenceAvatar } from './PresenceAvatar';
import { ShowMoreButton } from './ShowMoreButton';
import { pollIntervalMs, shouldRefreshOnActivate } from './pollCadence';
import {
  byLiveActivity,
  isPresenceConnected,
  onFriendActivity,
  onFriendPresence,
  onPresenceConnectionChange,
  presenceStatus,
  useNow,
  workoutElapsed,
} from './presence';
import type { FriendFeed, FriendFeedItem, WorkoutReactions } from './types';
import { localDate } from './utils';
import { WholeParts } from './WholeParts';

type ActivityState =
  | { kind: 'loading' }
  | { kind: 'locked' }
  | { kind: 'error' }
  | { kind: 'ready'; items: FriendFeedItem[]; friends: number; with_sessions: number };

const readyFrom = (feed: FriendFeed): ActivityState => ({ kind: 'ready', ...feed });

/** This device's copy when it is already in memory, so the card opens in its final size. */
function initialState(): ActivityState {
  const saved = api.saved?.friendFeedNow?.();
  return saved ? readyFrom(saved) : { kind: 'loading' };
}

/**
 * Home's Friends card: each friend's latest session, with one button to react to it. Friends
 * working out now come first, showing the workout in progress instead. This device's copy shows
 * until the first read answers, and stays when the server cannot be reached.
 */
export function FriendsActivityCard({
  active,
  onOpenFriend,
  onOpenFriends,
  onChooseSharing,
  title = 'Recent Friends Activity',
  friendsLabel = 'See all',
  today = localDate(),
}: {
  active: boolean;
  onOpenFriend: (
    friend: FriendFeedItem['friend'],
    workout?: Pick<FriendFeedItem['workout'], 'id' | 'workout_date'>,
  ) => void;
  onOpenFriends: () => void;
  onChooseSharing?: () => void;
  title?: string;
  friendsLabel?: string;
  today?: string;
}) {
  const titleId = useId();
  const [state, setState] = useState<ActivityState>(initialState);
  // The size this card last had with its saved sessions. It holds that size while the sessions are
  // drawn just after the first frame, so their first layout (avatars, reaction emoji) is not part of
  // Home's opening frame and the card still does not grow when they appear.
  const [reserved] = useState(() => rememberedFriendsCardHeight(captureAccountCacheScope().owner));
  const [drawn, setDrawn] = useState(reserved === null);
  const card = useRef<HTMLElement>(null);
  const savedShape = useRef(false);
  const [picking, setPicking] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const shown = useRef(5);
  const inFlightMore = useRef(false);
  const lastLoadedAt = useRef(0);
  const refresh = useRef<(limit?: number, more?: boolean) => Promise<void>>(async () => undefined);

  // Something changed while this was not shown: the next showing reads again however recent the
  // last read is, since the hint does not come twice.
  useEffect(
    () =>
      onFriendActivity(() => {
        lastLoadedAt.current = 0;
      }),
    [],
  );

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let request = 0;
    let timer: number | undefined;
    let answered = false;
    // Not in memory yet: this device's copy fills the card, in its final shape, until the read.
    void api.saved
      ?.friendFeed?.()
      .then((saved) => {
        if (cancelled || answered || !saved) return;
        setState((current) => (current.kind === 'loading' ? readyFrom(saved) : current));
      })
      .catch(() => undefined);
    async function load(limit = shown.current, more = false) {
      if (document.visibilityState === 'hidden' || (inFlightMore.current && !more)) return;
      const current = ++request;
      try {
        const feed = await api.sharing.feed(limit);
        if (cancelled || current !== request) return;
        answered = true;
        shown.current = limit;
        // A saved copy (offline, or the server too slow) is not a fresh read.
        if (!isSavedCopy(feed)) lastLoadedAt.current = Date.now();
        setState({ kind: 'ready', ...feed });
        setPicking((id) => (feed.items.some((item) => item.workout.id === id) ? id : null));
        setMoreError(false);
      } catch (reason) {
        if (cancelled || current !== request) return;
        if (more && !(reason instanceof ApiError && reason.code === 'sharing_required')) {
          setMoreError(true);
        } else if (reason instanceof ApiError && reason.code === 'sharing_required') {
          answered = true;
          setState({ kind: 'locked' });
        } else {
          answered = true;
          // Sessions already shown (saved or read earlier) stay rather than turning into an error.
          setState((shownState) => (shownState.kind === 'ready' ? shownState : { kind: 'error' }));
        }
      }
    }
    refresh.current = load;
    const reload = () => void load();
    if (shouldRefreshOnActivate(lastLoadedAt.current, Date.now())) {
      reload();
    }
    const schedule = () => {
      if (timer !== undefined) window.clearInterval(timer);
      if (cancelled) return;
      timer = window.setInterval(reload, pollIntervalMs('friend_feed', isPresenceConnected()));
    };
    schedule();
    const stopConnection = onPresenceConnectionChange(schedule);
    // A friend saved, changed or reacted to a workout: show it now rather than at the next read.
    const stopActivity = onFriendActivity(reload);
    window.addEventListener('focus', reload);
    window.addEventListener('online', reload);
    document.addEventListener('visibilitychange', reload);
    return () => {
      cancelled = true;
      refresh.current = async () => undefined;
      if (timer !== undefined) window.clearInterval(timer);
      stopConnection();
      stopActivity();
      window.removeEventListener('focus', reload);
      window.removeEventListener('online', reload);
      document.removeEventListener('visibilitychange', reload);
    };
  }, [active]);

  useEffect(() => {
    if (drawn) return;
    let timer: number | undefined;
    const draw = () => {
      timer = window.setTimeout(() => setDrawn(true), 0);
    };
    // A task queued from the next animation frame runs once that frame has been drawn.
    const frame =
      typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(draw)
        : undefined;
    if (frame === undefined) draw();
    return () => {
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [drawn]);

  useEffect(() => {
    const element = card.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const owner = captureAccountCacheScope().owner;
    // Kept for the next opening whenever the card shows what a saved copy would.
    const observer = new ResizeObserver(() => {
      if (savedShape.current) rememberFriendsCardHeight(owner, element.offsetHeight);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(
    () =>
      onFriendPresence((friendId, presence) =>
        setState((current) =>
          current.kind === 'ready'
            ? {
                ...current,
                items: current.items.map((item) =>
                  item.friend.id === friendId
                    ? { ...item, friend: { ...item.friend, presence } }
                    : item,
                ),
              }
            : current,
        ),
      ),
    [],
  );
  const items =
    state.kind === 'ready' ? byLiveActivity(state.items, (item) => item.friend.presence) : [];
  const now = useNow(active && items.some((item) => item.friend.presence?.workout));
  const holding = reserved !== null && (!drawn || state.kind === 'loading');
  savedShape.current =
    drawn &&
    state.kind === 'ready' &&
    !loadingMore &&
    !moreError &&
    friendsCardShowsSavedShape(
      state.items.length,
      items.some((item) => presenceStatus(item.friend.presence)?.kind === 'workout'),
      picking !== null,
    );

  function updateReactions(workoutId: string, reactions: WorkoutReactions) {
    setState((current) =>
      current.kind === 'ready'
        ? {
            ...current,
            items: current.items.map((item) =>
              item.workout.id === workoutId ? { ...item, reactions } : item,
            ),
          }
        : current,
    );
    void refresh.current();
  }

  async function loadMore() {
    if (inFlightMore.current || state.kind !== 'ready') return;
    inFlightMore.current = true;
    setLoadingMore(true);
    setMoreError(false);
    try {
      await refresh.current(state.items.length + 3, true);
    } finally {
      inFlightMore.current = false;
      setLoadingMore(false);
    }
  }

  return (
    <section
      ref={card}
      className="pulse-card friends-activity"
      aria-labelledby={titleId}
      aria-busy={holding || undefined}
      style={holding ? { minHeight: reserved } : undefined}
    >
      <header className="pulse-card-header">
        <h2 id={titleId}>{title}</h2>
        <button
          type="button"
          className="pulse-button link small"
          onClick={state.kind === 'locked' ? (onChooseSharing ?? onOpenFriends) : onOpenFriends}
        >
          {state.kind === 'locked' ? 'Share' : friendsLabel}
        </button>
      </header>
      {!drawn ? null : state.kind === 'loading' ? (
        <p className="pulse-empty-line">Loading your friends’ sessions…</p>
      ) : state.kind === 'locked' ? (
        <p className="pulse-empty-line">
          Share your profile to add friends and react to their workouts here.
        </p>
      ) : state.kind === 'error' ? (
        <p className="pulse-empty-line">Friends’ sessions could not be loaded.</p>
      ) : state.items.length === 0 ? (
        <p className="pulse-empty-line">
          {state.friends === 0
            ? 'Add friends to see their latest workouts here.'
            : 'Your friends have not logged a workout yet.'}
        </p>
      ) : (
        <ul className={`friend-activity-list${picking ? ' is-picking' : ''}`}>
          {items.map((item) => {
            const session = friendSession(item.workout);
            const open = picking === item.workout.id;
            const subject = `${item.friend.display_name}’s ${item.workout.name}`;
            const status = presenceStatus(item.friend.presence);
            const live = status?.kind === 'workout' ? status.workout : null;
            return (
              <li key={item.workout.id} className={open ? 'is-picking' : undefined}>
                <button
                  type="button"
                  className="friend-activity-open"
                  onClick={() => onOpenFriend(item.friend)}
                >
                  <PresenceAvatar
                    user={{ ...item.friend, username: '' }}
                    status={status}
                    size={2.4}
                  />
                  {live ? (
                    <span className="friend-activity-copy">
                      <b>{item.friend.display_name}</b>
                      <span className="friend-activity-session">
                        <span className="friend-activity-kind live">Live</span>
                        <span className="friend-activity-title">{live.name}</span>
                      </span>
                      <span className="friend-activity-meta is-live">
                        Working out · {workoutElapsed(live.started_at, now)}
                      </span>
                    </span>
                  ) : (
                    <span className="friend-activity-copy">
                      <b>{item.friend.display_name}</b>
                    </span>
                  )}
                </button>
                {!live && (
                  <div className="friend-activity-session-row">
                    <div className="friend-card-session">
                      <button
                        type="button"
                        className="friend-card-title friend-activity-title friend-workout-link"
                        aria-label={`Open ${subject} workout`}
                        title={session.name}
                        onClick={() => onOpenFriend(item.friend, item.workout)}
                      >
                        {session.name}
                      </button>
                      <div className="friend-card-meta">
                        <span
                          className={`friend-activity-kind ${session.cardio ? 'cardio' : 'strength'}`}
                        >
                          {session.cardio ? 'Cardio' : 'Strength'}
                        </span>
                        <span>
                          <WholeParts
                            text={[
                              relativeDay(item.workout.workout_date, today),
                              loggedTime(item.workout.created_at),
                              session.detail,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          />
                        </span>
                      </div>
                    </div>
                    <WorkoutReactionControl
                      onOpenMember={onOpenFriend}
                      workoutId={item.workout.id}
                      subject={subject}
                      reactions={item.reactions}
                      open={open}
                      onOpenChange={(value) =>
                        setPicking((current) =>
                          value ? item.workout.id : current === item.workout.id ? null : current,
                        )
                      }
                      onChange={(value) => updateReactions(item.workout.id, value)}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {drawn &&
        state.kind === 'ready' &&
        state.items.length > 0 &&
        state.with_sessions > state.items.length && (
          <ShowMoreButton loading={loadingMore} onClick={() => void loadMore()} />
        )}
      {moreError && (
        <p className="pulse-empty-line" role="alert">
          Could not load more activity. Try again.
        </p>
      )}
    </section>
  );
}
