import type { SharedWorkoutChange } from './activeWorkoutSynchronizer';
import type { AppNotices } from './appNotices';
import type { BodySizeLog } from './bodySizes';
import { freshStartPath, type FreshStartKind } from './freshStartView';
import type {
  TrainExercise,
  TrainInvite,
  TrainPartnerChange,
  TrainPartnerWriteResult,
  TrainTogetherRead,
} from './trainTogether';
import type { SessionSearchAnswer } from './workoutSearch';
import type { ActiveWorkoutDraft } from './workoutDraft';
import type { NotificationReadReference } from './types';
import type {
  SharedWorkoutFilters,
  SharedWorkoutKind,
  SharedWorkoutFilterOptions,
  AccountLimits,
  AppFeedback,
  AccountLimitsSettings,
  AdminUser,
  BodyMeasurement,
  BodyMeasurementCsvImportResult,
  BodyWeightGoal,
  BodyWeightGoalInput,
  CardioOverview,
  CardioPreferences,
  CardioScreenshotScan,
  CardioSession,
  CardioSessionInput,
  CardioMetricsInput,
  Clip,
  ArchivePreview,
  ArchiveRestored,
  CsvImportResult,
  ImportBatch,
  ImportUndoResult,
  CsvImportPreview,
  WorkoutImportOptions,
  DashboardData,
  Exercise,
  ExerciseCreateInput,
  ExerciseHistoryBaseline,
  ExerciseProgress,
  ExerciseLibrarySummary,
  HeatmapDay,
  Health,
  AuthConfig,
  LoginInput,
  MachinePhoto,
  MachinePhotoUsage,
  MachineSetting,
  MuscleVolume,
  MuscleSetCreditInput,
  PasswordResetRequest,
  UsernameReminderRequest,
  PersonalRecord,
  TrainingBlockInput,
  TrainingBlockSummary,
  TrainingBlocks,
  ProfileBadges,
  ProfileBorders,
  ProfileCollection,
  CollectionProgress,
  WorkoutBorderImpact,
  ProfileUnlocks,
  ProfileUpdateInput,
  PushConfig,
  RegisterInput,
  SignupCheck,
  SignupCheckInput,
  ServerSettings,
  ServerSettingsUpdate,
  ServerStatus,
  SharedCollection,
  SharedProfile,
  SharedProfileSummary,
  Sex,
  SuggestedProfilePage,
  SharedWorkoutPage,
  SharingChoices,
  FriendConnections,
  SharingNotifications,
  FriendFeed,
  Timeline,
  WorkoutPhoto,
  WorkoutReactionKind,
  WorkoutReactionPage,
  WorkoutReactions,
  SharingSettings,
  FriendStatus,
  TrackedWorkout,
  User,
  WorkoutInput,
  WorkoutCacheRevision,
  WorkoutSnapshot,
  WeightMapping,
  WorkoutSession,
  TrainingPreferences,
  SplitProgression,
  SplitPosition,
  TrainingSplit,
  Routine,
  TrainingTime,
  WorkoutTypeColors,
  WorkoutType,
  WorkoutTypeExercises,
  RoutineMovement,
  YouTubeConnection,
} from './types';
import { captureAccountCacheScope, type AccountCacheScope } from './accountCacheScope';
import {
  cachedWorkoutsForRevision,
  cachedWorkoutsSince,
  DASHBOARD_CACHE_KEY,
  WORKOUT_CACHE_KEY,
  readWorkoutCache,
  writeWorkoutCache,
} from './workoutCache';
import {
  isSavedCopy,
  isUsingSavedData,
  reportConnectionFailure,
  reportSavedDataUsed,
  reportServerReached,
} from './connectionStatus';
import { readOffline, writeOffline } from './offlineStore';
import { keepSave, withSavesSince } from './savedCopyChange';
import { savedFriendConnections, savedFriendFeed } from './socialSavedCopy';
import { rememberedFriendsCardHeight } from './friendsCardSize';
import { withExplicitDayTypes } from './trainingSplit';
import { requestFailureText, UNREACHABLE_TEXT } from './requestErrors';
import { dateRangeQuery, type DateRange } from './dateRanges';
import { importFormFields } from './workoutImportRequest';
import { emitAuthExpired, NOT_AUTHENTICATED_CODE } from './authEvents';
import { sessionConfirmation } from './sessionGate';
import { beginWrite, reportClientOutdated, trackWrite } from './appUpdates';
import {
  CLIENT_VERSION,
  CLIENT_VERSION_HEADER,
  isClientOutdated,
  withClientVersion,
} from './clientVersion';
import { earlySessionAnswer } from './startupSession';
import { workoutTypeExercisesPayload } from './workoutTypeExerciseSettings';
import type { SeenUnlocks } from './profileUnlocks';
import type { HomeLayout } from './homeLayout';
import { tipSyncPath } from './tipSync';
import { takeOpeningRead, waitForFirstHome } from './firstHome';
import { appendOlderWorkouts, loadedHistoryWindows } from './historyWindow';
import { localDate } from './utils';
import { peekOffline } from './offlineStore';
import {
  earlyReadsHold,
  ifNoneMatchFor,
  readTagFrom,
  sameReadTag,
  type ReadTag,
} from './conditionalReads';
import { answerTagged, offerSavedAnswer, recallAnswer, rememberAnswer } from './confirmedAnswers';
import { readLastUser } from './deviceAccount';
import {
  deleteLocalBodyMeasurement,
  listLocalBodyMeasurements,
  localBodyMeasurements,
  refreshBodyMeasurements,
  saveLocalBodyMeasurement,
  syncBodyMeasurements,
  type BodyMeasurementTransport,
} from './bodyMeasurementStore';

export interface ApiErrorMember {
  user_id: string;
  name: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly code = 'request_failed',
    public readonly status = 0,
    public readonly member?: ApiErrorMember,
    /** The borders and badges a refused edit would take away (see editAwardLoss). */
    public readonly awards?: WorkoutBorderImpact,
  ) {
    super(message);
  }
}

/** The server refused a workout save because the workout changed after the editor loaded it. */
export function isWorkoutConflict(reason: unknown): reason is ApiError {
  return reason instanceof ApiError && reason.status === 409 && reason.code === 'workout_conflict';
}

interface RequestOptions {
  /** Public auth endpoints handle their own 401s (for example a wrong password). */
  signalExpiredSession?: boolean;
  /**
   * The request itself ends the session. The socket can report that before the answer arrives, so
   * the answer still counts once nobody is signed in.
   */
  endsSession?: boolean;
  /** Reads headers from a successful answer before its body is returned. */
  onHeaders?: (headers: Headers) => void;
  /**
   * The ETag of the copy this device holds. The server answers 304 when that copy is still
   * current, which resolves to NOT_MODIFIED instead of a body.
   */
  ifNoneMatch?: string | null;
  /** Sends the request, or uses its answer when the page asked for it earlier. */
  send?: (ask: () => Promise<Response>) => Promise<Response>;
}

/** The server's "not modified": the copy named by If-None-Match is still its answer. */
const NOT_MODIFIED: unique symbol = Symbol('not modified');

/** The data revision each saved workout's save reported, for refreshing straight after it. */
const revisionsAfterSave = new WeakMap<TrackedWorkout, string>();

/**
 * The data revision the server reached when it saved this workout, or null when the server did
 * not report one (an older server). Data read after the save is at least this new.
 */
export function revisionAfterSave(workout: TrackedWorkout): string | null {
  return revisionsAfterSave.get(workout) ?? null;
}

/** The data revision the server reported when it answered who is signed in. */
const revisionsAtSignIn = new WeakMap<User, string>();

/**
 * The data revision the account was at when the server confirmed this sign-in or session, or null
 * when the server did not report one (an older server). Data read after that answer is at least
 * this new, so the app's first reads can start without asking for the revision.
 */
export function revisionAtSignIn(user: User): string | null {
  return revisionsAtSignIn.get(user) ?? null;
}

function signedInRequest(
  path: string,
  init?: RequestInit,
  send?: RequestOptions['send'],
): Promise<User> {
  let revision: string | null = null;
  return request<User>(path, init, {
    signalExpiredSession: false,
    send,
    onHeaders: (headers) => {
      revision = headers.get('X-Workout-Revision');
    },
  }).then((user) => {
    if (revision && user && typeof user === 'object') revisionsAtSignIn.set(user, revision);
    return user;
  });
}

function saveWorkoutRequest(path: string, init: RequestInit): Promise<TrackedWorkout> {
  let revision: string | null = null;
  const options: RequestOptions = {
    onHeaders: (headers) => {
      revision = headers.get('X-Workout-Revision');
    },
  };
  // Keep small saves alive across page unload. The browser caps all outstanding keepalive
  // bodies at 64 KiB; larger workouts still use the normal request and durable recovery queue.
  const keepalive = typeof init.body === 'string' && new Blob([init.body]).size <= 64 * 1024;
  return request<TrackedWorkout>(path, { ...init, keepalive }, options)
    .catch((reason: unknown) => {
      // A shared keepalive quota rejection is exposed only as a network TypeError. Fall back
      // to a normal send without changing the payload/session ID; never retry an explicit abort.
      if (keepalive && reason instanceof TypeError && !init.signal?.aborted)
        return request<TrackedWorkout>(path, { ...init, keepalive: false }, options);
      throw reason;
    })
    .then((workout) => {
      if (revision && workout && typeof workout === 'object')
        revisionsAfterSave.set(workout, revision);
      return workout;
    });
}

/** Proxy answers meaning the Relay server itself could not be reached. */
const GATEWAY_FAILURES = new Set([502, 503, 504]);

