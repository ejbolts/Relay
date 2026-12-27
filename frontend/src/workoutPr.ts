import type {
  Exercise,
  ExerciseHistoryBaseline,
  HistoryBest,
  StrengthBest,
  TrackedWorkout,
  WorkoutSetInput,
  TrainingBlock,
  BodyMeasurement,
} from './types';
import type { WorkoutDraftMovement as DraftMovement } from './workoutMovements';
import { blockOn, freshStartOn } from './trainingBlocks';
import {
  addCardioSet,
  cardioBestsFrom,
  cardioHitLabel,
  isCardioRecordEligible,
  cardioSetSummary,
  paceDistances,
  type CardioBestsState,
} from './cardioRecords';
import {
  bodyweightContext,
  bodyweightLookup,
  countedWeight,
  estimatedMax,
  loadKind,
  strengthForSize,
  type LoadKind,
} from './relativeStrength';
import { daysBetween, shortDate } from './trainingSummary';
import { formatWeight, type WeightUnit } from './weightUnits';

// Strength records, as the server keeps them (training_metrics.personal_record_events): a set
// beats the exercise's best estimated 1RM / bodyweight, or, when no bodyweight is known for it,
// the best estimated 1RM of any earlier set. First attempts set the baseline; ties never count.
// An assisted exercise lifts the body less the logged help, so more help is never a record.

// Compare canonical kilograms, independently of the preferred display unit.
// Four decimals absorb conversion noise without merging distinct plate weights.
export const prWeight = (weightKg: number) => Math.round(weightKg * 10_000) / 10_000;

export function isStrengthPrEligible(item: WorkoutSetInput, kind: LoadKind): boolean {
  return (
    item.completed &&
    item.set_type !== 'warmup' &&
    // A drop set follows a heavier set to fatigue: lighter by design, never a record.
    item.set_type !== 'drop' &&
    !item.warmup &&
    countedWeight(kind, item.weight_kg) !== null &&
    item.reps !== null &&
    Number.isFinite(item.reps) &&
    item.reps > 0 &&
    (!item.failed || (item.target_reps != null && item.reps >= item.target_reps))
  );
}

/**
 * How a strength set is compared: estimated 1RM / bodyweight, or its estimated 1RM alone when
 * no bodyweight is known for it.
 */
export type PrMeasure = 'relative' | 'estimate';

const STRENGTH_LABELS: Record<PrMeasure, string> = {
  relative: 'Relative strength PR',
  estimate: 'Estimated 1RM PR',
};

/** A strength set as a record compares it: its score, what was lifted and when. */
export interface PrSet {
  /** Estimated 1RM / bodyweight, or estimated 1RM in kg, by the measure it is compared on. */
  value: number;
  /** Estimated 1RM in kg; a bodyweight exercise's includes the body, less any help. */
  estimateKg: number;
  /** As logged, so help is positive; an empty weight on a bodyweight exercise is 0. */
  weightKg: number;
  reps: number;
  bodyweightKg: number | null;
  date: string;
  /** What its weight was multiplied by to compare it, on a normalised machine; 1 otherwise. */
  factor: number;
}

/**
 * The machine multipliers of each exercise whose machine weights are normalised, by exercise and
 * machine photo id, so a live set is compared as the server compares it.
 */
export type MachineFactors = ReadonlyMap<string, Record<string, number>>;
const NO_FACTORS: MachineFactors = new Map();

/** The exercise list's multipliers, for the exercises that normalise their machines. */
export const machineFactorsOf = (exercises: readonly Exercise[]): MachineFactors =>
  new Map(
    exercises.flatMap(({ id, machine_factors: factors }) =>
      factors ? [[id, factors] as const] : [],
    ),
  );

const factorOf = (factors: MachineFactors, exerciseId: string, machineId?: string | null) =>
  (machineId && factors.get(exerciseId)?.[machineId]) || 1;

/** The machine a set is saved on: its own, or the only one its exercise has. */
export const setMachineId = (
  movement: Pick<DraftMovement, 'machinePhotoIds'>,
  item: Pick<WorkoutSetInput, 'machine_photo_id'>,
) =>
  item.machine_photo_id ??
  (movement.machinePhotoIds.length === 1 ? movement.machinePhotoIds[0] : null);

