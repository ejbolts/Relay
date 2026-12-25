import { extraRepsText } from './extraReps';
import { SET_KINDS, setKindOf, setNumberLabels } from './setFieldValues';
import type { TrackedMovement, TrackedSet, TrackedWorkout, WorkoutSetInput } from './types';
import {
  isEnteredSet,
  isSavedDraft,
  isSavedSet,
  keepsName,
  keepsText,
  type ActiveWorkoutDraft,
  type StoredDraftMovement,
  type StoredDraftSet,
} from './workoutDraft';
import { formatWeight, type WeightUnit } from './weightUnits';

export interface WorkoutSyncDifference {
  key: string;
  label: string;
  local: string;
  remote: string;
}

/** "10 min", with the seconds unless there are none: two times that differ never read the same. */
function durationText(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return [minutes && `${minutes} min`, (rest || !minutes) && `${rest} sec`]
    .filter(Boolean)
    .join(' ');
}

/** A set as both devices would show it: weight × reps (or cardio), ticked or not. */
export function syncSetText(set: WorkoutSetInput | undefined, unit: WeightUnit): string {
  if (!set) return 'No set';
  const strength = [
    set.weight_kg != null ? formatWeight(set.weight_kg, unit) : null,
    set.reps != null ? `${set.reps} ${set.reps === 1 ? 'rep' : 'reps'}` : null,
  ].filter(Boolean);
  const cardio = [
    set.duration_seconds != null ? durationText(set.duration_seconds) : null,
    set.distance_km != null ? `${set.distance_km} km` : null,
  ].filter(Boolean);
  const extras = extraRepsText(set);
  const result = (strength.length ? strength.join(' × ') : cardio.join(' · ')) || '–';
  const text = extras ? `${result} ${extras}` : result;
  return set.completed ? `${text} ✓` : text;
}

const NBSP = '\u00a0';

/**
 * A set with everything logged in it, broken over lines only between values, never inside one.
 * Its kind is the label in front (`setLines`), so only a warm-up or drop set says that it failed.
 */
function fullSetText(set: WorkoutSetInput, unit: WeightUnit): string {
  const values = [
    syncSetText(set, unit),
    set.calories_kcal != null && `${set.calories_kcal} kcal`,
    set.average_heart_rate_bpm != null && `${set.average_heart_rate_bpm} bpm`,
    set.incline_percent != null && `${set.incline_percent}% incline`,
    set.steps_per_minute != null && `${set.steps_per_minute} spm`,
    set.speed_kph != null && `${set.speed_kph} km/h`,
    set.rpe != null && `RPE ${set.rpe}`,
    set.failed && setKindOf(set) !== 'failure' && 'failed',
  ]
    .filter(Boolean)
    .join(' · ')
    .replace(/ /g, NBSP)
    .replace(/(×|·)\u00a0/g, '$1 ');
  return set.notes?.trim() ? `${values} · ${set.notes.trim()}` : values;
}

interface LabelledSet<T extends WorkoutSetInput> {
  item: T;
  at: number;
  /** Its number in the logger, or its letter: W, D or A. */
  label: string;
}

/** The sets of an exercise, labelled as the logger does. */
function labelled<T extends WorkoutSetInput>(sets: T[]): LabelledSet<T>[] {
  const labels = setNumberLabels(sets);
  return sets.map((item, at) => ({ item, at, label: labels[at] }));
}

