import { loadKind } from './relativeStrength';
import { historyOnMachine, recentExerciseHistory, withSuggestedSets } from './exerciseHistory';
import { withLastSessionReps, withLastSessionValues, withTargetWeight } from './lastSessionSet';
import { progressionTarget, type ProgressionTarget } from './repProgression';
import { setKindOf } from './setFieldValues';
import type { SavedExerciseSession, SessionTemplate } from './trainingSummary';
import { olderSessionSets } from './olderSession';
import type {
  Exercise,
  ExerciseHistoryBaseline,
  RepRange,
  TrackedSet,
  TrackedWorkout,
  WorkoutSetInput,
} from './types';
import type { WeightUnit } from './weightUnits';
import type { WorkoutDraftMovement, WorkoutDraftSet } from './workoutMovements';
import {
  createSuggestedWorkoutSet,
  createWorkoutSet,
  latestExerciseSets,
  withSuggestedValues,
  type SuggestedValues,
} from './workoutSets';

// How a live workout's exercises and sets are pre-filled: from a plan, the last session or
// nothing. Plain functions with no React or browser APIs: the web logger and the native app
// (mobile/) both use them. `newKey` makes each row's key (crypto.randomUUID on the web).

/**
 * A blank set, copying `previous` when there is one, as Add set does. The copy counts as suggested
 * what `previous` was, so changing `previous` still reaches it.
 */
export function emptyDraftSet(
  kind: Exercise['kind'],
  previous: (WorkoutSetInput & { suggested?: SuggestedValues }) | undefined,
  defaultRest: number | null,
  key: string,
): WorkoutDraftSet {
  return {
    key,
    ...createWorkoutSet(kind, previous, previous === undefined, defaultRest),
    restRevealed: true,
    ...(previous && { fromPrevious: true }),
    ...(previous?.suggested && { suggested: previous.suggested }),
  };
}

/** Sets pre-filled from the exercise's most recent session, marked as suggestions. */
export function suggestedSetsFromHistory(
  workouts: TrackedWorkout[],
  exercise: Exercise,
  onOrBeforeDate: string,
  excludedWorkoutId: string | undefined,
  olderHistory: Map<string, ExerciseHistoryBaseline> | null | undefined,
  defaultRest: number | null,
  newKey: () => string,
  saved?: SavedExerciseSession,
): WorkoutDraftSet[] {
  let previousSets = latestExerciseSets(workouts, exercise.id, onOrBeforeDate, excludedWorkoutId);
  // Not logged in the loaded window: fall back to its latest session from before it.
  if (!previousSets.length) {
    const older = olderHistory?.get(exercise.id);
    previousSets = olderSessionSets(older, onOrBeforeDate, excludedWorkoutId, saved);
  }
  if (!previousSets.length) return [emptyDraftSet(exercise.kind, undefined, defaultRest, newKey())];
  return previousSets.map((previous) => ({
    key: newKey(),
    ...createSuggestedWorkoutSet(exercise.kind, previous),
    fromPrevious: true,
    restRevealed: false,
  }));
}

/**
 * The sets an exercise added from the picker starts with: with a machine chosen there, that
 * machine's last session, else the exercise's own last session, as suggestedSetsFromHistory.
 */
/**
 * The sets of an exercise's most recent session on one machine among `workouts`, on or before
 * the date and leaving out the workout being edited or resumed, or null when none used it. The
 * loads are as recorded on that machine. `aliases` maps merged photo ids to their machine.
 */
export function lastSessionSetsOnMachine(
  workouts: TrackedWorkout[],
  exerciseId: string,
  onOrBeforeDate: string,
  excludedWorkoutId: string | undefined,
  machineId: string,
  aliases: ReadonlyMap<string, string> = new Map(),
): TrackedSet[] | null {
  return (
    historyOnMachine(
      recentExerciseHistory(
        workouts.filter((workout) => workout.workout_date <= onOrBeforeDate),
        exerciseId,
        excludedWorkoutId,
        Number.POSITIVE_INFINITY,
      ),
      machineId,
      aliases,
    ).find((entry) => entry.sets.length)?.sets ?? null
  );
}

export function suggestedSetsForPickedExercise(
  workouts: TrackedWorkout[],
  exercise: Exercise,
  onOrBeforeDate: string,
  excludedWorkoutId: string | undefined,
  olderHistory: Map<string, ExerciseHistoryBaseline> | null | undefined,
  defaultRest: number | null,
  machineId: string | undefined,
  newKey: () => string,
): WorkoutDraftSet[] {
  const onMachine =
    machineId &&
    lastSessionSetsOnMachine(workouts, exercise.id, onOrBeforeDate, excludedWorkoutId, machineId);
  if (onMachine) return withSuggestedSets([], onMachine, exercise.kind, newKey);
  return suggestedSetsFromHistory(
    workouts,
    exercise,
    onOrBeforeDate,
    excludedWorkoutId,
    olderHistory,
    defaultRest,
    newKey,
  );
}