type StrengthBests = { relative: PrSet | null; estimate: PrSet | null };

/** A strength set's place in one run: how it is compared and the best it had to beat. */
export type StrengthCheck = { measure: PrMeasure; set: PrSet; before: PrSet | null };
type SetRecords = { labels: string[]; strength?: StrengthCheck };
/** One baseline's records: by set key, by movement key. */
type RecordRun = Map<string, Map<string, SetRecords>>;

function bestFrom(best: StrengthBest | null | undefined, kind: LoadKind): PrSet | null {
  if (!best) return null;
  const bodyweight = best.bodyweight_kg ?? null;
  const factor = best.machine_factor ?? 1;
  // A server from before the assisted rule scored help as load: score its set again.
  const value =
    kind === 'help'
      ? strengthForSize(
          scaled(countedWeight(kind, best.weight_kg), factor),
          best.reps,
          bodyweight,
          true,
        )
      : best.value;
  if (value === null) return null;
  return {
    value,
    estimateKg: loadEstimate(kind, best.weight_kg, best.reps, bodyweight),
    weightKg: best.weight_kg,
    reps: best.reps,
    bodyweightKg: bodyweight,
    date: best.workout_date,
    factor,
  };
}

const scaled = (weight: number | null, factor: number) =>
  weight === null ? null : weight * factor;

/** Estimated 1RM of all a set lifted: with the body, less any help, once its weight is known. */
function loadEstimate(
  kind: LoadKind,
  weight: number | null,
  reps: number | null,
  bodyweight: number | null,
): number {
  const counted = countedWeight(kind, weight) ?? 0;
  const body = kind === 'plain' ? 0 : (bodyweight ?? 0);
  return estimatedMax(counted + body, reps) ?? 0;
}

/** A set's scores on both measures; either is null when the set has none. */
function strengthScores(
  item: WorkoutSetInput,
  bodyweight: number | null,
  kind: LoadKind,
  date: string,
  factor: number,
): StrengthBests {
  const weight = scaled(countedWeight(kind, item.weight_kg), factor);
  const estimate = estimatedMax(weight, item.reps);
  const ratio = strengthForSize(weight, item.reps, bodyweight, kind !== 'plain');
  const lifted = {
    weightKg: item.weight_kg ?? 0,
    reps: item.reps!,
    bodyweightKg: bodyweight,
    date,
    factor,
    estimateKg: loadEstimate(kind, item.weight_kg, item.reps, bodyweight),
  };
  return {
    relative: ratio === null ? null : { ...lifted, value: ratio },
    estimate: estimate === null ? null : { ...lifted, value: estimate },
  };
}

/** The better of two sets; a tie keeps the earlier one, which reached it first. */
function better(best: PrSet | null, candidate: PrSet | null): PrSet | null {
  if (!candidate) return best;
  if (!best) return candidate;
  return candidate.value > best.value ||
    (candidate.value === best.value && candidate.date < best.date)
    ? candidate
    : best;
}

type BodyweightAt = (day: string, recorded?: number | null) => number | null;
type RecordState = StrengthBests & { cardio: CardioBestsState };
const emptyState = (): RecordState => ({
  relative: null,
  estimate: null,
  cardio: cardioBestsFrom(null),
});

