import { machineLastUsedLabel, timeSince } from './machineHistory';
import { recentSessionCounts, recommendedReferenceId } from './machineWeights';
import { pairTexts, parsedMapping, toggledNormalise, withSuggestions } from './machineWeightsForm';
import type { ExerciseProgress, MachinePhotoUsage, MachineSetting, WeightMapping } from './types';
import { formatWeight, type WeightUnit } from './weightUnits';

// The rules of an exercise's Machine option: one sheet, opened while logging and from the
// exercise's progress, with its saved machines, their photos and settings, and normalising.

/** Whether an exercise is done on equipment that differs from gym to gym. */
export function usesMachine(equipment: string | null | undefined): boolean {
  return /machine|cable|smith/i.test(equipment ?? '');
}

/** Whether the exercise's own page shows Machine beside its graph, as well as in its menu. */
export function machineButtonShown(equipment: string | null | undefined, saved: number): boolean {
  return saved > 0 || usesMachine(equipment);
}

export function machineButtonLabel(saved: number): string {
  return saved > 0 ? 'Machine' : 'Add machine';
}

/** What the option is for, shown until the first machine is saved. */
export const NO_MACHINES_NOTE =
  'Save a photo of the machine you use with its seat and pin settings, and Relay brings them back next time.';

/** Filter by machine before any machine is saved, for any exercise. */
export const NO_SAVED_MACHINES_NOTE =
  'No saved machines yet. While logging an exercise, tap Add machine and take a photo to save one.';

/** The Machine row on an exercise being logged, before one is chosen. */
export function machineRowLabel(saved: number): string {
  return saved > 0 ? 'Choose machine' : 'Add machine';
}

/** With several machines ticked, each set has to say which one it was on. */
export function severalMachinesNote(chosen: number): string | null {
  return chosen > 1
    ? `${chosen} machines are ticked, so each set asks which one it was on. Untick any you aren’t using.`
    : null;
}

/** "Seat 5 · Pad 3". */
export function machineSettingsLine(settings: MachineSetting[] | undefined): string {
  return (settings ?? []).map((setting) => `${setting.name} ${setting.value}`).join(' · ');
}

const workoutCount = ({ workout_count: count }: MachinePhotoUsage) =>
  count ? `${count} ${count === 1 ? 'workout' : 'workouts'}` : null;

/** On a machine's own page: "6 workouts · Last used 21 Dec 2026 · 2 days ago". */
export function machineUsageDetail(machine: MachinePhotoUsage, today: string): string {
  return [workoutCount(machine), machineLastUsedLabel(machine.last_used_date, today)]
    .filter(Boolean)
    .join(' · ');
}

/** On its row in the list: "6 workouts · 2 days ago". */
export function machineUsageLine(machine: MachinePhotoUsage, today: string): string {
  return [
    workoutCount(machine),
    machine.last_used_date
      ? timeSince(machine.last_used_date, today)
      : 'Not in a saved workout yet',
  ]
    .filter(Boolean)
    .join(' · ');
}

export interface NormaliseStatus {
  /** Two machines are saved, so there is something to compare. */
  ready: boolean;
  on: boolean;
  note: string;
}

/** The Normalise weights switch, and the line under it. */
export function normaliseStatus(mapping: WeightMapping | null, saved: number): NormaliseStatus {
  if (saved < 2)
    return {
      ready: false,
      on: false,
      note: 'Save a second machine for this exercise to compare their weights.',
    };
  const reference = mapping?.enabled
    ? mapping.machines.find((machine) => machine.id === mapping.reference_machine_id)
    : undefined;
  return {
    ready: true,
    on: reference !== undefined,
    note: reference
      ? `Progress shows every session in ${reference.caption} weights. Logged sets keep yours.`
      : 'The same number feels different on each machine. Show them all on one scale in Progress.',
  };
}

/** How a machine compares while normalising is on, or null while it is off. */
export function machineMatch(
  mapping: WeightMapping | null,
  machineId: string,
  unit: WeightUnit,
): { reference: boolean; text: string } | null {
  if (!mapping?.enabled || !mapping.reference_machine_id) return null;
  if (machineId === mapping.reference_machine_id) return { reference: true, text: 'Reference' };
  const machine = mapping.machines.find((item) => item.id === machineId);
  if (!machine) return null;
  return {
    reference: false,
    text:
      machine.machine_kg && machine.reference_kg
        ? `${formatWeight(machine.machine_kg, unit)} ≈ ${formatWeight(machine.reference_kg, unit)} on the reference`
        : 'No match yet',
  };
}

/**
 * Normalising switched on or off in one tap. On, it does what the Machine weights editor would
 * suggest: your most used machine becomes the reference, and each machine without a match gets one
 * from your sessions. Matches you saved are kept, and come back when it is switched on again.
 */
export function switchedNormalise(
  mapping: WeightMapping,
  progress: ExerciseProgress,
  today: string,
  unit: WeightUnit,
): WeightMapping {
  const next = toggledNormalise(
    mapping,
    recommendedReferenceId(mapping, recentSessionCounts(progress, today)),
  );
  if (!next.enabled) return next;
  const texts = withSuggestions(pairTexts(next, unit), next, progress, unit);
  return parsedMapping(next, texts, unit).mapping ?? next;
}

export function normaliseSavedNotice(mapping: WeightMapping): string {
  return mapping.enabled ? 'Weights normalised' : 'Weights shown as logged';
}
