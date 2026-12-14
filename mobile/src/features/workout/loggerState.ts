import {
  extendInactiveWorkoutFinishAt,
  inactiveWorkoutEndAt,
  inactiveWorkoutFinishAt,
} from '../../../../frontend/src/activeWorkoutTimeout';
import {
  machineSuggestionSource,
  recentExerciseHistory,
  withSuggestedSets,
} from '../../../../frontend/src/exerciseHistory';
import type { ExerciseMachineChoices } from '../../../../frontend/src/exerciseMachineChoices';
import { swapMovementExercise } from '../../../../frontend/src/exerciseSwap';
import { movementAfterMachineMerge } from '../../../../frontend/src/machinePhotoMerge';
import { movementWithMachines } from '../../../../frontend/src/setMachines';
import { setKindUpdate, type SetKind } from '../../../../frontend/src/setFieldValues';
import type { SessionTemplate } from '../../../../frontend/src/trainingSummary';
import type {
  Exercise,
  ExerciseHistoryBaseline,
  MachineSetting,
  TrackedWorkout,
  WorkoutCategory,
  WorkoutType,
} from '../../../../frontend/src/types';
import { mergeUniqueById, reorder } from '../../../../frontend/src/utils';
import { loggedSetCount } from '../../../../frontend/src/workoutAutoSave';
import { workoutNameForCategory } from '../../../../frontend/src/workoutCategory';
import type { WeightUnit } from '../../../../frontend/src/weightUnits';
import type { ActiveWorkoutDraft } from '../../../../frontend/src/workoutDraft';
import {
  checkWorkoutFinish,
  finishedWorkoutInput,
  liveWorkoutIdentity,
  type WorkoutFinishCheck,
  type WorkoutFinishState,
} from '../../../../frontend/src/workoutFinish';
import {
  machineSelection,
  moveMovementTo,
  restoreWorkoutDraftMovements,
  savedWorkoutMovements,
  type WorkoutDraftMovement,
  type WorkoutDraftSet,
} from '../../../../frontend/src/workoutMovements';
import {
  draftPause,
  pauseWorkout,
  resumeWorkout,
  RUNNING,
  withElapsedSeconds,
  type WorkoutPause,
} from '../../../../frontend/src/workoutPause';
import {
  movementAfterSetUpdate,
  setUpdateEffects,
} from '../../../../frontend/src/workoutSetUpdate';
import { movementWithAddedSet } from '../../../../frontend/src/workoutSetInsert';
import { correctedSessionSeconds } from '../../../../frontend/src/workoutTimeCorrection';
import {
  completeRemainingSets,
  hasRecordedPerformance,
} from '../../../../frontend/src/workoutSets';
import {
  suggestedSetsForPickedExercise,
  templateDraftMovements,
} from '../../../../frontend/src/workoutStartMovements';
import {
  applySupersetSelection,
  clearSuperset,
  keepSupersetTogether,
  nextInSupersetRound,
} from '../../../../frontend/src/workoutSupersets';
import { effectiveWorkoutType } from '../../../../frontend/src/workoutTypes';

/**
 * The live workout as the logger works on it: the web's ActiveWorkoutDraft with each exercise
 * resolved, so the web's own rules (frontend/src) can run on it unchanged. Every change is
 * written back in the draft format (`loggerToDraft`), so a killed app restores it exactly.
 */
export interface LoggerState {
  clientSessionId: string;
  /** A saved workout reopened to log more, which Finish saves over; null for a new workout. */
  resumingWorkoutId: string | null;
  /** The saved revision the resumed workout was loaded from, sent back as the save's base. */
  resumingWorkoutRevision?: number;
  /** The resumed workout's saved duration, which the live time adds to. */
  previousDurationMinutes: number;
  startedAt: number;
  lastActiveAt: number;
  inactiveFinishAt: number;
  durationOverrideMinutes: number | null;
  pause: WorkoutPause;
  name: string;
  workoutDate: string;
  category: WorkoutCategory;
  workoutTypeId: string | null;
  workoutTypeExplicit: boolean;
  skipHighRepWarning: boolean;
  notes: string;
  movements: WorkoutDraftMovement[];
}