/** Each exercise's bests from the history before the workout: what its sets have to beat. */
function historyStates(
  historicalWorkouts: TrackedWorkout[],
  excludedWorkoutId: string | null,
  workoutDate: string,
  olderHistory: Map<string, ExerciseHistoryBaseline> | null | undefined,
  bodyweightAt: BodyweightAt,
  loadKinds: LoadKinds,
  factors: MachineFactors,
): ReadonlyMap<string, RecordState> {
  const states = new Map<string, RecordState>();
  for (const [exerciseId, baseline] of olderHistory ?? []) {
    const kind = loadKinds.get(exerciseId) ?? 'plain';
    states.set(exerciseId, {
      relative: bestFrom(baseline.strength_best, kind),
      // Help is only compared once the bodyweight it takes from is known.
      estimate: kind === 'help' ? null : bestFrom(baseline.estimate_best, kind),
      cardio: cardioBestsFrom(baseline),
    });
  }
  const excluded = historicalWorkouts.find((workout) => workout.id === excludedWorkoutId);
  const priorWorkouts = historicalWorkouts.filter(
    (workout) =>
      workout.id !== excludedWorkoutId &&
      (workout.workout_date < workoutDate ||
        (workout.workout_date === workoutDate &&
          (!excluded || workout.created_at < excluded.created_at))),
  );

  // History is the baseline: PR rows alone omit first attempts.
  for (const workout of priorWorkouts) {
    for (const movement of workout.movements) {
      if (movement.exercise.kind === 'cardio') {
        const state = states.get(movement.exercise.id) ?? emptyState();
        const distances = paceDistances(movement.exercise.name);
        for (const item of movement.sets) {
          if (isCardioRecordEligible(item))
            addCardioSet(state.cardio, item.duration_seconds, item.distance_km, distances);
        }
        states.set(movement.exercise.id, state);
        continue;
      }
      if (movement.exercise.kind !== 'strength') continue;
      const state = states.get(movement.exercise.id) ?? emptyState();
      const kind = loadKind(movement.exercise);
      for (const item of movement.sets) {
        if (!isStrengthPrEligible(item, kind)) continue;
        const scores = strengthScores(
          item,
          bodyweightAt(workout.workout_date, item.bodyweight_kg),
          kind,
          workout.workout_date,
          factorOf(factors, movement.exercise.id, item.machine_photo_id),
        );
        state.relative = better(state.relative, scores.relative);
        state.estimate = better(state.estimate, scores.estimate);
      }
      states.set(movement.exercise.id, state);
    }
  }
  return states;
}

/** The workout's own sets against the bests before them. `states` is left as it was. */
function draftRun(
  movements: DraftMovement[],
  history: ReadonlyMap<string, RecordState>,
  workoutDate: string,
  bodyweightAt: BodyweightAt,
  factors: MachineFactors,
): RecordRun {
  // The draft's sets raise the bests as they go, so each exercise works on its own copy.
  const states = new Map<string, RecordState>();
  const stateOf = (exerciseId: string): RecordState => {
    let state = states.get(exerciseId);
    if (!state) {
      const before = history.get(exerciseId);
      state = before
        ? {
            relative: before.relative,
            estimate: before.estimate,
            cardio: { ...before.cardio, times: new Map(before.cardio.times) },
          }
        : emptyState();
      states.set(exerciseId, state);
    }
    return state;
  };
  const result: RecordRun = new Map();
  for (const movement of movements) {
    const state = stateOf(movement.exercise.id);
    const records = new Map<string, SetRecords>();
    if (movement.exercise.kind === 'cardio') {
      const distances = paceDistances(movement.exercise.name);
      for (const item of movement.sets) {
        if (!isCardioRecordEligible(item)) continue;
        const hits = addCardioSet(state.cardio, item.duration_seconds, item.distance_km, distances);
        if (hits.length) records.set(item.key, { labels: hits.map(cardioHitLabel) });
      }
      result.set(movement.key, records);
      continue;
    }
    const kind = loadKind(movement.exercise);
    for (const item of movement.sets) {
      if (movement.exercise.kind !== 'strength' || !isStrengthPrEligible(item, kind)) continue;
      const bodyweight = bodyweightAt(workoutDate, item.bodyweight_kg);
      const factor = factorOf(factors, movement.exercise.id, setMachineId(movement, item));
      const scores = strengthScores(item, bodyweight, kind, workoutDate, factor);
      // A set with a bodyweight is compared for its size; without one, on its estimate alone.
      const measure: PrMeasure | null = scores.relative
        ? 'relative'
        : bodyweight == null && scores.estimate
          ? 'estimate'
          : null;
      if (measure) {
        const set = scores[measure]!;
        const before = state[measure];
        const beaten = before !== null && set.value > before.value;
        records.set(item.key, {
          labels: beaten ? [STRENGTH_LABELS[measure]] : [],
          strength: { measure, set, before },
        });
      }
      state.relative = better(state.relative, scores.relative);
      state.estimate = better(state.estimate, scores.estimate);
    }
    result.set(movement.key, records);
  }
  return result;
}