/** No usable answer from the server: offline, unreachable, timed out, or behind a failed proxy. */
export function isConnectionFailure(reason: unknown): boolean {
  if (reason instanceof ApiError) return reason.status === 0 || GATEWAY_FAILURES.has(reason.status);
  if (reason instanceof DOMException)
    return reason.name === 'AbortError' || reason.name === 'TimeoutError';
  // A captive portal can answer with an HTML page instead of JSON.
  return reason instanceof TypeError || reason instanceof SyntaxError;
}

/** The request never got an answer: no connection or a timeout, rather than a deliberate cancel. */
function isUnreachable(reason: unknown): boolean {
  if (reason instanceof DOMException) return reason.name === 'TimeoutError';
  return reason instanceof TypeError;
}

/**
 * The same failure in plain words. A browser only says "Failed to fetch", "Load failed" or where a
 * page that was not JSON stopped making sense. The kind of error stays, for the checks above.
 */
function plainFailure(reason: unknown): unknown {
  if (reason instanceof DOMException)
    return reason.name === 'TimeoutError'
      ? new DOMException(UNREACHABLE_TEXT, reason.name)
      : reason;
  if (reason instanceof TypeError) return new TypeError(UNREACHABLE_TEXT, { cause: reason });
  if (reason instanceof SyntaxError) return new SyntaxError(UNREACHABLE_TEXT, { cause: reason });
  return reason;
}

/** `answer`, failing in plain words. */
function plainly<T>(answer: Promise<T>): Promise<T> {
  return answer.catch((reason: unknown) => {
    throw plainFailure(reason);
  });
}

/**
 * Waits while the app is open on a remembered account the server has not confirmed yet, so no
 * change is sent on behalf of a session that might be gone or belong to another account. Refuses
 * the change when the session turns out to have ended. Signing in and out are never held.
 */
async function changeAllowed(path: string): Promise<void> {
  const confirmation = sessionConfirmation();
  if (!confirmation || path.startsWith('/api/auth/')) return;
  if ((await confirmation) === 'ended')
    throw new ApiError('Sign in again to continue.', NOT_AUTHENTICATED_CODE, 401);
}

function request<T>(path: string, init?: RequestInit, options?: RequestOptions): Promise<T> {
  return plainly(requestJson<T>(path, init, options));
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
  { signalExpiredSession = true, endsSession, onHeaders, ifNoneMatch, send }: RequestOptions = {},
): Promise<T> {
  // A first visit asked for this read while the app downloaded. That request ran these checks.
  const early = init === undefined && takeOpeningRead(path);
  if (early) return early as Promise<T>;
  const scope = captureAccountCacheScope();
  const checkAccount = () => {
    if (!scope.isCurrent()) throw new ApiError('The signed-in account changed.', 'account_changed');
  };
  const checkAnswer = () => {
    if (!endsSession || readLastUser()) checkAccount();
  };
  const method = init?.method?.toUpperCase() ?? 'GET';
  const changes = method !== 'GET' && method !== 'HEAD';
  const wait = method === 'GET' && waitForFirstHome(path);
  if (wait) {
    await wait;
    checkAccount();
  }
  if (changes && sessionConfirmation()) {
    await changeAllowed(path);
    checkAccount();
  }
  const headers = withClientVersion(init?.headers);
  if (ifNoneMatch) headers.set('If-None-Match', ifNoneMatch);
  const ask = () =>
    fetch(path, {
      ...init,
      headers,
      credentials: 'same-origin',
      // Asking about this device's own copy: the page sees the server's 304 itself, and the
      // browser's cache neither answers in its place nor keeps a second copy.
      ...(ifNoneMatch ? { cache: 'no-store' as const } : {}),
    });
  const sentAt = performance.now();
  const sent = send ? send(ask) : ask();
  let response: Response;
  try {
    response = await (changes ? trackWrite(sent) : sent);
  } catch (reason) {
    if (isUnreachable(reason)) reportConnectionFailure('unreachable');
    throw reason;
  }
  // The proxy answered, but Relay behind it did not.
  const serverDown = GATEWAY_FAILURES.has(response.status);
  if (serverDown) reportConnectionFailure('down');
  checkAnswer();
  if (!serverDown) reportServerReached();
  if (ifNoneMatch && response.status === 304) {
    onHeaders?.(response.headers);
    return NOT_MODIFIED as T;
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: { code?: string; message?: string; member?: unknown; awards?: WorkoutBorderImpact };
    } | null;
    checkAnswer();
    if (isClientOutdated(response.status, body?.error?.code)) reportClientOutdated();
    if (
      signalExpiredSession &&
      response.status === 401 &&
      body?.error?.code === NOT_AUTHENTICATED_CODE
    ) {
      emitAuthExpired();
    }
    const rawMember = body?.error?.member;
    const member =
      rawMember &&
      typeof rawMember === 'object' &&
      typeof (rawMember as { user_id?: unknown }).user_id === 'string' &&
      typeof (rawMember as { name?: unknown }).name === 'string'
        ? {
            user_id: (rawMember as { user_id: string }).user_id,
            name: (rawMember as { name: string }).name,
          }
        : undefined;
    throw new ApiError(
      body?.error?.message ?? requestFailureText(response.status),
      body?.error?.code,
      response.status,
      member,
      body?.error?.awards,
    );
  }
  const value = response.status === 204 ? (undefined as T) : ((await response.json()) as T);
  checkAnswer();
  onHeaders?.(response.headers);
  if (changes) keepSave(method, path, value, sentAt);
  return value;
}

/**
 * Reads `path` for the signed-in account and saves the answer as `savedKey`, asking the server to
 * answer "not modified" when the copy this device holds is still current. That copy is then the
 * answer: the object already held on this page when there is one, so the screen keeps it as it
 * is, or else the saved copy. An answer the server labels with an ETag is saved with its label;
 * a server that sends no ETag is read and saved exactly as before.
 */
async function readSaved<T>(
  path: string,
  savedKey: string,
  owner: string,
  scope: AccountCacheScope,
  conditional = true,
): Promise<T> {
  const held = conditional ? recallAnswer<T>(savedKey, owner) : null;
  const saved = conditional && !held ? await peekOffline<T>(savedKey, owner) : null;
  const tag = held?.tag ?? saved?.tag ?? null;
  const ifNoneMatch = ifNoneMatchFor(tag, path);
  let etag: string | null = null;
  const askedAt = Date.now();
  const answer = await request<T | typeof NOT_MODIFIED>(path, undefined, {
    ifNoneMatch,
    onHeaders: (headers) => {
      etag = headers.get('ETag');
    },
  });
  if (!scope.isCurrent()) throw new ApiError('The signed-in account changed.', 'account_changed');
  if (answer === NOT_MODIFIED) {
    const sent = tag as ReadTag;
    const value =
      held?.value ??
      answerTagged<T>(savedKey, owner, sent) ??
      (await saved
        ?.open()
        .then((copy) => (sameReadTag(copy?.tag, sent) ? copy?.value : undefined)));
    if (!scope.isCurrent()) throw new ApiError('The signed-in account changed.', 'account_changed');
    // The copy it named can no longer be read (the store was cleared meanwhile): read in full.
    if (value === undefined) return readSaved<T>(path, savedKey, owner, scope, false);
    rememberAnswer(savedKey, owner, sent, value);
    return withSavesSince(savedKey, owner, askedAt, value);
  }
  const value = withSavesSince(savedKey, owner, askedAt, answer);
  // With a save put into it, it isn't exactly the server's answer: the next read asks in full.
  const label = value === answer ? readTagFrom(etag, path) : null;
  rememberAnswer(savedKey, owner, label, value);
  void writeOffline(savedKey, value, owner, scope.isCurrent, false, label, askedAt);
  return value;
}

/**
 * Whether the server labelled the copy saved as `savedKey` for `path`, so reading it again is
 * likely to be a short "not modified".
 */
async function hasCurrentLabel(path: string, savedKey: string): Promise<boolean> {
  const owner = captureAccountCacheScope().owner;
  if (!owner) return false;
  const tag = recallAnswer(savedKey, owner)?.tag ?? (await peekOffline(savedKey, owner))?.tag;
  return ifNoneMatchFor(tag, path) !== null;
}

/** How long a read waits for the server before showing this device's saved copy instead. */
export const SAVED_COPY_AFTER_MS = 4000;
const serverTooSlow = Symbol('server too slow');

/**
 * Prefers the server, but answers from this device's saved copy when there is no connection, the
 * server cannot be reached, or it has not answered within a few seconds. A late answer still
 * refreshes the saved copy for next time. Without a saved copy the server's outcome is returned.
 */
async function preferServer<T>(
  load: () => Promise<T>,
  saved: () => Promise<{ value: T } | null>,
): Promise<T> {
  const answerFromSaved = async (): Promise<T | typeof serverTooSlow> => {
    const copy = await saved();
    if (!copy) return serverTooSlow;
    reportSavedDataUsed(copy.value);
    return copy.value;
  };
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  // Already known to be offline: answer at once and let the server refresh the copy in background.
  if (offline || isUsingSavedData()) {
    const copy = await answerFromSaved();
    if (copy !== serverTooSlow) {
      if (!offline) load().catch(() => undefined);
      return copy;
    }
  }
  const live = load();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<typeof serverTooSlow>((resolve) => {
    timer = setTimeout(() => resolve(serverTooSlow), SAVED_COPY_AFTER_MS);
  });
  try {
    const first = await Promise.race([live, slow]);
    if (first !== serverTooSlow) return first;
    const copy = await answerFromSaved();
    if (copy === serverTooSlow) return await live;
    live.catch(() => undefined);
    return copy;
  } catch (reason) {
    if (!isConnectionFailure(reason)) throw reason;
    const copy = await answerFromSaved();
    if (copy === serverTooSlow) throw reason;
    return copy;
  } finally {
    clearTimeout(timer);
  }
}

/** The copy saved as `savedKey`, with what was saved here since. */
async function readCopy<T>(savedKey: string, owner: string): Promise<{ value: T } | null> {
  const saved = await readOffline<T>(savedKey, owner);
  return saved && { value: withSavesSince(savedKey, owner, saved.savedAt, saved.value) };
}

