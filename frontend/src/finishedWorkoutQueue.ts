import {
  ACTIVE_WORKOUT_DRAFT_KEY,
  clearActiveWorkoutDraft,
  isActiveWorkoutDraft,
  readActiveWorkoutDraft,
  type ActiveWorkoutDraft,
  type DraftStorage,
  type PendingWorkoutSave,
} from './workoutDraft';

/**
 * Finished workouts that have not reached the server, oldest first. Each keeps its whole draft,
 * so a save the server refuses can reopen in the logger for review. Keeping them apart from the
 * active-workout draft lets a new workout start while earlier ones wait to sync.
 */
export const FINISHED_WORKOUTS_KEY = 'gym-video-logger.finished-workouts.v1';
/** Dispatched on `window` when this window changes the finished-workout queue. */
export const FINISHED_WORKOUTS_CHANGE_EVENT = 'relay:finished-workouts-change';
/**
 * Finished workouts of accounts other than the one using this device now, kept until their
 * account signs in here again. They are set apart from the queue so that nothing reading the
 * queue can show them to, or send them as, the account signed in.
 */
export const HELD_FINISHED_WORKOUTS_KEY = 'gym-video-logger.finished-workouts.held.v1';
/** The most workouts kept for other accounts; past it the oldest go, so they can't fill storage. */
export const MAX_HELD_FINISHED_WORKOUTS = 20;

export type FinishedWorkout = ActiveWorkoutDraft & { pendingSave: PendingWorkoutSave };

interface StoredQueue {
  version: 1;
  items: unknown[];
}

function browserStorage(): DraftStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function target(storage?: DraftStorage | null): DraftStorage | null {
  return storage === undefined ? browserStorage() : storage;
}

function isFinishedWorkout(value: unknown): value is FinishedWorkout {
  return isActiveWorkoutDraft(value) && value.pendingSave !== undefined;
}

/** Stable identity: the session for a new workout, the workout and finish time for a resumed one. */
export function finishedWorkoutKey(item: Pick<FinishedWorkout, 'pendingSave'>): string {
  const { payload, workoutId, finishedAt } = item.pendingSave;
  return payload.client_session_id ?? `${workoutId}@${finishedAt}`;
}

/**
 * A finished workout as this device stores it. One logged after its day has no known duration
 * (null), but releases before 1.5.0 take a stored workout without whole minutes for damaged and
 * drop it the next time they write the queue. So it is stored with one minute and a mark. Such a
 * release then saves "1 min", as it always did, and no workout is lost.
 */
export function storedFinishedWorkout(item: FinishedWorkout): FinishedWorkout {
  const { payload } = item.pendingSave;
  if (payload.duration_minutes !== null) return item;
  return {
    ...item,
    pendingSave: {
      ...item.pendingSave,
      payload: { ...payload, duration_minutes: 1 },
      durationUnknown: true,
    },
  };
}

function restoredFinishedWorkout(item: FinishedWorkout): FinishedWorkout {
  const { durationUnknown, ...pendingSave } = item.pendingSave;
  if (durationUnknown !== true) return item;
  return {
    ...item,
    pendingSave: { ...pendingSave, payload: { ...pendingSave.payload, duration_minutes: null } },
  };
}

function readStored(storage: DraftStorage, key = FINISHED_WORKOUTS_KEY): FinishedWorkout[] {
  try {
    const parsed = JSON.parse(storage.getItem(key) ?? 'null') as StoredQueue;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.items)) return [];
    // One damaged entry must not hide the others.
    return parsed.items.filter(isFinishedWorkout).map(restoredFinishedWorkout);
  } catch {
    return [];
  }
}

function writeItems(storage: DraftStorage, key: string, items: FinishedWorkout[]): boolean {
  try {
    if (items.length)
      storage.setItem(key, JSON.stringify({ version: 1, items: items.map(storedFinishedWorkout) }));
    else storage.removeItem(key);
  } catch {
    return false;
  }
  return true;
}

function writeStored(storage: DraftStorage, items: FinishedWorkout[], announce: boolean): boolean {
  if (!writeItems(storage, FINISHED_WORKOUTS_KEY, items)) return false;
  if (announce && typeof window !== 'undefined')
    window.dispatchEvent(new Event(FINISHED_WORKOUTS_CHANGE_EVENT));
  return true;
}

function byFinish(left: FinishedWorkout, right: FinishedWorkout): number {
  return left.pendingSave.finishedAt - right.pendingSave.finishedAt;
}

/**
 * Every finished workout waiting to sync, oldest first. Releases before the queue kept one
 * finished workout inside the active draft; that one is included until it is moved.
 */
export function readFinishedWorkouts(storage?: DraftStorage | null): FinishedWorkout[] {
  const store = target(storage);
  if (!store) return [];
  const items = readStored(store);
  const legacy = readActiveWorkoutDraft(store);
  if (
    legacy?.pendingSave &&
    !items.some(
      (item) => finishedWorkoutKey(item) === finishedWorkoutKey(legacy as FinishedWorkout),
    )
  )
    items.push(legacy as FinishedWorkout);
  return items.sort(byFinish);
}

/** Adds a finished workout, replacing one with the same identity. False when storage refuses. */
export function addFinishedWorkout(item: FinishedWorkout, storage?: DraftStorage | null): boolean {
  const store = target(storage);
  if (!store) return false;
  const key = finishedWorkoutKey(item);
  const items = readStored(store).filter((existing) => finishedWorkoutKey(existing) !== key);
  return writeStored(store, [...items, item].sort(byFinish), storage === undefined);
}

