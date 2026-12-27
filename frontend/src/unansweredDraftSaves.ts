import { draftSignature, type SharedWorkoutSnapshot } from './activeWorkoutSynchronizer';
import {
  addFinishedWorkout,
  finishedWorkoutKey,
  readFinishedWorkouts,
  type FinishedWorkout,
} from './finishedWorkoutQueue';
import { finishedSaveFailure, finishedSaveRetryDelayMs } from './finishedWorkoutSend';
import type { ActiveWorkoutDraft, DraftStorage } from './workoutDraft';

// A live-workout save whose answer never arrived may still have reached the server. A workout
// finished after that (offline, say) carries the revision this device last agreed, so the server
// refuses the finish as changed on another device although the only change is this device's own.
// The synchronizer notes each such save here; when a finish is refused, the queue checks whether
// the server's copy is exactly one of them, and if so finishes against the server's revision. The
// synchronizer reads them too, so it never takes its own save for another device's edit and
// replaces what was changed here since; when another device saved after it, it sends them along and
// the server, which remembers the last save of each device, tells which one arrived.
// Plain functions with no React or browser APIs, for the web and the native app (mobile/).
// `storage` is the device storage; left out, the browser's localStorage.

export const UNANSWERED_DRAFT_SAVES_KEY = 'relay.active-workout.unanswered.v1';
/**
 * Drafts kept, all of which may go out in one request; a longer run of unanswered saves keeps the
 * newest. When an older one turns out to be the last that arrived, the app asks.
 */
const MAX_KEPT = 4;
/** Saves whose number is kept, so the server can still tell that an older one arrived. */
const MAX_NUMBERED = 100;

/** Names one save: `device` is new each time the app starts, and counts its saves from 1. */
export interface DraftSaveId {
  device: string;
  number: number;
}

/** A save without an answer; the oldest of a long run no longer keep their draft. */
export interface UnansweredDraftSave extends DraftSaveId {
  draft?: ActiveWorkoutDraft;
}

/** This device's live-workout saves since the last answer, all sent against one revision. */
export interface UnansweredDraftSaves {
  userId: string | null;
  sessionId: string;
  /** The revision each of them was sent against. */
  revision: number;
  /** What each one sent, as a draft signature, oldest first. */
  signatures: string[];
  /** The server's copy has been read since the last of them, so what it holds is known. */
  copyRead?: true;
  /**
   * Every save since the last answer, oldest first, whatever revision it was sent against. Left
   * out of a note made by a release from before saves had a number.
   */
  saves?: UnansweredDraftSave[];
}

function target(storage?: DraftStorage | null): DraftStorage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readUnansweredDraftSaves(
  storage?: DraftStorage | null,
): UnansweredDraftSaves | null {
  try {
    const value = JSON.parse(
      target(storage)?.getItem(UNANSWERED_DRAFT_SAVES_KEY) ?? 'null',
    ) as UnansweredDraftSaves | null;
    if (
      !value ||
      typeof value.sessionId !== 'string' ||
      !Number.isInteger(value.revision) ||
      !Array.isArray(value.signatures) ||
      !value.signatures.every((item) => typeof item === 'string')
    )
      return null;
    return Array.isArray(value.saves) ? value : { ...value, saves: undefined };
  } catch {
    return null;
  }
}

/**
 * Notes a live-workout save about to be sent, or with `null` that one was accepted, which settles
 * every earlier one (the synchronizer sends one at a time). Returns this account's saves still
 * without an answer; with no save at all it only returns them.
 */
export function noteUnansweredDraftSave(
  userId: string | null,
  put?: (SharedWorkoutSnapshot & { save?: DraftSaveId }) | null,
  storage?: DraftStorage | null,
): UnansweredDraftSaves | null {
  const store = target(storage);
  if (!store) return null;
  const kept = readUnansweredDraftSaves(store);
  const current = kept?.userId === userId ? kept : null;
  if (put === undefined) return current;
  try {
    if (!put) {
      store.removeItem(UNANSWERED_DRAFT_SAVES_KEY);
      return null;
    }
    // A discard leaves the notes of its workout until it is accepted.
    const sessionId = put.draft?.clientSessionId;
    if (!sessionId) return current;
    const signature = draftSignature(put.draft);
    const same = current?.sessionId === sessionId && current.revision === put.revision;
    const earlier = same ? current.signatures.filter((item) => item !== signature) : [];
    // An older note that can't be numbered stays without, so the next save still asks.
    const unnumbered = current?.sessionId === sessionId && !current.saves;
    const numbered = current?.sessionId === sessionId ? (current.saves ?? []) : [];
    const saves = numbered.filter(
      ({ device, number }) => device !== put.save?.device || number !== put.save.number,
    );
    const next: UnansweredDraftSaves = {
      userId,
      sessionId,
      revision: put.revision,
      signatures: [...earlier, signature].slice(-MAX_KEPT),
      ...(put.save &&
        !unnumbered && {
          saves: [...saves, { ...put.save, draft: put.draft! }]
            .slice(-MAX_NUMBERED)
            .map(({ device, number, draft }, index, all) =>
              index < all.length - MAX_KEPT ? { device, number } : { device, number, draft },
            ),
        }),
    };
    store.setItem(UNANSWERED_DRAFT_SAVES_KEY, JSON.stringify(next));
    return next;
  } catch {
    // Without the note a refused finish waits for review, as it did before.
    return current;
  }
}