/** Account data the logger's rules read. */
export interface LoggerContext {
  /** Recent saved workouts, for last-session suggestions. */
  workouts: TrackedWorkout[];
  /** Each exercise's history before `workouts`, condensed by the server; null without any. */
  historyBaselines?: {
    before: string;
    byExercise: Map<string, ExerciseHistoryBaseline>;
  } | null;
  weightUnit: WeightUnit;
  defaultRest: number | null;
  newKey: () => string;
}

export interface StartOptions {
  template: SessionTemplate | null;
  /** A type chosen before starting, such as Cardio from the Start menu. */
  startCategory: WorkoutCategory | null;
  startType: WorkoutType | null;
  /** Today's recommended category, which an empty workout starts as. */
  recommendationCategory: WorkoutCategory | null;
  types: WorkoutType[];
  date: string;
  now: number;
  clientSessionId: string;
}

/** A new live workout, set up as the web logger sets one up. */
export function startLogger(options: StartOptions, context: LoggerContext): LoggerState {
  const { template, startCategory, startType, now } = options;
  let category: WorkoutCategory =
    startCategory ?? template?.category ?? options.recommendationCategory ?? 'push';
  let workoutTypeId =
    (startType?.is_custom ? startType.id : null) ?? template?.sourceWorkout.workout_type_id ?? null;
  const workoutTypeExplicit = Boolean(workoutTypeId || startCategory);
  // A removed type is never started; the first type still in use takes its place.
  const selected = effectiveWorkoutType(
    {
      category,
      workout_type_id: workoutTypeId,
      workout_type: template?.sourceWorkout.workout_type,
    },
    options.types,
  );
  if (!workoutTypeExplicit && selected.archived) {
    const first = options.types.find((type) => !type.archived);
    if (first) {
      category = first.is_custom ? 'other' : (first.id as WorkoutCategory);
      workoutTypeId = first.is_custom ? first.id : null;
    }
  }
  return {
    clientSessionId: options.clientSessionId,
    resumingWorkoutId: null,
    previousDurationMinutes: 0,
    startedAt: now,
    lastActiveAt: now,
    inactiveFinishAt: inactiveWorkoutFinishAt(now, now),
    durationOverrideMinutes: null,
    pause: RUNNING,
    name: '',
    workoutDate: options.date,
    category,
    workoutTypeId,
    workoutTypeExplicit,
    skipHighRepWarning: false,
    notes: '',
    movements: templateDraftMovements(template?.exercises ?? [], {
      workouts: context.workouts,
      historyBaselines: context.historyBaselines,
      date: options.date,
      weightUnit: context.weightUnit,
      defaultRest: context.defaultRest,
      newKey: context.newKey,
    }),
  };
}

/**
 * A saved workout reopened to log more, as the web's Resume does: its exercises and sets (sets
 * not ticked stay planned), a fresh clock that adds to its saved duration, and its revision, so
 * the save can't replace a version another device saved meanwhile.
 */
export function resumeLogger(
  workout: TrackedWorkout,
  { now, clientSessionId }: { now: number; clientSessionId: string },
  newKey: () => string,
): LoggerState {
  return {
    clientSessionId,
    resumingWorkoutId: workout.id,
    ...(workout.revision !== undefined && { resumingWorkoutRevision: workout.revision }),
    previousDurationMinutes: workout.duration_minutes ?? 0,
    startedAt: now,
    lastActiveAt: now,
    inactiveFinishAt: inactiveWorkoutFinishAt(now, now),
    durationOverrideMinutes: null,
    pause: RUNNING,
    name: workout.name,
    workoutDate: workout.workout_date,
    category: workout.category,
    workoutTypeId: workout.workout_type_id ?? null,
    workoutTypeExplicit: true,
    skipHighRepWarning: false,
    notes: workout.notes ?? '',
    movements: savedWorkoutMovements(workout, newKey),
  };
}