/**
 * The history's bests, kept for the same history, measurements and older bests. A live workout
 * works its records out again on every change to a set; only its own sets need checking again.
 */
const historyCache = new WeakMap<
  TrackedWorkout[],
  WeakMap<BodyMeasurement[], WeakMap<object, Map<string, ReadonlyMap<string, RecordState>>>>
>();
const NO_OLDER_HISTORY = {};
const HISTORY_CACHE_SIZE = 8;

function cachedHistoryStates(
  historicalWorkouts: TrackedWorkout[],
  measurements: BodyMeasurement[],
  olderHistory: Map<string, ExerciseHistoryBaseline> | null | undefined,
  /** Everything else the bests depend on: the scope, workout, date and kinds of load. */
  key: string,
  work: () => ReadonlyMap<string, RecordState>,
): ReadonlyMap<string, RecordState> {
  let byMeasurements = historyCache.get(historicalWorkouts);
  if (!byMeasurements) historyCache.set(historicalWorkouts, (byMeasurements = new WeakMap()));
  let byOlder = byMeasurements.get(measurements);
  if (!byOlder) byMeasurements.set(measurements, (byOlder = new WeakMap()));
  const olderKey = olderHistory ?? NO_OLDER_HISTORY;
  let byKey = byOlder.get(olderKey);
  if (!byKey) byOlder.set(olderKey, (byKey = new Map()));
  let states = byKey.get(key);
  if (!states) {
    states = work();
    if (byKey.size >= HISTORY_CACHE_SIZE) byKey.delete(byKey.keys().next().value!);
    byKey.set(key, states);
  }
  return states;
}

function draftPrRecords(
  movements: DraftMovement[],
  historicalWorkouts: TrackedWorkout[],
  excludedWorkoutId: string | null,
  workoutDate: string,
  olderHistory: Map<string, ExerciseHistoryBaseline> | null | undefined,
  bodyweightAt: BodyweightAt,
  loadKinds: LoadKinds,
  factors: MachineFactors,
): RecordRun {
  return draftRun(
    movements,
    historyStates(
      historicalWorkouts,
      excludedWorkoutId,
      workoutDate,
      olderHistory,
      bodyweightAt,
      loadKinds,
      factors,
    ),
    workoutDate,
    bodyweightAt,
    factors,
  );
}

const labelsOf = (run: RecordRun) =>
  new Map(
    [...run].map(([movementKey, records]) => [
      movementKey,
      new Map(
        [...records]
          .filter(([, record]) => record.labels.length)
          .map(([setKey, record]) => [setKey, record.labels]),
      ),
    ]),
  );

/** Each logged set's records against everything before it: labels by set key, by movement key. */
export function calculateDraftPrs(
  movements: DraftMovement[],
  historicalWorkouts: TrackedWorkout[],
  excludedWorkoutId: string | null,
  workoutDate: string,
  /** History older than `historicalWorkouts`, condensed per exercise by the server. */
  olderHistory?: Map<string, ExerciseHistoryBaseline> | null,
  measurements: BodyMeasurement[] = [],
  factors: MachineFactors = NO_FACTORS,
): Map<string, Map<string, string[]>> {
  return labelsOf(
    draftPrRecords(
      movements,
      historicalWorkouts,
      excludedWorkoutId,
      workoutDate,
      olderHistory,
      bodyweightLookup(measurements),
      exerciseLoadKinds(movements, historicalWorkouts),
      factors,
    ),
  );
}

/** The exercises whose sets lift the body, by id; the others' weights count as logged. */
type LoadKinds = ReadonlyMap<string, LoadKind>;
const historyLoadKinds = new WeakMap<TrackedWorkout[], LoadKinds>();

function exerciseLoadKinds(movements: DraftMovement[], workouts: TrackedWorkout[]): LoadKinds {
  const add = (kinds: Map<string, LoadKind>, exercise: Exercise) => {
    const kind = loadKind(exercise);
    if (kind !== 'plain') kinds.set(exercise.id, kind);
  };
  let fromHistory = historyLoadKinds.get(workouts);
  if (!fromHistory) {
    const found = new Map<string, LoadKind>();
    for (const workout of workouts)
      for (const movement of workout.movements) add(found, movement.exercise);
    historyLoadKinds.set(workouts, (fromHistory = found));
  }
  const kinds = new Map(fromHistory);
  for (const movement of movements) add(kinds, movement.exercise);
  return kinds;
}

