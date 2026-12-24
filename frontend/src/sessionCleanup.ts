import { clearActiveWorkoutReminderKey } from './activeWorkoutReminder';
import { ACTIVE_WORKOUT_SYNC_KEY } from './activeWorkoutEvents';
import { draftSignature } from './activeWorkoutSync';
import { api, ApiError } from './api';
import { releasePhonePushSubscription } from './push';
import {
  browserAccountStorage,
  LAST_USER_KEY,
  readLastUser,
  readSignedOutAccount,
  rememberSignedOutAccount,
  rememberUser,
  type AccountStorage,
  type SignedOutAccount,
} from './deviceAccount';
import type { User } from './types';
import {
  clearActiveWorkoutDraft,
  isActiveWorkoutDraft,
  readActiveWorkoutDraft,
} from './workoutDraft';
import { clearWorkoutCache } from './workoutCache';
import {
  noteUnansweredDraftSave,
  readUnansweredDraftSaves,
  savedCopyInDoubt,
} from './unansweredDraftSaves';
import { forgetPendingComments, readPendingComments } from './pendingCommentQueue';
import { writeStoredRestTimer } from './liveRestTimer';
import { BODY_MEASUREMENT_QUEUE_KEY } from './bodyMeasurementQueue';
import { forgetAccountData } from './heldAccountData';
import { PENDING_REACTIONS_KEY } from './pendingReactionQueue';
import {
  clearBodyMeasurementQueue,
  hasQueuedBodyMeasurements,
  holdBodyMeasurementQueue,
  reconcileBodyMeasurementQueue,
} from './bodyMeasurementStore';
import {
  clearPendingReactions,
  hasPendingReactions,
  holdPendingReactions,
  reconcilePendingReactions,
} from './pendingReactions';
import {
  clearFinishedWorkouts,
  forgetFinishedWorkouts,
  holdFinishedWorkouts,
  keepFinishedWorkoutsFor,
  readFinishedWorkouts,
} from './finishedWorkoutQueue';

export {
  LAST_USER_KEY,
  readLastUser,
  readSignedOutAccount,
  rememberUser,
  SIGNED_OUT_ACCOUNT_KEY,
} from './deviceAccount';

export type CleanupStorage = AccountStorage;

export interface CleanupDeps {
  storage: CleanupStorage | null;
  clearCache: () => Promise<void>;
}

export function browserDeps(): CleanupDeps {
  return { storage: browserAccountStorage(), clearCache: clearWorkoutCache };
}

/**
 * The account a session that just ended belonged to: the signed-in account, or one whose
 * session had already ended on this device.
 */
export function endedSessionAccount(storage: CleanupStorage | null): SignedOutAccount | null {
  return readLastUser(storage) ?? readSignedOutAccount(storage);
}

/** True when this device holds a live or finished workout. */
export function hasLocalWorkout(storage: CleanupStorage | null): boolean {
  return readActiveWorkoutDraft(storage) !== null || readFinishedWorkouts(storage).length > 0;
}

/**
 * True when this device holds workout changes the server has not confirmed: a finished workout
 * waiting to save, a live workout that differs from the last copy the server acknowledged, or one
 * changed back to that copy after a save that got no answer and may have replaced it there.
 */
export function hasUnsyncedWorkout(
  storage: CleanupStorage | null = browserAccountStorage(),
): boolean {
  if (!storage) return false;
  if (readFinishedWorkouts(storage).length > 0) return true;
  const draft = readActiveWorkoutDraft(storage);
  if (!draft) return false;
  try {
    const saved = JSON.parse(storage.getItem(ACTIVE_WORKOUT_SYNC_KEY) ?? 'null') as {
      base?: { draft?: unknown };
    } | null;
    const acknowledged = saved?.base?.draft;
    return (
      draftSignature(isActiveWorkoutDraft(acknowledged) ? acknowledged : null) !==
        draftSignature(draft) || savedCopyInDoubt(draft, readUnansweredDraftSaves(storage))
    );
  } catch {
    return true;
  }
}

/** True when a comment by the account signed in here waits to be sent. */
function hasPendingComments(storage: CleanupStorage | null): boolean {
  const account = endedSessionAccount(storage);
  return Boolean(storage && account && readPendingComments(storage, account.id).length);
}

/**
 * True when this device holds anything the server has not confirmed: workout changes, body
 * check-ins, reactions or comments. Signing out keeps them for the same account's next sign-in
 * here.
 */
export function hasUnsentChanges(
  storage: CleanupStorage | null = browserAccountStorage(),
): boolean {
  return (
    hasUnsyncedWorkout(storage) ||
    hasQueuedBodyMeasurements(storage) ||
    hasPendingReactions(storage) ||
    hasPendingComments(storage)
  );
}

/**
 * Removes everything this device stored on behalf of an account: the encrypted offline copy of
 * its data, the unfinished-workout draft, and the active-workout reminder record. Device
 * preferences such as the colour mode and the rest-timer toggle are intentionally kept.
 *
 * When a session ends, by expiring or by signing out with changes still unsent,
 * `keepUnsyncedWorkout` keeps finished workouts and queued body check-ins and reactions that
 * have not reached the server yet, and the live workout with the server copy it was last synced
 * against. They sync after the same account signs in again. If a different account signs in
 * first, the finished workouts, check-ins and reactions are set aside for their own account
 * (`reconcileSignedInUser`) and the live workout is discarded. Waiting comments each carry their
 * account, so they stay without any of this and send only from it.
 */