/** The draft to store for `state`, in the web's ActiveWorkoutDraft format. */
export function loggerToDraft(state: LoggerState, now: number): ActiveWorkoutDraft {
  return {
    version: 1,
    clientSessionId: state.clientSessionId,
    startedAt: state.startedAt,
    ...(state.resumingWorkoutId && {
      resumingWorkoutId: state.resumingWorkoutId,
      resumingWorkoutRevision: state.resumingWorkoutRevision,
      previousDurationMinutes: state.previousDurationMinutes,
    }),
    updatedAt: now,
    lastActiveAt: state.lastActiveAt,
    inactiveFinishAt: state.inactiveFinishAt,
    durationOverrideMinutes: state.durationOverrideMinutes,
    pausedMs: state.pause.pausedMs,
    ...(state.pause.adjustedMs !== undefined && {
      adjustedMs: state.pause.adjustedMs,
    }),
    pausedAt: state.pause.pausedAt,
    name: state.name,
    workoutDate: state.workoutDate,
    category: state.category,
    workoutTypeId: state.workoutTypeId,
    workoutTypeExplicit: state.workoutTypeExplicit,
    skipHighRepWarning: state.skipHighRepWarning,
    notes: state.notes,
    movements: state.movements.map((movement) => ({
      key: movement.key,
      exerciseId: movement.exercise.id,
      notes: movement.notes,
      machinePhotoIds: movement.machinePhotoIds,
      machineSettings: movement.machineSettings,
      supersetKey: movement.supersetKey,
      isComplete: movement.isComplete,
      ...(movement.swappedFrom && { swappedFrom: movement.swappedFrom }),
      ...(movement.repRange && { repRange: movement.repRange }),
      sets: movement.sets,
    })),
  };
}

/**
 * The live workout from a stored draft (a new workout or a resumed one), or null when the draft
 * is a finished one or names an exercise the phone does not know.
 */
export function loggerFromDraft(
  draft: ActiveWorkoutDraft,
  exercises: Exercise[],
): LoggerState | null {
  if (!draft.clientSessionId || draft.pendingSave) return null;
  const movements = restoreWorkoutDraftMovements(draft.movements, exercises);
  if (!movements) return null;
  const lastActiveAt = Math.max(draft.startedAt, draft.lastActiveAt ?? draft.updatedAt);
  return {
    clientSessionId: draft.clientSessionId,
    resumingWorkoutId: draft.resumingWorkoutId ?? null,
    ...(draft.resumingWorkoutRevision !== undefined && {
      resumingWorkoutRevision: draft.resumingWorkoutRevision,
    }),
    previousDurationMinutes: draft.resumingWorkoutId ? (draft.previousDurationMinutes ?? 0) : 0,
    startedAt: draft.startedAt,
    lastActiveAt,
    inactiveFinishAt:
      draft.inactiveFinishAt ?? inactiveWorkoutFinishAt(draft.startedAt, lastActiveAt),
    durationOverrideMinutes: draft.durationOverrideMinutes ?? null,
    pause: draftPause(draft),
    name: draft.name,
    workoutDate: draft.workoutDate,
    category: draft.category,
    workoutTypeId: draft.workoutTypeId ?? null,
    workoutTypeExplicit: draft.workoutTypeExplicit ?? false,
    skipHighRepWarning: draft.skipHighRepWarning ?? false,
    notes: draft.notes,
    movements,
  };
}

/**
 * Records activity, which pushes back when a forgotten workout counts as finished. Past that
 * cutoff, a workout with logged sets waits for the inactive-workout prompt instead, as on the web:
 * the change still applies, but only Resume carries the workout on.
 */
export function withActivity(state: LoggerState, now: number): LoggerState {
  if (isInactive(state, now)) return state;
  return {
    ...state,
    lastActiveAt: now,
    inactiveFinishAt:
      now >= state.inactiveFinishAt
        ? inactiveWorkoutFinishAt(state.startedAt, now)
        : extendInactiveWorkoutFinishAt(state.inactiveFinishAt, now),
  };
}

/** Left running past its cutoff with sets logged: it asks to be saved, resumed or discarded. */
export function isInactive(state: LoggerState, now: number): boolean {
  return now >= state.inactiveFinishAt && loggedSetCount(state.movements) > 0;
}

/** Resume from the inactive-workout prompt: the workout carries on from now. */
export function continueWorkout(state: LoggerState, now: number): LoggerState {
  return {
    ...state,
    lastActiveAt: now,
    inactiveFinishAt: inactiveWorkoutFinishAt(state.startedAt, now),
  };
}

/** A workout left running ends at its last activity, not at the cutoff that noticed it. */
export function inactiveEndAt(state: LoggerState): number {
  return inactiveWorkoutEndAt(state.startedAt, state.lastActiveAt, state.inactiveFinishAt);
}

export function selectedType(state: LoggerState, types: WorkoutType[]): WorkoutType {
  return effectiveWorkoutType(
    { category: state.category, workout_type_id: state.workoutTypeId },
    types,
  );
}