/**
 * Keeps with a waiting workout which records its pop-up named. Only an entry still waiting is
 * changed; when storage refuses, the entry stays as it was.
 */
export function noteNamedRecords(
  key: string,
  exerciseIds: string[],
  storage?: DraftStorage | null,
): void {
  const store = target(storage);
  if (!store || !exerciseIds.length) return;
  const items = readStored(store);
  const item = items.find((waiting) => finishedWorkoutKey(waiting) === key);
  if (!item) return;
  item.pendingSave = { ...item.pendingSave, namedRecords: exerciseIds };
  writeStored(store, items, storage === undefined);
}

/** Removes a finished workout, including one still held in an older release's draft. */
export function removeFinishedWorkout(key: string, storage?: DraftStorage | null): void {
  const store = target(storage);
  if (!store) return;
  const items = readStored(store);
  const remaining = items.filter((item) => finishedWorkoutKey(item) !== key);
  if (remaining.length !== items.length) writeStored(store, remaining, storage === undefined);
  const legacy = readActiveWorkoutDraft(store);
  if (legacy?.pendingSave && finishedWorkoutKey(legacy as FinishedWorkout) === key)
    clearActiveWorkoutDraft(storage);
}

/**
 * Moves a finished workout an older release left in the active draft into the queue, freeing the
 * draft for a new workout. The queue is written first, so a failure leaves it where it was.
 */
export function moveLegacyFinishedWorkout(storage?: DraftStorage | null): void {
  const store = target(storage);
  if (!store) return;
  const legacy = readActiveWorkoutDraft(store);
  if (!legacy?.pendingSave) return;
  const serialized = store.getItem(ACTIVE_WORKOUT_DRAFT_KEY);
  if (!addFinishedWorkout(legacy as FinishedWorkout, storage)) return;
  // Only clear the draft that was moved, never one another tab has written since.
  if (store.getItem(ACTIVE_WORKOUT_DRAFT_KEY) === serialized) clearActiveWorkoutDraft(storage);
}

/** One per account and workout, the later copy winning; oldest first. */
function oneOfEach(items: FinishedWorkout[]): FinishedWorkout[] {
  const byOwner = new Map<string, FinishedWorkout>();
  for (const item of items)
    byOwner.set(`${item.pendingSave.userId} ${finishedWorkoutKey(item)}`, item);
  return [...byOwner.values()].sort(byFinish);
}

/**
 * Leaves the queue holding only the finished workouts of the account now using this device.
 * Another account's are set aside, never deleted, and come back when that account next signs in
 * here; this account's own come back now. A workout with no known account can't be claimed by
 * anyone, so it is dropped, as is one that storage has no room to set aside.
 */
export function keepFinishedWorkoutsFor(
  userId: string | null,
  storage?: DraftStorage | null,
): void {
  const store = target(storage);
  if (!store) return;
  const queued = readStored(store);
  const draft = readActiveWorkoutDraft(store);
  // An older release left its one finished workout inside the active draft.
  const legacy =
    draft?.pendingSave && draft.pendingSave.userId !== userId ? (draft as FinishedWorkout) : null;
  const mine = queued.filter((item) => item.pendingSave.userId === userId);
  const others = queued.filter((item) => item.pendingSave.userId !== userId);
  if (legacy) others.push(legacy);
  const held = readStored(store, HELD_FINISHED_WORKOUTS_KEY);
  const returning =
    userId === null ? [] : held.filter((item) => item.pendingSave.userId === userId);
  const staying = oneOfEach([
    ...held.filter((item) => item.pendingSave.userId !== userId),
    ...others.filter((item) => item.pendingSave.userId !== null),
  ]).slice(-MAX_HELD_FINISHED_WORKOUTS);

  // Set aside before leaving the queue, and returned to the queue before leaving the held ones,
  // so a write that fails partway never loses a workout that had somewhere to go.
  if (others.length)
    writeItems(store, HELD_FINISHED_WORKOUTS_KEY, oneOfEach([...staying, ...returning]));
  const keys = new Set(mine.map(finishedWorkoutKey));
  const back = returning.filter((item) => !keys.has(finishedWorkoutKey(item)));
  const moved =
    queued.length === mine.length && !back.length
      ? true
      : writeStored(store, [...mine, ...back].sort(byFinish), storage === undefined);
  if (legacy) clearActiveWorkoutDraft(storage);
  if (returning.length && moved) writeItems(store, HELD_FINISHED_WORKOUTS_KEY, staying);
}

/** Removes a deleted account's finished workouts, queued or set aside; other accounts' stay. */
export function forgetFinishedWorkouts(userId: string, storage: DraftStorage): void {
  for (const key of [FINISHED_WORKOUTS_KEY, HELD_FINISHED_WORKOUTS_KEY]) {
    const items = readStored(storage, key);
    const others = items.filter((item) => item.pendingSave.userId !== userId);
    if (others.length !== items.length) writeItems(storage, key, others);
  }
}

/**
 * Sets every account's finished workouts aside, before this device's data is cleared for another
 * account signing in: they wait for their own account's next sign-in here.
 */
export function holdFinishedWorkouts(storage?: DraftStorage | null): void {
  keepFinishedWorkoutsFor(null, storage);
}

export function clearFinishedWorkouts(storage?: DraftStorage | null): void {
  const store = target(storage);
  if (store) writeStored(store, [], storage === undefined);
}
