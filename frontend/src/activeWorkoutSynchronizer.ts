import { inactiveWorkoutFinishAt } from './activeWorkoutTimeout';
import type { WorkoutInput } from './types';
import type {
  DraftSaveId,
  UnansweredDraftSave,
  UnansweredDraftSaves,
} from './unansweredDraftSaves';
import type { ActiveWorkoutDraft } from './workoutDraft';

// How the workout in progress stays the same on every device signed in to an account, through
// /api/active-workout: one request at a time, with the last acknowledged revision kept as the
// base for three-way merges, so offline edits on two devices combine instead of overwriting.
// Plain TypeScript with no React or browser APIs: the web's useActiveWorkoutSync and the native
// app (mobile/) both run it, each supplying its own requests and storage.

export interface SharedWorkoutSnapshot {
  revision: number;
  draft: ActiveWorkoutDraft | null;
}
export type WorkoutSyncStatus = 'synced' | 'syncing' | 'offline' | 'conflict';
export interface WorkoutSyncConflict {
  local: ActiveWorkoutDraft | null;
  remote: SharedWorkoutSnapshot;
}

/** Object order and persistence-only timestamps must not produce edits or sync loops. */
export function draftSignature(value: ActiveWorkoutDraft | null): string {
  return JSON.stringify(value, (key, item: unknown) => {
    if (key === 'updatedAt') return undefined;
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      return Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)));
    }
    return item;
  });
}

/** What a finished workout says of its live copy. */
export type FinishFields = Pick<
  WorkoutInput,
  'active_workout_revision' | 'active_workout_session_id' | 'active_workout_unanswered'
>;

/**
 * A save of the live workout: `draft`, changed from `base`. With `unanswered` the server picks what
 * it was changed from: the last of those saves that arrived, or the version agreed before them.
 * While the server's copy hasn't moved on, that is `base`, and the saves go without their drafts to
 * keep a request on a weak connection small. Otherwise only the server can tell: `base` is null,
 * which a server from before `unanswered` reports as a conflict, and `unanswered` has everything.
 */
export interface SharedWorkoutChange extends SharedWorkoutSnapshot {
  base: ActiveWorkoutDraft | null;
  replace?: boolean;
  save: DraftSaveId;
  unanswered?: { base?: ActiveWorkoutDraft | null; saves: UnansweredDraftSave[] };
}

export interface SyncDependencies {
  read: () => Promise<SharedWorkoutSnapshot>;
  put: (change: SharedWorkoutChange) => Promise<SharedWorkoutSnapshot & { conflict: boolean }>;
  local: () => ActiveWorkoutDraft | null;
  apply: (draft: ActiveWorkoutDraft | null) => boolean;
  saveBase: (base: SharedWorkoutSnapshot) => void;
  /** What `saveBase` stored last: another tab, which shares the draft, may have gone further. */
  savedBase?: () => SharedWorkoutSnapshot | null;
  queued: (sessionId: string | undefined) => boolean;
  changed: (
    status: WorkoutSyncStatus,
    conflict: WorkoutSyncConflict | null,
    error: string | null,
  ) => void;
  /** Whether a failed request never reached the server (offline, timed out, proxy down). */
  connectionFailure: (reason: unknown) => boolean;
  /** A new session id, for keeping a workout another device already ended. */
  newId: () => string;
  /**
   * Hears each save as it is sent, and `null` once one is accepted: a save with no answer may
   * still have reached the server, and a finish made meanwhile needs to know it was this device's.
   * Returns the saves still without an answer, which outlive a reload; called with nothing, it
   * only returns them.
   */
  unanswered?: (
    put?: (SharedWorkoutSnapshot & { save: DraftSaveId }) | null,
  ) => UnansweredDraftSaves | null;
}

/** One request at a time; keep the acknowledged base durable for offline three-way merging. */
export class ActiveWorkoutSynchronizer {
  private base: SharedWorkoutSnapshot | null;
  private running: Promise<void> | null = null;
  private again = false;
  private stopped = false;
  private conflict: WorkoutSyncConflict | null = null;
  private replacement: SharedWorkoutSnapshot | null = null;
  private connectionFailure = false;
  private lastError: string | null = null;
  /** How many times the server's copy has replaced a different one on this device. */
  private remoteEdits = 0;
  /** This start of the app and how many saves it sent, to name each one. */
  private device: string | null = null;
  private saves = 0;
  status: WorkoutSyncStatus = 'syncing';

  constructor(
    private deps: SyncDependencies,
    base: SharedWorkoutSnapshot | null = null,
  ) {
    this.base = base;
  }

  stop() {
    this.stopped = true;
  }