/** What the shared finish rules read, for a live or resumed (never an edited) workout. */
export function finishState(
  state: LoggerState,
  types: WorkoutType[],
  typesLoading: boolean,
): WorkoutFinishState {
  const type = selectedType(state, types);
  return {
    movements: state.movements,
    name: state.name,
    category: state.category,
    customTypeId: state.workoutTypeId,
    workoutTypeExplicit: state.workoutTypeExplicit,
    selectedType: type,
    typeOptions: types.filter((item) => !item.archived),
    types,
    typesLoading,
    editing: false,
    resumedWorkoutId: state.resumingWorkoutId,
    startedAt: state.startedAt,
    previousDurationMinutes: state.previousDurationMinutes,
    durationOverrideMinutes: state.durationOverrideMinutes,
    pause: state.pause,
    editedDurationMinutes: 0,
    startTime: '',
    endTime: '',
    clientSessionId: state.clientSessionId,
    baseRevision: state.resumingWorkoutRevision,
    workoutDate: state.workoutDate,
    notes: state.notes,
  };
}

/** A saved workout's own times, which an edit keeps unless they are changed. */
export interface EditTimes {
  durationMinutes: number;
  /** "HH:MM", or empty when the workout has no recorded times. */
  startTime: string;
  endTime: string;
  /** The revision the editor loaded, so a save can't replace a newer one unasked. */
  baseRevision?: number;
}

/** What the shared finish rules read when editing a saved workout, as the web's editor does. */
export function editFinishState(
  state: LoggerState,
  types: WorkoutType[],
  times: EditTimes,
): WorkoutFinishState {
  const live = finishState(state, types, false);
  return {
    ...live,
    // A removed type the workout already had stays selectable while editing it.
    typeOptions: types.filter((item) => !item.archived || item.id === live.selectedType.id),
    editing: true,
    resumedWorkoutId: null,
    editedDurationMinutes: times.durationMinutes,
    startTime: times.startTime,
    endTime: times.endTime,
    baseRevision: times.baseRevision,
  };
}

export function checkEdit(state: LoggerState, types: WorkoutType[], times: EditTimes) {
  return checkWorkoutFinish(editFinishState(state, types, times));
}

/** The full saved workout an edit sends: every field it loaded, so nothing is dropped. */
export function editInput(
  state: LoggerState,
  types: WorkoutType[],
  times: EditTimes,
  check: Extract<WorkoutFinishCheck, { kind: 'ready' }>,
) {
  return finishedWorkoutInput(editFinishState(state, types, times), check);
}

export function workoutIdentity(state: LoggerState, types: WorkoutType[]) {
  return liveWorkoutIdentity(finishState(state, types, false));
}

/** Whether the workout can be saved now; `endAt` ends a workout left running at that time. */
export function checkFinish(
  state: LoggerState,
  types: WorkoutType[],
  typesLoading: boolean,
  now: number,
  endAt?: number,
): WorkoutFinishCheck {
  return checkWorkoutFinish(finishState(state, types, typesLoading), endAt, now);
}

export function finishInput(
  state: LoggerState,
  types: WorkoutType[],
  check: Extract<WorkoutFinishCheck, { kind: 'ready' }>,
) {
  return finishedWorkoutInput(finishState(state, types, false), check);
}

/** Ticked sets, and entered sets left unticked (which Finish leaves out). */
export function setCounts(state: LoggerState) {
  let ticked = 0;
  let unticked = 0;
  for (const movement of state.movements)
    for (const item of movement.sets) {
      if (item.completed) ticked += 1;
      else if (hasRecordedPerformance(movement.exercise.kind, item)) unticked += 1;
    }
  return { ticked, unticked };
}

const mapMovement = (
  state: LoggerState,
  movementKey: string,
  change: (movement: WorkoutDraftMovement) => WorkoutDraftMovement,
): LoggerState => ({
  ...state,
  movements: state.movements.map((movement) =>
    movement.key === movementKey ? change(movement) : movement,
  ),
});

/**
 * History older than the loaded workouts, for a workout on `date`. It only precedes workouts
 * inside the window it was condensed for, as on the web.
 */
export function olderHistoryFor(
  context: Pick<LoggerContext, 'historyBaselines'>,
  date: string,
): Map<string, ExerciseHistoryBaseline> | null {
  const baselines = context.historyBaselines;
  return baselines && date >= baselines.before ? baselines.byExercise : null;
}

