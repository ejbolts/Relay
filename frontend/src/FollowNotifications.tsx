import { useRef } from 'react';
import { requestAdminAccountFocus } from './adminAccountFocus';
import { reactionEmoji } from './friendFeedData';
import { Icon } from './Icon';
import { NotificationsLoading } from './lazyFallbacks';
import {
  ADMIN_REQUEST_TEXT,
  commentNoticeText,
  notificationDate,
  notificationKey,
  notificationReference,
  NOTIFICATIONS_EMPTY,
  type NotificationRow,
} from './notificationInbox';
import { PaginationControls } from './PaginationControls';
import { ProfileAvatar } from './ProfileAvatar';
import { formatReleaseDate } from './releaseMetadata';
import { requestSharedProfile } from './sharedProfileRequest';
import { dayMonth } from './trainingSummary';
import type {
  CommentNotice,
  NotificationReadReference,
  SharingConnection,
  SharingNotifications,
} from './types';
import { requestWeeklyReview } from './weeklyReviewNotice';
import { requestWorkoutFocus } from './workoutFocus';
import { notificationWorkoutFocus } from './workoutFocusRequest';
import './FollowNotifications.css';

interface PersonProps {
  person: SharingConnection;
  onOpen: (person: SharingConnection) => void;
}

/** The photo of the person a notice is about, opening their shared profile. */
function PersonAvatar({ person, onOpen }: PersonProps) {
  return (
    <button
      type="button"
      className="follow-notification-avatar"
      // The name beside it is the keyboard and screen reader target; this adds a tap area.
      tabIndex={-1}
      aria-label={`View ${person.display_name}’s profile`}
      onClick={() => onOpen(person)}
    >
      <ProfileAvatar className="profile-avatar" user={{ ...person, username: '' }} />
    </button>
  );
}

/** The person's name, opening their shared profile. */
function PersonName({ person, onOpen }: PersonProps) {
  return (
    <button type="button" className="follow-notification-person" onClick={() => onOpen(person)}>
      {person.display_name}
    </button>
  );
}

/** The workout's name, as a button that covers the row and opens the workout in Social. */
function OpenWorkoutButton({
  name,
  label,
  onOpen,
}: {
  name: string;
  label: string;
  onOpen: () => void;
}) {
  return (
    <button type="button" className="follow-notification-open" aria-label={label} onClick={onOpen}>
      {name}
    </button>
  );
}

function NotificationDate({ since }: { since: string }) {
  return (
    <span className="follow-notification-date">
      {' · '}
      <time dateTime={since}>{notificationDate(since)}</time>
    </span>
  );
}