/**
 * An account read that keeps working offline from an encrypted copy saved on this device.
 * `fromSaved` shapes a saved copy before it is shown, for parts a copy cannot vouch for.
 */
function accountRead<T>(
  path: string,
  savedKey = `response:${path}`,
  fromSaved?: (copy: T) => T,
): Promise<T> {
  const scope = captureAccountCacheScope();
  const owner = scope.owner;
  if (!owner) return request<T>(path);
  return preferServer(
    () =>
      readSaved<T>(path, savedKey, owner, scope).then((value) => {
        if (!scope.isCurrent())
          throw new ApiError('The signed-in account changed.', 'account_changed');
        return value;
      }),
    async () => {
      const saved = await readCopy<T>(savedKey, owner);
      if (!saved || !scope.isCurrent()) return null;
      return fromSaved ? { value: fromSaved(saved.value) } : saved;
    },
  );
}

/**
 * The copy of an account read this device saved, without asking the server. Null when there is
 * none. Screens show it while the usual read is under way, so they open in their final shape
 * instead of rearranging when the answer arrives.
 */
async function savedAccountRead<T>(
  path: string,
  savedKey = `response:${path}`,
  fromSaved?: (copy: T) => T,
): Promise<T | null> {
  const scope = captureAccountCacheScope();
  const owner = scope.owner;
  if (!owner) return null;
  const saved = await readCopy<T>(savedKey, owner);
  if (!saved || !scope.isCurrent()) return null;
  return fromSaved ? fromSaved(saved.value) : saved.value;
}

/**
 * Part of a member's profile. Your own is kept on this device and asked about with its label, since
 * the app reads it in the background each time it opens and it is rarely new. A friend's is never
 * kept, so it is gone from here when they stop sharing it.
 */
function readProfile<T>(userId: string, path: string): Promise<T> {
  const scope = captureAccountCacheScope();
  return scope.owner === userId
    ? readSaved<T>(path, `response:${path}`, userId, scope)
    : request<T>(path);
}

async function requestBlob(path: string): Promise<Blob> {
  const scope = captureAccountCacheScope();
  const checkAccount = () => {
    if (!scope.isCurrent()) throw new ApiError('The signed-in account changed.', 'account_changed');
  };
  const response = await plainly(
    fetch(path, { headers: withClientVersion(), credentials: 'same-origin' }),
  );
  checkAccount();
  if (!response.ok) {
    if (response.status === 401) emitAuthExpired();
    const body = (await response.json().catch(() => null)) as {
      error?: { code?: string; message?: string };
    } | null;
    throw new ApiError(
      body?.error?.message ?? requestFailureText(response.status),
      body?.error?.code ?? 'export_failed',
      response.status,
    );
  }
  const blob = await plainly(response.blob());
  checkAccount();
  return blob;
}

/**
 * One window of workouts. Without the account's revision, which moves with a weigh-in too, the
 * answer stays the same until one of its workouts changes, and the browser's copy is still good.
 */
function readWorkoutWindow(window: { start: string; end?: string }): Promise<WorkoutSnapshot> {
  const query = new URLSearchParams({ ...window, include_revision: 'false' });
  return request<WorkoutSnapshot>(`/api/workouts/snapshot?${query}`);
}

/** Pieces of a long history asked for at once; see `readWorkoutWindows`. */
const HISTORY_PIECES_AT_ONCE = 2;

/**
 * The windows' workouts, newest first and two at a time. The server takes as long over an unchanged
 * piece as over a new one, so asking for ten years at once kept every other member waiting for
 * seconds. A piece that fails leaves the others asked for: the browser keeps their answers, so the
 * next try downloads only what is missing. Null when `goOn` ended the read early.
 */
async function readWorkoutWindows(
  windows: { start: string; end?: string }[],
  goOn: () => boolean,
): Promise<TrackedWorkout[] | null> {
  const answers: TrackedWorkout[][] = [];
  const failures: unknown[] = [];
  let next = 0;
  const readInTurn = async () => {
    while (next < windows.length && goOn()) {
      const piece = next++;
      try {
        answers[piece] = (await readWorkoutWindow(windows[piece])).workouts;
      } catch (reason) {
        failures.push(reason);
        // Without a connection the rest would fail too.
        if (isConnectionFailure(reason)) return;
      }
    }
  };
  await Promise.all(Array.from({ length: HISTORY_PIECES_AT_ONCE }, readInTurn));
  if (failures.length) throw failures[0];
  return next < windows.length ? null : answers.reduce(appendOlderWorkouts);
}

/** How many reads of the workouts have begun, and which of them the device's copy is from. */
let workoutReadsBegun = 0;
let savedWorkoutRead = 0;

/**
 * Workouts dated `since` or later, from the device cache while the server revision matches. Offline,
 * the saved snapshot answers whatever its revision, provided it reaches back that far.
 */
async function listCachedWorkouts(
  since: string,
  /** A revision already confirmed for this read, such as the one a save just reported. */
  knownRevision?: string,
  /** Where the recent months began, when older ones were loaded after them (`historyWindow.ts`). */
  recentSince = since,
  /** False once a newer read has begun, so that this one stops asking for older months. */
  wanted: () => boolean = () => true,
): Promise<TrackedWorkout[]> {
  const scope = captureAccountCacheScope();
  const checkAccount = () => {
    if (!scope.isCurrent()) throw new ApiError('The signed-in account changed.', 'account_changed');
  };
  const cached = readWorkoutCache();
  return preferServer(
    async () => {
      const current = knownRevision
        ? { revision: knownRevision }
        : await request<WorkoutCacheRevision>('/api/workouts/revision');
      const read = ++workoutReadsBegun;
      const askedAt = Date.now();
      const reusable = cachedWorkoutsForRevision(await cached, current.revision, since);
      checkAccount();
      if (reusable) return reusable;

      const answer = await readWorkoutWindows(
        loadedHistoryWindows(since, recentSince),
        () => scope.isCurrent() && wanted(),
      );
      checkAccount();
      // Not a connection failure, so nothing takes the saved copy for it.
      if (!answer) throw new Error('A newer read replaced this one.');
      const workouts = scope.owner
        ? withSavesSince(WORKOUT_CACHE_KEY, scope.owner, askedAt, {
            revision: current.revision,
            workouts: answer,
            since,
          }).workouts
        : answer;
      // Every window was read after this revision, so the copy is at least that new.
      // One that began later is newer still, so an answer that comes late never replaces it.
      if (read > savedWorkoutRead) {
        savedWorkoutRead = read;
        await writeWorkoutCache(
          { revision: current.revision, workouts, since },
          { ...scope, isCurrent: () => scope.isCurrent() && savedWorkoutRead === read },
          askedAt,
        );
      }
      checkAccount();
      return workouts;
    },
    async () => {
      const workouts = cachedWorkoutsSince(await cached, since);
      checkAccount();
      return workouts ? { value: workouts } : null;
    },
  );
}

const EXERCISES_PATH = '/api/exercises';
const FRIENDS_PATH = '/api/sharing/friends';
const NOTIFICATIONS_PATH = '/api/sharing/notifications';
/** Social's newest feed page keeps one copy on this device, whatever its length. */
const TIMELINE_SAVED_KEY = 'response:/api/sharing/timeline';
const FRIEND_FEED_PATH = '/api/sharing/feed';
/** One copy whatever page size was read; `savedFriendFeed` keeps its first sessions. */
const FRIEND_FEED_SAVED_KEY = `response:${FRIEND_FEED_PATH}`;
/**
 * Home's friends card as last read on this device, kept in memory once it is known so a card that
 * mounts later starts from it in its final size instead of "Loading" and then growing.
 */
let friendFeedInMemory: { scope: AccountCacheScope; feed: FriendFeed } | null = null;

function rememberFriendFeed(scope: AccountCacheScope, feed: FriendFeed | null) {
  if (feed && scope.isCurrent()) friendFeedInMemory = { scope, feed: savedFriendFeed(feed) };
}

/** This device's copy of Home's friends card, read once and then kept in memory. */
async function savedFriendFeedCopy(): Promise<FriendFeed | null> {
  const scope = captureAccountCacheScope();
  const copy = await savedAccountRead<FriendFeed>(
    FRIEND_FEED_PATH,
    FRIEND_FEED_SAVED_KEY,
    savedFriendFeed,
  );
  if (!friendFeedInMemory?.scope.isCurrent()) rememberFriendFeed(scope, copy);
  return copy;
}
const PERSONAL_RECORDS_PATH = '/api/personal-records?include_blocks=true&include_fresh_start=true';
/** Records which revision this device's saved copies of the opening data were all read at. */
const STARTUP_STAMP_KEY = 'startup-data-v1';

interface StartupStamp {
  revision: string;
  /** The release that saved the copies; a newer one reads them again from the server. */
  version: string;
  /** The day the saved dashboard was read for. Its figures follow the calendar. */
  date?: string;
}

export interface SavedStartupData {
  exercises: Exercise[];
  workouts: TrackedWorkout[];
  personalRecords: PersonalRecord[];
  measurements: BodyMeasurement[];
  /** The revision every copy was read at. They are current only while the server reports it. */
  revision: string;
  /** The day the saved dashboard was read for, when known. It is current only on that day. */
  dashboardDate: string | null;
}

/**
 * Notes that every opening read has just been saved on this device at `revision`, with the
 * dashboard read for `date`.
 */
async function rememberStartupData(revision: string, date: string): Promise<void> {
  const scope = captureAccountCacheScope();
  if (!scope.owner) return;
  const stamp: StartupStamp = { revision, version: CLIENT_VERSION, date };
  await writeOffline(STARTUP_STAMP_KEY, stamp, scope.owner, scope.isCurrent);
}

