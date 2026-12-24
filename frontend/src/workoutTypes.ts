import type { SessionTemplate } from './trainingSummary';
import type { HeatmapDay, WorkoutCategory, WorkoutType, WorkoutTypeColors } from './types';

export const DEFAULT_WORKOUT_TYPES: WorkoutType[] = [
  { id: 'upper', name: 'Upper body', color: '#8b5cf6', is_custom: false, archived: false },
  { id: 'lower', name: 'Lower body', color: '#f59e0b', is_custom: false, archived: false },
  { id: 'push', name: 'Push', color: '#ef476f', is_custom: false, archived: false },
  { id: 'pull', name: 'Pull', color: '#3b82f6', is_custom: false, archived: false },
  { id: 'full_body', name: 'Full body', color: '#14b8a6', is_custom: false, archived: false },
  { id: 'cardio', name: 'Cardio', color: '#22c55e', is_custom: false, archived: false },
  { id: 'other', name: 'Other', color: '#94a3b8', is_custom: false, archived: false },
];

/** The order every list shows types in: Other always closes it, after the account's own types. */
export function orderWorkoutTypes(types: WorkoutType[]): WorkoutType[] {
  return [
    ...types.filter((type) => type.id !== 'other'),
    ...types.filter((type) => type.id === 'other'),
  ];
}

export function builtinTypeColors(types: WorkoutType[]): WorkoutTypeColors {
  return Object.fromEntries(
    DEFAULT_WORKOUT_TYPES.map((type) => [
      type.id,
      types.find((item) => item.id === type.id)?.color ?? type.color,
    ]),
  ) as WorkoutTypeColors;
}

export function effectiveWorkoutType(
  workout: {
    category: WorkoutCategory;
    workout_type_id?: string | null;
    workout_type?: WorkoutType | null;
  },
  types: WorkoutType[] = DEFAULT_WORKOUT_TYPES,
): WorkoutType {
  const custom = workout.workout_type;
  const id =
    workout.workout_type_id ??
    (workout.workout_type_id === undefined ? custom?.id : null) ??
    workout.category;
  return (
    types.find((type) => type.id === id) ??
    custom ??
    DEFAULT_WORKOUT_TYPES.find((type) => type.id === workout.category)!
  );
}

/**
 * How a past workout starts again: under the type it was saved as. A workout cannot be saved under
 * a type that has been archived or removed, so then it starts without one and is named after its
 * exercises. Until the account's own types have loaded, the workout's copy of its type decides.
 */
export function startUnderSavedType(
  template: SessionTemplate,
  types: WorkoutType[],
  typesLoaded: boolean,
): { template: SessionTemplate; category: WorkoutCategory | null } {
  const { sourceWorkout, category } = template;
  const id = sourceWorkout.workout_type_id ?? category;
  const type =
    types.find((item) => item.id === id) ?? (typesLoaded ? null : sourceWorkout.workout_type);
  if (type && !type.archived) return { template, category };
  return {
    template: {
      ...template,
      sourceWorkout: { ...sourceWorkout, workout_type_id: null, workout_type: null },
    },
    category: null,
  };
}

/** A mixed strength/cardio day can have both its named strength type and Cardio. */
export function calendarDayTypes(day: HeatmapDay, types: WorkoutType[]): WorkoutType[] {
  return (
    day.workout_types ?? day.categories.map((category) => effectiveWorkoutType({ category }, types))
  ).map((type) => types.find((item) => item.id === type.id) ?? type);
}

/**
 * The types the calendar legend lists: those logged on `days`, and those a split outlines on the
 * other days of `months` (every month when null), so each faint planned or missed outline has a
 * label too.
 */
export function calendarLegendTypes(
  days: HeatmapDay[],
  types: WorkoutType[],
  splitDays?: ReadonlyMap<string, readonly string[]>,
  months?: readonly string[] | null,
): WorkoutType[] {
  const present = new Map<string, WorkoutType>();
  days.forEach((day) => calendarDayTypes(day, types).forEach((type) => present.set(type.id, type)));
  const logged = new Set(days.map((day) => day.workout_date));
  splitDays?.forEach((ids, date) => {
    // A logged day shows what was done instead of its plan.
    if (logged.has(date) || (months && !months.includes(date.slice(0, 7)))) return;
    ids.forEach((id) => {
      const type = types.find((item) => item.id === id);
      if (type) present.set(type.id, type);
    });
  });
  // Keep the familiar built-in order, then list every custom type present in the loaded history.
  const known = types.filter((type) => present.has(type.id));
  return [
    ...known,
    ...[...present.values()].filter((type) => !types.some((item) => item.id === type.id)),
  ];
}

/** The colour a new workout type starts with. */
export const NEW_WORKOUT_TYPE_COLOR = '#a855f7';

/**
 * Why a new or renamed workout type's name can't be used, or null. Names are unique per
 * account, removed types included; `renamingId` is the type being renamed.
 */
export function workoutTypeNameError(
  name: string,
  types: WorkoutType[],
  renamingId?: string,
): string | null {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 40) return 'Enter a workout type name of 1–40 characters.';
  const duplicate = types.find(
    (type) => type.id !== renamingId && type.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (!duplicate) return null;
  return duplicate.archived
    ? 'That workout type already exists in Removed types. Restore it below.'
    : 'That workout type already exists. Choose a different name.';
}