/** One line per set, equal working sets in a row on one: "Sets 1–3: 60 kg × 8 reps ✓". */
function setLines(sets: LabelledSet<WorkoutSetInput>[], unit: WeightUnit): string {
  const runs: { from: LabelledSet<WorkoutSetInput>; to: LabelledSet<WorkoutSetInput> }[] = [];
  const text = ({ item }: LabelledSet<WorkoutSetInput>) => fullSetText(item, unit);
  const isNumber = ({ item }: LabelledSet<WorkoutSetInput>) => setKindOf(item) === 'normal';
  for (const set of sets) {
    const last = runs.at(-1);
    if (last && last.to.at === set.at - 1 && isNumber(set) && isNumber(last.to))
      if (text(last.to) === text(set)) {
        last.to = set;
        continue;
      }
    runs.push({ from: set, to: set });
  }
  const name = (set: LabelledSet<WorkoutSetInput>) =>
    isNumber(set)
      ? `Set${NBSP}${set.label}`
      : SET_KINDS.find(({ kind }) => kind === setKindOf(set.item))!.label;
  return runs
    .map(({ from, to }) =>
      from === to
        ? `${name(from)}: ${text(from)}`
        : `Sets${NBSP}${from.label}–${to.label}: ${text(from)}`,
    )
    .join('\n');
}

/** An exercise in the open workout, and the one it is compared with in the finished workout. */
interface ExercisePair {
  movement: StoredDraftMovement;
  other: TrackedMovement | null;
  /** The sets only one of them has. */
  mine: LabelledSet<StoredDraftSet>[];
  theirs: LabelledSet<TrackedSet>[];
  /** How many sets are in both, and whether they are in the same order there. */
  shared: number;
  ordered: boolean;
}

function comparePair(movement: StoredDraftMovement, other: TrackedMovement | null): ExercisePair {
  const theirs = labelled(other?.sets ?? []);
  const found: number[] = [];
  const mine = labelled(movement.sets).filter(({ item }) => {
    if (!isEnteredSet(item)) return false;
    const same = theirs.findIndex((set) => isSavedSet(other!.exercise.kind, item, set.item));
    if (same < 0) return true;
    found.push(theirs.splice(same, 1)[0].at);
    return false;
  });
  const ordered = found.every((at, index) => !index || found[index - 1] < at);
  return { movement, other, mine, theirs, shared: found.length, ordered };
}

/** Pairs the exercises of both, those with the most sets in common first, then in their order. */
function pairExercises(open: ActiveWorkoutDraft, saved: TrackedMovement[]) {
  const left = new Set(saved);
  const pairs = new Map<StoredDraftMovement, ExercisePair>();
  const possible = open.movements
    .flatMap((movement) =>
      saved
        .filter((item) => item.exercise.id === movement.exerciseId)
        .map((other) => comparePair(movement, other)),
    )
    .sort((one, two) => two.shared - one.shared);
  for (const pair of possible)
    if (!pairs.has(pair.movement) && left.delete(pair.other!)) pairs.set(pair.movement, pair);
  return {
    pairs: open.movements.map((movement) => pairs.get(movement) ?? comparePair(movement, null)),
    left: [...left],
  };
}

interface OneSided {
  key: string;
  label: string;
  /** What the device that still has the workout open shows, empty when it has nothing here. */
  open: string;
  /** What the finished workout has instead. */
  saved: string;
}

/**
 * What only one side has when a workout has ended on one device and is still open on another:
 * compared with the workout as it was saved or, when this app doesn't have that, everything
 * entered in the open one.
 */
