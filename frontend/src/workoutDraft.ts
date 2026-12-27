import { MAX_INACTIVE_WORKOUT_MS } from './activeWorkoutTimeout';
import { setMachineId } from './setMachines';
import { finishedSet, infersWorkoutType } from './finishedSet';
import { isStoredSetLogged } from './workoutAutoSave';
import { finalizeWorkoutIdentity, isAutomaticWorkoutName } from './workoutCategory';
import { validStoredPause } from './workoutPause';
import type { SuggestedValues } from './workoutSets';
import type {
  ExerciseKind,
  MachinePhoto,
  MachineSetting,
  RepRange,
  TrackedMovement,
  TrackedWorkout,
  WorkoutCardioMetrics,
  WorkoutCategory,
  WorkoutInput,
  WorkoutSetInput,
  ExerciseCreateInput,
} from './types';

export const ACTIVE_WORKOUT_DRAFT_KEY = 'gym-video-logger.active-workout.v1';
/** Dispatched on `window` when this window saves or clears the active workout draft. */
export const ACTIVE_WORKOUT_CHANGE_EVENT = 'relay:active-workout-change';

export interface DraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StoredDraftSet extends WorkoutSetInput {
  key: string;
  fromPrevious?: boolean;
  /** What the row was suggested when it was made; see `WorkoutDraftSet`. */
  suggested?: SuggestedValues;
  restRevealed?: boolean;
  restConfirmed?: boolean;
}

/** What it takes to make a workout's exercise again, should it be gone from the server. */
export type StoredExercise = ExerciseCreateInput & {
  /** The exercise described. An older release can swap the exercise and leave this behind. */
  id: string;
};

export interface StoredDraftMovement {
  key: string;
  exerciseId: string;
  /** See missingExercises.ts. Earlier releases store none; it never makes a draft invalid. */
  exercise?: StoredExercise;
  notes: string;
  machinePhotoIds: string[];
  machineSettings?: MachineSetting[];
  supersetKey: string | null;
  isComplete?: boolean;
  /** Target reps from the plan this exercise came from. */
  repRange?: RepRange;
  /** Watts, METs and climb of a session from the cardio form, kept while it is reviewed. */
  cardioMetrics?: WorkoutCardioMetrics;
  sets: StoredDraftSet[];
}

export interface ActiveWorkoutDraft {
  version: 1;
  clientSessionId?: string;
  startedAt: number;
  resumingWorkoutId?: string;
  /** The saved revision a resumed workout was loaded from, sent back as the save's base. */
  resumingWorkoutRevision?: number;
  previousDurationMinutes?: number;
  updatedAt: number;
  lastActiveAt?: number;
  inactiveFinishAt?: number;
  durationOverrideMinutes?: number | null;
  /** Paused time already resumed; see workoutPause.ts. */
  pausedMs?: number;
  /** When the current pause began, or null while the live workout is running. */
  pausedAt?: number | null;
  /** Time a manual correction added to the live clock; see workoutPause.ts. */
  adjustedMs?: number;
  name: string;
  workoutDate: string;
  category: WorkoutCategory;
  workoutTypeId?: string | null;
  workoutTypeExplicit?: boolean;
  /** Applies only to this unfinished workout, including after recovery. */
  skipHighRepWarning?: boolean;
  notes: string;
  movements: StoredDraftMovement[];
  pendingSave?: PendingWorkoutSave;
}

/** Stored in the same atomic write as the draft, before any network request. */
export interface PendingWorkoutSave {
  userId: string | null;
  finishedAt: number;
  workoutId: string | null;
  payload: WorkoutInput;
  /**
   * Only in storage: the payload's minutes are a stand-in and the duration is not known. See
   * finishedWorkoutQueue.ts, which takes them off again when it reads the entry.
   */
  durationUnknown?: true;
  /**
   * The exercises whose record the finished pop-up named, so it is not announced again when the
   * app is reopened before the workout has synced. Never sent; older releases ignore it.
   */
  namedRecords?: string[];
}

