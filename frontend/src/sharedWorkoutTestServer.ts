import type {
  FinishFields,
  SharedWorkoutChange,
  SharedWorkoutSnapshot,
  SyncDependencies,
} from './activeWorkoutSynchronizer';
import type { Exercise, TrackedWorkout, WorkoutType } from './types';
import type { ActiveWorkoutDraft } from './workoutDraft';
import { checkWorkoutFinish, finishedWorkoutInput } from './workoutFinish';

// A stand-in for /api/active-workout in tests: the rules of backend/app/active_workouts.py that
// decide what a save becomes (`merge`, `unanswered_base`, `with_save` and `change_draft`), and
// whether a finished workout is taken (`finish_shared_draft` and `check_repeated_finish`).

type Value = unknown;
type Fields = Record<string, Value>;
type Keyed = Fields & { key: string };
type Draft = SharedWorkoutSnapshot['draft'];

class MergeConflict extends Error {}

const ACTIVITY = ['updatedAt', 'lastActiveAt', 'inactiveFinishAt'];
const text = (value: Value): string | undefined =>
  JSON.stringify(value, (_, item: Value) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))
      : item,
  );
const same = (a: Value, b: Value) => text(a) === text(b);
const isFields = (value: Value): value is Fields =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Three-way merge by stable keys; `undefined` is a missing value. */
function merge(base: Value, local: Value, remote: Value, path = ''): Value {
  if (same(local, remote) || same(remote, base)) return local;
  if (same(local, base)) return remote;
  if (isFields(base) && isFields(local) && isFields(remote)) {
    const result: Fields = {};
    for (const key of new Set([base, local, remote].flatMap((value) => Object.keys(value)))) {
      const values = [base[key], local[key], remote[key]];
      const merged =
        path === '' && ACTIVITY.includes(key)
          ? Math.max(...values.filter((value) => typeof value === 'number'))
          : merge(values[0], values[1], values[2], `${path}/${key}`);
      if (merged !== undefined) result[key] = merged;
    }
    return result;
  }
  if (!Array.isArray(base) || !Array.isArray(local) || !Array.isArray(remote))
    throw new MergeConflict(path);
  const rows = [base, local, remote] as Keyed[][];
  const find = (list: Keyed[], key: string) => list.find((item) => item.key === key);
  const common = (list: Keyed[]) =>
    list
      .map((item) => item.key)
      .filter((key) => rows.every((other) => find(other, key)))
      .join();
  const [was, mine, theirs] = rows.map(common);
  if (mine !== was && theirs !== was && mine !== theirs) throw new MergeConflict(path);
  const [primary, secondary] = mine !== was ? [rows[1], rows[2]] : [rows[2], rows[1]];
  const order = primary.map((item) => item.key);
  secondary.forEach(({ key }, index) => {
    if (order.includes(key)) return;
    const earlier = secondary.slice(0, index).reverse();
    const previous = earlier.find((item) => order.includes(item.key));
    order.splice(previous ? order.indexOf(previous.key) + 1 : 0, 0, key);
  });
  return order
    .map((key) =>
      merge(find(rows[0], key), find(rows[1], key), find(rows[2], key), `${path}/${key}`),
    )
    .filter((item) => item !== undefined);
}

const work = (draft: Draft) => draft && { ...draft, updatedAt: 0 };

export class SharedWorkoutServer {
  /** The last save applied from each device: its number and the revision it made. */
  private recent = new Map<string, { number: number; revision: number }>();

  /** The workout last live here, which an offline device can't bring back once it ended. */
  private last: string | undefined;
  /** What was finished, by workout. */
  private finished = new Map<string, string | undefined>();

  constructor(
    public now: SharedWorkoutSnapshot,
    /** A server from before saves were numbered. */
    public older = false,
  ) {}

  read(): SharedWorkoutSnapshot {
    return structuredClone(this.now);
  }

  private base({ revision, base, unanswered }: SharedWorkoutChange): Draft {
    for (const sent of [...unanswered!.saves].reverse()) {
      const seen = this.recent.get(sent.device);
      if (!seen || seen.number < sent.number || seen.revision <= revision) continue;
      if (seen.number > sent.number || !sent.draft) throw new MergeConflict('unanswered');
      return sent.draft;
    }
    return unanswered!.base ?? base;
  }

  /** Whether this device's newest save here is not on its list (`forgot_a_save`). */
  private forgotten({ revision, save, unanswered }: SharedWorkoutChange): boolean {
    const listed = [...(unanswered?.saves ?? []), save];
    return listed.some(({ device }) => {
      const seen = this.recent.get(device);
      if (!seen || seen.revision <= revision) return false;
      return !listed.some((item) => item.device === device && item.number === seen.number);
    });
  }

  private settle({ save, unanswered }: SharedWorkoutChange) {
    if (this.older) return;
    for (const { device, number } of [...(unanswered?.saves ?? []), save])
      this.recent.set(device, { number, revision: this.now.revision });
  }

