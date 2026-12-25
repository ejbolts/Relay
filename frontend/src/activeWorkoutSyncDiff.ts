import { prettyDate } from './appShared';
import { machineSettingsLine } from './exerciseMachines';
import { extraRepsText } from './extraReps';
import { SET_KINDS, setKindOf, setNumberLabels } from './setFieldValues';
import type {
  MachineSetting,
  TrackedMovement,
  TrackedSet,
  TrackedWorkout,
  WorkoutSetInput,
  WorkoutType,
} from './types';
import { finalizeWorkoutIdentity, isAutomaticWorkoutName } from './workoutCategory';
import {
  isEnteredSet,
  isSavedSet,
  keepsName,
  keepsSettings,
  keepsSupersets,
  keepsText,
  keepsType,
  setMachineHere,
  setMachineThere,
  type ActiveWorkoutDraft,
  type StoredDraftMovement,
  type StoredDraftSet,
} from './workoutDraft';
import { effectiveWorkoutType } from './workoutTypes';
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

/** Values that break over lines only between each other, never inside one. */
const unbroken = (values: string) => values.replace(/ /g, NBSP).replace(/(×|·)\u00a0/g, '$1 ');

/**
 * A set with everything logged in it, broken over lines only between values, never inside one.
 * Its kind is the label in front (`setLines`), so only a warm-up or drop set says that it failed.
 */