/**
 * Adds exercises from the picker, as the web's picker does: each on the machine chosen there (its
 * sets suggested from that machine's last session) or else its own last session. With
 * `supersetKey`, two or more added exercises form a superset.
 */
export function addExercises(
  state: LoggerState,
  selected: Exercise[],
  context: LoggerContext,
  machineChoices: ExerciseMachineChoices = {},
  supersetKey: string | null = null,
): LoggerState {
  const merged = mergeUniqueById(
    state.movements.map((item) => item.exercise),
    selected,
  );
  const additions: WorkoutDraftMovement[] = merged.slice(state.movements.length).map((exercise) => {
    const machine = machineSelection(exercise.id, machineChoices);
    return {
      key: context.newKey(),
      exercise,
      notes: '',
      ...machine,
      supersetKey: null,
      isComplete: false,
      sets: suggestedSetsForPickedExercise(
        context.workouts,
        exercise,
        state.workoutDate,
        state.resumingWorkoutId ?? undefined,
        olderHistoryFor(context, state.workoutDate),
        context.defaultRest,
        machine.machinePhotoIds[0],
        context.newKey,
      ),
    };
  });
  const movements = [...state.movements, ...additions];
  return {
    ...state,
    movements:
      supersetKey && additions.length >= 2
        ? applySupersetSelection(
            movements,
            additions[0].key,
            additions.slice(1).map((item) => item.key),
            supersetKey,
          )
        : movements,
  };
}

/**
 * Swaps an exercise for another, as the web does: the replacement takes its place and its sets,
 * planned sets with loads from its own last session (see `swapMovementExercise`). A machine
 * chosen for the replacement in the picker is pinned, and its own last session on that machine
 * sets the loads; without a choice the logger pins the replacement's last-used machine.
 */
export function swapExercise(
  state: LoggerState,
  movementKey: string,
  replacement: Exercise,
  context: LoggerContext,
  machineChoices: ExerciseMachineChoices = {},
  /** The saved workout being edited, which isn't the replacement's previous session. */
  excludedWorkoutId?: string,
): LoggerState {
  const machine = machineSelection(replacement.id, machineChoices);
  const suggested = suggestedSetsForPickedExercise(
    context.workouts,
    replacement,
    state.workoutDate,
    excludedWorkoutId ?? state.resumingWorkoutId ?? undefined,
    olderHistoryFor(context, state.workoutDate),
    context.defaultRest,
    machine.machinePhotoIds[0],
    context.newKey,
  );
  const movements = swapMovementExercise(
    state.movements,
    movementKey,
    replacement,
    suggested,
    machine,
    context.newKey,
  );
  return movements === state.movements ? state : { ...state, movements };
}

/**
 * Pins machines to an exercise, as the web's machine chooser does. Picking a different machine
 * (`chosen`) clears sets assigned to machines no longer pinned, and replaces untouched
 * suggestions with that machine's last session. `aliases` maps merged-away photos to their
 * machine.
 */
export function chooseMachines(
  state: LoggerState,
  movementKey: string,
  machinePhotoIds: string[],
  {
    settings,
    chosen,
    aliases,
  }: { settings?: MachineSetting[]; chosen: boolean; aliases: ReadonlyMap<string, string> },
  context: LoggerContext,
): LoggerState {
  return mapMovement(state, movementKey, (movement) => {
    const next = movementWithMachines(movement, machinePhotoIds, settings, chosen);
    const canonical = (id: string | undefined) => (id && aliases.get(id)) ?? id;
    const pinned = machinePhotoIds.at(-1);
    if (!chosen || canonical(pinned) === canonical(movement.machinePhotoIds.at(-1))) return next;
    const history = recentExerciseHistory(
      context.workouts.filter((workout) => workout.workout_date <= state.workoutDate),
      movement.exercise.id,
      undefined,
      Number.POSITIVE_INFINITY,
      olderHistoryFor(context, state.workoutDate)?.get(movement.exercise.id)?.latest ?? null,
    );
    return {
      ...next,
      sets: withSuggestedSets(
        next.sets,
        machineSuggestionSource(history, pinned, aliases),
        movement.exercise.kind,
        context.newKey,
      ),
    };
  });
}

/**
 * After duplicate machines merge into `mergedId`, every exercise's pins and set assignments on a
 * merged-away id (`awayIds`) move to it, as the server remaps saved sets; logged sets keep theirs.
 */