  put(sent: SharedWorkoutChange): Awaited<ReturnType<SyncDependencies['put']>> {
    const change = structuredClone(sent);
    const { draft, save } = change;
    const answer = (conflict: boolean) => ({ ...this.read(), conflict });
    const { revision, draft: remote } = this.now;
    const unanswered = !this.older && change.unanswered;
    if (!this.older && (this.recent.get(save.device)?.number ?? 0) >= save.number)
      return answer(false);
    try {
      const base = unanswered ? this.base(change) : change.base;
      if (same(draft, remote) || (unanswered && same(work(draft), work(base)))) {
        this.settle(change);
        return answer(false);
      }
      let merged = draft;
      if (!(change.replace && change.revision === revision && same(change.base, remote))) {
        if (!base) {
          if (remote || change.revision !== revision) return answer(true);
          if (draft?.clientSessionId && draft.clientSessionId === this.last) return answer(true);
        } else {
          if (!remote || remote.clientSessionId !== base.clientSessionId) return answer(true);
          if (!draft && change.revision !== revision) return answer(true);
          if (draft && draft.clientSessionId !== remote.clientSessionId) return answer(true);
          if (draft && !this.older && this.forgotten(change)) return answer(true);
          if (draft) merged = merge(base, draft, remote) as Draft;
        }
      }
      const workout = merged?.clientSessionId;
      if (workout && (this.finished.has(workout) || (!remote && workout === this.last)))
        return answer(true);
      this.now = { revision: revision + 1, draft: merged };
      this.last = workout ?? this.last;
      this.settle(change);
      return answer(false);
    } catch (reason) {
      if (reason instanceof MergeConflict) return answer(true);
      throw reason;
    }
  }

  /** Saves a finished workout, unless another device changed or finished it otherwise. */
  finish(workout: string, fields: FinishFields, rows: Value): boolean {
    const revision = fields.active_workout_revision;
    const unanswered = !this.older && fields.active_workout_unanswered;
    if (this.finished.has(workout))
      return (revision === undefined && !unanswered) || this.finished.get(workout) === text(rows);
    const live = this.now.draft?.clientSessionId === workout;
    if (revision === undefined ? live && unanswered : !live || revision !== this.now.revision)
      return false;
    if (live) this.now = { revision: this.now.revision + 1, draft: null };
    this.finished.set(workout, text(rows));
    return true;
  }
}

/**
 * `draft` as the app lists it once it is finished here, sent and saved, or null when the app
 * wouldn't let it finish. `inactive`: it was left running and finished by itself.
 */
export function finishedAndSaved(
  draft: ActiveWorkoutDraft,
  exerciseOf: (id: string) => Exercise,
  { type, inactive = false }: { type?: WorkoutType; inactive?: boolean } = {},
): TrackedWorkout | null {
  const selectedType = type ?? ({ id: draft.category, name: draft.category } as WorkoutType);
  const state = {
    movements: draft.movements.map(({ exerciseId, ...movement }) => ({
      ...movement,
      exercise: exerciseOf(exerciseId),
      machinePhotosInitialized: true,
      isComplete: false,
    })),
    name: draft.name,
    category: draft.category,
    customTypeId: type?.id ?? null,
    workoutTypeExplicit: Boolean(draft.workoutTypeExplicit),
    selectedType,
    typeOptions: [selectedType],
    types: [selectedType],
    typesLoading: false,
    editing: false,
    resumedWorkoutId: null,
    startedAt: draft.startedAt,
    previousDurationMinutes: 0,
    durationOverrideMinutes: null,
    pause: { pausedMs: 0, pausedAt: null },
    editedDurationMinutes: 0,
    startTime: '',
    endTime: '',
    clientSessionId: draft.clientSessionId!,
    baseRevision: undefined,
    workoutDate: draft.workoutDate,
    notes: draft.notes,
  };
  const now = draft.startedAt + 60 * 60_000;
  const check = checkWorkoutFinish(state, inactive ? now : undefined, now);
  if (check.kind !== 'ready') return null;
  const { movements, ...workout } = finishedWorkoutInput(state, check);
  // As the server keeps it: trimmed notes and one way to say warm-up (tracker_schemas.py).
  return JSON.parse(
    JSON.stringify({
      ...workout,
      id: `saved ${draft.clientSessionId}`,
      movements: movements.map(({ exercise_id, superset_key, sets, ...movement }) => ({
        ...movement,
        machine_photos: movement.machine_photo_ids.map((id) => ({ id })),
        machine_settings: movement.machine_settings?.map(({ name, value }) => ({
          name: name.trim(),
          value: value.trim(),
        })),
        exercise: exerciseOf(exercise_id),
        superset_group_id: superset_key ?? null,
        sets: sets.map((item) => {
          const warmup = Boolean(item.warmup) || item.set_type === 'warmup';
          return {
            ...item,
            notes: item.notes?.trim() || null,
            warmup,
            set_type: warmup ? 'warmup' : (item.set_type ?? 'normal'),
            failed: item.failed ?? false,
          };
        }),
      })),
    }),
  ) as TrackedWorkout;
}