export type RecordScope = 'all_time' | 'fresh_start' | 'block';
const SCOPE_PREFIX: Record<RecordScope, string> = {
  all_time: 'All time',
  fresh_start: 'Fresh start',
  block: 'Block',
};

/** The runs a live workout's records come from: all time, its fresh start and its block. */
export function scopedRuns(
  movements: DraftMovement[],
  historicalWorkouts: TrackedWorkout[],
  excludedWorkoutId: string | null,
  workoutDate: string,
  olderHistory: Map<string, ExerciseHistoryBaseline> | null | undefined,
  blocks: TrainingBlock[],
  measurements: BodyMeasurement[],
  freshStarts: string[] = [],
  factors: MachineFactors = NO_FACTORS,
): Array<{ scope: RecordScope; name: string | null; run: RecordRun }> {
  const loadKinds = exerciseLoadKinds(movements, historicalWorkouts);
  const bodyweightAt = bodyweightLookup(measurements);
  const loadKey = [...loadKinds].map((entry) => entry.join(':')).sort();
  const factorKey = [...factors];
  const since = (
    start: string | null,
    end: string | null | undefined,
    bestOf: ((baseline: ExerciseHistoryBaseline) => HistoryBest | null | undefined) | null,
    /** Names the scope, for the cache: its bests depend on nothing else besides the inputs. */
    scopeKey: string,
  ) => {
    const history = cachedHistoryStates(
      historicalWorkouts,
      measurements,
      olderHistory,
      JSON.stringify([
        scopeKey,
        start,
        end ?? null,
        excludedWorkoutId,
        workoutDate,
        loadKey,
        factorKey,
      ]),
      () => {
        let older = olderHistory;
        if (bestOf) {
          const scopedOlder = new Map<string, ExerciseHistoryBaseline>();
          for (const [id, baseline] of olderHistory ?? []) {
            const best = bestOf(baseline);
            // Fields a scope leaves out (an older server's) must not fall back to all-time bests.
            if (best)
              scopedOlder.set(id, {
                ...baseline,
                strength_best: null,
                estimate_best: null,
                ...best,
              });
          }
          older = scopedOlder;
        }
        return historyStates(
          start
            ? historicalWorkouts.filter(
                (workout) => workout.workout_date >= start && (!end || workout.workout_date < end),
              )
            : historicalWorkouts,
          excludedWorkoutId,
          workoutDate,
          older,
          bodyweightAt,
          loadKinds,
          factors,
        );
      },
    );
    return draftRun(movements, history, workoutDate, bodyweightAt, factors);
  };
  const runs: Array<{ scope: RecordScope; name: string | null; run: RecordRun }> = [
    { scope: 'all_time', name: null, run: since(null, null, null, 'all_time') },
  ];
  const fresh = freshStartOn(freshStarts, workoutDate);
  if (fresh)
    runs.push({
      scope: 'fresh_start',
      name: null,
      run: since(
        fresh.start,
        fresh.end,
        (baseline) => baseline.fresh_start_bests?.find((item) => item.start_date === fresh.start),
        'fresh_start',
      ),
    });
  const block = blockOn(blocks, workoutDate);
  if (block)
    runs.push({
      scope: 'block',
      name: block.name,
      run: since(
        block.start_date,
        block.end_date,
        (baseline) => baseline.block_bests?.find((item) => item.block_id === block.id),
        `block:${block.id}`,
      ),
    });
  return runs;
}

/**
 * Each logged set's records, all time and within the current fresh start and training block,
 * each named once by its broadest scope: "All time relative strength PR", "Block distance PR".
 */
