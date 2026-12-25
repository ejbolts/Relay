import { isStairClimber } from './cardioForm';
import type { Exercise, WorkoutSetInput } from './types';
import { formatSeconds } from './utils';
import { completedCardioDurationSeconds } from './workoutResume';

// What the workout editor shows for a session that is only cardio, and in which order. Plain
// functions with no React or browser APIs, so the web and the native app show the same fields.

type CardioMovement = { exercise: Pick<Exercise, 'kind'>; sets: WorkoutSetInput[] };

/** Whether a session holds cardio and nothing else, so its editor starts with the cardio fields. */
export function isCardioOnly(movements: readonly Pick<CardioMovement, 'exercise'>[]): boolean {
  return movements.length > 0 && movements.every(({ exercise }) => exercise.kind === 'cardio');
}

/**
 * Whether an exercise is one logged entry, as the cardio form saves it. Its fields then stand on
 * their own: a set number, a tick and "Add set" say nothing about a single ride.
 */
export function isSingleCardioEntry(sets: readonly WorkoutSetInput[]): boolean {
  return sets.length === 1 && sets[0].completed;
}

export type CardioSetFieldKey =
  | 'duration_seconds'
  | 'distance_km'
  | 'calories_kcal'
  | 'average_heart_rate_bpm'
  | 'speed_kph'
  | 'steps_per_minute'
  | 'incline_percent';

export interface CardioSetField {
  key: CardioSetFieldKey;
  /** The field's label in the cardio editor. */
  label: string;
  /** The label beside other sets' fields, where there is less room. */
  shortLabel: string;
  /** The name read out by a screen reader. */
  name: string;
  min: number;
  max?: number;
  step: number;
}

/** Every measurement a cardio set can hold, in the order it is asked for. */
const FIELDS: CardioSetField[] = [
  {
    key: 'duration_seconds',
    label: 'Time (min)',
    shortLabel: 'min',
    name: 'Duration minutes',
    min: 0,
    step: 1,
  },
  {
    key: 'distance_km',
    label: 'Distance (km)',
    shortLabel: 'km',
    name: 'Distance kilometres',
    min: 0,
    step: 0.1,
  },
  {
    key: 'calories_kcal',
    label: 'Calories (kcal)',
    shortLabel: 'kcal',
    name: 'Active calories',
    min: 0,
    step: 1,
  },
  {
    key: 'average_heart_rate_bpm',
    label: 'Avg HR (bpm)',
    shortLabel: 'Avg bpm',
    name: 'Average heart rate',
    min: 20,
    max: 250,
    step: 1,
  },
  {
    key: 'speed_kph',
    label: 'Speed (km/h)',
    shortLabel: 'km/h',
    name: 'Average speed kilometres per hour',
    min: 0,
    max: 100,
    step: 0.1,
  },
  {
    key: 'steps_per_minute',
    label: 'Steps (spm)',
    shortLabel: 'spm',
    name: 'Average steps per minute',
    min: 0,
    max: 500,
    step: 0.1,
  },
  {
    key: 'incline_percent',
    label: 'Incline (%)',
    shortLabel: 'Incline %',
    name: 'Treadmill incline percentage',
    min: 0,
    max: 100,
    step: 0.5,
  },
];

/**
 * The fields to show for a set: time, distance and calories first. A stair climber has a step
 * rate instead of a speed and only a treadmill has an incline, but a value that is already there
 * always has its field, so nothing saved is out of reach. `kept` names fields that stay although
 * they are empty, so emptying one doesn't take it away while it is being changed.
 */
export function cardioSetFields(
  exercise: Pick<Exercise, 'name' | 'equipment'>,
  item: Pick<WorkoutSetInput, CardioSetFieldKey>,
  kept?: ReadonlySet<CardioSetFieldKey>,
): CardioSetField[] {
  const stairs = isStairClimber(exercise.name);
  const usual: Partial<Record<CardioSetFieldKey, boolean>> = {
    speed_kph: !stairs,
    steps_per_minute: stairs,
    incline_percent: /treadmill/i.test(`${exercise.name} ${exercise.equipment}`),
  };
  return FIELDS.filter(({ key }) => (usual[key] ?? true) || item[key] != null || kept?.has(key));
}