function fullSetText(set: WorkoutSetInput, unit: WeightUnit): string {
  const parts = [
    syncSetText(set, unit),
    set.calories_kcal != null && `${set.calories_kcal} kcal`,
    set.average_heart_rate_bpm != null && `${set.average_heart_rate_bpm} bpm`,
    set.incline_percent != null && `${set.incline_percent}% incline`,
    set.steps_per_minute != null && `${set.steps_per_minute} spm`,
    set.speed_kph != null && `${set.speed_kph} km/h`,
    set.rpe != null && `RPE ${set.rpe}`,
    set.failed && setKindOf(set) !== 'failure' && 'failed',
  ];
  const values = unbroken(parts.filter(Boolean).join(' · '));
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
function setLines<T extends WorkoutSetInput>(
  sets: LabelledSet<T>[],
  textOf: (item: T) => string,
): string {
  const runs: { from: LabelledSet<T>; to: LabelledSet<T> }[] = [];
  const text = ({ item }: LabelledSet<T>) => textOf(item);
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
  /** The sets in both, in the order they have here, and whether they have it there too. */
  shared: [StoredDraftSet, TrackedSet][];
  ordered: boolean;
}

/** `replaces`: finishing the open one replaces the other, so a tick only there would be lost. */
function comparePair(
  movement: StoredDraftMovement,
  other: TrackedMovement | null,
  replaces: boolean,
): ExercisePair {
  const theirs = labelled(other?.sets ?? []);
  const found: LabelledSet<TrackedSet>[] = [];
  const shared: ExercisePair['shared'] = [];
  const mine = labelled(movement.sets).filter(({ item }) => {
    if (!isEnteredSet(item)) return false;
    const same = theirs.findIndex(
      (set) =>
        isSavedSet(other!.exercise.kind, item, set.item) &&
        (!replaces || item.completed || !set.item.completed),
    );
    if (same < 0) return true;
    found.push(...theirs.splice(same, 1));
    shared.push([item, found.at(-1)!.item]);
    return false;
  });
  const ordered = found.every(({ at }, index) => !index || found[index - 1].at < at);
  return { movement, other, mine, theirs, shared, ordered };
}

/** Pairs the exercises of both, those with the most sets in common first, then in their order. */
function pairExercises(open: ActiveWorkoutDraft, saved: TrackedMovement[], replaces: boolean) {
  const left = new Set(saved);
  const pairs = new Map<StoredDraftMovement, ExercisePair>();
  const possible = open.movements
    .flatMap((movement) =>
      saved
        .filter((item) => item.exercise.id === movement.exerciseId)
        .map((other) => comparePair(movement, other, replaces)),
    )
    .sort((one, two) => two.shared.length - one.shared.length);
  for (const pair of possible)
    if (!pairs.has(pair.movement) && left.delete(pair.other!)) pairs.set(pair.movement, pair);
  return {
    pairs: open.movements.map(
      (movement) => pairs.get(movement) ?? comparePair(movement, null, replaces),
    ),
    left: [...left],
  };
}

/** What the app knows by id beyond the two workouts themselves. */
export interface SyncQuestionNames {
  types?: WorkoutType[];
  /** The name of a saved machine, if the app has it. */
  machine?: (id: string) => string | undefined;
}

/** The machines of an exercise and its settings: "Leg press 2 · Seat 4", by set if it had several. */
function machineText<T extends WorkoutSetInput>(
  sets: LabelledSet<T>[],
  machineOf: (item: T) => string | null,
  settings: MachineSetting[] | undefined,
  nameOf: (id: string) => string,
): string {
  const ids = [...new Set(sets.map(({ item }) => machineOf(item)))];
  const noted = unbroken(machineSettingsLine(settings));
  if (ids.length > 1) {
    const name = (id: string | null) => (id === null ? 'No machine' : nameOf(id));
    return [setLines(sets, (item) => name(machineOf(item))), noted].filter(Boolean).join('\n');
  }
  return [ids[0] && nameOf(ids[0]), noted].filter(Boolean).join(' · ');
}

/** The machines one side's sets were done on, and the settings it noted for them. */
interface MachinesUsed {
  /** Of the sets both sides have, in the same order on both. */
  shared: (string | null)[];
  /** Of the sets only this side has. */
  alone: (string | null)[];
  settings: MachineSetting[] | undefined;
}

/** Whether a machine or setting recorded with the sets of `one` is missing in `two`. */
function losesMachine(one: MachinesUsed, two: MachinesUsed): boolean {
  if (!one.shared.length && !one.alone.length) return false;
  const known = [...two.shared, ...two.alone];
  return (
    one.shared.some((id, index) => id !== null && id !== two.shared[index]) ||
    one.alone.some((id) => id !== null && !known.includes(id)) ||
    !keepsSettings(one.settings, two.settings)
  );
}

/**
 * The machine and settings of both, or null when nothing recorded here is missing there or, if
 * finishing here `replaces` the other, there and not here.
 */
function machineDifference(
  { movement, other, mine, theirs, shared }: ExercisePair,
  replaces: boolean,
  names: SyncQuestionNames,
): { here: string; there: string } | null {
  if (!other) return null;
  const photos = other.machine_photos;
  const hereOf = (item: StoredDraftSet) => setMachineHere(item, movement, photos);
  const thereOf = (item: WorkoutSetInput) => setMachineThere(item, photos);
  const here = {
    shared: shared.map(([item]) => hereOf(item)),
    alone: mine.map(({ item }) => hereOf(item)),
    settings: movement.machineSettings,
  };
  const ticked = theirs.filter(({ item }) => item.completed);
  const there = {
    shared: shared.map(([, item]) => thereOf(item)),
    alone: ticked.map(({ item }) => thereOf(item)),
    settings: other.machine_settings,
  };
  if (!losesMachine(here, there) && !(replaces && losesMachine(there, here))) return null;
  const nameOf = (id: string) =>
    photos.find((photo) => photo.id === id)?.caption || names.machine?.(id) || 'A saved machine';
  const setsHere = labelled(movement.sets).filter(({ item }) => isEnteredSet(item));
  const setsThere = labelled(other.sets).filter(
    ({ item }) => !theirs.some((set) => set.item === item) || item.completed,
  );
  return {
    here: machineText(setsHere, hereOf, here.settings, nameOf),
    there: machineText(setsThere, thereOf, there.settings, nameOf),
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
 * entered in the open one. Finishing a workout opened again replaces the saved one, so then
 * whatever only that one has is listed too.
 */
function endedDifferences(
  open: ActiveWorkoutDraft,
  saved: TrackedWorkout | null,
  exerciseName: (exerciseId: string) => string,
  unit: WeightUnit,
  names: SyncQuestionNames,
): { rows: OneSided[]; shared: boolean } {
  const replaces = Boolean(open.resumingWorkoutId);
  const rows: OneSided[] = [];
  const add = (key: string, label: string, mine: string, theirs: string) => {
    if (mine || theirs) rows.push({ key, label, open: mine, saved: theirs });
  };
  const addNote = (key: string, label: string, mine: string, theirs: string | null) => {
    if (!keepsText(mine, theirs) || (replaces && !mine.trim() && theirs))
      add(key, label, mine.trim(), theirs ?? '');
  };
  const text = (sets: LabelledSet<WorkoutSetInput>[]) =>
    setLines(sets, (item) => fullSetText(item, unit));
  /** Sets there that count: ticked, or with a note that finishing here would delete. */
  const counted = <T extends WorkoutSetInput>(sets: LabelledSet<T>[]) =>
    sets.filter(({ item }) => item.completed || (replaces && item.notes?.trim()));
  if (saved) {
    const typeName = (workout: Parameters<typeof effectiveWorkoutType>[0]) =>
      effectiveWorkoutType(workout, names.types).name;
    const { category, workoutTypeId: workout_type_id } = open;
    const here = finalizeWorkoutIdentity(
      saved.movements.map((movement) => movement.exercise),
      category,
      open.name,
      false,
      workout_type_id ? { name: typeName({ category, workout_type_id }) } : null,
    ).name;
    const typed = !isAutomaticWorkoutName(saved.name, saved.category);
    if (!keepsName(open, saved) || (replaces && typed && here !== saved.name))
      add('name', 'Name', open.name.trim() || here, saved.name);
    if (!keepsType(open, saved))
      add('type', 'Type', typeName({ category, workout_type_id }), typeName(saved));
    if (open.workoutDate !== saved.workout_date)
      add('date', 'Date', prettyDate(open.workoutDate), prettyDate(saved.workout_date));
  }
  const { pairs, left } = pairExercises(open, saved?.movements ?? [], replaces);
  const nameOf = ({ movement, other }: ExercisePair) =>
    other?.exercise.name ?? exerciseName(movement.exerciseId);
  for (const pair of pairs) {
    const { movement, other, mine, ordered } = pair;
    const { key } = movement;
    const theirs = counted(pair.theirs);
    add(key, nameOf(pair), text(mine), text(theirs));
    if (other && !ordered && !mine.length && !theirs.length)
      add(
        `${key}:order`,
        `${nameOf(pair)} · set order`,
        text(labelled(movement.sets).filter(({ item }) => isEnteredSet(item))),
        text(counted(labelled(other.sets))),
      );
    const machines = machineDifference(pair, replaces, names);
    if (machines) add(`${key}:machine`, `${nameOf(pair)} · machine`, machines.here, machines.there);
    addNote(`${key}:notes`, `${nameOf(pair)} · note`, movement.notes, other?.notes ?? null);
  }
  for (const { id, exercise, sets, notes } of left) {
    add(id, exercise.name, '', text(counted(labelled(sets))));
    addNote(`${id}:notes`, `${exercise.name} · note`, '', notes);
  }
  // The order of the exercises done in both; the others are listed by themselves.
  const done = pairs.flatMap(({ movement, other }) =>
    other && (movement.sets.some(isEnteredSet) || movement.notes.trim()) ? { movement, other } : [],
  );
  const placeOf = ({ other }: (typeof done)[number]) => saved!.movements.indexOf(other);
  const places = done.map(placeOf);
  if (
    places.some((place, index) => index > 0 && place < places[index - 1]) ||
    !keepsSupersets(
      done.map(({ movement, other }) => [movement.supersetKey ?? null, other.superset_group_id]),
    )
  ) {
    const there = [...done].sort((one, two) => placeOf(one) - placeOf(two));
    const mine = orderText(
      done.map(({ movement, other }) => [other.exercise.name, movement.supersetKey ?? null]),
    );
    const theirs = orderText(
      there.map(({ other }) => [other.exercise.name, other.superset_group_id]),
    );
    if (mine !== theirs) add('order', 'Order and supersets', mine, theirs);
  }
  addNote('notes', 'Workout notes', open.notes, saved?.notes ?? null);
  return { rows, shared: pairs.some((pair) => pair.shared.length > 0) };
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
 * the finished workout, when this app has it; `names` those of machines and workout types.
 */
export function endedWorkoutQuestion(
  local: ActiveWorkoutDraft | null,
  remote: ActiveWorkoutDraft | null,
  saved: TrackedWorkout | null,
  exerciseName: (exerciseId: string) => string,
  unit: WeightUnit,
  names: SyncQuestionNames = {},
): EndedWorkoutQuestion | null {
  const open = local ?? remote;
  if (!open || (local && remote)) return null;
  const { rows, shared } = endedDifferences(open, saved, exerciseName, unit, names);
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
  const replaced = rows.some((row) => row.saved) ? ' and deletes what only that one has' : '';
  if (local) {
    const different = resumed
      ? ' has ended elsewhere, and the saved workout differs from this one.'
      : ' was finished elsewhere, and that version differs from this one.';
    // Without what the other device made of it, sets added there can't be listed, only named.
    const unread = (saved?.revision ?? 0) <= (open.resumingWorkoutRevision ?? 0);
    const added = unread ? ' and deletes anything added there' : replaced;
    return {
      before: '',
      after:
        saved && rows.length
          ? different
          : ' has ended elsewhere, but it’s still open on this device.',
      // A workout opened again stays the saved one; any other goes on under a session of its own.
      keep: resumed
        ? `carry on here. Finishing replaces the saved workout${added}.`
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
    other:
      `open it here again${listed ? ' with everything from that device' : ''}.` +
      (resumed ? ` Finishing then replaces the saved workout${replaced}.` : ''),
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
