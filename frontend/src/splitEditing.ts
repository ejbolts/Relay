// The rules for building and editing splits (saved routines), shared by the web's split
// library and the native app (mobile/). Keep this file free of packages and browser APIs: the
// app bundles it as it is.
import { CARDIO_ROW, dayCardioMinutes, daySetCredits, formatVolume } from './splitTargets';
import {
  followsWorkouts,
  MAX_EXTRA_DAY_TYPES,
  MAX_SPLIT_DAYS,
  SPLIT_TEMPLATES,
  splitDayTypeIds,
  withExplicitDayTypes,
} from './trainingSplit';
import type {
  Exercise,
  Routine,
  RoutineDay,
  RoutineMovement,
  RoutineSet,
  TrainingSplit,
  WorkoutType,
} from './types';
import { reorder } from './utils';

export type SplitTemplate = (typeof SPLIT_TEMPLATES)[number];

/** Exercises a split day can plan. */
export const MAX_PLANNED_EXERCISES = 20;
const MAX_PLANNED_SETS = 50;
const MAX_PLANNED_MINUTES = 600;
/** Cardio is planned in five-minute steps. */
const CARDIO_STEP_MINUTES = 5;

export const splitFailure = (reason: unknown) =>
  reason instanceof Error ? reason.message : 'Could not save the split. Try again.';

export const splitDayCount = (days: RoutineDay[]) =>
  `${days.length} ${days.length === 1 ? 'day' : 'days'}`;

/**
 * A mixed day's other workout types, from your types or, for a friend's split, the server's;
 * null where a type no longer exists.
 */
export function splitDayExtraTypes(day: RoutineDay, types: WorkoutType[]): (WorkoutType | null)[] {
  return (day.extra_workout_type_ids ?? []).map(
    (id) =>
      types.find((t) => t.id === id) ?? day.extra_workout_types?.find((t) => t.id === id) ?? null,
  );
}

/** Every workout type a day plans that still exists, the main one first. */
export function splitDayTypes(day: RoutineDay, types: WorkoutType[]): WorkoutType[] {
  if (!day.workout_type_id) return [];
  return [day.workout_type, ...splitDayExtraTypes(day, types)].filter(
    (type): type is WorkoutType => !!type,
  );
}

/**
 * A day's workout type, "Upper body + Cardio" on a mixed day, Rest, or Removed type when its
 * type no longer exists.
 */
export function splitDayName(day: RoutineDay, types: WorkoutType[] = []): string {
  if (!day.workout_type_id) return 'Rest';
  return [day.workout_type, ...splitDayExtraTypes(day, types)]
    .map((type) => type?.name ?? 'Removed type')
    .join(' + ');
}

/** A template's name in the library; FBEOD reads as what it is. */
export function splitTemplateName(preset: SplitTemplate): string {
  return preset.id === 'fbeod' ? 'Full body / Rest' : preset.name;
}

/** Working sets (cardio excluded) and cardio minutes in one session of a day. */
function dayTotals(day: RoutineDay) {
  const sets = day.movements
    .filter(({ exercise }) => exercise.kind !== 'cardio')
    .reduce((total, movement) => total + movement.sets.length, 0);
  return { sets, minutes: Math.round(dayCardioMinutes(day)) };
}

/** A day's planned work, such as "12 sets · 20 min"; empty without any. */
export function splitDayTotal(day: RoutineDay): string {
  const { sets, minutes } = dayTotals(day);
  return [sets && `${sets} ${sets === 1 ? 'set' : 'sets'}`, minutes && `${minutes} min`]
    .filter(Boolean)
    .join(' · ');
}

/** A day in the editor's list, such as "4 exercises · 12 sets", Rest or No exercises. */
export function splitDaySummary(day: RoutineDay): string {
  if (!day.workout_type_id) return 'Rest';
  if (!day.movements.length) return 'No exercises';
  const { sets, minutes } = dayTotals(day);
  const parts = [
    `${day.movements.length} ${day.movements.length === 1 ? 'exercise' : 'exercises'}`,
  ];
  if (sets) parts.push(`${sets} ${sets === 1 ? 'set' : 'sets'}`);
  if (minutes) parts.push(`${minutes} min`);
  return parts.join(' · ');
}

