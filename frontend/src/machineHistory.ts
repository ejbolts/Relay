import { parseLocalDate } from './trainingSummary';
import type { MachinePhotoUsage } from './types';

const DAY_MS = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** “12 Oct 2025”: machine history spans years, so the year is always shown. */
export function machineDate(value: string): string {
  const date = parseLocalDate(value);
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/** Calendar distance from a past workout date to today, such as “3 weeks ago”. */
export function timeSince(value: string, today: string): string {
  const then = parseLocalDate(value);
  const now = parseLocalDate(today);
  const days = Math.round((now.getTime() - then.getTime()) / DAY_MS);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  const months =
    (now.getFullYear() - then.getFullYear()) * 12 +
    now.getMonth() -
    then.getMonth() -
    (now.getDate() < then.getDate() ? 1 : 0);
  if (months < 1) return `${Math.floor(days / 7)} weeks ago`;
  if (months < 12) return months === 1 ? '1 month ago' : `${months} months ago`;
  const years = Math.floor(months / 12);
  return years === 1 ? '1 year ago' : `${years} years ago`;
}

/** How long ago, standing alone on an exercise card: "Yesterday", "3 days ago". */
export function lastDoneShort(value: string, today: string): string {
  const since = timeSince(value, today);
  return since.charAt(0).toUpperCase() + since.slice(1);
}

export function machineLastUsedLabel(lastUsed: string | null, today: string): string {
  return lastUsed
    ? `Last used ${machineDate(lastUsed)} · ${timeSince(lastUsed, today)}`
    : 'Not in a saved workout yet';
}

/** One exercise with saved machines, for narrowing the machine list to it. */
export interface MachineExercise {
  id: string;
  name: string;
  /** How many saved machines it has. A machine merged from several photos counts once. */
  count: number;
}

/** The exercises the saved machines belong to: most machines first, ties in the list's order. */
export function machineExercises(machines: MachinePhotoUsage[]): MachineExercise[] {
  const exercises = new Map<string, MachineExercise>();
  for (const { exercise_id: id, exercise_name: name } of machines) {
    const exercise = exercises.get(id);
    if (exercise) exercise.count += 1;
    else exercises.set(id, { id, name, count: 1 });
  }
  return [...exercises.values()].sort((a, b) => b.count - a.count);
}

/** Spoken name of an exercise's chip, such as “Lat Pulldown, 3 machines”. */
export function machineExerciseLabel(name: string, count: number): string {
  return `${name}, ${count} ${count === 1 ? 'machine' : 'machines'}`;
}

/**
 * Match saved machines by their name or exercise, ignoring case and extra spaces, within one
 * exercise when its id is given.
 */
export function filterMachines(
  machines: MachinePhotoUsage[],
  query: string,
  exerciseId: string | null = null,
): MachinePhotoUsage[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length && exerciseId === null) return machines;
  return machines.filter((machine) => {
    if (exerciseId !== null && machine.exercise_id !== exerciseId) return false;
    const text = `${machine.caption} ${machine.exercise_name}`.toLowerCase();
    return terms.every((term) => text.includes(term));
  });
}

/** Shown when nothing matches, naming the chosen exercise as well as the search. */
export function noMachinesMessage(query: string, exerciseName?: string): string {
  return `No ${exerciseName ? `${exerciseName} ` : ''}machines match “${query.trim()}”.`;
}

/** Compact form for narrow photo cards, such as “Used 1 year ago”. */
export function machineUsedShort(lastUsed: string | null, today: string): string {
  return lastUsed ? `Used ${timeSince(lastUsed, today)}` : 'Not used yet';
}
