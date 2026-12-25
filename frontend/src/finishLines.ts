import { activeRoutineWithout } from './routineRepRange';
import { cardioSetSummary, isCardioRecordEligible } from './cardioRecords';
import { countedWeight, loadKind, strengthForSize, type LoadKind } from './relativeStrength';
import { blockOn, freshStartOn } from './trainingBlocks';
import { daysBetween, shortDate } from './trainingSummary';
import type { FinishSummary } from './finishSummary';
import type { NextReward } from './nextReward';
import type {
  BodyMeasurement,
  Exercise,
  ExerciseHistoryBaseline,
  PersonalRecord,
  ProfileBorder,
  Routine,
  TrackedSet,
  TrackedWorkout,
  TrainingBlock,
  WorkoutHistorySummary,
} from './types';
import { formatWeight, type WeightUnit } from './weightUnits';
import type { WorkoutDraftMovement } from './workoutMovements';
import { loggedSetsLabel, warmupsLabel } from './workoutSetCounts';
import {
  isStrengthPrEligible,
  prWeight,
  scopedRuns,
  setMachineId,
  type MachineFactors,
  type PrSet,
  type RecordScope,
  type StrengthCheck,
} from './workoutPr';

// What the finished-workout pop-up says besides its figures: one greeting, the lifts that got
// better, and one thing to do next. All of it is worked out on the device as the workout is
// handed over, so it is there at once and without signal. The server's records only correct a
// line where it stands: they never add one, so nothing moves.

/** The lifts shown by name; the rest are counted. */
export const FINISH_LIFTS_SHOWN = 3;
/** Days without a workout before the next one says "Welcome back". */
const AWAY_DAYS = 14;

/** `since`: a record against the days this device has, which may not be the best ever. */
export type FinishScope = RecordScope | 'since';

/** A set as its line says it. */
interface FinishSet {
  weightKg: number;
  reps: number;
  /** Lifted on another machine, so its weight is converted to this one's. */
  about?: boolean;
}

/** One lift that got better. */
export interface FinishLift {
  exerciseId: string;
  name: string;
  /**
   * `record`: a personal record. `heaviest`: more weight than ever, which is news but no record.
   * `best`: the day's best set, once the server says it was no record after all.
   */
  kind: 'record' | 'heaviest' | 'best';
  /** Corrected by the server's records; said in few words, so the row keeps its height. */
  checked?: true;
  scope: FinishScope;
  /** The first day this device has, for the `since` scope. */
  since?: string;
  load: LoadKind;
  /** The set behind a strength line. */
  set?: FinishSet;
  /** The best set before this workout that it beat; absent when there is none to name. */
  beat?: FinishSet;
  /** A record only because the body weighs less: the lift itself is no better than before. */
  forBodyweight?: boolean;
  /** A cardio line's set, such as "7.2 km in 36:00", and what was best about it. */
  cardio?: { summary: string; best: string };
}

/** The one thing worth doing next, if there is one. */
export type FinishTip =
  | { kind: 'machines'; exerciseId: string; exerciseName: string }
  | {
      kind: 'range';
      exerciseId: string;
      exerciseName: string;
      weightKg: number;
      reps: number;
      routineId: string;
    };

export interface FinishNews {
  greeting: 'first' | 'back' | null;
  /** The lines in order: the first few are named, the rest counted. */
  lifts: FinishLift[];
  tip: FinishTip | null;
  /** The next reward, which this workout brought near. Said only by `shownReward`. */
  reward?: NextReward | null;
}

/** What the app shell knows as the logger hands a workout over, for the logger to describe it. */
export interface FinishContext {
  summary: FinishSummary;
  /** Workouts on this device, those still waiting to send included. */
  workouts: TrackedWorkout[];
  /** The log's totals, or null while they have not loaded. */
  history: WorkoutHistorySummary | null;
  /** The first day in `workouts` when there may be older ones, else null. */
  olderBefore: string | null;
  /** The kept Collection's borders from before this workout; null when they may be behind. */
  borders: ProfileBorder[] | null;
  today: string;
}
/** Worked out by the logger, which has the sets and the history they are compared with. */
export type DescribeFinish = (context: FinishContext) => FinishNews;