/** What one session of a day adds to the selected volume row, such as "+3 sets". */
export function splitDayContribution(day: RoutineDay, selected: string | null): string | null {
  if (!selected || !day.workout_type_id) return null;
  if (selected === CARDIO_ROW) {
    const minutes = Math.round(dayCardioMinutes(day));
    return minutes ? `${minutes} min` : null;
  }
  const sets = daySetCredits(day).get(selected);
  return sets ? `+${formatVolume(sets)} ${sets === 1 ? 'set' : 'sets'}` : null;
}

/**
 * A split saved before the split library existed has no routine: show it as one, so it can be
 * edited and saved into the library.
 */
export function legacySplitRoutine(
  split: TrainingSplit | null | undefined,
  types: WorkoutType[],
): Routine | null {
  if (!split || split.routine_id) return null;
  return {
    id: 'current-split',
    name: split.name,
    shared: false,
    days: split.steps.map((step) => ({
      workout_type_id: step.workout_type_id,
      workout_type: types.find((t) => t.id === step.workout_type_id) ?? null,
      extra_workout_type_ids: step.extra_workout_type_ids ?? [],
      movements: [],
    })),
  };
}

/** The active plan leads; stable ordering keeps the rest of the library in place. */
export function splitsActiveFirst(items: Routine[], activeId: string | null | undefined) {
  return [...items].sort((a, b) => Number(b.id === activeId) - Number(a.id === activeId));
}

/** Whether the library already holds a split with the template's days. */
export function hasSplitTemplate(routines: Routine[] | null, preset: SplitTemplate): boolean {
  return (routines ?? []).some(
    (routine) =>
      routine.days.length === preset.types.length &&
      routine.days.every(
        (day, index) =>
          day.workout_type_id === preset.types[index] && !day.extra_workout_type_ids?.length,
      ),
  );
}

/** A new, unsaved split from a template, or a one-day split for any other id ("custom"). */
export function routineFromTemplate(id: string, types: WorkoutType[]): Routine {
  const preset = SPLIT_TEMPLATES.find((t) => t.id === id) ?? {
    name: 'My split',
    types: [types.find((t) => !t.archived)?.id ?? 'upper'],
  };
  return {
    id: '',
    name: preset.name === 'FBEOD' ? 'Full body / Rest' : preset.name,
    shared: false,
    days: preset.types.map((typeId) => ({
      workout_type_id: typeId,
      workout_type: types.find((t) => t.id === typeId) ?? null,
      movements: [],
    })),
  };
}

/**
 * What a split saves, spelled out so that equal plans read the same wherever they came from. The
 * server trims the name.
 */
function savedContent({ name, days }: Routine): string {
  return JSON.stringify([
    name.trim(),
    withExplicitDayTypes(days).map((day) => [
      day.workout_type_id,
      day.extra_workout_type_ids,
      day.movements.map(({ exercise_id, rep_range, sets }) => [
        exercise_id,
        rep_range ? [rep_range.min, rep_range.max] : null,
        sets.map((set) => [
          set.set_type,
          set.reps,
          set.weight_kg,
          set.duration_seconds,
          set.distance_km,
          set.rest_seconds,
        ]),
      ]),
    ]),
  ]);
}

/** Whether saving would change a split. Adding something and taking it out again does not. */
export const splitChanged = (before: Routine, after: Routine): boolean =>
  savedContent(before) !== savedContent(after);

