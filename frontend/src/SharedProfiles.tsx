import { useWeightUnit } from './trainingPreferencesContext';
import { bodyGoalTarget, maintenanceRange } from './bodyMeasurementHistory';
import { formatWeight, weightFromKg, type WeightUnit } from './weightUnits';
import {
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { api, ApiError } from './api';
import { authErrorMessage } from './authForm';
import { clipBodyWeightGoalPath } from './bodyTrend';
import { Icon } from './Icon';
import { LoadProblem } from './LoadProblem';
import { ProfileAvatar } from './ProfileAvatar';
import { SharedBorderAvatar } from './SharedBorderAvatar';
import { SharedCollectionDialog } from './SharedCollectionDialog';
import type { CollectionTab } from './ProfileBorderPicker';
import { ProfileBadgeRow } from './ProfileBadgeRow';
import { useCopyAccountId } from './useCopyAccountId';
import { useMenuOnScreen } from './useMenuOnScreen';
import { ProfileIdentity } from './ProfileIdentity';
import { SexMark } from './SexMark';
import { SharedBodySizesCard } from './SharedBodySizesCard';
import { FriendInviteButton } from './FriendQrCode';
import { useUserSession } from './userContext';
import { PaginationControls } from './PaginationControls';
import {
  LINKED_WORKOUT_MISSING,
  LINKED_WORKOUT_PAGE_SIZE,
  linkedWorkoutNeedsMore,
  NO_SHARED_WORKOUT_FILTERS,
  sharedFiltersDay,
  sharedFiltersForExercise,
  sharedFiltersOnDay,
  sharedFiltersWithMachine,
} from './sharedHistoryFilters';
import { SharedWorkoutFilterToggle, SharedWorkoutFilters } from './SharedWorkoutFilters';
import { ConsistencyCard } from './ConsistencyCard';
import { consistencyWeeks, firstTrainingDay } from './consistencyWeeks';
import { WorkoutCalendar, WorkoutCalendarLegend } from './WorkoutCalendar';
import { splitCalendarDays } from './trainingSplit';
import { builtinTypeColors, calendarLegendTypes } from './workoutTypes';
import { entriesInMonths } from './calendarRange';
import { ImportedShare, TrainingTimeCard } from './TrainingTimeStats';
import { useBackLayer } from './overlayBack';
import { PopupDialog } from './PopupDialog';
import { RoutinePanel } from './RoutinePanel';
import { HeadToHeadCard } from './LiftComparison';
import { formatMemberSince } from './profileDisplay';
import { TrendChart, type GoalPath } from './TrendChart';
import type { FriendConnectionsState } from './friendConnections';
import {
  blockConfirmation,
  connectionDate,
  friendAction,
  friendListDetail,
  friendPill,
  friendsOnlyNotice,
  inviteMessage,
  inviteSendsRequest,
  profileStats,
  searchResultDetail,
  SHARED_HISTORY_KIND as HISTORY_KIND,
  SHARED_HISTORY_TABS as HISTORY_TABS,
  SHARED_WORKOUT_PAGE_SIZE,
  sharedHistoryEmpty,
  SHARING_LOCKED,
  BODY_WEIGHT_CHART_DAYS,
  sharedBodyWeight,
  sharedGoalsSummary,
  signedWeightChange,
  sinceMonthLabel,
  unavailableProfile,
  type InviteResult,
  type SharedHistoryTab as HistoryTab,
} from './sharedProfileDisplay';
import { focusIfLost } from './dialogFocus';
import { byLiveActivity, useNow } from './presence';
import { dayMonth } from './trainingSummary';
import { useGoalRemoval } from './useGoalRemoval';
import { Toast } from './Toast';
import { localDate } from './utils';
import {
  cachedSharedProfile,
  forgetSharedProfile,
  pendingSharedProfile,
  storeSharedProfile,
  updateCachedReactions,
  workoutsFromCache,
  type SharedProfileData,
} from './sharedProfileCache';
import type {
  FriendConnections,
  FriendStatus,
  MachinePhoto,
  PersonalRecord,
  SharedBodyMeasurement,
  SharedGoals,
  SharedProfile,
  SharedProfileSummary,
  SuggestedProfilePage,
  SharedConsistency,
  SharedWorkoutFilters as WorkoutFilters,
  SharedWorkoutFilterOptions,
  SharedWorkoutPage,
  SharingConnection,
  TrackedWorkout,
  WorkoutReactions,
  WorkoutType,
} from './types';

type LoadState = 'loading' | 'ready' | 'locked' | 'missing' | 'blocked' | 'error';

function loadStateFor(reason: unknown): LoadState {
  if (reason instanceof ApiError && reason.code === 'sharing_required') return 'locked';
  if (reason instanceof ApiError && reason.status === 404) return 'missing';
  return 'error';
}

function avatarUser(member: {
  display_name: string;
  profile_photo_url: string | null;
  profile_border?: string | null;
}) {
  return {
    display_name: member.display_name,
    username: '',
    profile_photo_url: member.profile_photo_url,
    profile_border: member.profile_border,
  };
}

export function SharingLocked({
  onChooseSharing,
  title = SHARING_LOCKED.title,
}: {
  onChooseSharing: () => void;
  title?: string;
}) {
  return (
    <section className="settings-panel panel sharing-locked" aria-labelledby="sharing-locked-title">
      <header>
        <div>
          <p className="section-kicker">SHARING</p>
          <h2 id="sharing-locked-title">{title}</h2>
        </div>
      </header>
      <p>{SHARING_LOCKED.body}</p>
      <button type="button" className="profile-primary" onClick={onChooseSharing}>
        {SHARING_LOCKED.action}
      </button>
    </section>
  );
}

/** A search result's friend action: Add friend, Accept, Cancel request, or a Friends label. */
function FriendButton({
  profile,
  onChange,
}: {
  profile: SharedProfileSummary;
  onChange: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (profile.is_you) return null;
  const choice = friendAction(profile);
  if (!choice) {
    return (
      <span className="friend-status-label">
        <Icon name="check" /> Friends
      </span>
    );
  }
  const action = {
    ...choice,
    run: {
      add: () => api.sharing.addFriend(profile.id),
      accept: () => api.sharing.acceptFriend(profile.id),
      cancel: () => api.sharing.removeFriend(profile.id),
    }[choice.kind],
  };

  async function run() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action.run();
      onChange();
    } catch (reason) {
      setError(authErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shared-follow compact">
      <button
        type="button"
        className={action.primary ? 'profile-primary' : 'profile-secondary'}
        disabled={busy}
        aria-label={`${action.label}: ${profile.display_name}`}
        onClick={() => void run()}
      >
        {busy && <span className="auth-spinner" aria-hidden="true" />}
        <span>{action.label}</span>
      </button>
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * A profile page's friend control: Add friend, Accept or Decline, or Requested and Friends pills.
 * Its menu copies the member's account UUID, cancels a request, removes a friend or blocks them.
 */
function ProfileFriendControl({
  profile,
  onChange,
  onBlocked,
}: {
  profile: SharedProfileSummary;
  onChange: (status: FriendStatus) => void;
  onBlocked: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const accountId = useRef<HTMLElement>(null);
  const copyAccountId = useCopyAccountId();
  const menuId = useId();
  const viewerId = useUserSession().user?.id ?? null;
  // Remove friend waits out an Undo window before it is sent, so Undo keeps the friendship
  // without a new request. Leaving the profile sends it at once.
  const removal = useGoalRemoval<{ id: string }>({
    remove: (id) => api.sharing.removeFriend(id),
    onRemoved: () => onChange('none'),
    onRestore: () => undefined,
    onFailed: () => setError('Could not remove this friend. You are still friends.'),
  });

  useMenuOnScreen(menu, open);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLButtonElement>('button')?.focus();
    function outside(event: PointerEvent) {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  useBackLayer(open, () => setOpen(false), trigger);

  if (profile.is_you) return null;
  const status = removal.pending ? 'none' : profile.friend_status;
  const since = status === 'friends' ? sinceMonthLabel(profile.friends_since) : null;
  const pill = friendPill(status);
  const spinner = <span className="auth-spinner" aria-hidden="true" />;

  async function run(action: () => Promise<FriendStatus>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const next = await action();
      setOpen(false);
      onChange(next);
    } catch (reason) {
      setError(authErrorMessage(reason));
    } finally {
      setBusy(false);
      // Accept, Decline and Add friend go once answered; the button beside them stays.
      window.requestAnimationFrame(() => focusIfLost(trigger.current));
    }
  }

  const add = () => run(async () => (await api.sharing.addFriend(profile.id)).status);
  const accept = () => run(async () => (await api.sharing.acceptFriend(profile.id)).status);
  const remove = () =>
    run(async () => {
      await api.sharing.removeFriend(profile.id);
      return 'none';
    });

  async function block() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.sharing.blockMember(profile.id);
      setConfirmBlock(false);
      onBlocked();
    } catch (reason) {
      setError(authErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shared-follow profile-follow">
      <div className="profile-friend-actions">
        {status === 'none' && (
          <button
            type="button"
            className="pulse-button primary small profile-follow-button is-follow"
            disabled={busy}
            onClick={() => void add()}
          >
            {busy && spinner}
            <span>Add friend</span>
          </button>
        )}
        {status === 'incoming' && (
          <>
            <button
              type="button"
              className="pulse-button primary small profile-follow-button is-follow"
              disabled={busy}
              onClick={() => void accept()}
            >
              {busy && spinner}
              <span>Accept</span>
            </button>
            <button
              type="button"
              className="pulse-button secondary small profile-follow-button"
              disabled={busy}
              onClick={() => void remove()}
            >
              <span>Decline</span>
            </button>
          </>
        )}
        <div className="profile-follow-menu-wrap">
          <button
            ref={trigger}
            type="button"
            className={`pulse-button secondary small profile-follow-button${pill ? '' : ' icon-only is-more'}`}
            disabled={busy}
            aria-label={pill ? undefined : `More options for ${profile.display_name}`}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={open ? menuId : undefined}
            onClick={() => {
              setError(null);
              setOpen(!open);
            }}
          >
            {pill ? (
              <>
                {busy ? spinner : status === 'friends' && <Icon name="check" />}
                <span>{pill}</span>
                <Icon name="chevron-down" />
              </>
            ) : (
              <Icon name="more" />
            )}
          </button>
          {open && (
            <div ref={menu} id={menuId} className="app-menu profile-follow-menu" role="menu">
              {since && <p>{since}</p>}
              <button
                type="button"
                role="menuitem"
                className="profile-follow-menu-copy"
                onClick={() =>
                  void copyAccountId(profile.id, accountId.current).then((copied) => {
                    // Left open when the clipboard is refused, with the UUID selected to copy.
                    if (copied) setOpen(false);
                  })
                }
              >
                Copy UUID
                <code ref={accountId}>{profile.id}</code>
              </button>
              {status === 'friends' && (
                <button
                  type="button"
                  role="menuitem"
                  className="is-danger"
                  disabled={busy}
                  onClick={() => {
                    setOpen(false);
                    setError(null);
                    // A copy saved while friends must not reopen once the removal is sent.
                    forgetSharedProfile(viewerId, profile.id);
                    removal.start({ id: profile.id }, 0);
                  }}
                >
                  Remove friend
                </button>
              )}
              {status === 'outgoing' && (
                <button
                  type="button"
                  role="menuitem"
                  className="is-danger"
                  disabled={busy}
                  onClick={() => void remove()}
                >
                  Cancel request
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                className="is-danger"
                disabled={busy}
                onClick={() => {
                  setOpen(false);
                  setConfirmBlock(true);
                }}
              >
                Block
              </button>
            </div>
          )}
        </div>
      </div>
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
      {confirmBlock && (
        <PopupDialog
          title={blockConfirmation(profile.display_name).title}
          className="friend-block-dialog"
          size="compact"
          busy={busy}
          onClose={() => setConfirmBlock(false)}
          actions={
            <>
              <button
                type="button"
                autoFocus
                disabled={busy}
                onClick={() => setConfirmBlock(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="popup-primary-action is-danger"
                disabled={busy}
                onClick={() => void block()}
              >
                Block
              </button>
            </>
          }
        >
          <p>{blockConfirmation(profile.display_name).body}</p>
        </PopupDialog>
      )}
      {removal.pending && (
        <Toast
          id={removal.pending.goal.id}
          message={`Removed ${profile.display_name}`}
          duration="important"
          action={{ label: 'Undo', run: removal.undo }}
          dismissLabel="Dismiss friend removal notification"
          onDismiss={removal.dismiss}
        />
      )}
    </div>
  );
}

function FriendRow({
  person,
  detail,
  onOpen,
  actions,
}: {
  person: {
    display_name: string;
    profile_photo_url: string | null;
    profile_border?: string | null;
  };
  detail?: string;
  onOpen?: () => void;
  actions?: ReactNode;
}) {
  return (
    <li>
      <button
        type="button"
        className="friend-open"
        disabled={!onOpen}
        aria-label={onOpen ? `Open ${person.display_name}'s profile` : undefined}
        onClick={onOpen}
      >
        <ProfileAvatar
          className="shared-profile-avatar small"
          size={2.4}
          user={avatarUser(person)}
        />
        <span className="shared-connection-copy">
          <strong>{person.display_name}</strong>
          {detail && <small>{detail}</small>}
        </span>
        {onOpen && !actions && <Icon name="chevron-right" />}
      </button>
      {actions && <span className="shared-connection-actions">{actions}</span>}
    </li>
  );
}

function FriendGroup({
  title,
  count,
  highlighted = false,
  children,
}: {
  title: string;
  count?: number;
  highlighted?: boolean;
  children: ReactNode[];
}) {
  return (
    <div className={`friend-group${highlighted ? ' friend-requests' : ''}`}>
      <h3>
        {title}
        {count !== undefined && <span>{count}</span>}
      </h3>
      <ul>{children}</ul>
    </div>
  );
}

export function PeopleSearch({
  active,
  refreshKey,
  onOpenProfile,
  onFriendChanged,
  onChooseSharing,
}: {
  active: boolean;
  refreshKey: string;
  onOpenProfile: (profile: SharedProfileSummary) => void;
  onFriendChanged: () => void;
  /** Shows the account's own friend QR code beside the heading. */
  onChooseSharing?: () => void;
}) {
  const { user } = useUserSession();
  const id = useId();
  const [input, setInput] = useState('');
  const [submitted, setSubmitted] = useState({ term: '', serial: 0 });
  const [results, setResults] = useState<SharedProfileSummary[]>([]);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!active || !submitted.term) return;
    let cancelled = false;
    setState('loading');
    setError(null);
    api.sharing
      .profiles(submitted.term)
      .then((profiles) => {
        if (cancelled) return;
        setResults(profiles.filter((profile) => !profile.is_you));
        setState('ready');
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setError(authErrorMessage(reason));
        setState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [active, submitted, refreshKey]);
  return (
    <div className="friend-group people-search">
      <div className="people-search-heading">
        <h3>Search people</h3>
        {user && onChooseSharing && (
          <FriendInviteButton user={user} onChooseSharing={onChooseSharing} labelled />
        )}
      </div>
      <form
        className="people-search-form"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (input.trim())
            setSubmitted((current) => ({ term: input.trim(), serial: current.serial + 1 }));
        }}
      >
        <label className="sr-only" htmlFor={id}>
          Profile name or UUID
        </label>
        <input
          id={id}
          type="search"
          value={input}
          maxLength={100}
          autoComplete="off"
          placeholder="Name or UUID"
          onChange={(event) => {
            const next = event.target.value;
            setInput(next);
            if (!next.trim()) {
              setSubmitted((current) => ({ term: '', serial: current.serial + 1 }));
              setResults([]);
              setState('idle');
              setError(null);
            }
          }}
        />
        <button
          type="submit"
          className="profile-primary"
          disabled={!input.trim() || (state === 'loading' && input.trim() === submitted.term)}
          aria-busy={state === 'loading'}
        >
          <Icon name="search" /> Search
        </button>
      </form>
      <p className="shared-card-empty">
        Search by profile name, username or full UUID. Only shared profiles appear.
      </p>
      {state === 'loading' && (
        <p className="sharing-loading" role="status">
          Searching…
        </p>
      )}
      {state === 'error' && (
        <div className="sharing-load-error">
          <p className="inline-error" role="alert">
            {error ?? 'Could not search people.'}
          </p>
          <button
            type="button"
            className="profile-secondary"
            onClick={() => setSubmitted((current) => ({ ...current, serial: current.serial + 1 }))}
          >
            Try again
          </button>
        </div>
      )}
      {state === 'ready' && (
        <>
          <p className="people-search-summary" role="status">
            {results.length} {results.length === 1 ? 'account' : 'accounts'} found for “
            {submitted.term}”.
          </p>
          {results.length === 0 ? (
            <p className="shared-card-empty">No shared accounts found. Check the name or UUID.</p>
          ) : (
            <ul>
              {results.map((profile) => (
                <FriendRow
                  key={profile.id}
                  person={profile}
                  detail={searchResultDetail(profile)}
                  onOpen={() => onOpenProfile(profile)}
                  actions={<FriendButton profile={profile} onChange={onFriendChanged} />}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

export function SuggestedFriends({
  active,
  refreshKey,
  onOpenProfile,
  onFriendChanged,
}: {
  active: boolean;
  refreshKey: string;
  onOpenProfile: (profile: SharedProfileSummary) => void;
  onFriendChanged: () => void;
}) {
  const [requestedPage, setRequestedPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<SuggestedProfilePage | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setState('loading');
    setError(null);
    api.sharing
      .suggestions(requestedPage)
      .then((page) => {
        if (cancelled) return;
        setResult(page);
        setState('ready');
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setError(authErrorMessage(reason));
        setState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [active, refreshKey, requestedPage, revision]);
  const pageCount = result ? Math.ceil(result.total / result.page_size) : 0;
  // A page that is loading keeps the previous one on screen, so the list and pager stay put.
  const loading = state === 'loading';
  return (
    <div
      className="friend-group suggested-friends"
      aria-labelledby={headingId}
      aria-busy={loading && result !== null}
    >
      <h3 id={headingId} ref={heading}>
        Suggested friends
      </h3>
      {loading && !result && (
        <p role="status" className="sharing-loading">
          Loading suggestions…
        </p>
      )}
      {state === 'error' && (
        <div className="sharing-load-error">
          <p className="inline-error" role="alert">
            {error ?? 'Could not load suggestions.'}
          </p>
          <button
            type="button"
            className="profile-secondary"
            onClick={() => setRevision((value) => value + 1)}
          >
            Try again
          </button>
        </div>
      )}
      {state !== 'error' && result && (
        <>
          {result.profiles.length === 0 ? (
            <p className="shared-card-empty">No suggested friends right now.</p>
          ) : (
            <ul>
              {result.profiles.map((profile) => (
                <FriendRow
                  key={profile.id}
                  person={profile}
                  detail={`@${profile.username}`}
                  onOpen={() => onOpenProfile(profile)}
                  actions={
                    <FriendButton
                      profile={profile}
                      onChange={() => {
                        setRevision((value) => value + 1);
                        onFriendChanged();
                      }}
                    />
                  }
                />
              ))}
            </ul>
          )}
          <PaginationControls
            label="suggested friends"
            currentPage={result.page}
            totalPages={pageCount}
            busy={loading}
            scrollTarget={heading}
            onPageChange={setRequestedPage}
          />
        </>
      )}
    </div>
  );
}

/**
 * Social's Friends tab: requests, people search, your friends, public suggestions, sent requests
 * and blocks.
 */
export function FindPanel({
  active,
  connections,
  state,
  error,
  onRetry,
  onChanged,
  onOpenProfile,
  onChooseSharing,
}: {
  active: boolean;
  connections: FriendConnections | null;
  state: FriendConnectionsState;
  error: string | null;
  onRetry: () => void;
  onChanged: () => void;
  onOpenProfile: (profile: Pick<SharedProfileSummary, 'id' | 'display_name'>) => void;
  onChooseSharing: () => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [searchVersion, setSearchVersion] = useState(0);
  const panel = useRef<HTMLElement>(null);
  const now = useNow(connections?.friends.some((friend) => friend.presence) ?? false);

  function blockedGroup(blocked: SharingConnection[]) {
    return (
      <FriendGroup title="Blocked" count={blocked.length}>
        {blocked.map((person) => (
          <FriendRow
            key={person.id}
            person={person}
            detail={connectionDate('blocked', person.since)}
            actions={
              <button
                type="button"
                className="profile-secondary"
                disabled={busyId !== null}
                aria-label={`Unblock ${person.display_name}`}
                onClick={() => void respond(person, 'unblock')}
              >
                Unblock
              </button>
            }
          />
        ))}
      </FriendGroup>
    );
  }

  async function respond(person: SharingConnection, action: 'accept' | 'remove' | 'unblock') {
    if (busyId) return;
    setBusyId(person.id);
    setActionError(null);
    try {
      if (action === 'accept') await api.sharing.acceptFriend(person.id);
      else if (action === 'unblock') await api.sharing.unblockMember(person.id);
      else await api.sharing.removeFriend(person.id);
      onChanged();
      setSearchVersion((version) => version + 1);
    } catch (reason) {
      setActionError(authErrorMessage(reason));
    } finally {
      // The person's row goes once the list is read again, and the button just used with it.
      focusIfLost(panel.current);
      setBusyId(null);
    }
  }

  if (!connections || state === 'locked') {
    if (state === 'locked') {
      return (
        <>
          <SharingLocked onChooseSharing={onChooseSharing} />
          {(connections?.blocked.length ?? 0) > 0 && (
            <section className="settings-panel panel sharing-connections find-panel">
              {actionError && (
                <p className="inline-error" role="alert">
                  {actionError}
                </p>
              )}
              {blockedGroup(connections!.blocked)}
            </section>
          )}
        </>
      );
    }
    return state === 'error' ? (
      <LoadProblem message={error ?? 'Could not load your friends.'} onRetry={onRetry} />
    ) : (
      <FriendsSkeleton />
    );
  }
  const open = (person: SharingConnection) => () => onOpenProfile(person);
  const people = [
    ...connections.friends,
    ...connections.requests,
    ...connections.sent,
    ...connections.blocked,
  ];
  return (
    <section
      ref={panel}
      className="settings-panel panel sharing-connections find-panel"
      aria-label="Find friends"
      tabIndex={-1}
    >
      {actionError && (
        <p className="inline-error" role="alert">
          {actionError}
        </p>
      )}
      {connections.requests.length > 0 && (
        <FriendGroup title="Friend requests" count={connections.requests.length} highlighted>
          {connections.requests.map((person) => (
            <FriendRow
              key={person.id}
              person={person}
              detail={connectionDate('request', person.since)}
              onOpen={open(person)}
              actions={
                <>
                  <button
                    type="button"
                    className="profile-primary"
                    disabled={busyId !== null}
                    aria-label={`Accept ${person.display_name}`}
                    onClick={() => void respond(person, 'accept')}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="profile-secondary"
                    disabled={busyId !== null}
                    aria-label={`Decline ${person.display_name}`}
                    onClick={() => void respond(person, 'remove')}
                  >
                    Decline
                  </button>
                </>
              }
            />
          ))}
        </FriendGroup>
      )}
      <PeopleSearch
        active={active}
        refreshKey={`${searchVersion}:${people.map((person) => person.id).join(',')}`}
        onOpenProfile={onOpenProfile}
        onFriendChanged={onChanged}
        onChooseSharing={onChooseSharing}
      />
      {connections.friends.length > 0 && (
        <FriendGroup title="Friends" count={connections.friends.length}>
          {byLiveActivity(connections.friends, (friend) => friend.presence).map((friend) => (
            <FriendRow
              key={friend.id}
              person={friend}
              detail={friendListDetail(friend, now)}
              onOpen={open(friend)}
            />
          ))}
        </FriendGroup>
      )}
      <SuggestedFriends
        active={active}
        refreshKey={`${searchVersion}:${people.map((person) => person.id).join(',')}`}
        onOpenProfile={onOpenProfile}
        onFriendChanged={onChanged}
      />
      {connections.sent.length > 0 && (
        <FriendGroup title="Sent requests" count={connections.sent.length}>
          {connections.sent.map((person) => (
            <FriendRow
              key={person.id}
              person={person}
              detail={connectionDate('sent', person.since)}
              onOpen={open(person)}
              actions={
                <button
                  type="button"
                  className="profile-secondary"
                  disabled={busyId !== null}
                  aria-label={`Cancel request to ${person.display_name}`}
                  onClick={() => void respond(person, 'remove')}
                >
                  Cancel
                </button>
              }
            />
          ))}
        </FriendGroup>
      )}
      {connections.blocked.length > 0 && blockedGroup(connections.blocked)}
    </section>
  );
}

function ProgressBar({ value, label }: { value: number; label: string }) {
  const percent = Math.round(Math.min(Math.max(value, 0), 1) * 100);
  return (
    <div
      className="shared-progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}

/** The goal line within the charted dates, labelled like the Body screen's. */
function bodyWeightGoalPath(
  goals: SharedGoals | null,
  startDate: string,
  endDate: string,
  weightUnit: WeightUnit,
): GoalPath | null {
  const goal = goals?.body_weight;
  const clipped = goal ? clipBodyWeightGoalPath(goal, startDate, endDate) : null;
  if (!goal || !clipped) return null;
  return {
    startDate: clipped.start_date,
    startValue: weightFromKg(clipped.start_weight_kg, weightUnit),
    endDate: clipped.target_date,
    endValue: weightFromKg(clipped.target_weight_kg, weightUnit),
    ...(maintenanceRange(goal)
      ? {
          minValue: weightFromKg(goal.maintenance_min_kg!, weightUnit),
          maxValue: weightFromKg(goal.maintenance_max_kg!, weightUnit),
        }
      : {}),
    label: `Goal ${bodyGoalTarget(goal, weightUnit)}`,
  };
}

function BodyWeightCard({
  measurements,
  goals,
}: {
  measurements: SharedBodyMeasurement[];
  goals: SharedGoals | null;
}) {
  const weightUnit = useWeightUnit();
  const summary = useMemo(() => sharedBodyWeight(measurements), [measurements]);
  const latest = summary?.latest;
  const recent = summary?.recent ?? [];
  const latestFat = summary?.latestFat ?? null;
  const change = summary?.change ?? null;

  return (
    <section className="pulse-card shared-card" aria-labelledby="shared-body-weight-title">
      <header className="pulse-card-header">
        <h2 id="shared-body-weight-title">Body weight</h2>
        {latest && <span>{dayMonth(latest.measurement_date)}</span>}
      </header>
      {!latest ? (
        <p className="shared-card-empty">No weigh-ins yet.</p>
      ) : (
        <>
          <dl className="shared-stat-row">
            <div>
              <dt>Latest</dt>
              <dd className="num">{formatWeight(latest.weight_kg, weightUnit, 1)}</dd>
            </div>
            {change !== null && (
              <div>
                <dt>{BODY_WEIGHT_CHART_DAYS} days</dt>
                <dd className="num">{signedWeightChange(change, weightUnit)}</dd>
              </div>
            )}
            {latestFat !== null && (
              <div>
                <dt>Body fat</dt>
                <dd className="num">{latestFat}%</dd>
              </div>
            )}
          </dl>
          {recent.length > 1 && (
            <TrendChart
              points={recent.map((point) => ({
                ...point,
                value: weightFromKg(point.value, weightUnit),
              }))}
              label={`Body weight over the last ${BODY_WEIGHT_CHART_DAYS} days`}
              seriesLabel="Body weight"
              unit={weightUnit}
              area={false}
              goalPath={bodyWeightGoalPath(
                goals,
                recent[0].date,
                recent[recent.length - 1].date,
                weightUnit,
              )}
              height={170}
            />
          )}
        </>
      )}
    </section>
  );
}

function GoalsCard({ goals, latestWeight }: { goals: SharedGoals; latestWeight: number | null }) {
  const weightUnit = useWeightUnit();
  const summary = sharedGoalsSummary(goals, latestWeight, weightUnit);
  const goal = summary.bodyWeight;

  return (
    <section className="pulse-card shared-card" aria-labelledby="shared-goals-title">
      <header className="pulse-card-header">
        <h2 id="shared-goals-title">Goals</h2>
      </header>
      <div className="shared-goal">
        <strong>Body weight</strong>
        {goal ? (
          <>
            <span>{goal.text}</span>
            {goal.status && <small>{goal.status}</small>}
            {goal.progress !== null && (
              <>
                <ProgressBar value={goal.progress} label="Body-weight goal progress" />
                <small>{goal.progressText}</small>
              </>
            )}
          </>
        ) : (
          <span>No body-weight goal set.</span>
        )}
      </div>
      <div className="shared-goal">
        <strong>Weekly cardio zone goals</strong>
        {summary.cardio.map((item) => (
          <span key={item.zone}>{item.text}</span>
        ))}
      </div>
    </section>
  );
}

/** A workout a profile opens at, and the exercise in it to bring into view and outline. */
export interface LinkedWorkout extends Pick<TrackedWorkout, 'id' | 'workout_date'> {
  movementId?: string;
  exerciseId?: string;
}

export interface SharedWorkoutListProps {
  workouts: TrackedWorkout[];
  focusWorkoutId?: string;
  /** The exercise of the linked workout to bring into view and outline, by movement id. */
  focusMovementId?: string;
  personalRecords: PersonalRecord[];
  onFilterMachine?: (photo: MachinePhoto) => void;
  /** The server holds older workouts than `workouts`. */
  hasMore?: boolean;
  /** Older workouts are being read, or the list is refreshing. */
  loadingMore?: boolean;
  /** Reading older workouts failed; nothing more is read until the reader tries again. */
  loadMoreFailed?: boolean;
  /** Reads the next older workouts onto the end of `workouts`. */
  onLoadMore?: () => void;
  /** The member's own workout types, so the list matches the colours of their calendar. */
  workoutTypes?: WorkoutType[];
  /** Each listed workout's reactions and comment count, by workout id. */
  reactions?: Record<string, WorkoutReactions>;
  onReactionsChange?: (workoutId: string, reactions: WorkoutReactions) => void;
  /** Whose workouts these are, to name them to screen readers: "Riley's Push day". */
  owner?: { display_name: string; is_you: boolean };
}

function SharedConsistencyCalendar({
  data,
  own,
  selectedDate,
  onDayClick,
  onOpenSplits,
}: {
  data: SharedConsistency;
  own: boolean;
  selectedDate?: string | null;
  onDayClick: (date: string) => void;
  onOpenSplits?: () => void;
}) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const [visibleMonths, setVisibleMonths] = useState<readonly string[] | null>(null);
  const colors = builtinTypeColors(data.workout_types);
  const today = localDate();
  // Like Home, the member's split outlines its coming days and the past days it missed.
  const splitDays = useMemo(
    () => splitCalendarDays(data.training_split, today, 42),
    [data.training_split, today],
  );
  // The heatmap holds every training day, so its earliest is the member's first workout.
  const firstWorkout = firstTrainingDay(data.heatmap);
  return (
    <ConsistencyCard
      streak={data.week_streak}
      own={own}
      trainingDays={data.training_days}
      weeks={consistencyWeeks(firstWorkout, today)}
      onOpenSplits={onOpenSplits}
    >
      <WorkoutCalendar
        entries={data.heatmap}
        types={data.workout_types}
        categoryColors={colors}
        hiddenCategories={hidden}
        selectedDate={selectedDate}
        readOnly
        splitDays={splitDays}
        onDayClick={onDayClick}
        onVisibleMonthsChange={setVisibleMonths}
      />
      <WorkoutCalendarLegend
        presentTypes={calendarLegendTypes(
          entriesInMonths(data.heatmap, visibleMonths),
          data.workout_types,
          splitDays,
          visibleMonths,
        )}
        hiddenCategories={hidden}
        categoryColors={colors}
        onToggle={(id) =>
          setHidden((current) => {
            const next = new Set(current);
            if (!next.delete(id)) next.add(id);
            return next;
          })
        }
      />
    </ConsistencyCard>
  );
}

function ProfileStats({ profile }: { profile: SharedProfile }) {
  if (!profile.can_view) return null;
  return (
    <dl className="shared-stat-row">
      {profileStats(profile).map((stat) => (
        <div key={stat.label}>
          <dt>{stat.label}</dt>
          <dd className="num">{stat.value}</dd>
          {!!stat.imported && <ImportedShare value={stat.imported.toLocaleString('en-GB')} />}
        </div>
      ))}
    </dl>
  );
}

/** The outline of Social's Friends list while it loads: a search box and a group of friends. */
function FriendsSkeleton() {
  return (
    <div className="friends-loading-skeleton find-loading-skeleton" role="status">
      <span className="sr-only">Loading your friends…</span>
      <div className="find-skeleton-group" aria-hidden="true">
        <span className="skeleton-block find-skeleton-heading" />
        <span className="skeleton-block find-skeleton-search" />
      </div>
      <div className="find-skeleton-group" aria-hidden="true">
        <span className="skeleton-block find-skeleton-heading" />
        {[0, 1, 2].map((row) => (
          <span className="find-skeleton-row" key={row}>
            <span className="skeleton-block friend-skeleton-avatar" />
            <span className="find-skeleton-copy">
              <span className="skeleton-block friend-skeleton-name" />
              <span className="skeleton-block friend-skeleton-meta" />
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** The outline of a profile while it loads: its header, stats and first cards. */
function ProfileSkeleton() {
  return (
    <div className="friends-loading-skeleton profile-loading-skeleton" role="status">
      <span className="sr-only">Loading profile…</span>
      <section className="settings-panel panel" aria-hidden="true">
        <div className="profile-skeleton-head">
          <span className="skeleton-block profile-skeleton-avatar" />
          <span className="profile-skeleton-copy">
            <span className="skeleton-block profile-skeleton-name" />
            <span className="skeleton-block profile-skeleton-line" />
          </span>
        </div>
        <div className="profile-skeleton-stats">
          <span className="skeleton-block" />
          <span className="skeleton-block" />
          <span className="skeleton-block" />
        </div>
      </section>
      <span className="skeleton-block profile-skeleton-card" aria-hidden="true" />
      <span className="skeleton-block profile-skeleton-card short" aria-hidden="true" />
    </div>
  );
}

export function SharedProfileScreen({
  onOpenSplits,
  dataRevision = null,
  profileId,
  targetWorkout,
  renderWorkouts,
  onChooseSharing,
  active = true,
  preloadReady = true,
  ownProfile,
  invite = false,
  onLoaded,
}: {
  onOpenSplits?: (routineId?: string) => void;
  dataRevision?: string | null;
  profileId: string;
  targetWorkout?: LinkedWorkout;
  active?: boolean;
  /** Your own profile loads while hidden, but only once this is true. */
  preloadReady?: boolean;
  ownProfile?: Pick<
    ComponentProps<typeof ProfileIdentity>,
    'user' | 'workouts' | 'onSaved' | 'openCollection' | 'onCollectionClosed'
  >;
  /** Opened from a friend QR code or invite link. */
  invite?: boolean;
  onLoaded?: (profile: SharedProfile) => void;
  /** The workout history list, drawn with the same cards as the account's own history. */
  renderWorkouts: (props: SharedWorkoutListProps) => ReactNode;
  onChooseSharing: () => void;
}) {
  const viewerId = useUserSession().user?.id ?? null;
  // Another member's profile opens from the copy loaded in the background, when there is one,
  // and is still read again from the server so the copy never stands in for the latest.
  const cacheable = !ownProfile && !invite;
  const [seed] = useState(() => {
    const cached = cacheable ? cachedSharedProfile(viewerId, profileId) : null;
    if (!cached) return null;
    const page = cached.profile.can_view
      ? workoutsFromCache(cached.page, targetWorkout)
      : cached.page;
    return { profile: cached.profile, options: cached.options, page };
  });
  const [profile, setProfile] = useState<SharedProfile | null>(seed?.profile ?? null);
  const [workouts, setWorkouts] = useState<TrackedWorkout[]>(seed?.page?.workouts ?? []);
  const [records, setRecords] = useState<PersonalRecord[]>(seed?.page?.personal_records ?? []);
  const [reactions, setReactions] = useState<Record<string, WorkoutReactions>>(
    seed?.page?.reactions ?? {},
  );
  const [total, setTotal] = useState(seed?.page?.total ?? 0);
  const [state, setState] = useState<LoadState>(seed ? 'ready' : 'loading');
  const [unblocking, setUnblocking] = useState(false);
  const [unblockError, setUnblockError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [filters, setFilters] = useState<WorkoutFilters>(NO_SHARED_WORKOUT_FILTERS);
  // A linked workout opens in the whole history, highlighted; a tab or filter lets it go.
  const [linkedWorkoutId, setLinkedWorkoutId] = useState(targetWorkout?.id);
  function changeFilters(next: WorkoutFilters) {
    setFilters(next);
    setLinkedWorkoutId(undefined);
  }
  const [filterOptions, setFilterOptions] = useState<SharedWorkoutFilterOptions>(
    seed?.options ?? { exercises: [], machines: [] },
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const historyTabsId = useId();
  const [historyTab, setHistoryTab] = useState<HistoryTab>('all');
  // Your own profile stays mounted beside a friend's, so the list is found by ref, not by id.
  const workoutList = useRef<HTMLElement>(null);
  function showWorkouts(matching: WorkoutFilters) {
    changeFilters(matching);
    // A calendar day or lift can be cardio or strength, so show everything that matches it.
    setHistoryTab('all');
    setFiltersOpen(true);
    workoutList.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const [loadingWorkouts, setLoadingWorkouts] = useState(seed !== null && active);
  const invalidDates = Boolean(
    filters.start_date && filters.end_date && filters.start_date > filters.end_date,
  );
  const preload = Boolean(ownProfile) && preloadReady;
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;
  // Scanning a friend QR code sends the request once, before the profile first appears. Every
  // load until one finishes waits for the same request, so a repeated load cannot show Add friend.
  const inviteRequest = useRef<{ done: Promise<SharedProfile>; shown: boolean } | null>(null);
  const [inviteResult, setInviteResult] = useState<InviteResult | null>(null);
  const [friendCollection, setFriendCollection] = useState<{
    tab: CollectionTab;
    badge: string | null;
    opener: HTMLElement;
  } | null>(null);
  const [undoing, setUndoing] = useState(false);
  async function sendInviteRequest(scanned: SharedProfile): Promise<SharedProfile> {
    try {
      const sent = await api.sharing.addFriend(scanned.id);
      // Accepting their request can open a friends-only profile, so read it again.
      const updated = await api.sharing.profile(scanned.id);
      const kind = sent.status === 'friends' ? 'friends' : 'sent';
      setInviteResult({ kind, name: updated.display_name, serial: Date.now() });
      return updated;
    } catch {
      setInviteResult({ kind: 'failed', name: scanned.display_name, serial: Date.now() });
      return scanned;
    }
  }

  const cardioTab = Boolean(profile?.can_view && profile.cardio_sessions);
  const listKind = cardioTab ? HISTORY_KIND[historyTab] : undefined;
  const query = useMemo(
    () => (listKind ? { ...filters, kind: listKind } : filters),
    [filters, listKind],
  );
  const filterKey = JSON.stringify(query);
  const loadedFilters = useRef<string | null>(seed?.page ? filterKey : null);
  const queryKey = JSON.stringify([profileId, attempt, query, active, dataRevision]);
  const currentQuery = useRef(queryKey);
  currentQuery.current = queryKey;
  // What the last finished load read, apart from whether the screen was showing. Your own profile
  // stays loaded when it is hidden again: only showing it reads it again.
  const loadKey = JSON.stringify([
    profileId,
    attempt,
    filterKey,
    invalidDates,
    preload,
    dataRevision,
    invite,
    linkedWorkoutId,
    cacheable,
    viewerId,
  ]);
  const loadedKey = useRef<string | null>(null);

  useEffect(() => {
    if (!active && !preload) return;
    if (!active && loadedKey.current === loadKey) return;
    loadedKey.current = null;
    if (invalidDates) {
      setLoadingWorkouts(false);
      return;
    }
    let cancelled = false;
    setLoadingWorkouts(true);
    setLoadingMore(false);
    setMoreError(null);
    const unfiltered = !Object.values(query).some(Boolean);
    /** The workouts a background copy holds for the current filters, when it can answer them. */
    function warmPage(data: SharedProfileData): SharedWorkoutPage | null {
      return !data.profile.can_view || unfiltered ? data.page : null;
    }
    async function load() {
      const initial = preload
        ? await Promise.all([
            api.sharing.profile(profileId),
            api.sharing.workouts(profileId, 0, SHARED_WORKOUT_PAGE_SIZE, query),
            api.sharing.workoutFilters(profileId),
          ])
        : null;
      // A background load of this profile still under way answers the opening, without asking twice.
      const pending = cacheable ? pendingSharedProfile(viewerId, profileId) : null;
      const warmed = pending ? await pending : null;
      const warmedPage = warmed ? warmPage(warmed) : null;
      let nextProfile =
        (warmedPage && warmed?.profile) || initial?.[0] || (await api.sharing.profile(profileId));
      if (invite && !inviteRequest.current && inviteSendsRequest(nextProfile)) {
        inviteRequest.current = { done: sendInviteRequest(nextProfile), shown: false };
      }
      if (inviteRequest.current && !inviteRequest.current.shown) {
        nextProfile = await inviteRequest.current.done;
      }
      // A friends-only profile of a non-friend shares only its name and photo.
      const [firstPage, options] =
        warmed && warmedPage
          ? [warmedPage, warmed.options]
          : initial
            ? [initial[1], initial[2]]
            : nextProfile.can_view
              ? await Promise.all([
                  api.sharing.workouts(profileId, 0, SHARED_WORKOUT_PAGE_SIZE, query),
                  api.sharing.workoutFilters(profileId),
                ])
              : [
                  { workouts: [], personal_records: [], total: 0 },
                  { exercises: [], machines: [] },
                ];
      if (cancelled) return;
      if (cacheable && unfiltered && !warmedPage) {
        storeSharedProfile(viewerId, profileId, { profile: nextProfile, page: firstPage, options });
      }
      if (inviteRequest.current) inviteRequest.current.shown = true;
      setProfile(nextProfile);
      onLoadedRef.current?.(nextProfile);
      setFilterOptions(options);
      setState('ready');
      let page = firstPage;
      // A link can refer to a workout further back than the first page: read on until it loads.
      if (linkedWorkoutId) {
        while (linkedWorkoutNeedsMore(page.workouts, linkedWorkoutId, page.total)) {
          const more = await api.sharing.workouts(
            profileId,
            page.workouts.length,
            LINKED_WORKOUT_PAGE_SIZE,
            query,
          );
          if (cancelled) return;
          if (!more.workouts.length) break;
          page = {
            ...more,
            workouts: [...page.workouts, ...more.workouts],
            personal_records: [...page.personal_records, ...more.personal_records],
            reactions: { ...page.reactions, ...more.reactions },
          };
        }
      }
      loadedFilters.current = filterKey;
      setWorkouts(page.workouts);
      setRecords(page.personal_records);
      setReactions(page.reactions ?? {});
      setTotal(page.total);
      loadedKey.current = loadKey;
    }
    load()
      .catch((reason: unknown) => {
        if (cancelled) return;
        const next = loadStateFor(reason);
        if (next !== 'error') forgetSharedProfile(viewerId, profileId);
        setState(next);
        setError(authErrorMessage(reason));
      })
      .finally(() => {
        if (!cancelled) setLoadingWorkouts(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    profileId,
    attempt,
    query,
    filterKey,
    invalidDates,
    active,
    preload,
    dataRevision,
    invite,
    linkedWorkoutId,
    cacheable,
    viewerId,
    loadKey,
  ]);

  async function loadMore() {
    if (loadingMore || loadingWorkouts || invalidDates) return;
    const requestedQuery = queryKey;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await api.sharing.workouts(
        profileId,
        workouts.length,
        SHARED_WORKOUT_PAGE_SIZE,
        query,
      );
      if (currentQuery.current !== requestedQuery) return;
      const added = page.workouts.filter(
        (item) => !workouts.some((existing) => existing.id === item.id),
      );
      setWorkouts((current) => [
        ...current,
        ...page.workouts.filter((item) => !current.some((existing) => existing.id === item.id)),
      ]);
      setRecords((current) => [...current, ...page.personal_records]);
      setReactions((current) => ({ ...current, ...page.reactions }));
      // Pages read on demand stop once the server has nothing new, even if its total disagrees.
      setTotal(added.length ? page.total : workouts.length);
    } catch (reason) {
      if (currentQuery.current === requestedQuery) setMoreError(authErrorMessage(reason));
    } finally {
      if (currentQuery.current === requestedQuery) setLoadingMore(false);
    }
  }

  const filtered = Object.values(filters).some(Boolean);

  async function unblock() {
    if (unblocking) return;
    setUnblocking(true);
    setUnblockError(null);
    try {
      await api.sharing.unblockMember(profileId);
      setState('loading');
      setAttempt((count) => count + 1);
    } catch (reason) {
      setUnblockError(authErrorMessage(reason));
    } finally {
      setUnblocking(false);
    }
  }

  function friendChanged(status: FriendStatus) {
    if (!profile) return;
    // Gaining or losing access to a friends-only profile changes what it shows.
    forgetSharedProfile(viewerId, profileId);
    setProfile({ ...profile, friend_status: status, friends_since: null });
    setAttempt((count) => count + 1);
  }

  useEffect(() => {
    // The notice belongs to this visit to the profile; leaving it ends the notice.
    if (!active) setInviteResult(null);
  }, [active]);

  async function undoInviteRequest() {
    if (undoing) return;
    setUndoing(true);
    try {
      await api.sharing.removeFriend(profileId);
      setInviteResult(null);
      friendChanged('none');
    } catch {
      setInviteResult((current) =>
        current ? { ...current, kind: 'undo-failed', serial: Date.now() } : current,
      );
    } finally {
      setUndoing(false);
    }
  }

  const inviteNotice =
    inviteResult && active ? (
      <Toast
        id={inviteResult.serial}
        message={inviteMessage(inviteResult)}
        variant={
          inviteResult.kind === 'failed' || inviteResult.kind === 'undo-failed'
            ? 'warning'
            : undefined
        }
        action={
          inviteResult.kind === 'sent'
            ? { label: 'Undo', run: () => undoInviteRequest() }
            : undefined
        }
        busy={undoing}
        dismissLabel="Dismiss friend request notification"
        onDismiss={() => setInviteResult(null)}
      />
    ) : null;

  const ownIdentity =
    ownProfile?.user.id === profileId ? (
      // The key keeps it, and a Collection or editor opened in it, when the profile loads.
      <ProfileIdentity key="identity" {...ownProfile} onChooseSharing={onChooseSharing}>
        {profile?.is_you && <ProfileStats profile={profile} />}
      </ProfileIdentity>
    ) : null;

  if (state === 'locked') {
    return (
      <section className="settings-screen shared-profile-screen content-page">
        <SharingLocked
          onChooseSharing={onChooseSharing}
          title={invite ? SHARING_LOCKED.inviteTitle : undefined}
        />
      </section>
    );
  }
  if (state === 'blocked' && profile) {
    const blocked = unavailableProfile('blocked', profile.display_name, invite);
    return (
      <section className="settings-screen shared-profile-screen content-page">
        <section className="settings-panel panel">
          <header>
            <div>
              <p className="section-kicker">{blocked.kicker}</p>
              <h2>{blocked.title}</h2>
            </div>
          </header>
          <p>{blocked.body}</p>
          {unblockError && (
            <p className="inline-error" role="alert">
              {unblockError}
            </p>
          )}
          <button
            type="button"
            className="profile-secondary"
            disabled={unblocking}
            onClick={() => void unblock()}
          >
            {unblocking ? 'Unblocking…' : 'Unblock'}
          </button>
        </section>
      </section>
    );
  }
  if (state === 'missing') {
    const missing = unavailableProfile('missing', '', invite);
    return (
      <section className="settings-screen shared-profile-screen content-page">
        <section className="settings-panel panel">
          <header>
            <div>
              <p className="section-kicker">{missing.kicker}</p>
              <h2>{missing.title}</h2>
            </div>
          </header>
          <p>{missing.body}</p>
        </section>
      </section>
    );
  }
  if (state === 'error' || !profile) {
    return (
      <section className="settings-screen shared-profile-screen content-page">
        {ownIdentity}
        {state === 'error' ? (
          <LoadProblem
            message={error ?? 'Could not load this profile.'}
            onRetry={() => {
              setState('loading');
              setAttempt((count) => count + 1);
            }}
          />
        ) : (
          <ProfileSkeleton />
        )}
      </section>
    );
  }

  const memberSince = formatMemberSince(profile.member_since);
  const latestWeight = profile.body_weight?.[0]?.weight_kg ?? null;

  return (
    <section className="settings-screen shared-profile-screen content-page">
      {inviteNotice}
      {ownIdentity ?? (
        <section className="settings-panel panel profile-summary" aria-label="Shared profile">
          <div className="profile-summary-main">
            {profile.profile_border && profile.profile_border_name ? (
              <SharedBorderAvatar
                member={avatarUser(profile)}
                name={profile.profile_border_name}
                requirement={profile.profile_border_requirement}
                unlockedOn={profile.profile_border_unlocked_on}
              />
            ) : (
              <ProfileAvatar
                className="profile-avatar"
                size={4.5}
                user={avatarUser(profile)}
                viewable
                animated
              />
            )}
            <div className="profile-summary-copy">
              <strong>
                <span className="profile-name">
                  {profile.display_name}
                  <SexMark sex={profile.sex} />
                </span>
                {profile.is_you && <span className="profile-badge">You</span>}
              </strong>
              {memberSince && (
                <span className="shared-status-chips profile-joined">
                  <small>
                    Joined <span className="whole-part">{memberSince}</span>
                  </small>
                </span>
              )}
              <ProfileFriendControl
                profile={profile}
                onChange={friendChanged}
                onBlocked={() => {
                  forgetSharedProfile(viewerId, profileId);
                  setState('blocked');
                }}
              />
            </div>
          </div>
          <ProfileBadgeRow
            badges={profile.profile_badges ?? []}
            onOpen={
              profile.can_view
                ? (opener) => setFriendCollection({ badge: null, opener, tab: 'borders' })
                : undefined
            }
          />
          <ProfileStats profile={profile} />
          {friendCollection && (
            <SharedCollectionDialog
              memberId={profile.id}
              member={avatarUser(profile)}
              initialTab={friendCollection.tab}
              initialBadge={friendCollection.badge}
              onClose={() => {
                const opener = friendCollection.opener;
                setFriendCollection(null);
                requestAnimationFrame(() => opener.focus());
              }}
            />
          )}
        </section>
      )}
      {!profile.can_view ? (
        <section className="settings-panel panel sharing-locked">
          <header>
            <div>
              <p className="section-kicker">FRIENDS ONLY</p>
              <h2>{friendsOnlyNotice(profile).title}</h2>
            </div>
          </header>
          <p>{friendsOnlyNotice(profile).body}</p>
        </section>
      ) : (
        <>
          {!profile.is_you && (
            <RoutinePanel
              key={`routines:${profile.id}`}
              ownerId={profile.id}
              own={profile.is_you}
              active={active}
              revision={dataRevision}
              onOpenSplits={onOpenSplits}
            />
          )}
          {!profile.is_you && (
            <HeadToHeadCard
              key={`lifts:${profile.id}`}
              member={profile}
              active={active}
              revision={dataRevision}
              onOpenLift={(exerciseId) => {
                showWorkouts(sharedFiltersForExercise(exerciseId));
              }}
            />
          )}
          {profile.consistency && (
            <SharedConsistencyCalendar
              key={profile.id}
              data={profile.consistency}
              own={profile.is_you}
              selectedDate={sharedFiltersDay(filters)}
              onOpenSplits={profile.is_you ? onOpenSplits : undefined}
              onDayClick={(date) => {
                showWorkouts(sharedFiltersOnDay(date));
              }}
            />
          )}
          {profile.training_time && (
            <TrainingTimeCard
              allTime={profile.training_time}
              pastYear={profile.training_time_past_year}
            />
          )}
          {profile.body_weight && (
            <BodyWeightCard measurements={profile.body_weight} goals={profile.goals} />
          )}
          {profile.body_sizes && (
            <SharedBodySizesCard
              key={`body-sizes:${profile.id}`}
              entries={profile.body_sizes}
              sex={profile.sex}
            />
          )}
          {profile.goals && <GoalsCard goals={profile.goals} latestWeight={latestWeight} />}
          <section
            ref={workoutList}
            className="history-screen shared-workouts"
            aria-labelledby={cardioTab ? undefined : 'shared-workouts-title'}
            aria-label={cardioTab ? 'Training history' : undefined}
          >
            <header className={`shared-workouts-header${cardioTab ? ' has-tabs' : ''}`}>
              {cardioTab ? (
                <div className="shared-history-tabs" role="tablist" aria-label="Training history">
                  {HISTORY_TABS.map(([tab, label]) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      id={`${historyTabsId}-${tab}`}
                      aria-selected={historyTab === tab}
                      aria-controls={`${historyTabsId}-panel`}
                      className={historyTab === tab ? 'active' : ''}
                      onClick={() => {
                        setHistoryTab(tab);
                        setLinkedWorkoutId(undefined);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : (
                <h2 id="shared-workouts-title">Workouts</h2>
              )}
              <SharedWorkoutFilterToggle
                filters={filters}
                open={filtersOpen}
                controls={filtersId}
                onToggle={setFiltersOpen}
              />
            </header>
            <div
              role={cardioTab ? 'tabpanel' : undefined}
              id={`${historyTabsId}-panel`}
              aria-labelledby={cardioTab ? `${historyTabsId}-${historyTab}` : undefined}
            >
              {linkedWorkoutId &&
                !loadingWorkouts &&
                !workouts.some((workout) => workout.id === linkedWorkoutId) && (
                  <p className="inline-error" role="alert">
                    {LINKED_WORKOUT_MISSING}
                  </p>
                )}
              <SharedWorkoutFilters
                id={filtersId}
                filters={filters}
                options={filterOptions}
                open={filtersOpen}
                onChange={changeFilters}
              />
              {invalidDates ? (
                <p className="inline-error" role="alert">
                  From date must not be after To date.
                </p>
              ) : loadingWorkouts &&
                (workouts.length === 0 || loadedFilters.current !== filterKey) ? (
                <p className="sharing-loading" role="status">
                  Loading workouts…
                </p>
              ) : workouts.length === 0 ? (
                <p className="shared-card-empty">{sharedHistoryEmpty(listKind, filtered)}</p>
              ) : (
                <Fragment key={filterKey}>
                  {renderWorkouts({
                    workouts,
                    hasMore: workouts.length < total,
                    loadingMore: loadingMore || loadingWorkouts,
                    loadMoreFailed: Boolean(moreError),
                    onLoadMore: () => void loadMore(),
                    focusWorkoutId: linkedWorkoutId,
                    focusMovementId: linkedWorkoutId ? targetWorkout?.movementId : undefined,
                    personalRecords: records,
                    workoutTypes: profile.consistency?.workout_types,
                    reactions,
                    owner: profile,
                    onReactionsChange: (workoutId, next) => {
                      if (cacheable) updateCachedReactions(viewerId, profileId, workoutId, next);
                      setReactions((current) => ({ ...current, [workoutId]: next }));
                    },
                    onFilterMachine: (photo) => {
                      changeFilters(sharedFiltersWithMachine(filters, photo.id));
                      setFiltersOpen(true);
                    },
                  })}
                </Fragment>
              )}
              {moreError && (
                <div className="history-page-status" role="alert">
                  <p>{moreError}</p>
                  <button
                    type="button"
                    className="show-more-button"
                    disabled={loadingMore}
                    onClick={() => void loadMore()}
                  >
                    Retry loading older workouts
                  </button>
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </section>
  );
}