export function mergeMachines(
  state: LoggerState,
  mergedId: string,
  awayIds: string[],
): LoggerState {
  const movements = state.movements.map((movement) =>
    movementAfterMachineMerge(movement, mergedId, awayIds),
  );
  return movements.every((movement, index) => movement === state.movements[index])
    ? state
    : { ...state, movements };
}

export function setMachineSettings(
  state: LoggerState,
  movementKey: string,
  machineSettings: MachineSetting[],
): LoggerState {
  return mapMovement(state, movementKey, (movement) => ({ ...movement, machineSettings }));
}

export interface SetUpdateResult {
  state: LoggerState;
  /** The rest to count down now, or null. */
  restSeconds: number | null;
  loggingSet: boolean;
  /** In a superset, the exercise to do next in the round (which delays the rest). */
  nextInRound: WorkoutDraftMovement | null;
}

/**
 * Applies an edit or tick to one set, as the web logger's updateSet does. Editing a saved
 * workout (`editing`) never starts a rest or carries the workout on.
 */
export function updateSet(
  state: LoggerState,
  movementKey: string,
  setKey: string,
  update: Partial<WorkoutDraftSet>,
  {
    addedByHand,
    workoutBodyweight,
    editing = false,
  }: { addedByHand: boolean; workoutBodyweight: number | null; editing?: boolean },
): SetUpdateResult {
  const movement = state.movements.find((item) => item.key === movementKey);
  const effects = setUpdateEffects(movement, setKey, update, editing);
  const nextInRound =
    effects.loggingSet && movement?.supersetKey
      ? nextInSupersetRound(
          state.movements.map((item) =>
            item.key === movementKey
              ? {
                  ...item,
                  sets: item.sets.map((set) =>
                    set.key === setKey ? { ...set, completed: true } : set,
                  ),
                }
              : item,
          ),
          movementKey,
        )
      : null;
  // Logging a set while paused carries on with the workout.
  const pause =
    effects.loggingSet && state.pause.pausedAt !== null ? resumeWorkout(state.pause) : state.pause;
  const next = mapMovement({ ...state, pause }, movementKey, (item) =>
    movementAfterSetUpdate(item, setKey, update, {
      finishesExercise: effects.finishesExercise,
      suggestNext: effects.loggingSet || effects.correctingLoggedSet,
      addedByHand,
      workoutBodyweight,
    }),
  );
  return {
    state: next,
    restSeconds: nextInRound ? null : effects.restSeconds,
    loggingSet: effects.loggingSet,
    nextInRound,
  };
}

export function setSetKind(
  state: LoggerState,
  movementKey: string,
  setKey: string,
  kind: SetKind,
): LoggerState {
  return updateSet(state, movementKey, setKey, setKindUpdate(kind), {
    addedByHand: false,
    workoutBodyweight: null,
  }).state;
}

/**
 * Adds a set at the end, copying the one before it, or at `position` (the web's "+" between
 * sets), where its rest stays hidden until it is ticked. Returns the new set's key too.
 */
export function addSet(
  state: LoggerState,
  movementKey: string,
  context: Pick<LoggerContext, 'defaultRest' | 'newKey'>,
  position?: number,
): { state: LoggerState; setKey: string | null } {
  let setKey: string | null = null;
  const next = mapMovement(state, movementKey, (movement) => {
    const key = context.newKey();
    setKey = key;
    return movementWithAddedSet(movement, context.defaultRest, key, position);
  });
  return { state: next, setKey };
}

/** Removes a set; an exercise keeps at least one (remove the exercise instead). */
export function deleteSet(state: LoggerState, movementKey: string, setKey: string): LoggerState {
  return mapMovement(state, movementKey, (movement) =>
    movement.sets.length <= 1
      ? movement
      : {
          ...movement,
          sets: movement.sets.filter((item) => item.key !== setKey),
        },
  );
}

export function restoreSet(
  state: LoggerState,
  movementKey: string,
  set: WorkoutDraftSet,
  index: number,
): LoggerState {
  return mapMovement(state, movementKey, (movement) => {
    const sets = [...movement.sets];
    sets.splice(index, 0, set);
    return {
      ...movement,
      isComplete: movement.isComplete && sets.every((item) => item.completed),
      sets,
    };
  });
}