function isPendingSave(value: unknown, draft: Record<string, unknown>): boolean {
  if (!isRecord(value) || !isRecord(value.payload)) return false;
  const payload = value.payload;
  return (
    (value.userId === null || typeof value.userId === 'string') &&
    typeof value.finishedAt === 'number' &&
    Number.isFinite(value.finishedAt) &&
    value.finishedAt >= Number(draft.startedAt) &&
    (value.workoutId === null ||
      (typeof value.workoutId === 'string' && value.workoutId === draft.resumingWorkoutId)) &&
    (value.workoutId !== null ||
      (typeof draft.clientSessionId === 'string' &&
        payload.client_session_id === draft.clientSessionId)) &&
    typeof payload.name === 'string' &&
    payload.workout_date === draft.workoutDate &&
    typeof payload.category === 'string' &&
    workoutCategories.has(payload.category as WorkoutCategory) &&
    (payload.workout_type_id == null || typeof payload.workout_type_id === 'string') &&
    (payload.notes === null || typeof payload.notes === 'string') &&
    typeof payload.duration_minutes === 'number' &&
    Number.isInteger(payload.duration_minutes) &&
    payload.duration_minutes >= 1 &&
    payload.duration_minutes <= 1440 &&
    // A new live workout saves its clock times; older saves and resumed workouts have none.
    ((payload.start_time === null && payload.end_time === null) ||
      (typeof payload.start_time === 'string' &&
        /^\d{2}:\d{2}(?::\d{2})?$/.test(payload.start_time) &&
        typeof payload.end_time === 'string' &&
        /^\d{2}:\d{2}(?::\d{2})?$/.test(payload.end_time))) &&
    Array.isArray(payload.movements) &&
    payload.movements.length > 0 &&
    payload.movements.every(
      (movement) =>
        isRecord(movement) &&
        typeof movement.exercise_id === 'string' &&
        (movement.notes === null || typeof movement.notes === 'string') &&
        Array.isArray(movement.machine_photo_ids) &&
        movement.machine_photo_ids.every((id) => typeof id === 'string') &&
        Array.isArray(movement.sets) &&
        movement.sets.every((set) => isRecord(set) && typeof set.completed === 'boolean'),
    )
  );
}

const workoutCategories = new Set<WorkoutCategory>([
  'upper',
  'lower',
  'push',
  'pull',
  'full_body',
  'cardio',
  'other',
]);

function browserStorage(): DraftStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStoredSet(value: unknown): value is StoredDraftSet {
  return (
    isRecord(value) &&
    typeof value.key === 'string' &&
    typeof value.completed === 'boolean' &&
    (value.machine_photo_id == null || typeof value.machine_photo_id === 'string') &&
    (value.fromPrevious === undefined || typeof value.fromPrevious === 'boolean') &&
    (value.restRevealed === undefined || typeof value.restRevealed === 'boolean') &&
    (value.restConfirmed === undefined || typeof value.restConfirmed === 'boolean') &&
    (value.notes === null || typeof value.notes === 'string')
  );
}

function isStoredMovement(value: unknown): value is StoredDraftMovement {
  return (
    isRecord(value) &&
    typeof value.key === 'string' &&
    typeof value.exerciseId === 'string' &&
    typeof value.notes === 'string' &&
    Array.isArray(value.machinePhotoIds) &&
    value.machinePhotoIds.every((id) => typeof id === 'string') &&
    (value.machineSettings === undefined ||
      (Array.isArray(value.machineSettings) &&
        value.machineSettings.length <= 20 &&
        value.machineSettings.every(
          (setting) =>
            isRecord(setting) &&
            typeof setting.name === 'string' &&
            typeof setting.value === 'string',
        ))) &&
    (value.supersetKey === null || typeof value.supersetKey === 'string') &&
    (value.isComplete === undefined || typeof value.isComplete === 'boolean') &&
    Array.isArray(value.sets) &&
    value.sets.every(isStoredSet)
  );
}