function endedDifferences(
  open: ActiveWorkoutDraft,
  saved: TrackedWorkout | null,
  exerciseName: (exerciseId: string) => string,
  unit: WeightUnit,
): { rows: OneSided[]; shared: boolean } {
  const rows: OneSided[] = [];
  const add = (key: string, label: string, mine: string, theirs: string) => {
    if (mine || theirs) rows.push({ key, label, open: mine, saved: theirs });
  };
  const text = (sets: LabelledSet<WorkoutSetInput>[]) => setLines(sets, unit);
  const ticked = <T extends WorkoutSetInput>(sets: LabelledSet<T>[]) =>
    sets.filter(({ item }) => item.completed);
  if (saved && !keepsName(open, saved)) add('name', 'Name', open.name.trim(), saved.name);
  const { pairs, left } = pairExercises(open, saved?.movements ?? []);
  const nameOf = ({ movement, other }: ExercisePair) =>
    other?.exercise.name ?? exerciseName(movement.exerciseId);
  for (const pair of pairs) {
    const { movement, other, mine, theirs } = pair;
    add(movement.key, nameOf(pair), text(mine), text(ticked(theirs)));
    if (!keepsText(movement.notes, other?.notes ?? null))
      add(
        `${movement.key}:notes`,
        `${nameOf(pair)} · note`,
        movement.notes.trim(),
        other?.notes ?? '',
      );
  }
  for (const { id, exercise, sets } of left)
    add(id, exercise.name, '', text(ticked(labelled(sets))));
  if (!keepsText(open.notes, saved?.notes ?? null))
    add('notes', 'Workout notes', open.notes.trim(), saved?.notes ?? '');
  if (saved && !rows.length && !isSavedDraft(open, saved)) {
    const mine = orderText(
      open.movements.map((item) => [exerciseName(item.exerciseId), item.supersetKey ?? null]),
    );
    const theirs = orderText(
      saved.movements.map((item) => [item.exercise.name, item.superset_group_id]),
    );
    if (mine !== theirs) add('order', 'Order and supersets', mine, theirs);
    for (const pair of pairs.filter(({ ordered }) => !ordered))
      add(
        `${pair.movement.key}:order`,
        `${nameOf(pair)} · set order`,
        text(labelled(pair.movement.sets).filter(({ item }) => isEnteredSet(item))),
        text(ticked(labelled(pair.other!.sets))),
      );
  }
  return { rows, shared: pairs.some((pair) => pair.shared > 0) };
}