/** The first reason an edited split can't be saved, or null. */
export function routineSaveError(routine: Routine, types: WorkoutType[]): string | null {
  if (!routine.name.trim()) return 'Enter a split name.';
  const workoutDays = routine.days.filter((item) => item.workout_type_id !== null);
  if (!workoutDays.length) return 'Include at least one workout day.';
  if (
    routine.days.some((item) =>
      item.movements.some((m) => m.sets.some((set) => (set.weight_kg ?? 0) > 10000)),
    )
  )
    return 'Starting weights must be no more than 10,000 kg.';
  if (
    routine.days.some((item) =>
      splitDayTypeIds(item).some((id) => {
        const type = types.find((t) => t.id === id);
        return !type || type.archived;
      }),
    )
  )
    return 'Choose an active workout type for every workout day.';
  return null;
}

/** Where a plan has exercises that are no longer in the library; none while it isn't loaded. */
const lostExercises = (movements: RoutineMovement[], library: Exercise[]) =>
  movements.flatMap(({ exercise_id: id }, index) =>
    !library.length || library.some((e) => e.id === id || e.merged_from_ids?.includes(id))
      ? []
      : [`exercise ${index + 1}`],
  );

const lostExercisesError = (places: string[]) =>
  places.length
    ? `No longer in your library: ${places.join('; ')}. Choose another exercise there or remove it.`
    : null;

/**
 * The server's refusal of a split with exercises that another device removed, worked out from the
 * days as they are now: its numbers move along while you correct it. Null once none is left.
 */
export const splitLostExercisesError = (days: RoutineDay[], library: Exercise[]) =>
  lostExercisesError(
    days.flatMap((day, index) =>
      lostExercises(day.movements, library).map((place) => `day ${index + 1}, ${place}`),
    ),
  );

/** The same for the exercises of a workout type. */
export const typeLostExercisesError = (movements: RoutineMovement[], library: Exercise[]) =>
  lostExercisesError(lostExercises(movements, library));

/** Why a workout type made from the split editor can't use this name, or null. */
export function splitTypeNameError(name: string, types: WorkoutType[]): string | null {
  return types.some((t) => t.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase())
    ? 'That workout type already exists, including removed types.'
    : null;
}

export const canAddSplitDay = (days: RoutineDay[]) => days.length < MAX_SPLIT_DAYS;

/** Swaps a day with its neighbour earlier (-1) or later (1) in the cycle. */
export function moveSplitDay(days: RoutineDay[], index: number, direction: -1 | 1): RoutineDay[] {
  const next = [...days];
  [next[index], next[index + direction]] = [next[index + direction], next[index]];
  return next;
}

/**
 * A day with another main workout type, or Rest (null), which plans no exercises or other types.
 * A type the day already had as an extra moves up to replace the main one.
 */
export function withSplitDayType(day: RoutineDay, type: WorkoutType | null): RoutineDay {
  return {
    ...day,
    workout_type_id: type?.id ?? null,
    workout_type: type,
    extra_workout_type_ids: type
      ? (day.extra_workout_type_ids ?? []).filter((id) => id !== type.id)
      : [],
    movements: type ? day.movements : [],
  };
}

/** Whether a training day can add another workout type, making or extending a mixed day. */
export function canAddSplitDayType(day: RoutineDay, types: WorkoutType[]): boolean {
  return (
    !!day.workout_type_id &&
    (day.extra_workout_type_ids?.length ?? 0) < MAX_EXTRA_DAY_TYPES &&
    !!nextSplitDayType(day, types)
  );
}

/** The type a new extra starts as: the first active type the day doesn't plan yet. */
export function nextSplitDayType(day: RoutineDay, types: WorkoutType[]): WorkoutType | null {
  const planned = splitDayTypeIds(day);
  return types.find((t) => !t.archived && !planned.includes(t.id)) ?? null;
}

/** Workout types a mixed day's extra at `index` can switch to: active ones not already planned. */
export function splitDayExtraChoices(
  day: RoutineDay,
  index: number,
  types: WorkoutType[],
): WorkoutType[] {
  const current = day.extra_workout_type_ids?.[index];
  const planned = splitDayTypeIds(day);
  return types.filter((t) => t.id === current || (!t.archived && !planned.includes(t.id)));
}

/**
 * A day with its extra workout type at `index` set to `type`, or removed (null). An index past
 * the end adds the type.
 */