/** The inbox's rows, or why there are none. The bell opens the dialog around them. */
export function FollowNotificationList({
  items,
  rows,
  failed,
  releaseUnread,
  freshKeys,
  busy,
  page,
  pageCount,
  onPageChange,
  onClose,
  onOpenRelease,
  onRespond,
}: {
  /** Null until the first read has answered. */
  items: SharingNotifications | null;
  /** The page of notices to show. */
  rows: NotificationRow[];
  /** The last read failed; the dialog says so above. */
  failed: boolean;
  releaseUnread: boolean;
  /** Notices that were unread while the sheet has been open. */
  freshKeys: ReadonlySet<string>;
  busy: boolean;
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  onClose: () => void;
  onOpenRelease: () => void;
  onRespond: (person: SharingConnection, action: 'accept' | 'decline') => void;
}) {
  const list = useRef<HTMLUListElement>(null);

  function openPerson(person: SharingConnection) {
    onClose();
    requestSharedProfile(person);
  }
  /** Both the workout name and Reply open the comment in its workout on the Social feed. */
  function openComment(notice: CommentNotice) {
    onClose();
    requestWorkoutFocus(notificationWorkoutFocus({ kind: 'comment', item: notice })!);
  }
  function fresh(reference: NotificationReadReference): boolean {
    return freshKeys.has(notificationKey(reference));
  }

  return (
    <>
      {!items && !failed && <NotificationsLoading />}
      {items && rows.length === 0 && <p className="shared-card-empty">{NOTIFICATIONS_EMPTY}</p>}
      {rows.length > 0 && (
        <>
          <ul className="follow-notification-list" ref={list}>
            {rows.map((row) =>
              row.kind === 'release' ? (
                <li key={`release-${row.item.version}`} className="release-notification-row">
                  <span className="release-notification-icon" aria-hidden="true">
                    <Icon name="sparkle" />
                  </span>
                  <div className="follow-notification-copy">
                    <p>
                      <strong>Relay {row.item.version}</strong>
                      {releaseUnread && <span className="release-notification-new">New</span>}
                    </p>
                    <p>{row.item.title}</p>
                    {row.item.date && (
                      <span className="follow-notification-date release-notification-date">
                        <time dateTime={row.item.date}>{formatReleaseDate(row.item.date)}</time>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="pulse-button secondary small release-notification-view"
                    aria-label={`View Relay ${row.item.version} release notes`}
                    onClick={() => {
                      onClose();
                      onOpenRelease();
                    }}
                  >
                    View
                  </button>
                </li>
              ) : row.kind === 'weekly-review' ? (
                <li
                  key={`weekly-review-${row.item.weekStart}`}
                  className="release-notification-row weekly-review-notification-row"
                >
                  <span className="release-notification-icon" aria-hidden="true">
                    <Icon name="trend" />
                  </span>
                  <div className="follow-notification-copy">
                    <p>
                      <strong>Weekly review</strong>
                      {row.item.unread && <span className="release-notification-new">New</span>}
                    </p>
                    <p>
                      {dayMonth(row.item.weekStart)} – {dayMonth(row.item.weekEnd)}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="pulse-button secondary small release-notification-view"
                    aria-label="View last week's review"
                    onClick={() => {
                      onClose();
                      requestWeeklyReview();
                    }}
                  >
                    View
                  </button>
                </li>
              ) : row.kind === 'password-reset' ? (
                <li
                  key={`password-reset-${row.item.user_id}`}
                  className="release-notification-row password-reset-notification-row"
                >
                  <span className="release-notification-icon" aria-hidden="true">
                    <Icon name="key" />
                  </span>
                  <div className="follow-notification-copy">
                    <p>
                      <strong>{row.item.display_name}</strong>
                      {ADMIN_REQUEST_TEXT['password-reset']}
                      <NotificationDate since={row.item.requested_at} />
                    </p>
                  </div>
                  <button
                    type="button"
                    className="pulse-button secondary small release-notification-view"
                    aria-label={`Review ${row.item.display_name}’s password reset request`}
                    onClick={() => {
                      onClose();
                      requestAdminAccountFocus(row.item.user_id);
                    }}
                  >
                    Review
                  </button>
                </li>
              ) : row.kind === 'username-reminder' ? (
                <li
                  key={`username-reminder-${row.item.user_id}`}
                  className="release-notification-row username-reminder-notification-row"
                >
                  <span className="release-notification-icon" aria-hidden="true">
                    <Icon name="user" />
                  </span>
                  <div className="follow-notification-copy">
                    <p>
                      <strong>{row.item.display_name}</strong>
                      {ADMIN_REQUEST_TEXT['username-reminder']}
                      <NotificationDate since={row.item.requested_at} />
                    </p>
                  </div>
                  <button
                    type="button"
                    className="profile-secondary release-notification-view"
                    aria-label={`Review ${row.item.display_name}’s username request`}
                    onClick={() => {
                      onClose();
                      requestAdminAccountFocus(row.item.user_id);
                    }}
                  >
                    Review
                  </button>
                </li>
              ) : row.kind === 'comment' ? (
                <li
                  key={`comment-${row.item.notice_id}`}
                  className={`is-openable${fresh(notificationReference(row)) ? ' is-new' : ''}`}
                >
                  <PersonAvatar person={row.item} onOpen={openPerson} />
                  <div className="follow-notification-copy">
                    <p>
                      <strong>
                        <PersonName person={row.item} onOpen={openPerson} />
                      </strong>
                      {commentNoticeText(row.item.kind).verb}
                      <OpenWorkoutButton
                        name={row.item.workout_name}
                        label={`Open ${row.item.display_name}’s ${
                          commentNoticeText(row.item.kind).noun
                        } on ${row.item.workout_name}`}
                        onOpen={() => openComment(row.item)}
                      />
                      <NotificationDate since={row.item.since} />
                    </p>
                    <p>{row.item.body}</p>
                  </div>
                  {row.item.reaction && (
                    <span className="follow-notification-emoji">
                      {reactionEmoji(row.item.reaction)}
                    </span>
                  )}
                  {row.item.kind !== 'comment_reaction' && (
                    <button
                      type="button"
                      className="follow-notification-reply"
                      aria-label={`Reply to ${row.item.display_name}`}
                      title="Reply"
                      onClick={() => openComment(row.item)}
                    >
                      <Icon name="reply" />
                    </button>
                  )}
                </li>
              ) : row.kind === 'request' ? (
                <li
                  key={`request-${row.item.id}`}
                  className={fresh(notificationReference(row)) ? 'is-new' : undefined}
                >
                  <PersonAvatar person={row.item} onOpen={openPerson} />
                  <div className="follow-notification-copy">
                    <p>
                      <strong>
                        <PersonName person={row.item} onOpen={openPerson} />
                      </strong>{' '}
                      sent you a friend request
                      <NotificationDate since={row.item.since} />
                    </p>
                    <div className="follow-notification-actions">
                      <button
                        type="button"
                        className="profile-primary"
                        disabled={busy}
                        aria-label={`Accept ${row.item.display_name}`}
                        onClick={() => onRespond(row.item, 'accept')}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className="profile-secondary"
                        disabled={busy}
                        aria-label={`Decline ${row.item.display_name}`}
                        onClick={() => onRespond(row.item, 'decline')}
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                </li>
              ) : row.kind === 'reaction' ? (
                <li
                  key={`reaction-${row.item.workout_id}-${row.item.id}`}
                  className={`is-openable${fresh(notificationReference(row)) ? ' is-new' : ''}`}
                >
                  <PersonAvatar person={row.item} onOpen={openPerson} />
                  <div className="follow-notification-copy">
                    <p>
                      <strong>
                        <PersonName person={row.item} onOpen={openPerson} />
                      </strong>{' '}
                      reacted to{' '}
                      <OpenWorkoutButton
                        name={row.item.workout_name}
                        label={`Open ${row.item.display_name}’s reaction on ${row.item.workout_name}`}
                        onOpen={() => {
                          onClose();
                          requestWorkoutFocus(notificationWorkoutFocus(row)!);
                        }}
                      />
                      <NotificationDate since={row.item.since} />
                    </p>
                  </div>
                  <span
                    className="follow-notification-emoji"
                    aria-label={`Reacted ${reactionEmoji(row.item.reaction)}`}
                  >
                    {reactionEmoji(row.item.reaction)}
                  </span>
                </li>
              ) : (
                <li
                  key={`accepted-${row.item.id}`}
                  className={fresh(notificationReference(row)) ? 'is-new' : undefined}
                >
                  <PersonAvatar person={row.item} onOpen={openPerson} />
                  <div className="follow-notification-copy">
                    <p>
                      <strong>
                        <PersonName person={row.item} onOpen={openPerson} />
                      </strong>{' '}
                      accepted your friend request
                      <NotificationDate since={row.item.since} />
                    </p>
                  </div>
                  <Icon name="user" />
                </li>
              ),
            )}
          </ul>
          <PaginationControls
            currentPage={page}
            totalPages={pageCount}
            onPageChange={onPageChange}
            label="notifications"
            className="is-sheet-footer"
            scrollTarget={list}
          />
        </>
      )}
    </>
  );
}