export async function clearUserDeviceData(
  deps: CleanupDeps = browserDeps(),
  { keepUnsyncedWorkout = false }: { keepUnsyncedWorkout?: boolean } = {},
): Promise<void> {
  const { storage } = deps;
  if (storage) {
    // A live workout is kept only when its account is known, so no other account receives it.
    const owner = keepUnsyncedWorkout ? endedSessionAccount(storage) : null;
    const keepDraft =
      keepUnsyncedWorkout &&
      (owner !== null || Boolean(readActiveWorkoutDraft(storage)?.pendingSave));
    if (!keepUnsyncedWorkout) {
      clearBodyMeasurementQueue(storage);
      clearPendingReactions(storage);
      clearFinishedWorkouts(storage);
    }
    if (!keepDraft) clearActiveWorkoutDraft(storage);
    clearActiveWorkoutReminderKey(storage);
    // First, so another tab ending the same session always finds one of the two.
    rememberSignedOutAccount(owner, storage);
    try {
      storage.removeItem(LAST_USER_KEY);
      if (!keepDraft) storage.removeItem(ACTIVE_WORKOUT_SYNC_KEY);
    } catch {
      // Ignore unavailable storage.
    }
  }
  await deps.clearCache();
}

/**
 * Called once a user is confirmed (startup, sign-in, or registration). When the account differs
 * from the one that last used this device, or from the one whose session ended here, the
 * previous account's local data is wiped first, except what the server never got of its finished
 * workouts, body check-ins and reactions: those are set aside, unseen by this account, and sync
 * when their own account next signs in here. Returns true when a wipe happened.
 */
export async function reconcileSignedInUser(
  user: User,
  deps: CleanupDeps = browserDeps(),
): Promise<boolean> {
  const previous = readLastUser(deps.storage);
  const known = endedSessionAccount(deps.storage);
  let wiped = false;
  if (known && known.id !== user.id) {
    holdFinishedWorkouts(deps.storage);
    holdBodyMeasurementQueue(deps.storage);
    holdPendingReactions(deps.storage);
    await clearUserDeviceData(deps);
    wiped = true;
  } else if (!previous) {
    // Cached snapshots are refetchable, and may predate accounts, so never trust them blindly.
    await deps.clearCache();
  }
  rememberSignedOutAccount(null, deps.storage);
  rememberUser(user, deps.storage);
  reconcileBodyMeasurementQueue(user.id, deps.storage);
  reconcilePendingReactions(user.id, deps.storage);
  keepFinishedWorkoutsFor(user.id, deps.storage);
  return wiped;
}

function withTimeout(task: Promise<unknown>, milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, milliseconds);
    task.then(
      () => {
        clearTimeout(timer);
        resolve();
      },
      () => {
        clearTimeout(timer);
        resolve();
      },
    );
  });
}

export interface SignOutDeps extends CleanupDeps {
  releasePush: () => Promise<void>;
  logout: () => Promise<void>;
}

/** Signs out this device only, or with `everywhere` every device signed in to the account. */
export function browserSignOutDeps({ everywhere = false } = {}): SignOutDeps {
  return {
    ...browserDeps(),
    releasePush: releasePhonePushSubscription,
    logout: everywhere ? api.auth.logout : api.auth.logoutSession,
  };
}

/**
 * Detaches this device's push subscription (best effort, while the session is still valid),
 * ends the session (this device's, or every one the account has), then wipes the local per-user
 * data. As in the app, changes the server never got stay on the device for the same account's
 * next sign-in here. A network failure while logging out is thrown and leaves local data
 * untouched, so the user is never told they are signed out while the server session is still
 * alive. An already-expired session counts as signed out.
 */
export async function signOutAndClear(deps: SignOutDeps = browserSignOutDeps()): Promise<void> {
  await withTimeout(deps.releasePush(), 4000);
  try {
    await deps.logout();
  } catch (reason) {
    if (!(reason instanceof ApiError && reason.status === 401)) throw reason;
  }
  await clearUserDeviceData(deps, { keepUnsyncedWorkout: hasUnsentChanges(deps.storage) });
}

/** Starts the app over from the sign-in screen with no in-memory state from the old account. */
export function restartApp(): void {
  window.history.replaceState(null, '', window.location.pathname);
  window.location.reload();
}

/**
 * Removes what signing out leaves for an account's next sign-in here, for one that won't have any:
 * its waiting comments, check-ins, reactions and finished workouts, also those set aside while
 * another account used this device, the notes of its unanswered workout saves, and every entry
 * kept under its id, such as its last finished workout, tips and guides. Other accounts'
 * entries and this device's own settings stay.
 */
function forgetAccount(id: string, storage: CleanupStorage | null): void {
  if (!storage) return;
  try {
    forgetPendingComments(storage, id);
    forgetAccountData(storage, BODY_MEASUREMENT_QUEUE_KEY, id);
    forgetAccountData(storage, PENDING_REACTIONS_KEY, id);
    forgetFinishedWorkouts(id, storage);
    if (readUnansweredDraftSaves(storage)?.userId === id)
      noteUnansweredDraftSave(id, null, storage);
    for (const key of Object.keys(storage))
      if (key.split(':').includes(encodeURIComponent(id))) storage.removeItem(key);
  } catch {
    // Ignore unavailable storage.
  }
}

/**
 * After the server deleted the account: drop the browser push subscription and everything Relay
 * stored for it on this device. Nothing of it can be sent any more.
 */
export async function clearAfterAccountDeletion(
  id: string,
  deps: Pick<SignOutDeps, 'releasePush' | 'storage' | 'clearCache'> = browserSignOutDeps(),
): Promise<void> {
  const known = endedSessionAccount(deps.storage);
  forgetAccount(id, deps.storage);
  // Another account may have used this device before the answer arrived.
  if (!known || known.id === id) {
    if (deps.storage) writeStoredRestTimer(null, deps.storage);
    await clearUserDeviceData(deps);
  }
  await withTimeout(deps.releasePush(), 4000);
}