/** Where a set moves: one place up or down, or into another set's place. */
export type SetMove = { by: -1 | 1 } | { to: string };

/**
 * Moves a set, found by its key in the workout as it is now, so a menu or drag opened before
 * the sets changed (a set deleted on another device, say) moves the right set or nothing. Both
 * places are checked before anything moves.
 */
export function moveSet(
  state: LoggerState,
  movementKey: string,
  setKey: string,
  move: SetMove,
): LoggerState {
  const movement = state.movements.find((item) => item.key === movementKey);
  if (!movement) return state;
  const from = movement.sets.findIndex((item) => item.key === setKey);
  const to =
    'by' in move ? from + move.by : movement.sets.findIndex((item) => item.key === move.to);
  if (from < 0 || to < 0 || from >= movement.sets.length || to >= movement.sets.length)
    return state;
  if (from === to) return state;
  return mapMovement(state, movementKey, (current) => ({
    ...current,
    sets: reorder(current.sets, from, to),
  }));
}

/** Moves an exercise into another's place, as the reorder sheet drops it. */
export function moveMovement(
  state: LoggerState,
  movementKey: string,
  targetKey: string,
): LoggerState {
  const movements = moveMovementTo(state.movements, movementKey, targetKey);
  return movements === state.movements ? state : { ...state, movements };
}

export function removeMovement(state: LoggerState, movementKey: string): LoggerState {
  return {
    ...state,
    movements: state.movements.filter((item) => item.key !== movementKey),
  };
}

/** Finishing an exercise logs its remaining entered sets; unfinishing only reopens it. */
export function completeExercise(
  state: LoggerState,
  movementKey: string,
  isComplete: boolean,
): LoggerState {
  return mapMovement(state, movementKey, (movement) => {
    const sets = isComplete
      ? completeRemainingSets(movement.exercise.kind, movement.sets)
      : movement.sets;
    return {
      ...movement,
      isComplete: isComplete && sets.every((set) => set.completed),
      sets,
    };
  });
}

export function setMovementNotes(
  state: LoggerState,
  movementKey: string,
  notes: string,
): LoggerState {
  return mapMovement(state, movementKey, (movement) => ({
    ...movement,
    notes,
  }));
}

export function groupSuperset(
  state: LoggerState,
  movementKey: string,
  partnerKeys: string[],
  newGroupKey: string,
): LoggerState {
  const grouped = applySupersetSelection(state.movements, movementKey, partnerKeys, newGroupKey);
  const groupKey = grouped.find((item) => item.key === movementKey)?.supersetKey;
  return {
    ...state,
    movements: groupKey ? keepSupersetTogether(grouped, groupKey) : grouped,
  };
}

export function ungroupSuperset(state: LoggerState, movementKey: string): LoggerState {
  return { ...state, movements: clearSuperset(state.movements, movementKey) };
}

export function togglePause(state: LoggerState, now: number): LoggerState {
  return {
    ...state,
    pause:
      state.pause.pausedAt === null
        ? pauseWorkout(state.pause, now)
        : resumeWorkout(state.pause, now),
  };
}

/**
 * Corrects the live clock so the whole workout reads `seconds` now, for a timer started late or
 * left running, as the web's clock correction does: a resumed workout's saved minutes count
 * towards it, the session keeps its real start (and its draft identity), a pause stays as it is,
 * and a fixed total kept from an earlier finish attempt gives way to it.
 */
export function correctWorkoutTime(state: LoggerState, seconds: number, now: number): LoggerState {
  return {
    ...state,
    durationOverrideMinutes: null,
    pause: withElapsedSeconds(
      state.pause,
      state.startedAt,
      correctedSessionSeconds(seconds, state.previousDurationMinutes),
      now,
    ),
  };
}

/** Picks a workout type, as the web's type menu does: an automatic name follows the type. */
export function chooseWorkoutType(
  state: LoggerState,
  type: WorkoutType,
  types: WorkoutType[],
): LoggerState {
  const current = selectedType(state, types);
  const automatic = ['', `${current.name} workout`, workoutNameForCategory(state.category)];
  return {
    ...state,
    name: automatic.includes(state.name.trim()) ? '' : state.name,
    workoutTypeId: type.is_custom ? type.id : null,
    category: type.is_custom ? 'other' : (type.id as WorkoutCategory),
    workoutTypeExplicit: true,
  };
}