export function isActiveWorkoutDraft(value: unknown): value is ActiveWorkoutDraft {
  return (
    isRecord(value) &&
    value.version === 1 &&
    (value.clientSessionId === undefined ||
      (typeof value.clientSessionId === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          value.clientSessionId,
        ))) &&
    typeof value.startedAt === 'number' &&
    Number.isFinite(value.startedAt) &&
    value.startedAt > 0 &&
    (value.resumingWorkoutId === undefined ||
      (typeof value.resumingWorkoutId === 'string' && value.resumingWorkoutId.length > 0)) &&
    (value.resumingWorkoutRevision === undefined ||
      (typeof value.resumingWorkoutRevision === 'number' &&
        Number.isInteger(value.resumingWorkoutRevision) &&
        value.resumingWorkoutRevision >= 1)) &&
    (value.previousDurationMinutes === undefined ||
      (typeof value.previousDurationMinutes === 'number' &&
        Number.isInteger(value.previousDurationMinutes) &&
        value.previousDurationMinutes >= 0 &&
        value.previousDurationMinutes <= 1440)) &&
    (value.lastActiveAt === undefined ||
      (typeof value.lastActiveAt === 'number' &&
        Number.isFinite(value.lastActiveAt) &&
        value.lastActiveAt >= value.startedAt)) &&
    (value.inactiveFinishAt === undefined ||
      (typeof value.inactiveFinishAt === 'number' &&
        Number.isFinite(value.inactiveFinishAt) &&
        value.inactiveFinishAt >= value.startedAt)) &&
    (value.durationOverrideMinutes == null ||
      (typeof value.durationOverrideMinutes === 'number' &&
        Number.isInteger(value.durationOverrideMinutes) &&
        value.durationOverrideMinutes >= 1 &&
        value.durationOverrideMinutes <= 1440)) &&
    validStoredPause(value.pausedMs, value.pausedAt, value.adjustedMs) &&
    typeof value.updatedAt === 'number' &&
    typeof value.name === 'string' &&
    typeof value.workoutDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.workoutDate) &&
    typeof value.category === 'string' &&
    workoutCategories.has(value.category as WorkoutCategory) &&
    (value.workoutTypeId == null ||
      (typeof value.workoutTypeId === 'string' &&
        value.workoutTypeId.length > 0 &&
        value.workoutTypeId.length <= 64)) &&
    (value.workoutTypeExplicit === undefined || typeof value.workoutTypeExplicit === 'boolean') &&
    (value.skipHighRepWarning === undefined || typeof value.skipHighRepWarning === 'boolean') &&
    typeof value.notes === 'string' &&
    Array.isArray(value.movements) &&
    value.movements.every(isStoredMovement) &&
    (value.pendingSave === undefined || isPendingSave(value.pendingSave, value))
  );
}

