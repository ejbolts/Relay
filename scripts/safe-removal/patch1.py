import re
p='activeWorkoutSynchronizer.ts'
s=open(p).read()
def rep(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a)
    s=s.replace(a,b)
rep("""import { inactiveWorkoutFinishAt } from './activeWorkoutTimeout';
""","""import { inactiveWorkoutFinishAt } from './activeWorkoutTimeout';
import type { UnansweredDraftSaves } from './unansweredDraftSaves';
""")
rep("""  /**
   * Hears each save as it is sent, and `null` once an answer arrives: a save with no answer may
   * still have reached the server, and a finish made meanwhile needs to know it was this device's.
   */
  unanswered?: (put: SharedWorkoutSnapshot | null) => void;
""","""  /**
   * Hears each save as it is sent, and `null` once an answer arrives: a save with no answer may
   * still have reached the server, and a finish made meanwhile needs to know it was this device's.
   * Returns the saves still without an answer, which outlive a reload; called with nothing, it
   * only returns them.
   */
  unanswered?: (put?: SharedWorkoutSnapshot | null) => UnansweredDraftSaves | null;
""")
rep("""  sync(): Promise<void> {
""","""  /** What this device sent since `base` without hearing back, as draft signatures. */
  private unansweredSince(base: SharedWorkoutSnapshot): string[] {
    const saves = this.deps.unanswered?.();
    return saves && saves.revision >= base.revision ? saves.signatures : [];
  }

  sync(): Promise<void> {
""")
rep("""        const base = (this.base ?? this.replacement)!;
""","""        let base = (this.base ?? this.replacement)!;
""")
rep("""        if (!this.replacement && draftSignature(sent) === draftSignature(base.draft)) {
          const remote = await this.deps.read();
          if (this.stopped) return;
          if (draftSignature(this.deps.local()) !== draftSignature(sent)) {
            this.again = true;
            continue;
          }
          if (this.deps.queued(remote.draft?.clientSessionId)) {
            // A finished workout still live on the server until its save arrives: not reopened.
            this.remember(remote);
            this.report('synced');
            return;
          }
          this.accept(remote);
          this.report('synced');
          continue;
        }
""","""        const inStep = () => draftSignature(sent) === draftSignature(base.draft);
        const unanswered = this.replacement ? [] : this.unansweredSince(base);
        if (!this.replacement && (inStep() || unanswered.length)) {
          const remote = await this.deps.read();
          if (this.stopped) return;
          if (
            remote.revision > base.revision &&
            unanswered.includes(draftSignature(remote.draft))
          ) {
            // A save whose answer was lost did arrive: the server's copy is this device's own,
            // not an edit made elsewhere. What changed here since, such as an Undo, goes on top.
            this.remember(remote);
            base = remote;
          }
          if (this.deps.queued(sent?.clientSessionId) || this.deps.local()?.pendingSave) {
            // Finished meanwhile: the queue has it now, as above.
            this.again = true;
            continue;
          }
          if (inStep()) {
            if (draftSignature(this.deps.local()) !== draftSignature(sent)) {
              this.again = true;
              continue;
            }
            if (this.deps.queued(remote.draft?.clientSessionId)) {
              // A finished workout still live on the server until its save arrives: not reopened.
              this.remember(remote);
              this.report('synced');
              return;
            }
            this.accept(remote);
            this.report('synced');
            continue;
          }
        }
""")
open(p,'w').write(s)

p='unansweredDraftSaves.ts'
s=open(p).read()
rep("""// refuses the finish as changed on another device although the only change is this device's own.
// The synchronizer notes each such save here; when a finish is refused, the queue checks whether
// the server's copy is exactly one of them, and if so finishes against the server's revision.
""","""// refuses the finish as changed on another device although the only change is this device's own.
// The synchronizer notes each such save here; when a finish is refused, the queue checks whether
// the server's copy is exactly one of them, and if so finishes against the server's revision. The
// synchronizer reads them too, so it never takes its own save for another device's edit and
// replaces what was changed here since.
""")
rep("""/**
 * Notes a live-workout save about to be sent, or with `null` that an answer arrived, which settles
 * every earlier one (the synchronizer sends one at a time).
 */
export function noteUnansweredDraftSave(
  userId: string | null,
  put: SharedWorkoutSnapshot | null,
  storage?: DraftStorage | null,
): void {
  const store = target(storage);
  if (!store) return;
  try {
    const sessionId = put?.draft?.clientSessionId;
    if (!put || !sessionId) {
      store.removeItem(UNANSWERED_DRAFT_SAVES_KEY);
      return;
    }
    const signature = draftSignature(put.draft);
    const current = readUnansweredDraftSaves(store);
    const same =
      current?.userId === userId &&
      current.sessionId === sessionId &&
      current.revision === put.revision;
    const earlier = same ? current.signatures.filter((item) => item !== signature) : [];
""","""/**
 * Notes a live-workout save about to be sent, or with `null` that an answer arrived, which settles
 * every earlier one (the synchronizer sends one at a time). Returns this account's saves still
 * without an answer; with no save at all it only returns them.
 */
export function noteUnansweredDraftSave(
  userId: string | null,
  put?: SharedWorkoutSnapshot | null,
  storage?: DraftStorage | null,
): UnansweredDraftSaves | null {
  const store = target(storage);
  if (!store) return null;
  const kept = readUnansweredDraftSaves(store);
  const current = kept?.userId === userId ? kept : null;
  if (put === undefined) return current;
  try {
    const sessionId = put?.draft?.clientSessionId;
    if (!put || !sessionId) {
      store.removeItem(UNANSWERED_DRAFT_SAVES_KEY);
      return null;
    }
    const signature = draftSignature(put.draft);
    const same = current?.sessionId === sessionId && current.revision === put.revision;
    const earlier = same ? current.signatures.filter((item) => item !== signature) : [];
""")
rep("""    store.setItem(UNANSWERED_DRAFT_SAVES_KEY, JSON.stringify(next));
  } catch {
    // Without the note a refused finish waits for review, as it did before.
  }
""","""    store.setItem(UNANSWERED_DRAFT_SAVES_KEY, JSON.stringify(next));
    return next;
  } catch {
    // Without the note a refused finish waits for review, as it did before.
    return current;
  }
""")
open(p,'w').write(s)