/**
 * This device's saved copies of the data the app opens with, from the last time they were all
 * read together, and the revision they were read at. The app shows them at once and treats them
 * as current only once the server reports that same revision. Null when a copy is missing, the
 * copies were not all read at one revision, or another release saved them.
 */
async function savedStartupData(since: string): Promise<SavedStartupData | null> {
  const scope = captureAccountCacheScope();
  const owner = scope.owner;
  if (!owner) return null;
  // Home's friends card starts from this device's copy too. With a size remembered from an earlier
  // visit the card holds that size and draws its sessions just after Home's first frame, so its
  // copy is read after Home's own; without one it is read alongside, so Home first shows with it.
  const friendsCardWaits = rememberedFriendsCardHeight(owner) !== null;
  if (!friendsCardWaits) void savedFriendFeedCopy().catch(() => undefined);
  try {
    const stamp = await readOffline<StartupStamp>(STARTUP_STAMP_KEY, owner);
    if (!stamp || stamp.value.version !== CLIENT_VERSION) return null;
    const { revision } = stamp.value;
    const [cached, exercises, personalRecords, measurements] = await Promise.all([
      readWorkoutCache(),
      readOffline<Exercise[]>(`response:${EXERCISES_PATH}`, owner),
      readOffline<PersonalRecord[]>(`response:${PERSONAL_RECORDS_PATH}`, owner),
      localBodyMeasurements(),
    ]);
    const workouts = cachedWorkoutsForRevision(cached, revision, since);
    if (!workouts || !exercises || !personalRecords || !scope.isCurrent()) return null;
    // These objects go on screen; a "not modified" answer for them hands back the same ones.
    offerSavedAnswer(`response:${EXERCISES_PATH}`, owner, exercises.tag, exercises.value);
    offerSavedAnswer(
      `response:${PERSONAL_RECORDS_PATH}`,
      owner,
      personalRecords.tag,
      personalRecords.value,
    );
    return {
      exercises: exercises.value,
      workouts,
      personalRecords: personalRecords.value,
      measurements,
      revision,
      dashboardDate: stamp.value.date ?? null,
    };
  } catch {
    return null;
  } finally {
    if (friendsCardWaits) void savedFriendFeedCopy().catch(() => undefined);
  }
}

function dashboardPath(calendarStart?: string): string {
  const query = new URLSearchParams({
    on_date: localDate(),
    ...(calendarStart ? { calendar_start: calendarStart } : {}),
  });
  return `/api/dashboard?${query}`;
}

/** Home's opening reads that can start before the server's data revision is known. */
export type OpeningRead = 'dashboard' | 'exercises' | 'records';

export interface OpeningReads {
  /**
   * The read started early when it can stand for `revision` (or no revision is known);
   * otherwise `load()`, once the early read has settled and saved its new label. `windowStart`
   * is the window the refresh reads; an early read for another window is not used.
   */
  take<T>(
    read: OpeningRead,
    revision: string | null,
    windowStart: string,
    load: () => Promise<T>,
  ): Promise<T>;
}

/** Opening reads that wait for the revision as before. */
const READ_WHEN_ASKED: OpeningReads = { take: (_read, _revision, _window, load) => load() };

/**
 * Starts Home's reads at once on an opening, alongside the session check and the revision read,
 * instead of after the revision. Only reads this device holds a labelled copy of start early: a
 * server with ETags then answers each with a short "not modified", and one that turns out to have
 * run before a newer revision is asked again at the cost of another short answer. Without labels
 * (a server that sends no ETags) nothing starts early and the reads wait for the revision as
 * before, so they are never downloaded twice.
 */
function startOpeningReads(windowStart: string): OpeningReads {
  const owner = captureAccountCacheScope().owner;
  if (!owner) return READ_WHEN_ASKED;
  try {
    return startLabelledReads(windowStart, owner);
  } catch {
    // Starting early is only ever a head start; the refresh reads everything as usual.
    return READ_WHEN_ASKED;
  }
}

function startLabelledReads(windowStart: string, owner: string): OpeningReads {
  // The revision this device saw before any of these reads was sent: its copies' revision. It is
  // read before they are sent, so no newer stamp (another tab's) can stand in for it.
  const seenBefore = readOffline<StartupStamp>(STARTUP_STAMP_KEY, owner).then(
    (stamp) => stamp?.value.revision ?? null,
    () => null,
  );
  const reads: Record<
    OpeningRead,
    { path: string; savedKey: string; load: () => Promise<unknown> }
  > = {
    dashboard: {
      path: dashboardPath(windowStart),
      savedKey: DASHBOARD_CACHE_KEY,
      load: () => api.dashboard(windowStart),
    },
    exercises: {
      path: EXERCISES_PATH,
      savedKey: `response:${EXERCISES_PATH}`,
      load: () => api.listExercises(),
    },
    records: {
      path: PERSONAL_RECORDS_PATH,
      savedKey: `response:${PERSONAL_RECORDS_PATH}`,
      load: () => api.listPersonalRecords(),
    },
  };
  const started = new Map<OpeningRead, Promise<{ answer: Promise<unknown> } | null>>();
  for (const [read, { path, savedKey, load }] of Object.entries(reads) as [
    OpeningRead,
    (typeof reads)[OpeningRead],
  ][]) {
    const early = Promise.all([seenBefore, hasCurrentLabel(path, savedKey).catch(() => false)])
      .then(([seen, labelled]) => {
        // Without a revision seen before, an early answer could never be used.
        if (!seen || !labelled) return null;
        const answer = load();
        // Taken, and any failure reported, by the refresh; never an unhandled rejection.
        answer.catch(() => undefined);
        // Wrapped, so waiting for the read to start does not wait for its answer.
        return { answer };
      })
      .catch(() => null);
    started.set(read, early);
  }
  return {
    async take<T>(
      read: OpeningRead,
      revision: string | null,
      readWindow: string,
      load: () => Promise<T>,
    ): Promise<T> {
      // Another window or another day (the dashboard follows the date) is read as asked.
      const same =
        readWindow === windowStart &&
        (read !== 'dashboard' || dashboardPath(readWindow) === reads.dashboard.path);
      const answer = same ? (await started.get(read))?.answer : undefined;
      if (!answer) return load();
      if (revision === null || earlyReadsHold(await seenBefore, revision))
        return answer as Promise<T>;
      await answer.catch(() => undefined);
      return load();
    },
  };
}

/** Workouts and calendar days for an older window than the one loaded at startup. */
async function listOlderHistory(
  start: string,
  end: string,
): Promise<{ workouts: TrackedWorkout[]; heatmap: HeatmapDay[] }> {
  const [snapshot, heatmap] = await Promise.all([
    readWorkoutWindow({ start, end }),
    request<HeatmapDay[]>(`/api/calendar?${new URLSearchParams({ start, end })}`),
  ]);
  return { workouts: snapshot.workouts, heatmap };
}

const jsonHeaders = { 'Content-Type': 'application/json' };