export interface TemplateMovementContext {
  /** Loaded recent workouts; `historyBaselines` condenses everything older. */
  workouts: TrackedWorkout[];
  historyBaselines?: {
    before: string;
    byExercise: Map<string, ExerciseHistoryBaseline>;
  } | null;
  /** The day the workout starts on. */
  date: string;
  weightUnit: WeightUnit;
  defaultRest: number | null;
  newKey: () => string;
  /** The exercises' own sets in the workout being repeated, by exercise. */
  savedSessions?: ReadonlyMap<string, SavedExerciseSession>;
}

/** Older history, for a workout that starts after it. */
function olderHistoryOf({ historyBaselines, date }: TemplateMovementContext) {
  return historyBaselines && date >= historyBaselines.before ? historyBaselines.byExercise : null;
}

/** The exercise's latest session, from older history when the loaded window lacks it. */
function latestSessionOf(exerciseId: string, context: TemplateMovementContext): TrackedSet[] {
  const loaded = latestExerciseSets(context.workouts, exerciseId, context.date);
  if (loaded.length) return loaded;
  return olderSessionSets(olderHistoryOf(context)?.get(exerciseId), context.date);
}

/**
 * A plan without warm-ups starts with last time's warm-ups ahead of its own rows, so a planned
 * day keeps the warm-ups an exercise added by hand would get. A plan's own warm-ups are kept.
 */
function withLastSessionWarmups(
  kind: Exercise['kind'],
  rows: WorkoutDraftSet[],
  lastSession: TrackedSet[],
  newKey: () => string,
): WorkoutDraftSet[] {
  if (kind !== 'strength' || rows.some((row) => setKindOf(row) === 'warmup')) return rows;
  const warmups = lastSession
    .filter((set) => setKindOf(set) === 'warmup')
    .map((previous) => ({
      key: newKey(),
      ...createSuggestedWorkoutSet(kind, previous),
      fromPrevious: true,
      restRevealed: false,
    }));
  return warmups.length ? [...warmups, ...rows] : rows;
}

function templateMovement(
  exercise: Exercise,
  plannedSets: SessionTemplate['exercises'][number]['plannedSets'],
  repRange: RepRange | undefined,
  target: ProgressionTarget | null,
  lastSession: TrackedSet[],
  context: TemplateMovementContext,
): WorkoutDraftMovement {
  const { workouts, date, defaultRest, newKey, savedSessions } = context;
  return {
    key: newKey(),
    exercise,
    ...(repRange && { repRange }),
    notes: '',
    machinePhotoIds: [],
    machinePhotosInitialized: false,
    supersetKey: null,
    isComplete: false,
    sets: plannedSets
      ? // At last time's weight, a row shows last time's reps: the range is the target.
        withLastSessionReps(
          // What the plan leaves blank comes from last time, as for an exercise added by hand.
          withLastSessionValues(
            withLastSessionWarmups(
              exercise.kind,
              withTargetWeight(
                plannedSets.map((set) => ({
                  ...createWorkoutSet(exercise.kind),
                  ...set,
                  key: newKey(),
                  warmup: set.set_type === 'warmup',
                  completed: false,
                  fromPrevious: true,
                  restRevealed: false,
                })),
                lastSession,
                target,
              ),
              lastSession,
              newKey,
            ),
            lastSession,
            exercise.kind === 'strength' ? defaultRest : null,
          ),
          lastSession,
        ).map((row) => withSuggestedValues(exercise.kind, row))
      : suggestedSetsFromHistory(
          workouts,
          exercise,
          date,
          undefined,
          olderHistoryOf(context),
          defaultRest,
          newKey,
          savedSessions?.get(exercise.id),
        ),
  };
}

/** Draft rows for planned or last-session exercises, with sets suggested from history. */
export function templateDraftMovements(
  items: SessionTemplate['exercises'],
  shared: TemplateMovementContext,
): WorkoutDraftMovement[] {
  const savedSessions = new Map(
    items.flatMap((item) => (item.saved ? [[item.exercise.id, item.saved] as const] : [])),
  );
  const context = { ...shared, savedSessions };

  return items.map(({ exercise, plannedSets, repRange }) => {
    // A lift that logs help gets no weight to try (see progressionTarget).
    const ranged =
      repRange && plannedSets && exercise.kind !== 'cardio' && loadKind(exercise) !== 'help';
    const lastSession =
      plannedSets && exercise.kind === 'strength' ? latestSessionOf(exercise.id, context) : [];
    // A planned range suggests its target weight for the top sets the plan left blank.
    const target = ranged ? progressionTarget(repRange, lastSession, context.weightUnit) : null;
    return templateMovement(exercise, plannedSets, repRange, target, lastSession, context);
  });
}