type SavedRecord = Pick<PersonalRecord, 'id' | 'exercise_id' | 'scope'>;

export interface FinishLiftsInput {
  movements: WorkoutDraftMovement[];
  /** Workouts on this device, those still waiting to send included. */
  workouts: TrackedWorkout[];
  /** The saved workout these sets continue. What it already held is no news. */
  resumedWorkoutId: string | null;
  workoutDate: string;
  olderHistory: Map<string, ExerciseHistoryBaseline> | null;
  /** The first day on this device when older training exists that it does not know, else null. */
  unknownBefore: string | null;
  blocks: TrainingBlock[];
  measurements: BodyMeasurement[];
  freshStarts?: string[];
  factors?: MachineFactors;
}

const setKeyOf = (exerciseId: string, item: WorkoutDraftMovement['sets'][number]) =>
  JSON.stringify([
    exerciseId,
    item.weight_kg ?? null,
    item.reps ?? null,
    item.duration_seconds ?? null,
    item.distance_km ?? null,
  ]);

/** Whether a set is one that records are worked out from. */
const canBeRecord = (item: WorkoutDraftMovement['sets'][number], exercise: Exercise) =>
  exercise.kind === 'cardio'
    ? isCardioRecordEligible(item)
    : isStrengthPrEligible(item, loadKind(exercise));

const CARDIO_BEST: Record<string, string> = { 'Distance PR': 'farthest', 'Duration PR': 'longest' };
/** The one of a cardio set's records to name, and how: "farthest" before "longest", then a pace. */
function cardioBest(labels: string[]): string {
  const named = Object.keys(CARDIO_BEST).find((label) => labels.includes(label));
  return named ? CARDIO_BEST[named] : labels.at(-1)!.replace(/^Fastest/, 'fastest');
}

/** Whether a set lifts more than an earlier one would at the same body weight. */
function liftsMore(set: PrSet, before: PrSet, load: LoadKind): boolean {
  if (set.bodyweightKg == null) return true;
  const score = ({ weightKg, reps, factor }: PrSet) =>
    strengthForSize(
      (countedWeight(load, weightKg) ?? 0) * factor,
      reps,
      set.bodyweightKg,
      load !== 'plain',
    ) ?? 0;
  return score(set) > score(before);
}