const bodyMeasurementTransport: BodyMeasurementTransport = {
  list: (signal) => request<BodyMeasurement[]>('/api/body-measurements', { signal }),
  save: (payload, signal) =>
    request<BodyMeasurement>('/api/body-measurements', {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  remove: (id, signal) =>
    request<void>(`/api/body-measurements/${id}`, { method: 'DELETE', signal }),
};

export const api = {
  activeWorkout: () =>
    request<{ revision: number; draft: ActiveWorkoutDraft | null }>('/api/active-workout', {
      signal: AbortSignal.timeout(10_000),
    }),
  syncActiveWorkout: (change: SharedWorkoutChange & { autoSave?: WorkoutInput }) =>
    request<{ revision: number; draft: ActiveWorkoutDraft | null; conflict: boolean }>(
      '/api/active-workout',
      {
        method: 'PUT',
        signal: AbortSignal.timeout(10_000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(change),
      },
    ),
  // Train together; see trainTogether.ts.
  trainTogether: {
    read: () => request<TrainTogetherRead>('/api/train-together'),
    invite: () => request<TrainInvite>('/api/train-together/invite', { method: 'POST' }),
    cancelInvite: () =>
      request<TrainTogetherRead>('/api/train-together/invite', { method: 'DELETE' }),
    join: (token: string) =>
      request<TrainTogetherRead>('/api/train-together/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      }),
    leave: () => request<TrainTogetherRead>('/api/train-together/leave', { method: 'POST' }),
    partnerExercises: (userId: string) =>
      request<TrainExercise[]>(
        `/api/train-together/members/${encodeURIComponent(userId)}/exercises`,
      ),
    changePartnerWorkout: (userId: string, change: TrainPartnerChange) =>
      request<TrainPartnerWriteResult>(
        `/api/train-together/members/${encodeURIComponent(userId)}/workout`,
        {
          method: 'PUT',
          signal: AbortSignal.timeout(10_000),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(change),
        },
      ),
  },
  youtube: {
    connection: () => request<YouTubeConnection>('/api/youtube/connection'),
    connect: () => request<{ url: string }>('/api/youtube/connect', { method: 'POST' }),
    disconnect: () => request<YouTubeConnection>('/api/youtube/connection', { method: 'DELETE' }),
  },
  auth: {
    friendInvite: () => request<{ invite_code: string | null }>('/api/auth/friend-invite'),
    config: () =>
      request<AuthConfig>('/api/auth/config', undefined, { signalExpiredSession: false }),
    me: () => signedInRequest('/api/auth/me', undefined, earlySessionAnswer),
    login: (payload: LoginInput) =>
      signedInRequest('/api/auth/login', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify(payload),
      }),
    register: (payload: RegisterInput) =>
      request<User>(
        '/api/auth/register',
        { method: 'POST', headers: jsonHeaders, body: JSON.stringify(payload) },
        { signalExpiredSession: false },
      ),
    /** Asks about the invite code and names before registering. Reserves and creates nothing. */
    signupCheck: (payload: SignupCheckInput, signal?: AbortSignal) =>
      request<SignupCheck>(
        '/api/auth/signup-check',
        { method: 'POST', headers: jsonHeaders, body: JSON.stringify(payload), signal },
        { signalExpiredSession: false },
      ),
    /** Ends every session the account has, on all devices. */
    logout: () =>
      request<void>(
        '/api/auth/logout',
        { method: 'POST' },
        { signalExpiredSession: false, endsSession: true },
      ),
    /** Ends this device's session only. */
    logoutSession: () =>
      request<void>(
        '/api/auth/logout-session',
        { method: 'POST' },
        { signalExpiredSession: false, endsSession: true },
      ),
    requestPasswordReset: (username: string) =>
      request<void>(
        '/api/auth/password-reset-request',
        { method: 'POST', headers: jsonHeaders, body: JSON.stringify({ username }) },
        { signalExpiredSession: false },
      ),
    requestUsernameReminder: (name: string) =>
      request<void>(
        '/api/auth/username-reminder-request',
        { method: 'POST', headers: jsonHeaders, body: JSON.stringify({ name }) },
        { signalExpiredSession: false },
      ),
  },
  admin: {
    feedback: () => request<AppFeedback[]>('/api/admin/feedback'),
    feedbackSummary: () => request<{ open: number }>('/api/admin/feedback/summary'),
    setFeedbackResolved: (feedbackId: string, resolved: boolean) =>
      request<AppFeedback>(`/api/admin/feedback/${encodeURIComponent(feedbackId)}`, {
        method: 'PATCH',
        headers: jsonHeaders,
        body: JSON.stringify({ resolved }),
      }),
    users: () => request<AdminUser[]>('/api/admin/users'),
    setUserDisabled: (userId: string, disabled: boolean) =>
      request<AdminUser>(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        headers: jsonHeaders,
        body: JSON.stringify({ disabled }),
      }),
    /** Changes or clears an account's sex; null lets the person choose again. */
    setUserSex: (userId: string, sex: Sex | null) =>
      request<AdminUser>(`/api/admin/users/${encodeURIComponent(userId)}/sex`, {
        method: 'PUT',
        headers: jsonHeaders,
        body: JSON.stringify({ sex }),
      }),
    /** The only way to change a username: people cannot change their own. */
    setUserUsername: (userId: string, username: string) =>
      request<AdminUser>(`/api/admin/users/${encodeURIComponent(userId)}/username`, {
        method: 'PUT',
        headers: jsonHeaders,
        body: JSON.stringify({ username }),
      }),
    resetUserPassword: (userId: string) =>
      request<{ temporary_password: string }>(
        `/api/admin/users/${encodeURIComponent(userId)}/reset-password`,
        { method: 'POST' },
      ),
    passwordResetRequests: () =>
      request<PasswordResetRequest[]>('/api/admin/password-reset-requests'),
    dismissPasswordResetRequest: (userId: string) =>
      request<void>(`/api/admin/password-reset-requests/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
      }),
    usernameReminderRequests: () =>
      request<UsernameReminderRequest[]>('/api/admin/username-reminder-requests'),
    dismissUsernameReminderRequest: (userId: string) =>
      request<void>(`/api/admin/username-reminder-requests/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
      }),
    settings: () => request<ServerSettings>('/api/admin/settings'),
    updateSettings: (payload: ServerSettingsUpdate) =>
      request<ServerSettings>('/api/admin/settings', {
        method: 'PATCH',
        headers: jsonHeaders,
        body: JSON.stringify(payload),
      }),
    status: () => request<ServerStatus>('/api/admin/status'),
    limits: () => request<AccountLimitsSettings>('/api/admin/limits'),
    updateLimits: (values: AccountLimits) =>
      request<AccountLimitsSettings>('/api/admin/limits', {
        method: 'PUT',
        headers: jsonHeaders,
        body: JSON.stringify(values),
      }),
  },
  submitFeedback: (message: string, submissionId: string) =>
    request<{ id: string }>('/api/feedback', {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ message, submission_id: submissionId }),
    }),
  sharing: {
    comments: (workoutId: string, offset = 0) =>
      request<import('./types').CommentPage>(
        `/api/sharing/workouts/${encodeURIComponent(workoutId)}/comments?offset=${offset}`,
      ),
    addComment: (
      workoutId: string,
      body: string,
      reply_to_id: string | null,
      reaction: WorkoutReactionKind | null,
    ) =>
      request<import('./types').WorkoutComment>(
        `/api/sharing/workouts/${encodeURIComponent(workoutId)}/comments`,
        {
          method: 'POST',
          headers: jsonHeaders,
          body: JSON.stringify({ body, reply_to_id, reaction }),
        },
      ),
    editComment: (id: string, body: string) =>
      request<import('./types').WorkoutComment>(`/api/sharing/comments/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: jsonHeaders,
        body: JSON.stringify({ body }),
      }),
    deleteComment: (id: string) =>
      request<void>(`/api/sharing/comments/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    reactToComment: (id: string, reaction: WorkoutReactionKind | null) =>
      request<import('./types').WorkoutComment>(
        `/api/sharing/comments/${encodeURIComponent(id)}/reaction`,
        {
          method: reaction ? 'PUT' : 'DELETE',
          headers: jsonHeaders,
          ...(reaction ? { body: JSON.stringify({ reaction }) } : {}),
        },
      ),
    choices: () => request<SharingSettings>('/api/sharing'),
    updateChoices: (choices: SharingChoices) =>
      request<SharingSettings>('/api/sharing', {
        method: 'PUT',
        headers: jsonHeaders,
        body: JSON.stringify(choices),
      }),
    profiles: (query?: string) =>
      request<SharedProfileSummary[]>(
        `/api/sharing/profiles${query === undefined ? '' : `?q=${encodeURIComponent(query.trim())}`}`,
      ),
    suggestions: (page = 1) =>
      request<SuggestedProfilePage>(`/api/sharing/suggestions?page=${page}`),
    profile: (userId: string) =>
      readProfile<SharedProfile>(userId, `/api/sharing/profiles/${encodeURIComponent(userId)}`),
    /** A member's borders and badges, earned or not. */
    collection: (userId: string) =>
      request<SharedCollection>(`/api/sharing/profiles/${encodeURIComponent(userId)}/collection`),
    /** Your exercises with your best and a member's. */
    lifts: (userId: string) =>
      request<import('./types').LiftComparisons>(
        `/api/sharing/profiles/${encodeURIComponent(userId)}/lifts`,
      ),
    /** One of your lifts, ranked against the friends who have logged it. */
    liftLeaderboard: (exerciseId: string) =>
      request<{ entries: import('./types').LiftRanking[] }>(
        `/api/sharing/lifts/${encodeURIComponent(exerciseId)}`,
      ),
    workoutFilters: (userId: string) =>
      readProfile<SharedWorkoutFilterOptions>(
        userId,
        `/api/sharing/profiles/${encodeURIComponent(userId)}/workout-filters`,
      ),
    workouts: (
      userId: string,
      offset: number,
      limit: number,
      filters: Partial<SharedWorkoutFilters> & { kind?: SharedWorkoutKind } = {},
    ) => {
      const chosen = Object.entries(filters).filter(([, value]) => value !== '');
      const path = `/api/sharing/profiles/${encodeURIComponent(userId)}/workouts?${new URLSearchParams(
        { offset: String(offset), limit: String(limit), ...Object.fromEntries(chosen) },
      )}`;
      // Only the newest page is read each time the app opens; the others are not worth keeping.
      return offset === 0 && !chosen.length
        ? readProfile<SharedWorkoutPage>(userId, path)
        : request<SharedWorkoutPage>(path);
    },
    /** Send a friend request, or accept theirs when they already asked you. */
    addFriend: (userId: string) =>
      request<{ status: FriendStatus }>(`/api/sharing/friends/${encodeURIComponent(userId)}`, {
        method: 'POST',
      }),
    acceptFriend: (userId: string) =>
      request<{ status: FriendStatus }>(
        `/api/sharing/friends/${encodeURIComponent(userId)}/accept`,
        { method: 'POST' },
      ),
    /** Remove a friend, cancel your request, or decline theirs. */
    removeFriend: (userId: string) =>
      request<void>(`/api/sharing/friends/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
    /** Kept on this device too, so Social opens offline and while a slow refresh retries. */
    friends: () => accountRead<FriendConnections>(FRIENDS_PATH, undefined, savedFriendConnections),
    /** Kept on this device too, so the bell shows its count at once and offline. */
    notifications: () => accountRead<SharingNotifications>(NOTIFICATIONS_PATH),
    markNotificationsRead: (items: NotificationReadReference[]) =>
      request<void>('/api/sharing/notifications/read', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ items }),
      }),
    /** Home's friends card. Kept on the device, without live status, for offline and slow opens. */
    feed: (limit = 5) => {
      const scope = captureAccountCacheScope();
      return accountRead<FriendFeed>(
        `${FRIEND_FEED_PATH}?limit=${limit}`,
        FRIEND_FEED_SAVED_KEY,
        savedFriendFeed,
      ).then((feed) => {
        if (!isSavedCopy(feed)) rememberFriendFeed(scope, feed);
        return feed;
      });
    },
    /** Social's feed: your workouts and your friends', newest first. The newest page is kept. */
    timeline: (offset = 0, limit = 10) => {
      const path = `/api/sharing/timeline?offset=${offset}&limit=${limit}`;
      return offset === 0
        ? accountRead<Timeline>(path, TIMELINE_SAVED_KEY)
        : request<Timeline>(path);
    },
    reactionPeople: (workoutId: string, offset = 0) =>
      request<WorkoutReactionPage>(
        `/api/sharing/workouts/${encodeURIComponent(workoutId)}/reactions?offset=${offset}`,
      ),
    react: (workoutId: string, reaction: WorkoutReactionKind) =>
      request<WorkoutReactions>(`/api/sharing/workouts/${encodeURIComponent(workoutId)}/reaction`, {
        method: 'PUT',
        headers: jsonHeaders,
        body: JSON.stringify({ reaction }),
      }),
    removeReaction: (workoutId: string) =>
      request<WorkoutReactions>(`/api/sharing/workouts/${encodeURIComponent(workoutId)}/reaction`, {
        method: 'DELETE',
      }),
    dismissReaction: (workoutId: string, userId: string, since: string) =>
      request<void>(
        `/api/sharing/reactions/${encodeURIComponent(workoutId)}/${encodeURIComponent(userId)}/dismiss`,
        { method: 'POST', headers: jsonHeaders, body: JSON.stringify({ since }) },
      ),
    dismissNotification: (userId: string, since: string) =>
      request<void>(`/api/sharing/notifications/${encodeURIComponent(userId)}/dismiss`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ since }),
      }),
    blockMember: (userId: string) =>
      request<void>(`/api/sharing/blocks/${encodeURIComponent(userId)}`, { method: 'POST' }),
    unblockMember: (userId: string) =>
      request<void>(`/api/sharing/blocks/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
  },
  updateProfile: (payload: ProfileUpdateInput) =>
    request<User>('/api/profile', {
      method: 'PATCH',
      headers: jsonHeaders,
      body: JSON.stringify(payload),
    }),
  uploadProfilePhoto: (file: File) => {
    const form = new FormData();
    form.append('file', file, file.name);
    return request<User>('/api/profile/photo', { method: 'PUT', body: form });
  },
  removeProfilePhoto: () => request<User>('/api/profile/photo', { method: 'DELETE' }),
  profileBorders: () => request<ProfileBorders>('/api/profile/borders'),
  /** Wears an earned border; null goes back to the plain photo. */
  chooseProfileBorder: (border: string | null) =>
    request<User>('/api/profile/border', {
      method: 'PUT',
      headers: jsonHeaders,
      body: JSON.stringify({ border }),
    }),
  profileBadges: () => request<ProfileBadges>('/api/profile/badges'),
  /** Borders and badges in one read; an older server without it is asked for each list. */
  profileCollection: async (): Promise<ProfileCollection> => {
    try {
      return await request<ProfileCollection>('/api/profile/collection');
    } catch (reason) {
      if (!(reason instanceof ApiError && reason.status === 404)) throw reason;
      const [borders, badges] = await Promise.all([api.profileBorders(), api.profileBadges()]);
      return { borders, badges };
    }
  },
  /** The borders that moved closer and what was earned from `start` to `end`, both included. */
  collectionProgress: (start: string, end: string) =>
    request<CollectionProgress>(
      `/api/profile/collection/progress?${new URLSearchParams({ start, end })}`,
    ),
  /** Borders and badges earned since they were last celebrated. */
  profileUnlocks: () => request<ProfileUnlocks>('/api/profile/unlocks'),
  /** Marks unlocks celebrated, so they are not shown again; refused if `account` is not signed in. */
  markUnlocksSeen: (seen: SeenUnlocks & { account: string }) =>
    request<void>('/api/profile/unlocks/seen', {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify(seen),
      // Sent as the app is hidden or closed too.
      keepalive: true,
    }),
  /** Pins up to four earned badges under the name, in this order. */
  pinProfileBadges: (badges: string[]) =>
    request<ProfileBadges>('/api/profile/badges/pins', {
      method: 'PUT',
      headers: jsonHeaders,
      body: JSON.stringify({ badges }),
    }),
  startChallenge: (key: string) =>
    request<ProfileBadges>(`/api/profile/badges/${encodeURIComponent(key)}/run`, {
      method: 'POST',
    }),
  stopChallenge: (key: string) =>
    request<ProfileBadges>(`/api/profile/badges/${encodeURIComponent(key)}/run`, {
      method: 'DELETE',
    }),
  changePassword: (payload: { current_password: string; new_password: string }) =>
    request<void>('/api/profile/password', {
      method: 'PUT',
      headers: jsonHeaders,
      body: JSON.stringify(payload),
    }),
  deleteAccount: (password: string) =>
    request<void>(
      '/api/profile',
      { method: 'DELETE', headers: jsonHeaders, body: JSON.stringify({ password }) },
      { endsSession: true },
    ),
  health: () => request<Health>('/api/health'),
  pushConfig: () => request<PushConfig>('/api/notifications/push/config'),
  savePushSubscription: (payload: { endpoint: string; p256dh: string; auth: string }) =>
    request<void>('/api/notifications/push/subscriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deletePushSubscription: (endpoint: string) =>
    request<void>('/api/notifications/push/subscriptions', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint }),
    }),
  testPush: () => request<void>('/api/notifications/push/test', { method: 'POST' }),
  scheduleRestTimerNotification: (payload: {
    endpoint: string;
    timer_id: string;
    delay_seconds: number;
  }) =>
    request<void>('/api/notifications/push/rest-timer', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  cancelRestTimerNotification: (payload: { endpoint: string; timer_id: string }) =>
    request<void>('/api/notifications/push/rest-timer/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  scheduleActiveWorkoutReminder: (payload: {
    endpoint: string;
    timer_id: string;
    started_at: number;
  }) =>
    request<void>('/api/notifications/push/active-workout', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  cancelActiveWorkoutReminder: (payload: { endpoint: string; timer_id: string }) =>
    request<void>('/api/notifications/push/active-workout/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  listSessions: () => request<WorkoutSession[]>('/api/sessions'),
  listExercises: () => accountRead<Exercise[]>(EXERCISES_PATH),
  /** The exercises the server has now, never this device's saved copy. */
  listServerExercises: () =>
    request<Exercise[]>(EXERCISES_PATH, { signal: AbortSignal.timeout(15000) }),
  /**
   * This device's copies of the settings Home is built from. Each is shown until the read of the
   * same name answers; nothing is saved from them.
   */
  saved: {
    trainingBlocks: () => savedAccountRead<TrainingBlocks>('/api/training-blocks'),
    trainingPreferences: () => savedAccountRead<TrainingPreferences>('/api/training-preferences'),
    homeLayout: () => savedAccountRead<HomeLayout>('/api/home-layout'),
    notifications: () => savedAccountRead<SharingNotifications>(NOTIFICATIONS_PATH),
    workoutTypes: () => savedAccountRead<WorkoutType[]>('/api/workout-types'),
    workoutTypeExercises: () =>
      savedAccountRead<WorkoutTypeExercises[]>('/api/workout-type-exercises'),
    cardioOverview: () => savedAccountRead<CardioOverview>('/api/cardio'),
    bodyWeightGoals: () => savedAccountRead<BodyWeightGoal[]>('/api/body-weight-goals'),
    bodySizes: () => savedAccountRead<BodySizeLog[]>('/api/body-sizes'),
    friends: () =>
      savedAccountRead<FriendConnections>(FRIENDS_PATH, undefined, savedFriendConnections),
    timeline: () => savedAccountRead<Timeline>('/api/sharing/timeline', TIMELINE_SAVED_KEY),
    friendFeed: savedFriendFeedCopy,
    /** Home's friends card if this device already has it in memory, without waiting. */
    friendFeedNow: (): FriendFeed | null =>
      friendFeedInMemory?.scope.isCurrent() ? friendFeedInMemory.feed : null,
  },
  savedStartupData,
  rememberStartupData,
  startOpeningReads,
  createExercise: (payload: ExerciseCreateInput) =>
    request<Exercise>('/api/exercises', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateExerciseFavorite: (exerciseId: string, isFavorite: boolean) =>
    request<Exercise>(`/api/exercises/${exerciseId}/favorite`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_favorite: isFavorite }),
    }),
  updateExercise: (
    exerciseId: string,
    changes: {
      name?: string;
      hidden?: boolean;
      /** Custom exercises only. */
      equipment?: string | null;
      muscle_set_credits?: MuscleSetCreditInput[];
    },
  ) =>
    request<Exercise>(`/api/exercises/${exerciseId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(changes),
    }),
  mergeExercise: (sourceId: string, targetId: string) =>
    request<Exercise>(`/api/exercises/${sourceId}/merge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_exercise_id: targetId }),
    }),
  updateExercisePartialSets: (exerciseId: string, enabled: boolean, weekStart: string) =>
    request<Exercise>(`/api/exercises/${exerciseId}/partial-sets`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ partial_sets_enabled: enabled, week_start: weekStart }),
    }),
  listMachinePhotos: (exerciseId: string) =>
    accountRead<MachinePhotoUsage[]>(`/api/exercises/${exerciseId}/machine-photos`),
  mergeMachinePhotos: (
    exerciseId: string,
    photoIds: string[],
    keepPhotoId: string,
    caption: string,
  ) =>
    request<MachinePhotoUsage>(`/api/exercises/${exerciseId}/machine-photos/merge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photo_ids: photoIds, keep_photo_id: keepPhotoId, caption }),
    }),
  getMachineSettings: (exerciseId: string, machinePhotoId?: string) =>
    accountRead<{ settings: MachineSetting[] }>(
      `/api/exercises/${exerciseId}/machine-settings${machinePhotoId ? `?${new URLSearchParams({ machine_photo_id: machinePhotoId })}` : ''}`,
    ),
  saveMachineSettings: (exerciseId: string, settings: MachineSetting[], machinePhotoId?: string) =>
    request<{ settings: MachineSetting[] }>(
      `/api/exercises/${exerciseId}/machine-settings${machinePhotoId ? `?${new URLSearchParams({ machine_photo_id: machinePhotoId })}` : ''}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings }),
      },
    ),
  getWeightMapping: (exerciseId: string) =>
    accountRead<WeightMapping>(`/api/exercises/${exerciseId}/weight-mapping`),
  saveWeightMapping: (exerciseId: string, mapping: WeightMapping) =>
    request<WeightMapping>(`/api/exercises/${exerciseId}/weight-mapping`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        enabled: mapping.enabled,
        reference_machine_id: mapping.reference_machine_id,
        machines: mapping.machines.map(({ id, machine_kg, reference_kg }) => ({
          id,
          machine_kg,
          reference_kg,
        })),
      }),
    }),
  listAllMachinePhotos: () => accountRead<MachinePhotoUsage[]>('/api/machine-photos'),
  machinePhotoWorkouts: (photoId: string) =>
    request<TrackedWorkout[]>(`/api/machine-photos/${photoId}/workouts`),
  searchWorkouts: (query: string, page: number, signal: AbortSignal) =>
    request<SessionSearchAnswer>(
      `/api/workout-search?${new URLSearchParams({ q: query, page: String(page) })}`,
      { signal },
    ),
  lastUsedMachinePhotos: (exerciseId: string) =>
    accountRead<MachinePhoto[]>(`/api/exercises/${exerciseId}/machine-photos/last-used`),
  uploadMachinePhoto: (
    exerciseId: string,
    file: File,
    caption: string,
    settings: MachineSetting[] = [],
  ) => {
    const form = new FormData();
    form.append('caption', caption);
    form.append('machine_settings', JSON.stringify({ settings }));
    form.append('file', file, file.name);
    return request<MachinePhoto>(`/api/exercises/${exerciseId}/machine-photos`, {
      method: 'POST',
      body: form,
    });
  },
  updateMachinePhoto: (photoId: string, caption: string) =>
    request<MachinePhoto>(`/api/machine-photos/${photoId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caption }),
    }),
  deleteMachinePhoto: (photoId: string, detachFromWorkouts = false) =>
    request<void>(
      `/api/machine-photos/${photoId}${detachFromWorkouts ? '?detach_from_workouts=true' : ''}`,
      { method: 'DELETE' },
    ),
  // Transient totals only. Never store a response without previous weeks' exercise details
  // under the full dashboard's offline key, even on servers that ignore the new parameter.
  previewDashboard: (start: string) =>
    request<DashboardData>(
      `/api/dashboard?${new URLSearchParams({ on_date: localDate(), calendar_start: start, compact: '1' })}`,
    ),
  /** A read Home's first paint needs, asked for while the app file downloads (see firstHome). */
  openingRead: (path: string) => request<unknown>(path),
  // Offline, the last dashboard answers whichever day and calendar window it was saved for.
  dashboard: (calendarStart?: string) =>
    accountRead<DashboardData>(dashboardPath(calendarStart), DASHBOARD_CACHE_KEY),
  /** A copy says so: another device may have shown something since it was saved. */
  getAppNotices: () =>
    accountRead<AppNotices & { saved?: boolean }>('/api/app-notices', undefined, (copy) => ({
      ...copy,
      saved: true,
    })),
  saveAppNotices: (notices: Partial<AppNotices>) =>
    request<AppNotices>('/api/app-notices', {
      method: 'PUT',
      headers: jsonHeaders,
      body: JSON.stringify(notices),
    }),
  getTrainingSplit: () =>
    accountRead<TrainingSplit | null>(
      `/api/training-split?${new URLSearchParams({ on_date: localDate() })}`,
      'response:/api/training-split',
    ),
  routines: {
    create: (
      routine: Omit<Routine, 'id'>,
      schedule?: Pick<TrainingSplit, 'start_date' | 'enabled' | 'progression'>,
    ) =>
      request<Routine>('/api/routines', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({
          ...routine,
          days: withExplicitDayTypes(routine.days),
          ...(schedule ? { schedule } : {}),
        }),
      }),
    list: () => accountRead<Routine[]>('/api/routines'),
    profile: (id: string) => request<Routine[]>(`/api/routines/profile/${encodeURIComponent(id)}`),
    fromSplit: () => request<Routine>('/api/routines/from-split', { method: 'POST' }),
    save: (
      routine: Routine,
      schedule?: Pick<TrainingSplit, 'start_date' | 'enabled' | 'progression'>,
    ) =>
      request<Routine>(`/api/routines/${routine.id}`, {
        method: 'PUT',
        headers: jsonHeaders,
        body: JSON.stringify({
          ...routine,
          days: withExplicitDayTypes(routine.days),
          ...(schedule ? { schedule } : {}),
        }),
      }),
    remove: (id: string) => request<void>(`/api/routines/${id}`, { method: 'DELETE' }),
    copy: (owner: string, id: string) =>
      request<Routine>(`/api/routines/profile/${owner}/${id}/copy`, { method: 'POST' }),
    use: (id: string, start_date: string, progression: SplitProgression = 'workouts') =>
      request<TrainingSplit>(
        `/api/routines/${id}/use?${new URLSearchParams({ on_date: localDate() })}`,
        {
          method: 'POST',
          headers: jsonHeaders,
          body: JSON.stringify({ start_date, progression }),
        },
      ),
  },
  saveTrainingSplit: (payload: TrainingSplit) =>
    request<TrainingSplit>(`/api/training-split?${new URLSearchParams({ on_date: localDate() })}`, {
      method: 'PUT',
      headers: jsonHeaders,
      body: JSON.stringify({ ...payload, steps: withExplicitDayTypes(payload.steps) }),
    }),
  /** Moves the active split to another day: Skip on Up next, or its Undo. */
  moveTrainingSplit: (step: number, { rest_saved = false } = {}) =>
    request<SplitPosition>(
      `/api/training-split/position?${new URLSearchParams({ on_date: localDate() })}`,
      {
        method: 'PUT',
        headers: jsonHeaders,
        body: JSON.stringify({ step, rest_saved }),
        // Home already shows it, so it still arrives when the app is closed right after.
        keepalive: true,
      },
    ),
  trainingTime: () => accountRead<TrainingTime>('/api/training-time'),
  workoutRevision: () =>
    request<WorkoutCacheRevision>('/api/workouts/revision', {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    }),
  listWorkouts: listCachedWorkouts,
  listOlderHistory,
  exerciseHistoryBaselines: (before: string) =>
    accountRead<ExerciseHistoryBaseline[]>(
      `/api/exercise-history-baselines?${new URLSearchParams({ before, normalised: 'true' })}`,
    ),
  listBodySizes: () => accountRead<BodySizeLog[]>('/api/body-sizes'),
  saveBodySizes: (payload: BodySizeLog) =>
    request<BodySizeLog>('/api/body-sizes', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteBodySizes: (date: string) => request<void>(`/api/body-sizes/${date}`, { method: 'DELETE' }),
  listBodyMeasurements: () => listLocalBodyMeasurements(bodyMeasurementTransport),
  localBodyMeasurements,
  refreshBodyMeasurements: () => refreshBodyMeasurements(bodyMeasurementTransport),
  syncBodyMeasurements: (retry = false, immediate = false) =>
    syncBodyMeasurements(bodyMeasurementTransport, retry, immediate),
  saveBodyMeasurement: saveLocalBodyMeasurement,
  deleteBodyMeasurement: deleteLocalBodyMeasurement,
  exportBodyMeasurements: (range: DateRange = {}) =>
    requestBlob(`/api/body-measurements/export.csv${dateRangeQuery(range)}`),
  importBodyMeasurements: async (file: File) => {
    const form = new FormData();
    form.append('file', file, file.name);
    const result = await request<BodyMeasurementCsvImportResult>('/api/body-measurements/import', {
      method: 'POST',
      body: form,
    });
    await refreshBodyMeasurements(bodyMeasurementTransport).catch(() => undefined);
    return result;
  },
  listBodyWeightGoals: () => accountRead<BodyWeightGoal[]>('/api/body-weight-goals'),
  createBodyWeightGoal: (payload: BodyWeightGoalInput) =>
    request<BodyWeightGoal>('/api/body-weight-goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateBodyWeightGoal: (id: string, payload: BodyWeightGoalInput) =>
    request<BodyWeightGoal>(`/api/body-weight-goals/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteBodyWeightGoal: (id: string) =>
    request<void>(`/api/body-weight-goals/${id}`, { method: 'DELETE' }),
  trainingBlocks: {
    get: () => accountRead<TrainingBlocks>('/api/training-blocks'),
    create: (payload: TrainingBlockInput) =>
      request<TrainingBlocks>('/api/training-blocks', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: TrainingBlockInput) =>
      request<TrainingBlocks>(`/api/training-blocks/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: jsonHeaders,
        body: JSON.stringify(payload),
      }),
    remove: (id: string) =>
      request<TrainingBlocks>(`/api/training-blocks/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    addFreshStart: (startDate: string, kind: FreshStartKind = 'training') =>
      request<TrainingBlocks>(freshStartPath(kind), {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ start_date: startDate }),
      }),
    removeFreshStart: (startDate: string, kind: FreshStartKind = 'training') =>
      request<TrainingBlocks>(`${freshStartPath(kind)}/${encodeURIComponent(startDate)}`, {
        method: 'DELETE',
      }),
    summary: (id: string) =>
      request<TrainingBlockSummary>(`/api/training-blocks/${encodeURIComponent(id)}/summary`),
  },
  listPersonalRecords: (params?: { exerciseId?: string; workoutId?: string }) => {
    const query = new URLSearchParams();
    if (params?.exerciseId) query.set('exercise_id', params.exerciseId);
    if (params?.workoutId) query.set('workout_id', params.workoutId);
    query.set('include_blocks', 'true');
    query.set('include_fresh_start', 'true');
    // Without filters this is PERSONAL_RECORDS_PATH, whose saved copy the app can open with.
    const path = `/api/personal-records?${query}`;
    // A just-saved workout's records only matter online; saving a copy per workout would pile up.
    return params?.workoutId
      ? request<PersonalRecord[]>(path)
      : accountRead<PersonalRecord[]>(path);
  },
  muscleVolume: (start?: string, end?: string) => {
    const query = new URLSearchParams();
    if (start) query.set('start', start);
    if (end) query.set('end', end);
    return request<MuscleVolume[]>(`/api/muscle-volume${query.size ? `?${query}` : ''}`);
  },
  cardioOverview: () => accountRead<CardioOverview>('/api/cardio'),
  getCardioPreferences: () => accountRead<CardioPreferences>('/api/cardio-preferences'),
  updateCardioPreferences: (payload: CardioPreferences) =>
    request<CardioPreferences>('/api/cardio-preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  scanCardioScreenshot: (file: File) => {
    const form = new FormData();
    form.append('file', file, file.name);
    return request<CardioScreenshotScan>('/api/cardio/scan', {
      method: 'POST',
      body: form,
    });
  },
  updateCardio: (id: string, payload: CardioSessionInput) =>
    request<CardioSession>(`/api/cardio/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteCardio: (id: string) => request<void>(`/api/cardio/${id}`, { method: 'DELETE' }),
  updateCardioCalories: (id: string, calories_kcal: number | null) =>
    request<CardioSession>(`/api/cardio/${id}/calories`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ calories_kcal }),
    }),
  updateCardioMetrics: (id: string, payload: CardioMetricsInput) =>
    request<CardioSession>(`/api/cardio/${id}/metrics`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getTrainingPreferences: () => accountRead<TrainingPreferences>('/api/training-preferences'),
  getHomeLayout: () => accountRead<HomeLayout>('/api/home-layout'),
  saveHomeLayout: (layout: HomeLayout) =>
    request<HomeLayout>('/api/home-layout', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(layout),
    }),
  /** Merges this browser's tips into the account's and returns the result (tipSync.ts). */
  saveTipState: (state: unknown, account: string, generation: string) =>
    request<Record<string, unknown>>(tipSyncPath(account, generation), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state),
    }),
  getWorkoutTypeColors: () => accountRead<WorkoutTypeColors>('/api/workout-type-colors'),
  getWorkoutTypes: () => accountRead<WorkoutType[]>('/api/workout-types'),
  createWorkoutType: (payload: { name: string; color: string }) =>
    request<WorkoutType>('/api/workout-types', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateWorkoutType: (id: string, payload: { name?: string; color?: string; archived?: boolean }) =>
    request<WorkoutType>(`/api/workout-types/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getWorkoutTypeExercises: () => accountRead<WorkoutTypeExercises[]>('/api/workout-type-exercises'),
  saveWorkoutTypeExercises: (typeId: string, movements: RoutineMovement[]) =>
    request<WorkoutTypeExercises>(`/api/workout-type-exercises/${encodeURIComponent(typeId)}`, {
      method: 'PUT',
      headers: jsonHeaders,
      body: JSON.stringify(workoutTypeExercisesPayload(movements)),
    }),
  deleteWorkoutType: (id: string) =>
    request<void>(`/api/workout-types/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  updateWorkoutTypeColors: (colors: WorkoutTypeColors) =>
    request<WorkoutTypeColors>('/api/workout-type-colors', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(colors),
    }),
  workoutAutoSave: () =>
    request<{ after_minutes: number | null }>('/api/workout-auto-save', {
      signal: AbortSignal.timeout(10_000),
    }),
  updateWorkoutAutoSave: (afterMinutes: number | null) =>
    request<{ after_minutes: number | null }>('/api/workout-auto-save', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ after_minutes: afterMinutes }),
    }),
  updateTrainingPreferences: (payload: TrainingPreferences) =>
    request<TrainingPreferences>('/api/training-preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  exportWorkouts: (range: DateRange = {}) =>
    requestBlob(`/api/workouts/export.csv${dateRangeQuery(range)}`),
  exportWorkout: (workoutId: string) =>
    requestBlob(`/api/workouts/export.csv?workout_id=${encodeURIComponent(workoutId)}`),
  importWorkouts: (file: File, options?: WorkoutImportOptions) => {
    const form = new FormData();
    form.append('file', file, file.name);
    if (options)
      Object.entries(importFormFields(options)).forEach(([key, value]) => form.append(key, value));
    return request<CsvImportResult>('/api/workouts/import', { method: 'POST', body: form });
  },
  previewWorkoutImport: (file: File, options?: WorkoutImportOptions) => {
    const form = new FormData();
    form.append('file', file, file.name);
    if (options)
      Object.entries(importFormFields(options)).forEach(([key, value]) => form.append(key, value));
    return request<CsvImportPreview>('/api/workouts/import/preview', {
      method: 'POST',
      body: form,
    });
  },
  importBatches: () => request<ImportBatch[]>('/api/workouts/import/batches'),
  undoImportBatch: (id: string) =>
    request<ImportUndoResult>(`/api/workouts/import/batches/${id}`, { method: 'DELETE' }),
  createWorkout: (payload: WorkoutInput, signal?: AbortSignal) =>
    saveWorkoutRequest('/api/workouts', {
      signal,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateWorkout: (id: string, payload: WorkoutInput, signal?: AbortSignal) =>
    saveWorkoutRequest(`/api/workouts/${id}`, {
      signal,
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  /**
   * Saves an edit unless it would take away a border or badge: then nothing is saved and the error
   * lists them (see editAwardLoss). An older server saves it without looking.
   */
  updateWorkoutUnlessAwardsLost: (id: string, payload: WorkoutInput) =>
    saveWorkoutRequest(`/api/workouts/${id}?check_awards=true`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteWorkout: (id: string) => request<void>(`/api/workouts/${id}`, { method: 'DELETE' }),
  /** The borders deleting this workout would take away, for its delete confirmation. */
  workoutBorderImpact: (id: string) =>
    request<WorkoutBorderImpact>(`/api/workouts/${id}/border-impact`),
  uploadWorkoutPhoto: (workoutId: string, file: File) => {
    const form = new FormData();
    form.append('file', file, file.name);
    return request<WorkoutPhoto>(`/api/workouts/${encodeURIComponent(workoutId)}/photos`, {
      method: 'POST',
      body: form,
    });
  },
  deleteWorkoutPhoto: (photoId: string) =>
    request<void>(`/api/workout-photos/${encodeURIComponent(photoId)}`, { method: 'DELETE' }),
  deleteSampleData: () => request<void>('/api/sample-data', { method: 'DELETE' }),
  downloadAccountArchive: () => requestBlob('/api/account-archive'),
  previewAccountArchive: (file: File) => {
    const form = new FormData();
    form.append('file', file, file.name);
    return request<ArchivePreview>('/api/account-archive/preview', { method: 'POST', body: form });
  },
  restoreAccountArchive: (file: File) => {
    const form = new FormData();
    form.append('file', file, file.name);
    return request<ArchiveRestored>('/api/account-archive/restore', { method: 'POST', body: form });
  },
  exerciseProgress: (id: string, blockId?: string) =>
    accountRead<ExerciseProgress>(
      `/api/progress/${id}${blockId ? `?${new URLSearchParams({ block_id: blockId })}` : ''}`,
    ),
  exerciseLibrary: (blockId?: string) =>
    accountRead<ExerciseLibrarySummary[]>(
      `/api/progress${blockId ? `?${new URLSearchParams({ block_id: blockId })}` : ''}`,
    ),
  getWorkout: (id: string) => request<TrackedWorkout>(`/api/workouts/${id}`),
  getSession: (id: string) => request<WorkoutSession>(`/api/sessions/${id}`),
  deleteSession: (id: string) =>
    request<void>(`/api/sessions/${id}`, {
      method: 'DELETE',
    }),
  createSession: (payload: {
    name: string;
    workout_date: string;
    notes: string | null;
    expected_clip_count: number;
  }) =>
    request<WorkoutSession>('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  process: (id: string) =>
    request<WorkoutSession>(`/api/sessions/${id}/process`, { method: 'POST' }),
  retryProcessing: (id: string) =>
    request<WorkoutSession>(`/api/sessions/${id}/retry-processing`, { method: 'POST' }),
  retryYoutubeProcessing: (id: string) =>
    request<WorkoutSession>(`/api/sessions/${id}/retry-youtube-processing`, {
      method: 'POST',
    }),
  cancel: (id: string) => request<WorkoutSession>(`/api/sessions/${id}/cancel`, { method: 'POST' }),
  uploadClip: (
    sessionId: string,
    clip: { clientId: string; file: File; exerciseLabel: string; orderIndex: number },
    onProgress: (percent: number) => void,
  ) =>
    changeAllowed(`/api/sessions/${sessionId}/clips`).then(
      () =>
        new Promise<Clip>((resolve, reject) => {
          const form = new FormData();
          form.append('client_clip_id', clip.clientId);
          form.append('order_index', String(clip.orderIndex));
          form.append('exercise_label', clip.exerciseLabel);
          form.append('file', clip.file, clip.file.name);
          const xhr = new XMLHttpRequest();
          xhr.open('POST', `/api/sessions/${sessionId}/clips`);
          xhr.setRequestHeader(CLIENT_VERSION_HEADER, CLIENT_VERSION);
          xhr.onloadend = beginWrite();
          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
          };
          xhr.onerror = () => reject(new ApiError(UNREACHABLE_TEXT));
          xhr.onload = () => {
            const body = xhr.responseText
              ? (JSON.parse(xhr.responseText) as { error?: { code?: string; message?: string } })
              : null;
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve(body as unknown as Clip);
              return;
            }
            if (xhr.status === 401 && body?.error?.code === NOT_AUTHENTICATED_CODE)
              emitAuthExpired();
            if (isClientOutdated(xhr.status, body?.error?.code)) reportClientOutdated();
            reject(
              new ApiError(
                body?.error?.message ?? requestFailureText(xhr.status),
                body?.error?.code,
                xhr.status,
              ),
            );
          };
          xhr.send(form);
        }),
    ),
};