/** Exercises in order, those of a superset joined by a plus: "Squat, Press + Curl". */
function orderText(movements: [name: string, superset: string | null][]): string {
  return movements
    .map(([name, superset], index) => {
      const before = movements[index - 1]?.[1];
      return `${index === 0 ? '' : superset && superset === before ? ' + ' : ', '}${name}`;
    })
    .join('');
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

/** The question about a workout that has ended on one device and is still open on another. */
export interface EndedWorkoutQuestion {
  /** What happened, around the workout's name. */
  before: string;
  after: string;
  /** What "Keep this device" does, in a sentence. */
  keep: string;
  /** What "Use other device" does. */
  other: string;
  /** What only one side has: an empty text where a side has nothing. */
  differences: WorkoutSyncDifference[];
  /** Headings over the two sides, and over one side when the other has nothing. */
  sides: Record<'local' | 'remote', { both: string; only: string }>;
}

/**
 * What to ask when one side has ended the workout, or null while both have one open. `saved` is
 * the finished workout, when this app has it.
 */
export function endedWorkoutQuestion(
  local: ActiveWorkoutDraft | null,
  remote: ActiveWorkoutDraft | null,
  saved: TrackedWorkout | null,
  exerciseName: (exerciseId: string) => string,
  unit: WeightUnit,
): EndedWorkoutQuestion | null {
  const open = local ?? remote;
  if (!open || (local && remote)) return null;
  const { rows, shared } = endedDifferences(open, saved, exerciseName, unit);
  const differences = rows.map(({ key, label, ...row }) =>
    local
      ? { key, label, local: row.open, remote: row.saved }
      : { key, label, local: row.saved, remote: row.open },
  );
  const listed = rows.some((row) => row.open);
  const resumed = Boolean(open.resumingWorkoutId);
  const only = saved ? 'Only on' : 'On';
  const finished = resumed
    ? { both: 'Saved workout', only: 'Only in the saved workout' }
    : { both: 'Finished workout', only: 'Only in the finished workout' };
  const here = { both: 'This device', only: `${only} this device` };
  const there = { both: 'Other device', only: `${only} the other device` };
  /** What closing the open one deletes, after "close it here" or "close it there too". */
  const deletes = (device: string) => {
    if (!listed) return '.';
    if (saved) return ` and delete what only ${device} has.`;
    return ` and delete ${resumed ? 'what the saved workout doesn’t have' : 'everything listed'}.`;
  };
  if (local) {
    const different = resumed
      ? ' has ended elsewhere, and the saved workout differs from this one.'
      : ' was finished elsewhere, and that version differs from this one.';
    // Without what the other device made of it, sets added there can't be listed, only named.
    const unread = (saved?.revision ?? 0) <= (open.resumingWorkoutRevision ?? 0);
    const replaced = unread
      ? ' and deletes anything added there'
      : rows.some((row) => row.saved)
        ? ' and deletes what only that one has'
        : '';
    return {
      before: '',
      after:
        saved && rows.length
          ? different
          : ' has ended elsewhere, but it’s still open on this device.',
      // A workout opened again stays the saved one; any other goes on under a session of its own.
      keep: resumed
        ? `carry on here. Finishing replaces the saved workout${replaced}.`
        : `carry on here as a separate workout.${shared ? ' Sets in both count twice.' : ''}`,
      other: `close it here${deletes('this device')}`,
      differences,
      sides: { local: here, remote: finished },
    };
  }
  return {
    before: 'You ended ',
    after: ' on this device, but it’s still open on another.',
    keep: `close it there too${deletes('that device')}`,
    other: `open it here again${listed ? ' with everything from that device' : ''}.`,
    differences,
    sides: { local: finished, remote: there },
  };
}

/**
 * Only what differs between this device's workout and the other device's, such as
 * "Barbell Row · set 1: 70 kg × 8 / 95 kg × 8", so choosing a version needs no comparing by eye.
 */
export function workoutSyncDifferences(
  local: ActiveWorkoutDraft | null,
  remote: ActiveWorkoutDraft | null,
  exerciseName: (exerciseId: string) => string,
  unit: WeightUnit,
): WorkoutSyncDifference[] {
  if (!local || !remote)
    return [
      {
        key: 'workout',
        label: 'Workout',
        local: local ? 'In progress' : 'Ended',
        remote: remote ? 'In progress' : 'Ended',
      },
      ...(endedWorkoutQuestion(local, remote, null, exerciseName, unit)?.differences ?? []).map(
        (row) => ({ ...row, local: row.local || 'Ended', remote: row.remote || 'Ended' }),
      ),
    ];
  const differences: WorkoutSyncDifference[] = [];
  const add = (key: string, label: string, mine: string, theirs: string) => {
    if (mine !== theirs) differences.push({ key, label, local: mine, remote: theirs });
  };
  add('name', 'Name', local.name.trim() || '–', remote.name.trim() || '–');
  const keys = [
    ...new Set([...local.movements, ...remote.movements].map((movement) => movement.key)),
  ];
  for (const key of keys) {
    const mine = local.movements.find((movement) => movement.key === key);
    const theirs = remote.movements.find((movement) => movement.key === key);
    const name = exerciseName((mine ?? theirs)!.exerciseId);
    if (!mine || !theirs) {
      const sets = (mine ?? theirs)!.sets.length;
      const added = `Added · ${sets} ${sets === 1 ? 'set' : 'sets'}`;
      add(key, name, mine ? added : 'Not added', theirs ? added : 'Not added');
      continue;
    }
    const count = Math.max(mine.sets.length, theirs.sets.length);
    for (let index = 0; index < count; index += 1) {
      const [left, right] = [mine.sets[index], theirs.sets[index]];
      add(
        `${key}:${index}`,
        `${name} · set ${index + 1}`,
        syncSetText(left, unit) + (left?.notes ? ` · ${left.notes}` : ''),
        syncSetText(right, unit) + (right?.notes ? ` · ${right.notes}` : ''),
      );
    }
    add(`${key}:notes`, `${name} · note`, mine.notes.trim() || '–', theirs.notes.trim() || '–');
  }
  add('notes', 'Workout notes', local.notes.trim() || '–', remote.notes.trim() || '–');
  return differences;
}