  private report(status: WorkoutSyncStatus, error: string | null = null) {
    this.status = status;
    this.lastError = error;
    this.deps.changed(status, this.conflict, error);
  }

  private remember(base: SharedWorkoutSnapshot) {
    this.base = base;
    this.deps.saveBase(base);
  }

  private accept(remote: SharedWorkoutSnapshot) {
    const replaces = draftSignature(remote.draft) !== draftSignature(this.deps.local());
    if (!this.deps.apply(remote.draft))
      throw new Error('Could not store the synced workout on this device.');
    if (replaces) this.remoteEdits += 1;
    this.remember(remote);
  }

  /** What this device sent since `base` without hearing back; null when there is nothing. */
  private unansweredSince(base: SharedWorkoutSnapshot): UnansweredDraftSaves | null {
    const kept = this.deps.unanswered?.();
    // Without numbers (a note from an older release) only those after `base` can matter.
    return kept && (kept.saves || kept.revision >= base.revision) ? kept : null;
  }

  /**
   * Whether the server's copy, newer than `base`, is surely this device's own save: the newest one,
   * or any of them when only one save was made since. Otherwise another device may have put an
   * earlier version back.
   */
  private isOwnSave(
    remote: SharedWorkoutSnapshot,
    base: SharedWorkoutSnapshot,
    { revision, signatures }: UnansweredDraftSaves,
  ): boolean {
    const at = revision >= base.revision ? signatures.indexOf(draftSignature(remote.draft)) : -1;
    return at >= 0 && (at === signatures.length - 1 || remote.revision === base.revision + 1);
  }

  private newSave(): DraftSaveId {
    return { device: (this.device ??= this.deps.newId()), number: ++this.saves };
  }

  /**
   * Whether `sent` is a workout the server never had, with nothing there to choose against: none
   * is live, or only the one ended here, still as this device last agreed it.
   */
  private isNextWorkout(
    sent: ActiveWorkoutDraft | null,
    base: SharedWorkoutSnapshot,
    server: SharedWorkoutSnapshot,
    unanswered: UnansweredDraftSaves | null,
  ): boolean {
    if (!sent || sent.clientSessionId === base.draft?.clientSessionId) return false;
    // A save of it without an answer may have arrived, and another device ended it since.
    if (sent.clientSessionId === unanswered?.sessionId && server.revision !== base.revision)
      return false;
    return !server.draft || draftSignature(server.draft) === draftSignature(base.draft);
  }

