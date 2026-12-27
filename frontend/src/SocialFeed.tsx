import { useEffect, useId, useRef, useState } from 'react';
import {
  feedExercises,
  feedExerciseView,
  feedStats,
  friendSession,
  relativeDay,
} from './friendFeedData';
import { ExerciseIcon } from './ExerciseIcon';
import { Icon } from './Icon';
import { LoadProblem } from './LoadProblem';
import { motionReduced } from './motion';
import { PopupDialog } from './PopupDialog';
import { FriendsRail } from './FriendsRail';
import { ProfileAvatar } from './ProfileAvatar';
import { ShowMoreButton } from './ShowMoreButton';
import { SharingLocked, type LinkedWorkout } from './SharedProfiles';
import { prefetchSharedProfile, updateCachedReactions } from './sharedProfileCache';
import { useTimeline } from './timeline';
import { usePullRefresh } from './pullToRefresh';
import { useWeightUnit } from './trainingPreferencesContext';
import type {
  FriendActivity,
  TimelineItem,
  TrackedMovement,
  TrackedWorkout,
  WorkoutPhoto,
  WorkoutReactions,
} from './types';
import { useUserSession } from './userContext';
import { localDate } from './utils';
import { WorkoutPhotoEditor, WorkoutPhotos } from './WorkoutPhotos';
import { WorkoutComments } from './WorkoutComments';
import { WorkoutReactionControl } from './WorkoutReactionControl';
import { WorkoutReactionPeople } from './WorkoutReactionPeople';
import { TrainedWithFaces } from './TrainedWithPill';
import { clearWorkoutFocus, useWorkoutFocus, type WorkoutFocus } from './workoutFocus';
import { FOCUS_HIGHLIGHT_MS, workoutFocusStep } from './workoutFocusRequest';
import './socialFeed.css';

function FeedStats({ workout, records }: { workout: TrackedWorkout; records: number }) {
  const weightUnit = useWeightUnit();
  // One line: each value carries its own unit, so none needs a label.
  const stats = feedStats(workout, weightUnit);
  if (!stats.length && !records) return null;
  return (
    <ul className="feed-stats num" aria-label="Summary">
      {stats.map((value) => (
        <li key={value}>{value}</li>
      ))}
      {records > 0 && (
        <li className="feed-stat-records">
          <Icon name="trophy" />
          {records} {records === 1 ? 'PR' : 'PRs'}
        </li>
      )}
    </ul>
  );
}