export function calculateScopedDraftPrs(
  movements: DraftMovement[],
  historicalWorkouts: TrackedWorkout[],
  excludedWorkoutId: string | null,
  workoutDate: string,
  olderHistory: Map<string, ExerciseHistoryBaseline> | null | undefined,
  blocks: TrainingBlock[],
  measurements: BodyMeasurement[] = [],
  /** The account's fresh starts, oldest first; each forms a PR baseline until the next. */
  freshStarts: string[] = [],
  /** From `machineFactorsOf`, for exercises that normalise their machines' weights. */
  factors: MachineFactors = NO_FACTORS,
): DraftPrBadges {
  const runs = scopedRuns(
    movements,
    historicalWorkouts,
    excludedWorkoutId,
    workoutDate,
    olderHistory,
    blocks,
    measurements,
    freshStarts,
    factors,
  );
  const lower = (label: string) => `${label.charAt(0).toLowerCase()}${label.slice(1)}`;
  return new Map(
    movements.map((movement) => {
      const badges = new Map<string, string[]>();
      for (const item of movement.sets) {
        const named = new Set<string>();
        const labels: string[] = [];
        for (const { scope, run } of runs) {
          for (const label of run.get(movement.key)?.get(item.key)?.labels ?? []) {
            if (named.has(label)) continue;
            named.add(label);
            labels.push(`${SCOPE_PREFIX[scope]} ${lower(label)}`);
          }
        }
        if (labels.length) badges.set(item.key, labels);
      }
      return [movement.key, badges];
    }),
  );
}

/** What a record set's details popup shows. */
export interface PrDetail {
  /** The badge's name, such as "All time PR". */
  title: string;
  /** The exercise and set, such as "Leg Extension · 117 kg × 13". */
  subtitle: string;
  /**
   * Each row's value. A best also has the set behind it ("90 kg × 10") and when it was done
   * ("Sat 28 Nov · 5 days ago").
   */
  rows: Array<{ label: string; value: string; detail?: string; when?: string }>;
}

/**
 * The details of one live set's records, for the popup its badge opens: the set's estimated 1RM
 * and bodyweight, and the best it beat. Null when the set holds no record.
 */
export function draftPrDetail(
  movements: DraftMovement[],
  historicalWorkouts: TrackedWorkout[],
  excludedWorkoutId: string | null,
  workoutDate: string,
  olderHistory: Map<string, ExerciseHistoryBaseline> | null | undefined,
  blocks: TrainingBlock[],
  measurements: BodyMeasurement[],
  freshStarts: string[] | undefined,
  movementKey: string,
  setKey: string,
  unit: WeightUnit,
  factors: MachineFactors = NO_FACTORS,
): PrDetail | null {
  const movement = movements.find((item) => item.key === movementKey);
  const item = movement?.sets.find((set) => set.key === setKey);
  const labels = calculateScopedDraftPrs(
    movements,
    historicalWorkouts,
    excludedWorkoutId,
    workoutDate,
    olderHistory,
    blocks,
    measurements,
    freshStarts,
    factors,
  )
    .get(movementKey)
    ?.get(setKey);
  if (!movement || !item || !labels?.length) return null;
  const title = prBadgeLabel(labels);
  if (movement.exercise.kind === 'cardio') {
    return {
      title,
      subtitle: `${movement.exercise.name} · ${cardioSetSummary(item.duration_seconds, item.distance_km)}`,
      rows: labels.map((label) => ({ label, value: '' })),
    };
  }
  const runs = scopedRuns(
    movements,
    historicalWorkouts,
    excludedWorkoutId,
    workoutDate,
    olderHistory,
    blocks,
    measurements,
    freshStarts,
    factors,
  ).flatMap(({ scope, name, run }) => {
    const record = run.get(movementKey)?.get(setKey);
    return record?.strength ? [{ scope, name, record, check: record.strength }] : [];
  });
  const check = runs[0]?.check;
  if (!check) return null;
  const { set, measure } = check;
  const kind = loadKind(movement.exercise);
  const weight = (kg: number) => formatWeight(kg, unit);
  // Estimates read to one decimal: 126.7 kg rather than 126.67 kg.
  const estimate = (kg: number) => formatWeight(kg, unit, 1);
  const score = (best: PrSet) =>
    measure === 'relative' ? `${best.value.toFixed(2)}× BW` : estimate(best.value);
  const when = (date: string) => {
    const days = daysBetween(date, workoutDate);
    if (days <= 0) return 'Today';
    return `${shortDate(date)} · ${days === 1 ? 'yesterday' : `${days} days ago`}`;
  };
  const describe = (best: PrSet) => ({
    value: score(best),
    detail: loadAndReps(kind, best.weightKg, best.reps, unit),
    when: when(best.date),
  });
  const rows: PrDetail['rows'] = [];
  if (kind !== 'plain' && set.bodyweightKg != null)
    rows.push({
      label: 'Load',
      value:
        kind === 'help'
          ? `${weight(set.bodyweightKg)} body − ${weight(set.weightKg)} help`
          : `${weight(set.bodyweightKg)} body${set.weightKg ? ` + ${weight(set.weightKg)}` : ''}`,
    });
  rows.push({ label: 'Estimated 1RM', value: estimate(set.estimateKg) });
  rows.push({
    label: 'Bodyweight',
    value: set.bodyweightKg == null ? 'Not logged' : weight(set.bodyweightKg),
  });
  if (measure === 'relative') rows.push({ label: 'Strength for size', value: score(set) });
  const beaten = runs.find(({ record }) => record.labels.length);
  if (beaten?.check.before) {
    const where =
      beaten.scope === 'all_time'
        ? 'Previous best'
        : beaten.scope === 'fresh_start'
          ? 'Fresh start best'
          : `${beaten.name ?? 'Block'} best`;
    rows.push({ label: where, ...describe(beaten.check.before) });
  }
  const allTime = runs.find(({ scope }) => scope === 'all_time');
  if (beaten && beaten.scope !== 'all_time' && allTime?.check.before)
    rows.push({ label: 'All time best', ...describe(allTime.check.before) });
  return {
    title,
    subtitle: `${movement.exercise.name} · ${loadAndReps(kind, set.weightKg, item.reps, unit)}`,
    rows,
  };
}

