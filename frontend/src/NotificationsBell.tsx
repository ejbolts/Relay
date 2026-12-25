import { useContext, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { authErrorMessage } from './authForm';
import { Icon } from './Icon';
import { FollowNotificationList, ReleaseAnnouncement } from './lazyScreens';
import { onNotificationsChanged } from './notificationEvents';
import {
  notificationCount,
  notificationKey,
  notificationPageCount,
  notificationPageRows,
  notificationRows,
  notificationsInRows,
  notificationsLabel,
  type AppNoticeRows,
  type NotificationRow,
} from './notificationInbox';
import {
  markNotificationSnapshotRead,
  unreadNotificationReferences,
} from './notificationReadState';
import { useOpeningSettled } from './openingSettled';
import { PaginationControls } from './PaginationControls';
import { pollIntervalMs, shouldRefreshOnActivate } from './pollCadence';
import { PopupDialog } from './PopupDialog';
import {
  isPresenceConnected,
  onAdminRequestsChanged,
  onPresenceConnectionChange,
} from './presence';
import { ReleaseAnnouncementContext } from './releaseAnnouncementContext';
import type {
  PasswordResetRequest,
  SharingConnection,
  SharingNotifications,
  UsernameReminderRequest,
} from './types';
import { useUserSession } from './userContext';
import { useWeeklyReviewNotice } from './weeklyReviewNotice';
import './FollowNotifications.css';

function notificationPage(
  items: SharingNotifications,
  page: number,
  notices: AppNoticeRows,
): NotificationRow[] {
  return notificationPageRows(notificationRows(items, notices), page);
}

function displayedNotifications(
  items: SharingNotifications,
  page: number,
  notices: AppNoticeRows,
): SharingNotifications {
  return notificationsInRows(notificationPage(items, page, notices));
}

interface SharedInboxState {
  owner: string | null;
  items: SharingNotifications | null;
  lastFetchedAt: number;
  resetRequests: PasswordResetRequest[];
  usernameRequests: UsernameReminderRequest[];
  adminLastFetchedAt: number;
}

const emptySharedInbox = (owner: string | null): SharedInboxState => ({
  owner,
  items: null,
  lastFetchedAt: 0,
  resetRequests: [],
  usernameRequests: [],
  adminLastFetchedAt: 0,
});

// Shared across all mounted tab headers so switching Home/Training/Body/Social shows the same
// live count immediately and skips redundant fetches within the activation freshness window.
// Resets automatically when the signed-in user changes or when all headers unmount.
let sharedInbox: SharedInboxState = emptySharedInbox(null);
const inboxSubscribers = new Set<() => void>();

function readSharedInbox(owner: string | null): SharedInboxState {
  return sharedInbox.owner === owner ? sharedInbox : emptySharedInbox(owner);
}

function ensureSharedInboxOwner(owner: string | null): SharedInboxState {
  if (sharedInbox.owner !== owner) {
    sharedInbox = emptySharedInbox(owner);
  }
  return sharedInbox;
}

function updateSharedInbox(
  owner: string | null,
  patch: (current: SharedInboxState) => SharedInboxState,
) {
  sharedInbox = patch(ensureSharedInboxOwner(owner));
  for (const listener of inboxSubscribers) listener();
}

function patchSharedInboxIfOwner(
  owner: string | null,
  patch: (current: SharedInboxState) => SharedInboxState,
) {
  if (sharedInbox.owner !== owner) return;
  sharedInbox = patch(sharedInbox);
  for (const listener of inboxSubscribers) listener();
}

// The inbox read on its way, if any. The reading effect restarts whenever what it shows changes
// (the release notice, weekly review or page arrive just after opening), and a restarted read
// joins this one instead of sending the same request again. Reads for a change always send anew.
let inboxRead: { owner: string | null; read: Promise<SharingNotifications> } | null = null;

function readInbox(owner: string | null, join: boolean): Promise<SharingNotifications> {
  if (join && inboxRead?.owner === owner) return inboxRead.read;
  const entry = { owner, read: api.sharing.notifications() };
  inboxRead = entry;
  const done = () => {
    if (inboxRead === entry) inboxRead = null;
  };
  entry.read.then(done, done);
  return entry.read;
}

/** Opening the compact inbox reads displayed notices; requests remain actionable. */
export function NotificationsBell({ active }: { active: boolean }) {
  const announcement = useContext(ReleaseAnnouncementContext);
  const release = announcement?.release;
  const releaseUnread = announcement?.noticeUnread ?? false;
  const weeklyReview = useWeeklyReviewNotice();
  const sessionUser = useUserSession().user;
  const userId = sessionUser?.id ?? null;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  const isAdmin = sessionUser?.is_admin === true;
  const openingSettled = useOpeningSettled();
  const initialShared = readSharedInbox(userId);
  const [items, setItems] = useState<SharingNotifications | null>(() => initialShared.items);
  const [open, setOpen] = useState(false);
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);
  // Notices that were unread while the sheet has been open. Opening it marks them read, but
  // they keep their dot until the sheet is opened again.
  const [freshKeys, setFreshKeys] = useState<ReadonlySet<string>>(() => new Set());
  const list = useRef<HTMLUListElement>(null);
  const bell = useRef<HTMLButtonElement>(null);
  const restoreBellFocus = useRef(false);
  const [resetRequests, setResetRequests] = useState<PasswordResetRequest[]>(
    () => initialShared.resetRequests,
  );
  const [usernameRequests, setUsernameRequests] = useState<UsernameReminderRequest[]>(
    () => initialShared.usernameRequests,
  );
  // Read by the refresh below without restarting its polling when the requests change.
  const resetRequestsRef = useRef(resetRequests);
  resetRequestsRef.current = resetRequests;
  const usernameRequestsRef = useRef(usernameRequests);
  usernameRequestsRef.current = usernameRequests;

  useEffect(() => {
    const syncFromStore = () => {
      const current = ensureSharedInboxOwner(userId);
      setItems(current.items);
      setResetRequests(current.resetRequests);
      setUsernameRequests(current.usernameRequests);
    };
    syncFromStore();
    inboxSubscribers.add(syncFromStore);
    return () => {
      inboxSubscribers.delete(syncFromStore);
      if (inboxSubscribers.size === 0) sharedInbox = emptySharedInbox(null);
    };
  }, [userId]);

  useEffect(() => {
    // Until the first read answers, the bell counts what this device saw last, so it doesn't
    // appear late on opening and still shows offline. The read still goes out and replaces it.
    if (!userId || readSharedInbox(userId).items) return;
    let cancelled = false;
    void api.saved.notifications().then(
      (saved) => {
        if (cancelled || !saved) return;
        patchSharedInboxIfOwner(userId, (current) =>
          current.items ? current : { ...current, items: saved },
        );
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    // Runs after the notes dialog has closed, so its own focus restoration cannot override this.
    if (releaseOpen || !restoreBellFocus.current) return;
    restoreBellFocus.current = false;
    bell.current?.focus();
  }, [releaseOpen]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let refreshing = false;
    let refreshAgain = false;
    let timer: number | undefined;
    const visible = () => document.visibilityState !== 'hidden';
    async function refresh(join = false) {
      if (cancelled || !visible()) return;
      if (refreshing) {
        refreshAgain = true;
        return;
      }
      refreshing = true;
      try {
        do {
          refreshAgain = false;
          const next = await readInbox(userId, join);
          join = false;
          if (cancelled) return;
          updateSharedInbox(userId, (current) => ({
            ...current,
            items: next,
            lastFetchedAt: Date.now(),
          }));
          setError(null);
          const unread = unreadNotificationReferences(
            displayedNotifications(next, page, {
              release,
              releaseUnread,
              weeklyReview,
              resetRequests: resetRequestsRef.current,
              usernameRequests: usernameRequestsRef.current,
            }),
          );
          if (open && unread.length) {
            await api.sharing.markNotificationsRead(unread);
            if (!cancelled) {
              updateSharedInbox(userId, (current) => ({
                ...current,
                items: current.items && markNotificationSnapshotRead(current.items, unread),
              }));
            }
          }
        } while (refreshAgain && !cancelled && visible());
      } catch (reason) {
        if (!cancelled) setError(authErrorMessage(reason));
      } finally {
        refreshing = false;
        if (refreshAgain && !cancelled) void refresh();
      }
    }
    const currentShared = ensureSharedInboxOwner(userId);
    if (
      open ||
      attempt > 0 ||
      currentShared.items === null ||
      shouldRefreshOnActivate(currentShared.lastFetchedAt, Date.now())
    ) {
      void refresh(true);
    }
    const schedule = () => {
      if (timer !== undefined) window.clearInterval(timer);
      if (cancelled) return;
      timer = window.setInterval(
        () => void refresh(),
        pollIntervalMs('notifications', isPresenceConnected()),
      );
    };
    schedule();
    const stopConnection = onPresenceConnectionChange(schedule);
    const onFocus = () => void refresh();
    const stopNotifications = onNotificationsChanged(onFocus);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearInterval(timer);
      stopConnection();
      stopNotifications();
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [active, open, attempt, page, release, releaseUnread, weeklyReview, userId]);

  useEffect(() => {
    // Administrators also see people waiting for a temporary password or their username, until
    // it is handled. Home doesn't need them to open, so they wait for its opening reads.
    if (!active || !isAdmin || !openingSettled) return;
    let cancelled = false;
    let timer: number | undefined;
    function refresh() {
      if (document.visibilityState === 'hidden') return;
      void api.admin
        .passwordResetRequests()
        .then((next) => {
          if (!cancelled) {
            updateSharedInbox(userId, (current) => ({
              ...current,
              resetRequests: next,
              adminLastFetchedAt: Date.now(),
            }));
          }
        })
        .catch(() => undefined);
      void api.admin
        .usernameReminderRequests()
        .then((next) => {
          if (!cancelled) {
            updateSharedInbox(userId, (current) => ({
              ...current,
              usernameRequests: next,
              adminLastFetchedAt: Date.now(),
            }));
          }
        })
        .catch(() => undefined);
    }
    const currentShared = ensureSharedInboxOwner(userId);
    if (open || shouldRefreshOnActivate(currentShared.adminLastFetchedAt, Date.now())) {
      refresh();
    }
    const schedule = () => {
      if (timer !== undefined) window.clearInterval(timer);
      if (cancelled) return;
      timer = window.setInterval(refresh, pollIntervalMs('admin_requests', isPresenceConnected()));
    };
    schedule();
    const stopConnection = onPresenceConnectionChange(schedule);
    // Servers say when either list changes, so the timer is only a safety net.
    const stopRequests = onAdminRequestsChanged(refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearInterval(timer);
      stopConnection();
      stopRequests();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [active, isAdmin, open, userId, openingSettled]);
  const waitingResets = isAdmin ? resetRequests : [];
  const waitingUsernames = isAdmin ? usernameRequests : [];

  useEffect(() => {
    if (!open || !items) return;
    const unread = unreadNotificationReferences(items).map(notificationKey);
    setFreshKeys((current) =>
      unread.every((key) => current.has(key)) ? current : new Set([...current, ...unread]),
    );
  }, [open, items]);

  async function respond(person: SharingConnection, action: 'accept' | 'decline') {
    if (busy) return;
    const startedOwner = userId;
    setBusy(true);
    setError(null);
    try {
      if (action === 'accept') await api.sharing.acceptFriend(person.id);
      else await api.sharing.removeFriend(person.id);
      if (userIdRef.current !== startedOwner) return;
      patchSharedInboxIfOwner(startedOwner, (current) => ({
        ...current,
        items: current.items && {
          ...current.items,
          requests: current.items.requests.filter((item) => item.id !== person.id),
        },
      }));
      setAttempt((current) => current + 1);
    } catch (reason) {
      if (userIdRef.current === startedOwner) setError(authErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  // Waiting friend requests always count; everything else counts until it has been read.
  const currentItems = items ?? { requests: [], accepted: [] };
  const notices = {
    release,
    releaseUnread,
    weeklyReview,
    resetRequests: waitingResets,
    usernameRequests: waitingUsernames,
  };
  const count = notificationCount(items, notices);
  const rows = notificationRows(currentItems, notices);
  const total = rows.length;
  const pageCount = notificationPageCount(total);
  const currentPage = Math.min(page, pageCount);
  const pageRows = notificationPage(currentItems, page, notices);
  return (
    <>
      <button
        ref={bell}
        type="button"
        className="icon-button-pulse follow-notification-button"
        aria-label={notificationsLabel(count)}
        aria-haspopup="dialog"
        onClick={() => {
          setPage(1);
          setFreshKeys(new Set());
          setOpen(true);
        }}
      >
        <Icon name="bell" />
        {count > 0 && (
          <span className="profile-request-badge" aria-hidden="true">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>
      {open && (
        <PopupDialog
          title="Notifications"
          className="follow-notifications"
          onClose={() => setOpen(false)}
        >
          {error && (
            <p className="inline-error" role="alert">
              {error}{' '}
              <button
                type="button"
                className="pulse-button link small"
                onClick={() => setAttempt((value) => value + 1)}
              >
                Try again
              </button>
            </p>
          )}
          <FollowNotificationList
            items={items}
            rows={pageRows}
            failed={error !== null}
            releaseUnread={releaseUnread}
            freshKeys={freshKeys}
            busy={busy}
            list={list}
            onClose={() => setOpen(false)}
            onOpenRelease={() => {
              announcement?.readNotice();
              setReleaseOpen(true);
            }}
            onRespond={(person, action) => void respond(person, action)}
          />
          <PaginationControls
            currentPage={currentPage}
            totalPages={pageCount}
            onPageChange={setPage}
            label="notifications"
            className="is-sheet-footer"
            scrollTarget={list}
          />
        </PopupDialog>
      )}
      {releaseOpen && announcement && (
        <ReleaseAnnouncement
          onClose={() => {
            restoreBellFocus.current = true;
            setReleaseOpen(false);
          }}
        />
      )}
    </>
  );
}