export function withSplitDayExtraType(
  day: RoutineDay,
  index: number,
  type: WorkoutType | null,
): RoutineDay {
  const extras = [...(day.extra_workout_type_ids ?? [])];
  if (type) extras.splice(index, 1, type.id);
  else extras.splice(index, 1);
  return { ...day, extra_workout_type_ids: extras };
}

export const emptyRoutineSet = (): RoutineSet => ({
  reps: null,
  weight_kg: null,
  duration_seconds: null,
  distance_km: null,
  // Left to last time's rest, else the default rest in Settings, when the workout starts.
  rest_seconds: null,
  set_type: 'normal',
});

/** A new planned exercise: three empty sets, or a 30 minute session for cardio. */
export function newRoutineMovement(exercise: Exercise): RoutineMovement {
  return {
    exercise_id: exercise.id,
    exercise,
    sets:
      exercise.kind === 'cardio'
        ? [{ ...emptyRoutineSet(), duration_seconds: 1800 }]
        : [emptyRoutineSet(), emptyRoutineSet(), emptyRoutineSet()],
  };
}

/** A planned cardio exercise's total minutes. */
export function plannedMinutes(movement: RoutineMovement): number {
  return Math.round(
    movement.sets.reduce((total, set) => total + (set.duration_seconds ?? 0), 0) / 60,
  );
}

/** A split cycle draws a block per planned set, up to this many, then counts the rest. */
export const MAX_SET_PIPS = 10;

/** The set blocks a planned exercise draws in a split's cycle, and how many more are counted. */
export function splitSetPips(count: number): { shown: number; more: number } {
  return { shown: Math.min(count, MAX_SET_PIPS), more: Math.max(0, count - MAX_SET_PIPS) };
}

/** The width (px or pt) of a planned cardio exercise's bar in a split's cycle, for its minutes. */
export function cardioBarWidth(minutes: number): number {
  return Math.max(6, Math.min(minutes, 120) * 0.6);
}

/** At its smallest plan, the minus control removes the exercise instead. */
export function atPlannedMinimum(movement: RoutineMovement): boolean {
  return movement.exercise.kind === 'cardio'
    ? plannedMinutes(movement) <= CARDIO_STEP_MINUTES
    : movement.sets.length <= 1;
}

export function canPlanMore(movement: RoutineMovement): boolean {
  return movement.exercise.kind === 'cardio'
    ? plannedMinutes(movement) < MAX_PLANNED_MINUTES
    : movement.sets.length < MAX_PLANNED_SETS;
}

/** One fewer set (five fewer cardio minutes), or null to remove the exercise at its minimum. */
export function planFewer(movement: RoutineMovement): RoutineMovement | null {
  if (atPlannedMinimum(movement)) return null;
  if (movement.exercise.kind !== 'cardio') return { ...movement, sets: movement.sets.slice(0, -1) };
  return {
    ...movement,
    // One planned duration; earlier interval sets fold into it.
    sets: [
      {
        ...movement.sets[0],
        duration_seconds: (plannedMinutes(movement) - CARDIO_STEP_MINUTES) * 60,
      },
    ],
  };
}

/** One more set, copying the last one as a working set (five more cardio minutes). */
export function planMore(movement: RoutineMovement): RoutineMovement {
  return movement.exercise.kind === 'cardio'
    ? {
        ...movement,
        sets: [
          {
            ...movement.sets[0],
            duration_seconds: (plannedMinutes(movement) + CARDIO_STEP_MINUTES) * 60,
          },
        ],
      }
    : {
        ...movement,
        sets: [...movement.sets, { ...movement.sets.at(-1)!, set_type: 'normal' }],
      };
}

/** Plans another exercise in its place, keeping its sets when both are the same kind. */
export function swapPlannedExercise(
  movement: RoutineMovement,
  exercise: Exercise,
): RoutineMovement {
  return {
    ...movement,
    exercise_id: exercise.id,
    exercise,
    sets: exercise.kind === movement.exercise.kind ? movement.sets : [emptyRoutineSet()],
    rep_range: exercise.kind === 'cardio' ? null : movement.rep_range,
  };
}