  sync(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    this.again = true;
    if (this.running) return this.running;
    this.running = this.drain().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async drain() {
    try {
      while (this.again && !this.stopped) {
        this.again = false;
        if (this.conflict && !this.replacement) {
          // Refresh the comparison without replacing either device's edits.
          const remote = await this.deps.read();
          if (this.stopped) return;
          const local = this.deps.local();
          const settled = draftSignature(local) === draftSignature(remote.draft);
          this.conflict = settled ? null : { local, remote };
          if (settled) this.accept(remote);
          this.report(settled ? 'synced' : 'conflict');
          return;
        }
        this.report('syncing');
        const saved = this.base && this.deps.savedBase?.();
        if (saved && saved.revision > this.base!.revision) this.base = saved;
        // A choice already made replaces the other version, even before any base was agreed.
        if (!this.base && !this.replacement) {
          const remote = await this.deps.read();
          if (this.stopped) return;
          const local = this.deps.local();
          if (this.deps.queued(remote.draft?.clientSessionId)) {
            this.report('synced');
            return;
          }
          if (!local) this.accept(remote);
          else if (!remote.draft || draftSignature(local) === draftSignature(remote.draft))
            this.remember(remote);
          else {
            this.conflict = { local, remote };
            this.report('conflict');
            return;
          }
          // That read is the server's copy: unless this device holds a different workout to
          // send, it is in step without asking again (a first open read it twice).
          const now = this.deps.local();
          if (draftSignature(now) === draftSignature(remote.draft)) {
            this.report('synced');
            continue;
          }
        }
        let base = (this.base ?? this.replacement)!;
        const sent = this.deps.local();
        // The completion queue owns a finished draft until the save succeeds or needs review:
        // it is never sent again, which would make the server hold it as live beside its save,
        // and never brought back from the server. This includes the moment the queue announces
        // it, before the same finish has cleared it from the active draft. A choice already made
        // names the version it replaces itself, whatever still waits in the queue.
        if (
          (!this.replacement && this.deps.queued(base.draft?.clientSessionId)) ||
          this.deps.queued(sent?.clientSessionId)
        ) {
          const remote = await this.deps.read();
          if (this.stopped) return;
          const local = this.deps.local();
          if (this.deps.queued(remote.draft?.clientSessionId) || local?.pendingSave) {
            this.report('synced');
            return;
          }
          if (local && !this.deps.queued(local.clientSessionId)) {
            // A workout started here since: send it against what the server holds now, unless that
            // is another device's workout. As the base, it would be ended with this one.
            if (remote.draft && remote.draft.clientSessionId !== local.clientSessionId) {
              this.conflict = { local, remote };
              this.report('conflict');
              return;
            }
            this.remember(remote);
            this.again = true;
            continue;
          }
          // Nothing new here: take what the server has. Never send a deletion based on the
          // finished workout, which would end another device's new one.
          if (!local) this.accept(remote);
          else if (!remote.draft) this.remember(remote);
          this.report('synced');
          continue;
        }
        if (sent?.pendingSave) return;
        const inStep = () => draftSignature(sent) === draftSignature(base.draft);
        let unanswered = this.replacement ? null : this.unansweredSince(base);
        // Whether only the server can tell which of them it holds, below others' changes.
        let unclear = false;
        // The workout of `base` was ended here, and the server hasn't answered that yet.
        const ended = sent && base.draft && sent.clientSessionId !== base.draft.clientSessionId;
        if (!this.replacement && (inStep() || unanswered || ended)) {
          const remote = await this.deps.read();
          if (this.stopped) return;
          if (this.deps.queued(remote.draft?.clientSessionId)) {
            // A workout finished here is live on the server until its save arrives: not reopened,
            // and not the base of anything, as another device may have logged more in it. The next
            // one waits, and so does the note of the lost save this finish may have to name.
            this.report('synced');
            return;
          }
          // Saves of another workout say nothing here. The server's counts too: a workout discarded
          // here before its first save was answered is in neither of this device's copies.
          const workouts = [sent, base.draft, remote.draft].map((draft) => draft?.clientSessionId);
          if (
            unanswered &&
            (!workouts.includes(unanswered.sessionId) || this.deps.queued(unanswered.sessionId))
          )
            unanswered = null;
          if (unanswered && remote.revision > base.revision) {
            if (this.isOwnSave(remote, base, unanswered)) {
              // A save whose answer was lost did arrive: the server's copy is this device's own,
              // not an edit made elsewhere. What changed here since, such as an Undo, goes on top.
              this.remember(remote);
              base = remote;
              if (draftSignature(remote.draft) === unanswered.signatures.at(-1))
                this.deps.unanswered?.(null);
            } else unclear = true;
          }
          // While it is unclear, a workout that looks unchanged may hold an Undo of what arrived.
          if (inStep() && !unclear) {
            if (draftSignature(this.deps.local()) !== draftSignature(sent)) {
              this.again = true;
              continue;
            }
            this.accept(remote);
            this.report('synced');
            continue;
          }
          if (this.deps.queued(sent?.clientSessionId) || this.deps.local()?.pendingSave) {
            // Finished during that read: the queue owns it now, as above.
            this.again = true;
            continue;
          }
          if (
            (remote.draft || remote.revision !== base.revision) &&
            this.isNextWorkout(sent, base, remote, unanswered)
          ) {
            // The one before it ends on the server first, unless it is gone there already.
            const { revision, draft } = remote;
            let cleared: SharedWorkoutSnapshot & { conflict: boolean };
            try {
              cleared = draft
                ? await this.deps.put({ revision, base: draft, draft: null, save: this.newSave() })
                : { revision, draft, conflict: false };
            } catch (reason) {
              // Whatever keeps that discard, this workout can still be finished, as when offline.
              this.failed(reason, true);
              return;
            }
            if (this.stopped) return;
            if (cleared.conflict) {
              this.conflict = { local: this.deps.local(), remote: cleared };
              this.report('conflict');
              return;
            }
            this.remember({ revision: cleared.revision, draft: null });
            this.again = true;
            continue;
          }
        }
        const replacing = this.replacement;
        this.replacement = null;
        const { revision: against, draft: agreed } = replacing ?? base;
        // Sent again unchanged, a save keeps its name: if it did arrive, it isn't applied twice.
        const earlier = [...(unanswered?.saves ?? [])];
        const last = earlier.at(-1);
        const resent = last?.draft && draftSignature(last.draft) === draftSignature(sent);
        const save = resent ? { device: last.device, number: last.number } : this.newSave();
        if (resent) earlier.pop();
        this.deps.unanswered?.({ revision: against, draft: sent, save });
        const response = await this.deps.put({
          revision: against,
          base: unclear ? null : agreed,
          draft: sent,
          ...(replacing && { replace: true }),
          save,
          ...(unanswered?.saves && unclear && { unanswered: { base: agreed, saves: earlier } }),
          ...(earlier.length &&
            !unclear && {
              unanswered: { saves: earlier.map(({ device, number }) => ({ device, number })) },
            }),
        });
        // Stopped meanwhile, by a sign-out: the next start hears nothing of this answer.
        if (this.stopped) return;
        // A refused save settles nothing: until the choice is made, the app may start again.
        if (!response.conflict) this.deps.unanswered?.(null);
        if (
          response.conflict &&
          !replacing &&
          sent === null &&
          this.deps.local() === null &&
          response.draft?.clientSessionId !== base.draft?.clientSessionId &&
          !(response.draft && response.draft.clientSessionId === unanswered?.sessionId)
        ) {
          // The workout ended here is already gone from the server, which now holds another
          // device's new one (or none): take it rather than ask which to keep. The one discarded
          // here before its first answer is still there only if another device went on with it.
          this.conflict = null;
          this.accept(response);
          this.report('synced');
          continue;
        }
        if (
          response.conflict &&
          !replacing &&
          !response.draft &&
          response.revision !== against &&
          this.isNextWorkout(sent, base, response, unanswered)
        ) {
          // Another workout came and went since this device last looked: nothing to choose between.
          this.deps.unanswered?.(null);
          this.remember({ revision: response.revision, draft: null });
          this.again = true;
          continue;
        }
        if (response.conflict && earlier.length && !unclear && response.revision > against) {
          // The server moved on after it was read: ask it again with what it needs to tell.
          this.again = true;
          continue;
        }
        if (response.conflict) {
          this.conflict = { local: this.deps.local(), remote: response };
          this.report('conflict');
          return;
        }
        this.conflict = null;
        if (draftSignature(this.deps.local()) === draftSignature(sent)) {
          this.accept(response);
          this.report('synced');
        } else {
          // New keystrokes arrived during the request. Merge those against exactly what was
          // sent, so the next server merge retains remote changes without rolling back input.
          this.remember({ revision: response.revision, draft: sent });
          this.again = true;
        }
      }
    } catch (reason) {
      this.failed(reason, this.deps.connectionFailure(reason));
    }
  }

  private failed(reason: unknown, connectionFailure: boolean) {
    this.connectionFailure = connectionFailure;
    if (!this.stopped)
      this.report('offline', reason instanceof Error ? reason.message : 'Workout sync failed.');
  }

  async resolve(useLocal: boolean) {
    const conflict = this.conflict;
    if (!conflict) return;
    if (!useLocal) {
      this.accept(conflict.remote);
      this.deps.unanswered?.(null);
      this.conflict = null;
      this.report('synced');
    } else {
      const local = this.deps.local();
      if (local && local.clientSessionId !== conflict.remote.draft?.clientSessionId) {
        // Keeping an ended workout explicitly creates a new session; never revive its old id.
        const now = Date.now();
        if (
          !this.deps.apply({
            ...local,
            clientSessionId: this.deps.newId(),
            lastActiveAt: now,
            inactiveFinishAt: inactiveWorkoutFinishAt(local.startedAt, now),
            updatedAt: now,
          })
        )
          return;
      }
      this.replacement = conflict.remote;
      this.conflict = null;
    }
    await this.sync();
  }

  async finishFields(): Promise<FinishFields> {
    const before = this.deps.local();
    const remoteEdits = this.remoteEdits;
    await this.sync();
    if (this.conflict) throw new Error('Resolve the workout sync conflict before finishing.');
    // Only the server's copy replacing this device's means another device changed the workout.
    // This device's own late changes while the sync waits on a slow link (a machine pinned or a
    // set suggested when its answer arrives) are sent with it, and the finish keeps what was
    // confirmed.
    if (
      this.remoteEdits !== remoteEdits &&
      draftSignature(before) !== draftSignature(this.deps.local())
    ) {
      throw new Error(
        'Workout updated from another device. Review the latest sets, then finish again.',
      );
    }
    if (this.status === 'offline' && this.connectionFailure) {
      // A queued offline completion still uses its last known revision. A concurrent edit
      // will be refused when it reconnects, with the finished copy retained for review.
    } else if (this.status !== 'synced') {
      throw new Error(
        this.lastError
          ? `Could not sync the workout: ${this.lastError}`
          : 'Could not sync the workout. Try again before finishing.',
      );
    }
    const sessionId = before?.clientSessionId;
    if (!sessionId) return {};
    // Without an agreed revision (offline since the workout started) the server refuses the finish
    // when it has a live copy: a save did arrive, and another device may have logged more in it.
    return this.base?.draft?.clientSessionId === sessionId && this.base.revision
      ? { active_workout_revision: this.base.revision, active_workout_session_id: sessionId }
      : { active_workout_session_id: sessionId, active_workout_unanswered: true };
  }
}