/** "60 kg × 8", or "12 reps" with no weight added; help is said even at 0 kg, as less is better. */
const loadAndReps = (kind: LoadKind, weightKg: number, reps: number | null, unit: WeightUnit) =>
  weightKg || kind === 'help' ? `${formatWeight(weightKg, unit)} × ${reps}` : `${reps} reps`;

/** A record set just logged in the live workout, for its celebrate toast. */
export type PrToastEntry = { exercise: string; labels: string[] } & (
  | {
      reps: number;
      weightKg: number;
      /** The weight is help on an assisted exercise, not load. */
      help?: boolean;
      bodyweightKg?: number | null;
      /** The set's estimated 1RM / bodyweight, said when it is a relative strength record. */
      strengthForSize?: number | null;
      /** The set's estimated 1RM in kg, said when it is an estimated 1RM record. */
      estimateKg?: number | null;
    }
  /** A cardio set, described by what it covered, such as “7.2 km in 36:00”. */
  | { summary: string }
);

/** The celebrate toast's lines: which records the set beat, then the set itself. */
export function prToastLines(entries: PrToastEntry[], weightUnit: WeightUnit) {
  return entries.map((entry) => {
    if ('summary' in entry)
      return {
        title: entry.labels.join(' + '),
        detail: [entry.exercise, entry.summary].filter(Boolean).join(' · '),
      };
    const context =
      entry.strengthForSize != null &&
      entry.bodyweightKg != null &&
      entry.labels.some(isRelativeStrengthLabel)
        ? strengthForSizeContext(entry.strengthForSize, entry.bodyweightKg, weightUnit)
        : entry.estimateKg != null && entry.labels.some(isEstimateLabel)
          ? `Est. 1RM ${formatWeight(entry.estimateKg, weightUnit, 1)}`
          : entry.bodyweightKg != null
            ? bodyweightContext(
                entry.weightKg,
                entry.bodyweightKg,
                weightUnit,
                entry.help ? 'help' : 'plain',
              )
            : '';
    return {
      title: prBadgeLabel(entry.labels),
      detail:
        `${entry.exercise} · ${entry.reps} reps` +
        (entry.help
          ? ` with ${formatWeight(entry.weightKg, weightUnit)} help`
          : entry.weightKg
            ? ` at ${formatWeight(entry.weightKg, weightUnit)}`
            : '') +
        (context ? ` · ${context}` : ''),
    };
  });
}

const isRelativeStrengthLabel = (label: string) => /relative strength pr$/i.test(label);
const isEstimateLabel = (label: string) => /estimated 1rm pr$/i.test(label);