export function readActiveWorkoutDraft(storage?: DraftStorage | null): ActiveWorkoutDraft | null {
  const target = storage === undefined ? browserStorage() : storage;
  if (!target) return null;
  try {
    const serialized = target.getItem(ACTIVE_WORKOUT_DRAFT_KEY);
    if (!serialized) return null;
    const parsed: unknown = JSON.parse(serialized);
    return isActiveWorkoutDraft(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeActiveWorkoutDraft(
  draft: ActiveWorkoutDraft,
  storage?: DraftStorage | null,
): boolean {
  const target = storage === undefined ? browserStorage() : storage;
  if (!target) return false;
  try {
    target.setItem(ACTIVE_WORKOUT_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    return false;
  }
  if (storage === undefined) announceDraftChange();
  return true;
}

export function clearActiveWorkoutDraft(storage?: DraftStorage | null): void {
  const target = storage === undefined ? browserStorage() : storage;
  if (!target) return;
  try {
    target.removeItem(ACTIVE_WORKOUT_DRAFT_KEY);
  } catch {
    // Storage can be unavailable in private modes; the in-memory workout remains usable.
  }
  if (storage === undefined) announceDraftChange();
}

function announceDraftChange(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ACTIVE_WORKOUT_CHANGE_EVENT));
}

/**
 * Expire abandoned workouts with nothing logged, including untouched suggested sets, without
 * removing entered sets, notes or recovery data.
 */
export function isExpiredEmptyWorkoutDraft(draft: ActiveWorkoutDraft, now = Date.now()): boolean {
  return (
    !draft.pendingSave &&
    !draft.resumingWorkoutId &&
    draft.pausedAt == null &&
    draft.notes.trim() === '' &&
    !draft.movements.some(
      (movement) =>
        movement.notes.trim() !== '' ||
        movement.sets.some((set) => Boolean(set.notes?.trim()) || isStoredSetLogged(set)),
    ) &&
    now >= (draft.inactiveFinishAt ?? draft.startedAt + MAX_INACTIVE_WORKOUT_MS)
  );
}

const SET_VALUES = [
  'reps',
  'partial_reps',
  'assisted_reps',
  'weight_kg',
  'rpe',
  'duration_seconds',
  'distance_km',
  'calories_kcal',
  'average_heart_rate_bpm',
  'incline_percent',
  'steps_per_minute',
  'speed_kph',
] as const satisfies readonly (keyof WorkoutSetInput)[];

function setSignature(item: WorkoutSetInput): string {
  return JSON.stringify([
    ...SET_VALUES.map((field) => item[field] ?? null),
    item.set_type === 'warmup' || item.warmup === true ? 'warmup' : (item.set_type ?? 'normal'),
    item.failed ?? false,
    item.notes?.trim() ?? '',
  ]);
}

/** Whether a person entered something in a set; suggested values nobody took over don't count. */
export const isEnteredSet = (item: StoredDraftSet) =>
  isStoredSetLogged(item) || Boolean(item.notes?.trim());

/** Whether something written here, if anything, was saved as it is. */
export const keepsText = (written: string, saved: string | null) =>
  !written.trim() || written.trim() === saved;

/** Whether the name typed here, if any, was saved, as finishing writes it: with its cardio. */
export function keepsName(
  { name, category }: ActiveWorkoutDraft,
  workout: TrackedWorkout,
): boolean {
  if (isAutomaticWorkoutName(name, category) || name.trim() === workout.name) return true;
  const exercises = workout.movements.map((movement) => movement.exercise);
  return finalizeWorkoutIdentity(exercises, category, name, false).name === workout.name;
}

/** Whether the type chosen here, if any, was saved; one worked out from the exercises can change. */
export function keepsType(draft: ActiveWorkoutDraft, workout: TrackedWorkout): boolean {
  const { category, workoutTypeId = null } = draft;
  const inferred = infersWorkoutType({
    editing: false,
    resumedWorkoutId: draft.resumingWorkoutId ?? null,
    customTypeId: workoutTypeId,
    workoutTypeExplicit: Boolean(draft.workoutTypeExplicit),
    category,
    movements: workout.movements,
  });
  return inferred || (workoutTypeId ?? category) === (workout.workout_type_id ?? workout.category);
}

/**
 * The machine a set here was done on, as finishing saves it: its own or its exercise's only one.
 * One merged into another of `photos` since goes by that one's id.
 */
export function setMachineHere(
  item: StoredDraftSet,
  { machinePhotoIds }: StoredDraftMovement,
  photos: MachinePhoto[],
): string | null {
  const id = setMachineId(item, machinePhotoIds);
  const merged = photos.find((photo) => photo.images?.some((image) => image.id === id));
  return merged?.id ?? id;
}

/** The machine a saved set was done on, by the same rule. */
export const setMachineThere = (item: WorkoutSetInput, photos: MachinePhoto[]) =>
  setMachineId(
    item,
    photos.map((photo) => photo.id),
  );

/** Whether every machine setting noted here, such as "Seat 4", was saved. */
export const keepsSettings = (written: MachineSetting[] = [], saved: MachineSetting[] = []) =>
  written.every(({ name, value }) =>
    saved.some((item) => item.name === name.trim() && item.value === value.trim()),
  );

/** Whether finishing, here or by itself, saves `entered` as `saved`, or it was ticked since. */
export const isSavedSet = (kind: ExerciseKind, entered: StoredDraftSet, saved: WorkoutSetInput) =>
  [false, true].some((inactive) => {
    const set = finishedSet(kind, entered, inactive);
    return (saved.completed || !set.completed) && setSignature(set) === setSignature(saved);
  });

/** Whether `saved` is `movement`, whose entered sets are `sets`, with no other ticked set. */
function isSavedMovement(
  movement: StoredDraftMovement,
  sets: StoredDraftSet[],
  saved: TrackedMovement,
): boolean {
  if (
    saved.exercise.id !== movement.exerciseId ||
    !keepsText(movement.notes, saved.notes) ||
    (sets.length > 0 && !keepsSettings(movement.machineSettings, saved.machine_settings))
  )
    return false;
  const { machine_photos: photos } = saved;
  const isSaved = (entered: StoredDraftSet, item: WorkoutSetInput) => {
    const machine = setMachineHere(entered, movement, photos);
    const keepsMachine = machine === null || machine === setMachineThere(item, photos);
    return keepsMachine && isSavedSet(saved.exercise.kind, entered, item);
  };
  let next = 0;
  for (const item of saved.sets) {
    const entered = sets[next];
    if (entered && isSaved(entered, item)) next += 1;
    else if (item.completed) return false;
  }
  return next === sets.length;
}

/** Whether the exercises, each with its superset here and there, are paired up the same in both. */
export function keepsSupersets(supersets: [string | null, string | null][]): boolean {
  const together = (a: string | null, b: string | null) => a !== null && a === b;
  return supersets.every(([here, there], index) =>
    supersets
      .slice(index + 1)
      .every(([other, saved]) => together(here, other) === together(there, saved)),
  );
}

/**
 * Whether `workout` is `draft` as finishing saves it: the sets, machines, notes, name, type and
 * date entered in the draft, in its order and supersets, and no ticked set the draft doesn't have.
 * What Relay fills in by itself doesn't count: suggested values nobody entered, rests, targets,
 * the day's bodyweight and the duration, which each device measures until it finishes.
 */
function isSavedDraft(draft: ActiveWorkoutDraft, workout: TrackedWorkout): boolean {
  if (
    draft.workoutDate !== workout.workout_date ||
    !keepsName(draft, workout) ||
    !keepsType(draft, workout) ||
    !keepsText(draft.notes, workout.notes)
  )
    return false;
  const isTicked = (saved: TrackedMovement) => saved.sets.some((item) => item.completed);
  const supersets: [string | null, string | null][] = [];
  let next = 0;
  for (const movement of draft.movements) {
    const sets = movement.sets.filter(isEnteredSet);
    if (!sets.length && !movement.notes.trim()) continue;
    let saved = workout.movements[next];
    while (saved && !isSavedMovement(movement, sets, saved)) {
      if (isTicked(saved)) return false;
      saved = workout.movements[(next += 1)];
    }
    if (!saved) return false;
    supersets.push([movement.supersetKey, saved.superset_group_id]);
    next += 1;
  }
  return !workout.movements.slice(next).some(isTicked) && keepsSupersets(supersets);
}

/** The saved workout an open one belongs to: the one it was opened again from, or its own. */
export function savedWorkoutOf(
  open: ActiveWorkoutDraft,
  workouts: TrackedWorkout[],
): TrackedWorkout | null {
  const { resumingWorkoutId: id, clientSessionId: session } = open;
  const own = (item: TrackedWorkout) =>
    id ? item.id === id : Boolean(session) && item.client_session_id === session;
  return workouts.find(own) ?? null;
}

/**
 * Whether a stored draft is only the leftover of a workout that is saved already, so it can go.
 * A draft of the same session that holds anything else stays: another device finished the workout
 * without it, and the person decides (the sync asks which version to keep).
 */
export function savedWorkoutMatchesOldDraft(
  draft: ActiveWorkoutDraft,
  workout: TrackedWorkout,
  now = Date.now(),
): boolean {
  if (draft.resumingWorkoutId) return false;
  if (draft.clientSessionId && workout.client_session_id === draft.clientSessionId)
    return isSavedDraft(draft, workout);
  if (now - draft.startedAt < 24 * 60 * 60 * 1000) return false;
  return (
    workout.workout_date === draft.workoutDate &&
    workout.name === draft.name.trim() &&
    workout.category === draft.category &&
    (workout.workout_type_id ?? null) === (draft.workoutTypeId ?? null) &&
    draft.movements.some((movement) => movement.sets.some((item) => item.completed)) &&
    isSavedDraft(draft, workout)
  );
}