/**
 * Moves a planned exercise one place earlier (-1) or later (1), as the logger's Move earlier and
 * Move later do. A move past either end leaves the list as it is.
 */
export function movePlannedExercise(
  movements: RoutineMovement[],
  index: number,
  direction: -1 | 1,
): RoutineMovement[] {
  return reorder(movements, index, index + direction);
}

/** Saved routines return no progress or skip, so the server is asked for them after use. */
export function needsSplitProgress(split: TrainingSplit): boolean {
  return (
    split.enabled && (followsWorkouts(split) ? split.next_step == null : split.shift === undefined)
  );
}

/**
 * The progress the server reports, taken only while the same schedule is still shown (another
 * split may have been used meanwhile).
 */
export function withSplitProgress(
  shown: TrainingSplit | null,
  fresh: TrainingSplit | null,
): TrainingSplit | null {
  return shown &&
    fresh &&
    fresh.routine_id === shown.routine_id &&
    fresh.start_date === shown.start_date
    ? {
        ...shown,
        next_step: fresh.next_step,
        rest_saved: fresh.rest_saved,
        next_date: fresh.next_date,
        shift: fresh.shift,
        any_order_from: fresh.any_order_from,
      }
    : shown;
}

/** The split being followed, by its place in the library; null while none is. */
export function activeSplitId(
  split: Pick<TrainingSplit, 'enabled' | 'routine_id'> | null | undefined,
): string | null {
  return split?.enabled ? (split.routine_id ?? 'current-split') : null;
}

export type SplitSchedule = Pick<TrainingSplit, 'start_date' | 'enabled' | 'progression'>;

/**
 * Whether the editor opens with Use this split on. With no split in use, a new one is saved and
 * started together, as is any split the setup guide is working on. Otherwise a new or saved split
 * never replaces the one in use unless it is switched on.
 */
export function splitOpensInUse(
  routine: Pick<Routine, 'id'>,
  schedule: Pick<TrainingSplit, 'enabled'> | undefined,
  activeId: string | null | undefined,
  guided = false,
): boolean {
  return !!schedule?.enabled || (!activeId && (!routine.id || guided));
}

/** The start date the editor opens on: the split's own while it is in use, otherwise today. */
export const splitEditorStart = (schedule: TrainingSplit | undefined, today: string) =>
  schedule?.enabled ? schedule.start_date : today;

/** What saving sends beside the split; nothing for a library split that isn't being used. */
export function splitSaveSchedule(
  inUse: boolean,
  startDate: string,
  schedule: TrainingSplit | undefined,
): SplitSchedule | undefined {
  if (!inUse && !schedule) return undefined;
  return {
    start_date: startDate,
    enabled: inUse,
    progression: schedule?.progression ?? 'workouts',
  };
}

/** The toast after a save, saying so when the save also started using the split. */
export const splitSavedMessage = (name: string, started: boolean) =>
  started ? `Split saved. Now using ${name}.` : 'Split saved.';

/** The split that a saved routine with a schedule becomes, as the web shows it straight away. */
export function scheduledSplit(saved: Routine, schedule: SplitSchedule): TrainingSplit {
  return {
    name: saved.name,
    routine_id: saved.id,
    ...schedule,
    steps: saved.days.map((day) => ({
      workout_type_id: day.workout_type_id,
      extra_workout_type_ids: day.extra_workout_type_ids ?? [],
    })),
  };
}

/**
 * A preview day's label: its workout types ("Upper body + Cardio"), Rest, Not started, or Removed
 * type. Pass the day's `typeIds` to name every type of a mixed day.
 */
export function splitPreviewDayLabel(
  types: WorkoutType[],
  id: string | null | undefined,
  ids: readonly string[] = id ? [id] : [],
): string {
  if (id === null) return 'Rest';
  if (id === undefined) return 'Not started';
  return ids.map((item) => types.find((t) => t.id === item)?.name ?? 'Removed type').join(' + ');
}