/** The lifts that got better in this workout, best news first. */
export function finishLifts(input: FinishLiftsInput): FinishLift[] {
  const { movements, workouts, resumedWorkoutId, workoutDate, olderHistory, unknownBefore } = input;
  // A day before the ones this device has: there is nothing to compare it with.
  if (unknownBefore && workoutDate < unknownBefore) return [];
  const starts = {
    all_time: null,
    fresh_start: freshStartOn(input.freshStarts ?? [], workoutDate)?.start,
    block: blockOn(input.blocks, workoutDate)?.start_date,
  };
  const runs = scopedRuns(
    movements,
    workouts,
    resumedWorkoutId,
    workoutDate,
    olderHistory,
    input.blocks,
    input.measurements,
    input.freshStarts,
    input.factors,
  );
  // The sets a resumed workout was already judged by. One that was a warm-up, a drop set, missed or
  // not ticked said nothing then, so the same numbers can still be news. So can the same numbers
  // on a machine that counts for more than the one they were lifted on.
  const said = new Map<string, number>();
  const counted = (exercise: Exercise, machineId: string | null | undefined) =>
    ((machineId && input.factors?.get(exercise.id)?.[machineId]) || 1) *
    (loadKind(exercise) === 'help' ? -1 : 1);
  const resumed = workouts.find((workout) => workout.id === resumedWorkoutId);
  for (const { exercise, sets } of resumed?.movements ?? []) {
    for (const saved of sets) {
      const item = { ...saved, key: '' };
      if (!canBeRecord(item, exercise)) continue;
      const key = setKeyOf(exercise.id, item);
      said.set(
        key,
        Math.max(said.get(key) ?? -Infinity, counted(exercise, saved.machine_photo_id)),
      );
    }
  }
  const isNews = (movement: WorkoutDraftMovement, item: WorkoutDraftMovement['sets'][number]) => {
    const { exercise } = movement;
    if (!canBeRecord(item, exercise)) return false;
    const before = said.get(setKeyOf(exercise.id, item));
    return before === undefined || counted(exercise, setMachineId(movement, item)) > before;
  };
  const byExercise = new Map<string, WorkoutDraftMovement[]>();
  for (const movement of movements) {
    const { id } = movement.exercise;
    byExercise.set(id, [...(byExercise.get(id) ?? []), movement]);
  }

  const lines: { rank: number; lift: FinishLift }[] = [];
  for (const [exerciseId, own] of byExercise) {
    const { exercise } = own[0];
    const load = loadKind(exercise);
    const sets = own.flatMap((movement) =>
      movement.sets.map((item) => ({
        movement,
        item,
        isNew: isNews(movement, item),
      })),
    );
    const base = { exerciseId, name: exercise.name, load };
    let found = false;
    for (const [index, { scope: runScope, run }] of runs.entries()) {
      // A block or fresh start that began before those days is only partly known.
      if (unknownBefore && (starts[runScope] ?? unknownBefore) < unknownBefore) continue;
      const checked = sets.map((entry) => ({
        ...entry,
        record: run.get(entry.movement.key)?.get(entry.item.key),
      }));
      const records = checked.filter(({ isNew, record }) => isNew && record?.labels.length);
      if (!records.length) continue;
      const scope: FinishScope = runScope === 'all_time' && unknownBefore ? 'since' : runScope;
      const at = { scope, ...(scope === 'since' && { since: unknownBefore! }) };
      if (exercise.kind === 'cardio') {
        const best = records.at(-1)!;
        const { duration_seconds: seconds, distance_km: distance } = best.item;
        lines.push({
          rank: index,
          lift: {
            ...base,
            kind: 'record',
            ...at,
            cardio: {
              summary: cardioSetSummary(seconds, distance),
              best: cardioBest(best.record!.labels),
            },
          },
        });
      } else {
        const best = records.reduce<StrengthCheck>(
          (top, { record }) =>
            record!.strength!.set.value > top.set.value ? record!.strength! : top,
          records[0].record!.strength!,
        );
        // What it had to beat when the workout started, not an earlier set of the same day.
        const before =
          checked.find(({ record }) => record?.strength?.measure === best.measure)?.record!
            .strength!.before ?? null;
        // Better than an earlier set of the same day says nothing about the days before.
        if (scope === 'since' && !before) continue;
        lines.push({
          rank: before ? index : runs.length,
          lift: {
            ...base,
            kind: 'record',
            ...at,
            set: { weightKg: best.set.weightKg, reps: best.set.reps },
            ...(before && {
              beat: {
                weightKg: (before.weightKg * before.factor) / best.set.factor,
                reps: before.reps,
                ...(before.factor !== best.set.factor && { about: true }),
              },
              ...(!liftsMore(best.set, before, load) && { forBodyweight: true }),
            }),
          },
        });
      }
      found = true;
      break;
    }
    if (found || exercise.kind !== 'strength') continue;
    const heaviest = heaviestYet(input, exercise, load, sets);
    if (heaviest)
      lines.push({
        rank: runs.length + 1,
        lift: { ...base, kind: 'heaviest', scope: 'all_time', set: heaviest },
      });
  }
  return lines.sort((left, right) => left.rank - right.rank).map(({ lift }) => lift);
}

/** A set with at least one repetition done, whatever it was logged as. */
const wasLifted = (item: WorkoutDraftMovement['sets'][number] | TrackedSet) =>
  item.completed && (item.reps ?? 0) > 0;

/**
 * The set with more weight than any before it, when that is certain: all of the exercise's
 * history is known, it was done before, and every set was on the same machine. A warm-up, a drop
 * set or a missed target earns no record, but its weight was lifted, so it counts here.
 */