/**
 * A set's measurements as its folded row lists them: all of them in a cardio session. Beside
 * strength training the row keeps to time, distance and pace.
 */
export function cardioSetFacts(
  exercise: Pick<Exercise, 'name'>,
  item: Pick<WorkoutSetInput, CardioSetFieldKey>,
  cardioOnly: boolean,
): string[] {
  const stairs = isStairClimber(exercise.name);
  const fact = (value: number | null | undefined, unit: string) =>
    value == null ? null : `${value}${unit}`;
  return [
    item.duration_seconds === null ? null : formatSeconds(item.duration_seconds),
    fact(item.distance_km, ' km'),
    cardioOnly ? fact(item.calories_kcal, ' kcal') : null,
    cardioOnly ? fact(item.average_heart_rate_bpm, ' bpm') : null,
    fact(item.incline_percent, '% incline'),
    cardioOnly || !stairs ? fact(item.speed_kph, ' km/h') : null,
    cardioOnly || stairs ? fact(item.steps_per_minute, ' spm') : null,
  ].filter((value) => value !== null);
}

/** What was logged in the finished sets, added up; null where no set has the measurement. */
export function cardioTotals(movements: readonly CardioMovement[]): {
  seconds: number | null;
  distanceKm: number | null;
  calories: number | null;
} {
  const sets = movements.flatMap((movement) => movement.sets.filter((item) => item.completed));
  const total = (key: 'duration_seconds' | 'distance_km' | 'calories_kcal') => {
    const values = sets.map((item) => item[key]).filter((value) => value != null);
    return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
  };
  const distance = total('distance_km');
  return {
    seconds: total('duration_seconds'),
    distanceKm: distance === null ? null : Math.round(distance * 100) / 100,
    calories: total('calories_kcal'),
  };
}

/** A set's time as its field shows it: whole minutes as "45", anything else as "7:30". */
export function cardioTimeText(seconds: number | null): string {
  if (seconds === null) return '';
  return seconds % 60 === 0 ? String(seconds / 60) : formatSeconds(seconds);
}

/**
 * The seconds a typed time stands for: "45" and "7.5" are minutes, "7:30", ":30" and "1:05:00" a
 * clock time, and "0:90" can only be 90 seconds. Null for an empty field, undefined for text that
 * is no time (yet): "7:3", "7:75" and "1:60:00" could each mean two things, so none is guessed.
 */
export function cardioTimeSeconds(text: string): number | null | undefined {
  const value = text.trim().replace(',', '.');
  if (value === '') return null;
  if (/^(\d+\.?\d*|\.\d+)$/.test(value)) return Math.round(Number(value) * 60);
  if (!/^(\d*:[0-5]\d|0*:\d\d|\d+:[0-5]\d:[0-5]\d)$/.test(value)) return undefined;
  return value.split(':').reduce((seconds, part) => seconds * 60 + Number(part), 0);
}

/** The finished cardio of a session in minutes, a started minute counting as a whole one. */
export function cardioMinutes(movements: CardioMovement[]): number {
  return Math.ceil(completedCardioDurationSeconds(movements) / 60);
}

/**
 * Whether a session's length is simply its cardio time, as it is for one saved by the cardio form.
 * Correcting that time then corrects the session's length too. A longer session (rests, other
 * training) or one with a start and end time keeps its own.
 */
export function lengthIsCardioTime(
  session: { duration_minutes: number | null; start_time: string | null; end_time: string | null },
  movements: CardioMovement[],
): boolean {
  const minutes = cardioMinutes(movements);
  return (
    isCardioOnly(movements) &&
    minutes > 0 &&
    minutes === session.duration_minutes &&
    !session.start_time &&
    !session.end_time
  );
}