/** What a relative strength record compares: "Est. 1RM 1.80× BW · at 84.6 kg BW". */
export function strengthForSizeContext(ratio: number, bodyweight: number, unit: WeightUnit) {
  return `Est. 1RM ${ratio.toFixed(2)}× BW · at ${formatWeight(bodyweight, unit)} BW`;
}

/** A live workout's record badges: labels by set key, by movement key. */
export type DraftPrBadges = Map<string, Map<string, string[]>>;

/** Identifies a celebrated set's records, so the same ones never celebrate twice. */
export function prSignature(
  exerciseId: string,
  item: WorkoutSetInput & { key: string },
  labels: string[],
) {
  return `${exerciseId}:${item.key}:${labels.join(',')}:${item.weight_kg}:${item.reps}:${item.duration_seconds}:${item.distance_km}`;
}

/** Which sets have been seen ticked, and which records have already been celebrated. */
export interface PrCelebrations {
  completedSetKeys: Set<string>;
  celebrated: Set<string>;
}

/** The records a workout opens with are never celebrated again: only new ones are. */
export function initialPrCelebrations(
  movements: DraftMovement[],
  badges: DraftPrBadges,
): PrCelebrations {
  return {
    completedSetKeys: new Set(
      movements.flatMap((movement) =>
        movement.sets.filter((item) => item.completed).map((item) => item.key),
      ),
    ),
    celebrated: new Set(
      movements.flatMap((movement) =>
        movement.sets.flatMap((item) => {
          const labels = badges.get(movement.key)?.get(item.key);
          return item.completed && labels ? [prSignature(movement.exercise.id, item, labels)] : [];
        }),
      ),
    ),
  };
}

/**
 * The record sets just ticked that have not been celebrated yet, for the celebrate toast, and
 * the state to compare the next change with. `bodyweightFor` gives a set's bodyweight on the
 * workout's day.
 */
export function newPrCelebrations(
  movements: DraftMovement[],
  badges: DraftPrBadges,
  previous: PrCelebrations,
  bodyweightFor: (recorded: number | null | undefined) => number | null,
): { entries: PrToastEntry[]; next: PrCelebrations } {
  const completedSetKeys = new Set<string>();
  const celebrated = new Set(previous.celebrated);
  const entries: PrToastEntry[] = [];
  for (const movement of movements) {
    const kind = loadKind(movement.exercise);
    for (const item of movement.sets) {
      if (!item.completed) continue;
      completedSetKeys.add(item.key);
      const labels = badges.get(movement.key)?.get(item.key);
      if (previous.completedSetKeys.has(item.key) || !labels) continue;
      const signature = prSignature(movement.exercise.id, item, labels);
      if (celebrated.has(signature)) continue;
      celebrated.add(signature);
      entries.push(
        movement.exercise.kind === 'cardio'
          ? {
              exercise: movement.exercise.name,
              labels,
              summary: cardioSetSummary(item.duration_seconds, item.distance_km),
            }
          : {
              exercise: movement.exercise.name,
              labels,
              reps: item.reps!,
              weightKg: item.weight_kg ?? 0,
              ...(kind === 'help' && { help: true }),
              bodyweightKg: bodyweightFor(item.bodyweight_kg),
              strengthForSize: strengthForSize(
                countedWeight(kind, item.weight_kg),
                item.reps,
                bodyweightFor(item.bodyweight_kg),
                kind !== 'plain',
              ),
              estimateKg: estimatedMax(countedWeight(kind, item.weight_kg), item.reps),
            },
      );
    }
  }
  return { entries, next: { completedSetKeys, celebrated } };
}

const BADGE_SCOPES = Object.values(SCOPE_PREFIX);

/** The short badge a record set shows: its broadest scope, "All time PR" or "Block PR". */
export function prBadgeLabel(labels: string[]): string {
  const scope = BADGE_SCOPES.find((name) => labels.some((label) => label.startsWith(name)));
  return scope ? `${scope} PR` : 'PR';
}

/** Whether a live set's records include an all-time PR rather than only a block or fresh-start PR. */
export function isAllTimePr(labels: string[]): boolean {
  return labels.some((label) => label.startsWith(SCOPE_PREFIX.all_time));
}