function heaviestYet(
  { workouts, resumedWorkoutId, olderHistory, unknownBefore, factors }: FinishLiftsInput,
  exercise: Exercise,
  load: LoadKind,
  sets: {
    movement: WorkoutDraftMovement;
    item: WorkoutDraftMovement['sets'][number];
    isNew: boolean;
  }[],
): FinishSet | null {
  // A logged weight on an assisted lift is help: more of it is no heavier.
  if (load === 'help' || unknownBefore || factors?.has(exercise.id)) return null;
  const machines = new Set<string | null>();
  let top: (FinishSet & { isNew: boolean }) | null = null;
  let today = 0;
  for (const { movement, item, isNew } of sets) {
    if (!wasLifted(item)) continue;
    machines.add(setMachineId(movement, item));
    const weightKg = item.weight_kg ?? 0;
    today = Math.max(today, weightKg);
    if (!isStrengthPrEligible(item, load)) continue;
    const better =
      !top ||
      prWeight(weightKg) > prWeight(top.weightKg) ||
      (prWeight(weightKg) === prWeight(top.weightKg) && item.reps! > top.reps);
    if (better) top = { weightKg, reps: item.reps!, isNew };
  }
  if (!top?.isNew || prWeight(top.weightKg) < prWeight(today)) return null;
  let before = 0;
  for (const workout of workouts) {
    if (workout.id === resumedWorkoutId) continue;
    for (const movement of workout.movements) {
      if (movement.exercise.id !== exercise.id) continue;
      for (const item of movement.sets) {
        if (!wasLifted(item)) continue;
        machines.add(item.machine_photo_id ?? null);
        before = Math.max(before, item.weight_kg ?? 0);
      }
    }
  }
  const older = olderHistory?.get(exercise.id);
  if (older) {
    // Unknown in an answer from before 1.5.0.
    if (older.heaviest_weight_kg === undefined) return null;
    // Older sets come without their machine, so they only compare with sets on none.
    if (older.heaviest_weight_kg !== null && [...machines].some(Boolean)) return null;
    before = Math.max(before, older.heaviest_weight_kg ?? 0);
  }
  if (machines.size > 1 || before <= 0 || prWeight(top.weightKg) <= prWeight(before)) return null;
  return { weightKg: top.weightKg, reps: top.reps };
}

/**
 * One line of welcome, or none: the very first workout, or the first after two weeks away. Only
 * from a log that has loaded; a failed read says nothing about how much there is.
 */
export function finishGreeting({
  history,
  workouts,
  workoutDate,
  today,
  resumed,
}: {
  history: WorkoutHistorySummary | null;
  workouts: readonly Pick<TrackedWorkout, 'workout_date'>[];
  workoutDate: string;
  today: string;
  resumed: boolean;
}): FinishNews['greeting'] {
  if (!history || resumed) return null;
  const days = workouts.map((workout) => workout.workout_date);
  if (!history.total_workouts && !days.length) return 'first';
  if (history.last_workout_date) days.push(history.last_workout_date);
  const last = days.reduce((latest, day) => (day > latest ? day : latest), '');
  // A missed day filled in later is no return.
  return workoutDate === today && last && daysBetween(last, today) >= AWAY_DAYS ? 'back' : null;
}

/** The one step worth taking: comparing two machines first, then a rep range for a stuck lift. */
export function finishTip(
  summary: Pick<FinishSummary, 'machineChanges' | 'plateaus'>,
  exercises: readonly Exercise[],
  /** The active split's plan, once it has loaded. */
  routine: Routine | null,
): FinishTip | null {
  const change = summary.machineChanges.find(
    // Null while the machines are not compared yet; missing when the device does not know.
    ({ exerciseId }) =>
      exercises.find((exercise) => exercise.id === exerciseId)?.machine_factors === null,
  );
  if (change) return { kind: 'machines', ...change };
  const stuck = summary.plateaus.find(({ exerciseId }) =>
    activeRoutineWithout(routine, exerciseId),
  );
  return stuck && routine ? { kind: 'range', ...stuck, routineId: routine.id } : null;
}

/** The next reward, when the pop-up has no lift and no tip to show: one piece of news, never two. */
export const shownReward = (news: FinishNews | null | undefined): NextReward | null =>
  (news && !news.lifts.length && !news.tip && news.reward) || null;

