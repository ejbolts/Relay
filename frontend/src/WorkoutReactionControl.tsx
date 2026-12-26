import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api, isConnectionFailure } from './api';
import { captureAccountCacheScope, type AccountCacheScope } from './accountCacheScope';
import { canPrefetch, whenIdle } from './webPrefetch';
import { authErrorMessage } from './authErrorMessage';
import { reactionChoice, reactionPile, reactionTotal } from './friendFeedData';
import { Icon } from './Icon';
import { useHeightAnimation } from './heightAnimation';
import { pendingReactionLabel } from './pendingReactionQueue';
import { usePanelShown } from './panelShown';
import { queueReaction, usePendingReaction } from './pendingReactions';
import { ReactionPile } from './ReactionPile';
import type { CommentPage, WorkoutReactionKind, WorkoutReactions, WorkoutComment } from './types';
// Their own files: Home shows this row, but its comments and people open only when asked for.
import { WorkoutComments, WorkoutReactionPeople } from './lazyScreens';
import type { WorkoutFocus } from './workoutFocus';

// Loaded when first opened, so the emoji catalogue stays out of the app's first download.
const EmojiReactionSheet = lazy(() => import('./EmojiReactionSheet'));

type Panel = 'reactions' | 'comments' | 'people';

/** Separate reaction and comment icons, shared by Home, Social and shared workouts. */
export function WorkoutReactionControl({
  workoutId,
  subject,
  reactions,
  open,
  focus,
  onOpenChange,
  onChange,
  onOpenMember,
  ownWorkout = false,
  warmComments = false,
}: {
  workoutId: string;
  subject: string;
  reactions: WorkoutReactions;
  /** Whether this workout's picker or comments are open; the parent closes it when another opens. */
  open: boolean;
  /** Opens the reactions sheet or comments at a notification's reaction or comment. */
  focus?: WorkoutFocus | null;
  onOpenChange: (open: boolean) => void;
  onChange: (value: WorkoutReactions) => void;
  ownWorkout?: boolean;
  warmComments?: boolean;
  onOpenMember?: (person: WorkoutComment['author']) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [visited, setVisited] = useState(false);
  // Whether the open panel came from `focus`; opening it yourself shows it without a highlight.
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contentLayout, setContentLayout] = useState('');
  const container = useRef<HTMLDivElement>(null);
  const reactTrigger = useRef<HTMLButtonElement>(null);
  const commentTrigger = useRef<HTMLButtonElement>(null);
  const peopleTrigger = useRef<HTMLButtonElement>(null);
  const restoreReactFocus = useRef(false);
  const closeRef = useRef(onOpenChange);
  closeRef.current = onOpenChange;
  const shown = open ? panel : null;
  const layout = useRef<HTMLElement | null>(null);
  const panelShown = usePanelShown();
  useLayoutEffect(() => {
    // A hidden tab's cards have nothing to animate; reading their styles would make the page
    // work out its layout in the middle of a tab switch.
    if (!panelShown) return;
    // Home and feed place the buttons and panels in a parent grid with display: contents.
    // Animate the first real layout box so the card and everything below it glide together.
    let element: HTMLElement | null = container.current;
    while (element && getComputedStyle(element).display === 'contents') {
      element = element.parentElement;
    }
    layout.current = element;
  });
  useHeightAnimation(layout, JSON.stringify([shown, contentLayout]));
  const yours = reactions.yours;
  const pending = usePendingReaction(workoutId, onChange);
  const waiting = !ownWorkout && pending !== undefined;
  const selected = ownWorkout ? undefined : reactionChoice(yours);
  /** Your reaction as it looks now: one waiting to be sent, or the saved one. */
  const mine = waiting ? pending : (selected?.kind ?? null);
  const pile = reactionPile(reactions, mine);
  const [wasEmpty, setWasEmpty] = useState(false);
  if (pile.length === 0 && !wasEmpty) setWasEmpty(true);
  const comments = reactions.comment_count ?? 0;
  const commentLabel = `${comments} ${comments === 1 ? 'comment' : 'comments'}`;
  const total = reactionTotal(reactions.counts);
  const reactionCount = `${total} ${total === 1 ? 'reaction' : 'reactions'}`;

  // Keep a single read on its button. A new feed response, account or opening invalidates it.
  const waitingPage = useRef<{
    id: string;
    reactions: WorkoutReactions;
    scope: AccountCacheScope;
    started: number;
    result: Promise<CommentPage | null>;
  } | null>(null);
  const [firstPage, setFirstPage] = useState<{
    id: string;
    result: Promise<CommentPage | null>;
  } | null>(null);
  const preparedPage = useCallback(() => {
    const page = waitingPage.current;
    return page &&
      page.id === workoutId &&
      page.reactions === reactions &&
      Date.now() - page.started < 10_000 &&
      page.scope.isCurrent()
      ? page.result
      : null;
  }, [workoutId, reactions]);
  const prepareComments = useCallback(() => {
    if (shown === 'comments' || !comments || !canPrefetch() || preparedPage()) return;
    const scope = captureAccountCacheScope();
    if (!scope.owner) return;
    const result = api.sharing
      .comments(workoutId)
      .then((page) => (scope.isCurrent() ? page : null))
      .catch(() => null);
    waitingPage.current = { id: workoutId, reactions, scope, started: Date.now(), result };
  }, [shown, comments, preparedPage, workoutId, reactions]);
  useEffect(() => {
    if (!warmComments || visited) return;
    return whenIdle(prepareComments);
  }, [warmComments, visited, prepareComments]);

  function show(next: Panel | null) {
    setPanel(next);
    setFocused(false);
    setError(null);
    if (next === 'comments') {
      const result = preparedPage();
      setFirstPage(result ? { id: workoutId, result } : null);
      waitingPage.current = null;
      setVisited(true);
    } else setFirstPage(null);
    onOpenChange(next !== null);
  }

  const lastPanel = useRef(panel);
  useLayoutEffect(() => {
    // Closing a thread longer than the screen would leave its button far above.
    if (lastPanel.current === 'comments' && !panel)
      commentTrigger.current?.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
    lastPanel.current = panel;
  }, [panel]);

  const focusKey = focus?.key;
  useEffect(() => {
    if (!focus) return;
    // Closing the sheet returns focus to the reaction total, as if it had been tapped.
    peopleTrigger.current =
      container.current?.querySelector<HTMLButtonElement>('[aria-haspopup="dialog"]') ?? null;
    show(focus.panel);
    setFocused(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per request
  }, [focusKey]);

  useEffect(() => {
    if (!shown && restoreReactFocus.current) {
      restoreReactFocus.current = false;
      reactTrigger.current?.focus();
    }
  }, [shown, yours]);

  useEffect(() => {
    // The emoji sheet and the people sheet close themselves.
    if (shown !== 'comments') return;
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setPanel(null);
      closeRef.current(false);
      commentTrigger.current?.focus();
    }
    // A comment thread stays open while you scroll, tap away or dismiss the keyboard, until its
    // button or Escape closes it.
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [shown]);

  /** Saves a reaction, or removes yours when `next` is null. */
  async function react(next: WorkoutReactionKind | null) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const wait = () => {
      queueReaction(workoutId, next);
      show(null);
    };
    try {
      if (navigator.onLine === false) return wait();
      const updated = next
        ? await api.sharing.react(workoutId, next)
        : await api.sharing.removeReaction(workoutId);
      restoreReactFocus.current = true;
      onChange(updated);
      show(null);
    } catch (reason) {
      if (isConnectionFailure(reason)) wait();
      else setError(authErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  const reactButton = (
    <button
      ref={reactTrigger}
      type="button"
      className={`friend-react-button${mine ? '' : ' discussion-button'}${waiting ? ' is-pending' : ''}`}
      aria-label={
        waiting
          ? pendingReactionLabel(subject, pending)
          : selected
            ? `Your reaction to ${subject}: ${selected.label}. Change reaction`
            : `React to ${subject}`
      }
      title={waiting ? "Sends when you're back online" : undefined}
      aria-description={reactionCount}
      aria-haspopup="dialog"
      aria-expanded={shown === 'reactions'}
      disabled={waiting}
      onClick={() => show(shown === 'reactions' ? null : 'reactions')}
    >
      {!mine && <Icon name="react" />}
    </button>
  );

  return (
    <div ref={container} className="workout-discussion">
      <div className="workout-discussion-actions">
        {!ownWorkout && !mine && reactButton}
        {pile.length > 0 && (
          // The pile stays put as you react, while the buttons laid over it change: yours is
          // the way to your reaction, and the total, or all of it until you react, to everyone's.
          <div
            className={`discussion-button discussion-reaction-summary${selected ? ' is-yours' : ''}${mine && waiting ? ' is-pending' : ''}`}
          >
            <ReactionPile reactions={pile} dropIn={wasEmpty} />
            {mine && reactButton}
            {total > 0 && (
              <button
                type="button"
                className="discussion-reaction-count"
                aria-label={`View ${reactionCount} on ${subject}`}
                aria-haspopup="dialog"
                aria-expanded={shown === 'people'}
                onClick={(event) => {
                  peopleTrigger.current = event.currentTarget;
                  show(shown === 'people' ? null : 'people');
                }}
              >
                {total}
              </button>
            )}
          </div>
        )}
        <button
          ref={commentTrigger}
          type="button"
          className="discussion-button discussion-comments-button"
          aria-label={`${commentLabel} on ${subject}`}
          aria-expanded={shown === 'comments'}
          aria-controls={`discussion-${workoutId}`}
          onMouseEnter={prepareComments}
          onPointerDown={prepareComments}
          onFocus={prepareComments}
          onClick={() => show(shown === 'comments' ? null : 'comments')}
        >
          <Icon name="comment" />
          {comments > 0 && comments}
        </button>
      </div>
      {shown === 'people' && (
        <WorkoutReactionPeople
          workoutId={workoutId}
          highlightPersonId={focused && focus?.panel === 'people' ? focus.personId : undefined}
          onClose={() => {
            show(null);
            requestAnimationFrame(() => peopleTrigger.current?.focus());
          }}
        />
      )}
      {shown === 'reactions' && (
        <Suspense fallback={null}>
          <EmojiReactionSheet
            subject={subject}
            yours={selected ? yours : null}
            busy={busy}
            error={error}
            onChoose={(next) => void react(next)}
            onClose={() => show(null)}
          />
        </Suspense>
      )}
      {(shown === 'comments' || visited) && (
        <div
          hidden={shown !== 'comments'}
          id={`discussion-${workoutId}`}
          className="workout-discussion-thread"
        >
          <WorkoutComments
            firstPage={firstPage?.id === workoutId ? firstPage.result : null}
            onLayoutChange={setContentLayout}
            active={shown === 'comments'}
            revealWhenOpened={!focused}
            workoutId={workoutId}
            focusComment={focused && focus?.panel === 'comments' ? focus.commentId : undefined}
            onOpenMember={onOpenMember}
            onCountChange={(count, summary) =>
              onChange(summary ?? { ...reactions, comment_count: count })
            }
          />
        </div>
      )}
    </div>
  );
}
