import { extraRepsText } from './extraReps';
import type { TrackedWorkout, WorkoutSetInput } from './types';
import {
  isEnteredSet,
  isSavedDraft,
  isSavedSet,
  keepsName,
  keepsText,
  type ActiveWorkoutDraft,
} from './workoutDraft';
import { formatWeight, type WeightUnit } from './weightUnits';

export interface WorkoutSyncDifference {
  key: string;
  label: string;
  local: string;
  remote: string;
}

/** A set as both devices would show it: weight × reps (or cardio), ticked or not. */
export function syncSetText(set: WorkoutSetInput | undefined, unit: WeightUnit): string {
  if (!set) return 'No set';
  const strength = [
    set.weight_kg != null ? formatWeight(set.weight_kg, unit) : null,
    set.reps != null ? `${set.reps} ${set.reps === 1 ? 'rep' : 'reps'}` : null,
  ].filter(Boolean);
  const cardio = [
    set.duration_seconds != null ? `${Math.round(set.duration_seconds / 60)} min` : null,
    set.distance_km != null ? `${set.distance_km} km` : null,
  ].filter(Boolean);
  const extras = extraRepsText(set);
  const result = (strength.length ? strength.join(' × ') : cardio.join(' · ')) || '–';
  const text = extras ? `${result} ${extras}` : result;
  return set.completed ? `${text} ✓` : text;
}

const NBSP = '\u00a0';

/** A set with everything logged in it, broken over lines only between values, never inside one. */
function fullSetText(set: WorkoutSetInput, unit: WeightUnit): string {
  const values = [
    syncSetText(set, unit),
    set.calories_kcal != null && `${set.calories_kcal} kcal`,
    set.average_heart_rate_bpm != null && `${set.average_heart_rate_bpm} bpm`,
    set.incline_percent != null && `${set.incline_percent}% incline`,
    set.steps_per_minute != null && `${set.steps_per_minute} spm`,
    set.speed_kph != null && `${set.speed_kph} km/h`,
    set.rpe != null && `RPE ${set.rpe}`,
    (set.warmup || set.set_type === 'warmup') && 'warm-up',
    set.set_type === 'drop' && 'drop set',
    set.failed && 'failed',
  ]
    .filter(Boolean)
    .join(' · ')
    .replace(/ /g, NBSP)
    .replace(/(×|·)\u00a0/g, '$1 ');
  return set.notes?.trim() ? `${values} · ${set.notes.trim()}` : values;
}

/** Numbered sets, one line each, with equal neighbours on one: "Sets 1–3: 60 kg × 8 reps ✓". */
function setLines(sets: { at: number; text: string }[]): string {
  const runs: { from: number; to: number; text: string }[] = [];
  for (const { at, text } of sets) {
    const last = runs.at(-1);
    if (last && last.to === at - 1 && last.text === text) last.to = at;
    else runs.push({ from: at, to: at, text });
  }
  return runs
    .map(({ from, to, text }) =>
      from === to ? `Set${NBSP}${from}: ${text}` : `Sets${NBSP}${from}–${to}: ${text}`,
    )
    .join('\n');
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
  const numbered = <T>(sets: T[]) => sets.map((item, index) => ({ item, at: index + 1 }));
  const text = (sets: { item: WorkoutSetInput; at: number }[]) =>
    setLines(sets.map(({ item, at }) => ({ at, text: fullSetText(item, unit) })));
  const isTicked = ({ item }: { item: WorkoutSetInput }) => item.completed;
  if (saved && !keepsName(open, saved)) add('name', 'Name', open.name.trim(), saved.name);
  let shared = false;
  const left = [...(saved?.movements ?? [])];
  for (const movement of open.movements) {
    const at = left.findIndex((item) => item.exercise.id === movement.exerciseId);
    const [other] = at < 0 ? [] : left.splice(at, 1);
    const name = other?.exercise.name ?? exerciseName(movement.exerciseId);
    const theirs = numbered(other?.sets ?? []);
    const mine = numbered(movement.sets).filter(({ item }) => {
      if (!isEnteredSet(item)) return false;
      const same = theirs.findIndex((set) => isSavedSet(other!.exercise.kind, item, set.item));
      if (same < 0) return true;
      theirs.splice(same, 1);
      shared = true;
      return false;
    });
    add(movement.key, name, text(mine), text(theirs.filter(isTicked)));
    if (!keepsText(movement.notes, other?.notes ?? null))
      add(`${movement.key}:notes`, `${name} · note`, movement.notes.trim(), other?.notes ?? '');
  }
  for (const { id, exercise, sets } of left)
    add(id, exercise.name, '', text(numbered(sets).filter(isTicked)));
  if (!keepsText(open.notes, saved?.notes ?? null))
    add('notes', 'Workout notes', open.notes.trim(), saved?.notes ?? '');
  if (saved && !rows.length && !isSavedDraft(open, saved))
    add(
      'order',
      'Order and supersets',
      orderText(
        open.movements.map((item) => [exerciseName(item.exerciseId), item.supersetKey ?? null]),
      ),
      orderText(saved.movements.map((item) => [item.exercise.name, item.superset_group_id])),
    );
  return { rows, shared };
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
    const replaced = rows.some((row) => row.saved) ? ' and deletes what only that one has' : '';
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
        (row) => ({ ...row, local: row.local || '–', remote: row.remote || '–' }),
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