const broadest = (records: SavedRecord[]): RecordScope =>
  (['all_time', 'fresh_start', 'block'] as const).find((scope) =>
    records.some((record) => (record.scope ?? 'all_time') === scope),
  )!;

/**
 * The lines once the server has worked out the workout's records: the same lines in the same
 * order, each corrected where the server knows better. `records` is absent until it has answered.
 */
export function checkedLifts(lifts: FinishLift[], records?: SavedRecord[]): FinishLift[] {
  if (!records) return lifts;
  return lifts.map((lift) => {
    const own = records.filter((record) => record.exercise_id === lift.exerciseId);
    if (!own.length) {
      // Still true of the days on this device, or of the weight; a record it is not.
      if (lift.kind !== 'record' || lift.scope === 'since') return lift;
      return { ...lift, kind: 'best', checked: true, beat: undefined, forBodyweight: undefined };
    }
    const scope = broadest(own);
    if (lift.kind === 'record' && lift.scope === scope) return lift;
    // The set it beat was the best of another span, so it is left out.
    return {
      ...lift,
      kind: 'record',
      checked: true,
      scope,
      beat: undefined,
      forBodyweight: undefined,
    };
  });
}

/** Whether a line has a trophy: a record against all of the history it is about. */
export const isRecordLine = (lift: FinishLift) => lift.kind === 'record' && lift.scope !== 'since';

/** What was logged besides the sets shown: "Plus 2 warm-ups and 1 cardio". */
export function finishSetsNote({
  sets,
  warmups = 0,
  cardio = 0,
}: Pick<FinishSummary, 'sets' | 'warmups' | 'cardio'>): string | null {
  const others = [
    warmups ? warmupsLabel(warmups) : null,
    // Without sets, the tile counts the cardio.
    sets && cardio ? loggedSetsLabel(0, cardio) : null,
  ].filter(Boolean);
  if (!others.length) return null;
  return `${sets || cardio ? 'Plus ' : ''}${others.join(' and ')}`;
}

const joined = (text: string) => text.replaceAll(' ', '\u00a0');

/** A set in one piece, such as "102.5 kg × 5", "12 reps", "+10 kg × 5" or "20 kg help × 8". */
function setText({ weightKg, reps, about }: FinishSet, load: LoadKind, unit: WeightUnit): string {
  if (load === 'body' && !weightKg) return joined(`${reps} ${reps === 1 ? 'rep' : 'reps'}`);
  const weight = `${load === 'body' ? '+' : ''}${formatWeight(weightKg, unit)}`;
  return joined(`${about ? '≈ ' : ''}${weight}${load === 'help' ? ' help' : ''} × ${reps}`);
}

/** Where a best holds, after "best" or "farthest": "in this block", "since 2 Oct". */
function spanText({ scope, since }: FinishLift): string {
  if (scope === 'block') return ' in this block';
  if (scope === 'fresh_start') return ' since your fresh start';
  // The weekday says nothing about a day months ago.
  return scope === 'since' && since
    ? ` since ${joined(shortDate(since).replace(/^\S+ /, ''))}`
    : '';
}

const CHECKED_BEST: Record<FinishScope, string> = {
  all_time: 'new best',
  fresh_start: 'fresh start best',
  block: 'block best',
  since: '',
};

/** A line's two halves, such as "102.5 kg × 5" and "beat 100 kg × 5". Lines break between them. */
export function finishLiftText(lift: FinishLift, unit: WeightUnit): [string, string] {
  const { cardio } = lift;
  const set = cardio ? joined(cardio.summary) : lift.set ? setText(lift.set, lift.load, unit) : '';
  if (lift.kind === 'best') return [set, 'best today'];
  if (lift.checked) return [set, CHECKED_BEST[lift.scope]];
  if (cardio) return [set, `${cardio.best}${spanText(lift) || ' yet'}`];
  if (lift.kind === 'heaviest') return [set, 'heaviest yet'];
  if (lift.forBodyweight) return [set, 'best for your body weight'];
  if (lift.scope !== 'all_time') return [set, `best${spanText(lift)}`];
  return [set, lift.beat ? `beat ${setText(lift.beat, lift.load, unit)}` : 'new best'];
}