/** Notes that the server's copy was read, so signing out needn't wait for the lost answers. */
export function noteServerCopyRead(storage?: DraftStorage | null): void {
  const saves = readUnansweredDraftSaves(storage);
  if (!saves || saves.copyRead) return;
  try {
    target(storage)?.setItem(
      UNANSWERED_DRAFT_SAVES_KEY,
      JSON.stringify({ ...saves, copyRead: true } satisfies UnansweredDraftSaves),
    );
  } catch {
    // Without the note signing out asks once more than it has to.
  }
}

/**
 * True while the server may hold an older version of `draft` than this device: a save of this
 * workout got no answer and the server's copy hasn't been read since. The draft can then equal
 * the last agreed copy, after an Undo for example, and still be the only one of its kind.
 */
export function savedCopyInDoubt(
  draft: Pick<ActiveWorkoutDraft, 'clientSessionId'>,
  saves: UnansweredDraftSaves | null,
): boolean {
  return saves !== null && !saves.copyRead && saves.sessionId === draft.clientSessionId;
}

/**
 * The revision a refused finish can use instead: the server's, when its live copy of this workout
 * is exactly a save this device sent against the finish's revision (or, without one, before it
 * agreed any) and never heard back about, so nothing changed anywhere else. Null otherwise, and the
 * finish waits for review as before.
 */
export function ownLostSaveRevision(
  item: FinishedWorkout,
  saves: UnansweredDraftSaves | null,
  remote: SharedWorkoutSnapshot,
): number | null {
  const { active_workout_revision: revision, active_workout_session_id: sessionId } =
    item.pendingSave.payload;
  if (!mayBeOwnLostSave(item, saves)) return null;
  if (remote.revision <= (revision ?? 0) || remote.draft?.clientSessionId !== sessionId)
    return null;
  return saves!.signatures.includes(draftSignature(remote.draft)) ? remote.revision : null;
}

function mayBeOwnLostSave(item: FinishedWorkout, saves: UnansweredDraftSaves | null) {
  const {
    active_workout_revision: revision,
    active_workout_session_id: sessionId,
    active_workout_unanswered: unanswered,
  } = item.pendingSave.payload;
  return Boolean(
    saves &&
    sessionId &&
    saves.userId === item.pendingSave.userId &&
    saves.sessionId === sessionId &&
    (revision == null ? unanswered : saves.revision === revision),
  );
}

/**
 * After a finish was refused as changed elsewhere: when the change was this device's own lost
 * save, stores the finish against the server's revision and returns it, to send again at once.
 * Null when it was a real change elsewhere. A look at the server that gets no answer says neither,
 * so it is repeated until one does, or until the finish has left the queue (it is then returned as
 * it was: nothing is left to review).
 */
export async function finishAfterOwnLostSave(
  item: FinishedWorkout,
  read: () => Promise<SharedWorkoutSnapshot>,
  storage?: DraftStorage | null,
): Promise<FinishedWorkout | null> {
  const saves = readUnansweredDraftSaves(storage);
  if (!mayBeOwnLostSave(item, saves)) return null;
  const key = finishedWorkoutKey(item);
  for (let failures = 0; ; failures += 1) {
    let remote: SharedWorkoutSnapshot | null = null;
    try {
      remote = await read();
    } catch (reason) {
      const status = (reason as { status?: unknown } | null)?.status;
      if (finishedSaveFailure(typeof status === 'number' ? status : undefined, false) !== 'retry')
        return null;
    }
    if (!readFinishedWorkouts(storage).some((other) => finishedWorkoutKey(other) === key))
      return item;
    if (!remote) {
      await new Promise((resolve) => setTimeout(resolve, finishedSaveRetryDelayMs(failures)));
      continue;
    }
    const revision = ownLostSaveRevision(item, saves, remote);
    if (revision === null) return null;
    const rebased: FinishedWorkout = {
      ...item,
      pendingSave: {
        ...item.pendingSave,
        payload: { ...item.pendingSave.payload, active_workout_revision: revision },
      },
    };
    return addFinishedWorkout(rebased, storage) ? rebased : null;
  }
}