function FeedCard({
  item,
  today,
  viewerId,
  picking,
  focus,
  warmComments,
  onPickingChange,
  onOpenMember,
  onOpenWorkout,
  onOpenPerson,
  onReactionsChange,
  onPhotosChange,
  photoPriority = false,
}: {
  item: TimelineItem;
  today: string;
  viewerId: string | null;
  picking: boolean;
  /** A notification's request to reveal this card and open its reactions or comments. */
  focus: WorkoutFocus | null;
  warmComments: boolean;
  onPickingChange: (open: boolean) => void;
  /** Opens whoever logged the workout: a friend's profile, or your own. */
  onOpenMember: () => void;
  /** Opens the workout, at one of its exercises when given. */
  onOpenWorkout: (movement?: TrackedMovement) => void;
  /** Opens someone named in the reactions or comments. */
  onOpenPerson: (person: { id: string; display_name: string }) => void;
  onReactionsChange: (reactions: WorkoutReactions) => void;
  onPhotosChange: (photos: WorkoutPhoto[]) => void;
  /** The feed's first photo, loaded ahead of the rest. */
  photoPriority?: boolean;
}) {
  const { member, workout } = item;
  const warmProfile = () => {
    if (!member.is_you) void prefetchSharedProfile(viewerId, member.id);
  };
  const session = friendSession(workout);
  const owner = member.is_you ? 'Your' : `${member.display_name}’s`;
  const subject = `${owner} ${workout.name}`;
  const photos = workout.photos ?? [];
  // A session of one exercise named after it (a run called "Running") needs no exercise line.
  const [exercisesExpanded, setExercisesExpanded] = useState(false);
  const exercisesId = useId();
  const movements = feedExercises(workout);
  const listExercises = movements.length > 0;
  const exercises = feedExerciseView(movements, exercisesExpanded, subject);
  const card = useRef<HTMLLIElement>(null);
  const [highlighted, setHighlighted] = useState(false);
  const focusKey = focus?.key;

  useEffect(() => {
    if (focusKey === undefined) return;
    setHighlighted(true);
    // After the app's own scroll to the top of a newly opened screen.
    const frame = requestAnimationFrame(() =>
      card.current?.scrollIntoView?.({
        block: 'center',
        behavior: motionReduced() ? 'auto' : 'smooth',
      }),
    );
    const timer = window.setTimeout(() => setHighlighted(false), FOCUS_HIGHLIGHT_MS);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [focusKey]);
  const reactionControl = (
    <div className="feed-card-social">
      <WorkoutReactionControl
        warmComments={warmComments}
        ownWorkout={member.is_you}
        onOpenMember={onOpenPerson}
        workoutId={workout.id}
        subject={subject}
        reactions={item.reactions}
        open={picking}
        focus={focus}
        onOpenChange={onPickingChange}
        onChange={onReactionsChange}
      />
    </div>
  );

  return (
    <li
      ref={card}
      className={`feed-card${picking ? ' is-picking' : ''}${highlighted ? ' is-focused' : ''}`}
    >
      <article aria-label={subject}>
        <header className="feed-card-header">
          {/* The name beside it opens the same profile, so the avatar stays out of the tab order. */}
          <button
            type="button"
            className="feed-card-avatar"
            tabIndex={-1}
            aria-hidden="true"
            onMouseEnter={warmProfile}
            onPointerDown={warmProfile}
            onClick={onOpenMember}
          >
            <ProfileAvatar
              className="shared-profile-avatar small"
              size={2.4}
              user={{ ...member, username: '' }}
            />
          </button>
          <div className="feed-card-heading">
            <button
              type="button"
              className="feed-card-title friend-workout-link"
              aria-label={`Open ${subject} workout`}
              onClick={() => onOpenWorkout()}
            >
              {session.name}
            </button>
            <button
              type="button"
              className="feed-card-person"
              onMouseEnter={warmProfile}
              onPointerDown={warmProfile}
              onFocus={warmProfile}
              aria-label={
                member.is_you ? 'Open your profile' : `Open ${member.display_name}’s profile`
              }
              onClick={onOpenMember}
            >
              <span className="feed-card-name">
                <b>{member.is_you ? 'You' : member.display_name}</b>
                <small>{relativeDay(workout.workout_date, today)}</small>
              </span>
            </button>
          </div>
        </header>
        <TrainedWithFaces
          trainedWith={workout.trained_with}
          trainedWithCount={workout.trained_with_count}
          viewerId={viewerId}
        />
        {member.is_you ? (
          <>
            <WorkoutPhotoEditor
              workoutId={workout.id}
              photos={photos}
              subject={subject}
              layout="feed"
              priority={photoPriority}
              onChange={onPhotosChange}
            />
            {reactionControl}
          </>
        ) : (
          <>
            {reactionControl}
            <WorkoutPhotos photos={photos} subject={subject} priority={photoPriority} />
          </>
        )}
        <FeedStats workout={workout} records={item.record_count} />
        {listExercises && (
          <ul id={exercisesId} className="feed-exercises" aria-label="Exercises">
            {exercises.listed.map((movement) => (
              <li key={movement.id}>
                {/* Opens the workout at this exercise, outlined, to see its sets. */}
                <button
                  type="button"
                  className="feed-exercise-link"
                  aria-label={`Open ${movement.exercise.name} in ${subject}`}
                  onClick={() => onOpenWorkout(movement)}
                >
                  <ExerciseIcon exercise={movement.exercise} />
                  <span className="feed-exercise-name">{movement.exercise.name}</span>
                  <Icon name="chevron-right" />
                </button>
              </li>
            ))}
            {exercises.canExpand && exercises.toggleText && exercises.toggleLabel && (
              <li className="feed-exercises-more">
                <button
                  type="button"
                  aria-expanded={exercisesExpanded}
                  aria-controls={exercisesId}
                  aria-label={exercises.toggleLabel}
                  onClick={() => setExercisesExpanded((current) => !current)}
                >
                  {exercises.toggleText}
                </button>
              </li>
            )}
          </ul>
        )}
      </article>
    </li>
  );
}

function FeedSkeleton() {
  return (
    <ul className="feed-cards feed-loading-skeleton" role="status" aria-label="Loading the feed">
      {[0, 1].map((item) => (
        <li className="feed-card" key={item} aria-hidden="true">
          <div className="feed-card-header">
            <span className="skeleton-block friend-skeleton-avatar" />
            <span className="feed-card-name">
              <span className="skeleton-block friend-skeleton-name" />
              <span className="skeleton-block friend-skeleton-meta" />
            </span>
          </div>
          <span className="skeleton-block feed-skeleton-title" />
          <span className="skeleton-block feed-skeleton-photo" />
        </li>
      ))}
    </ul>
  );
}

/**
 * Social's Feed tab: a row of your friends, then every workout you and your friends have shared,
 * newest first, with its photos, a summary of the session and its reactions and comments.
 */
export function SocialFeed({
  active,
  preload = false,
  friends,
  today = localDate(),
  onOpenProfile,
  onOpenOwnProfile,
  onOpenFind,
  onChooseSharing,
}: {
  active: boolean;
  /** Reads the first page in the background before the feed is shown. */
  preload?: boolean;
  /** Friends with live activity, from Social's friend list; null until it has loaded. */
  friends: FriendActivity[] | null;
  today?: string;
  onOpenProfile: (profile: { id: string; display_name: string }, workout?: LinkedWorkout) => void;
  onOpenOwnProfile: () => void;
  onOpenFind: () => void;
  onChooseSharing: () => void;
}) {
  const { items, hasMore, state, error, loadingMore, refresh, reload, loadMore, update } =
    useTimeline(active, preload);
  usePullRefresh(reload);
  const [picking, setPicking] = useState<string | null>(null);
  const viewerId = useUserSession().user?.id ?? null;
  const request = useWorkoutFocus();
  const [focus, setFocus] = useState<WorkoutFocus | null>(null);
  // A workout beyond the pages searched opens its reactions or comments over the feed instead.
  const [detached, setDetached] = useState<WorkoutFocus | null>(null);
  const searched = useRef({ key: 0, pages: 0 });
  const discussions = active
    ? items
        ?.slice(0, 3)
        .filter((item) => item.reactions.comment_count)
        .slice(0, 2)
    : undefined;

  useEffect(() => {
    if (!active || !request || loadingMore) return;
    if (state === 'locked') return clearWorkoutFocus(request.key);
    if (!items) return;
    if (searched.current.key !== request.key) searched.current = { key: request.key, pages: 0 };
    const step = workoutFocusStep(request, {
      workoutIds: items.map((item) => item.workout.id),
      hasMore,
      pagesSearched: searched.current.pages,
    });
    if (step === 'reveal') {
      setFocus(request);
      clearWorkoutFocus(request.key);
      return;
    }
    if (step === 'load-more') {
      searched.current.pages += 1;
      void loadMore();
      return;
    }
    setDetached(request);
    clearWorkoutFocus(request.key);
  }, [active, request, items, state, hasMore, loadingMore, loadMore]);

  if (state === 'locked') return <SharingLocked onChooseSharing={onChooseSharing} />;
  if (!items) {
    return state === 'error' ? (
      <LoadProblem message={error ?? 'Could not load the feed.'} onRetry={refresh} />
    ) : (
      <FeedSkeleton />
    );
  }
  // Only a card near the top is on screen as the feed opens.
  const firstPhotoCard = items.slice(0, 3).findIndex((item) => item.workout.photos?.length);
  return (
    <div className="social-feed">
      <FriendsRail
        friends={friends ?? []}
        feed={items}
        today={today}
        active={active}
        onOpenFriend={onOpenProfile}
      />
      {items.length === 0 ? (
        <section className="pulse-card friends-list-empty feed-empty">
          <p>
            {friends && friends.length > 0
              ? 'No workouts here yet. Sessions you and your friends log appear in this feed.'
              : 'Add friends to see their workouts and photos here.'}
          </p>
          {friends?.length === 0 && (
            <button type="button" className="profile-primary" onClick={onOpenFind}>
              <Icon name="search" /> Find friends
            </button>
          )}
        </section>
      ) : (
        <ul className={`feed-cards${picking ? ' is-picking' : ''}`}>
          {items.map((item, index) => {
            const { member, workout } = item;
            return (
              <FeedCard
                key={workout.id}
                item={item}
                photoPriority={index === firstPhotoCard}
                today={today}
                viewerId={viewerId}
                picking={picking === workout.id}
                warmComments={discussions?.includes(item) ?? false}
                focus={focus?.workoutId === workout.id ? focus : null}
                onPickingChange={(open) =>
                  setPicking((current) =>
                    open ? workout.id : current === workout.id ? null : current,
                  )
                }
                onOpenMember={() => (member.is_you ? onOpenOwnProfile() : onOpenProfile(member))}
                onOpenWorkout={(movement) =>
                  onOpenProfile(
                    member,
                    movement
                      ? {
                          id: workout.id,
                          workout_date: workout.workout_date,
                          movementId: movement.id,
                          exerciseId: movement.exercise.id,
                        }
                      : workout,
                  )
                }
                onOpenPerson={onOpenProfile}
                onReactionsChange={(reactions) => {
                  updateCachedReactions(viewerId, member.id, workout.id, reactions);
                  update(workout.id, (current) => ({ ...current, reactions }));
                }}
                onPhotosChange={(photos) =>
                  update(workout.id, (current) => ({
                    ...current,
                    workout: { ...current.workout, photos },
                  }))
                }
              />
            );
          })}
        </ul>
      )}
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
      {detached?.panel === 'people' && (
        <WorkoutReactionPeople
          workoutId={detached.workoutId}
          highlightPersonId={detached.personId}
          onClose={() => setDetached(null)}
        />
      )}
      {detached?.panel === 'comments' && (
        <PopupDialog
          title={detached.workoutName}
          className="follow-notification-thread"
          onClose={() => setDetached(null)}
        >
          <WorkoutComments
            workoutId={detached.workoutId}
            focusComment={detached.commentId}
            onCountChange={() => {}}
          />
        </PopupDialog>
      )}
      {hasMore && (
        <ShowMoreButton loading={loadingMore} onClick={() => void loadMore()}>
          Show older workouts
        </ShowMoreButton>
      )}
    </div>
  );
}
