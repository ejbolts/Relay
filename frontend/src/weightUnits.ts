import type { PersonalRecord, TrainingPreferences } from './types';
import { formatRecordTime } from './cardioRecords';
import { decimalNumberOrNull } from './utils';

export type WeightUnit = TrainingPreferences['preferred_weight_unit'];
// Match the server and the CSV round-trip contract. All stored weights remain kg.
export const KG_TO_LB = 2.2046226218;

export function weightFromKg(kg: number, unit: WeightUnit): number {
  return unit === 'lb' ? kg * KG_TO_LB : kg;
}

export function weightToKg(value: number, unit: WeightUnit): number {
  return unit === 'lb' ? value / KG_TO_LB : value;
}

/** Whether two stored weights are one: an import rounds pounds to grams, typing them doesn't. */
export function sameWeightKg(one: number | null | undefined, other: number | null | undefined) {
  if (one == null || other == null) return (one ?? null) === (other ?? null);
  return Math.abs(one - other) < 0.01;
}

export function weightUnitName(unit: WeightUnit): string {
  return unit === 'lb' ? 'pounds' : 'kilograms';
}

/**
 * How many decimals a weight shows and is typed with. Kilograms keep hundredths, for 1.25 kg
 * plates; pounds show tenths, so a weight stored in kilograms reads 132.3 lb, not 132.28 lb.
 */
export function weightDecimals(unit: WeightUnit): number {
  return unit === 'lb' ? 1 : 2;
}

export function weightInputValue(kg: number | null, unit: WeightUnit): string {
  return kg === null ? '' : String(Number(weightFromKg(kg, unit).toFixed(weightDecimals(unit))));
}

/** Unchanged rounded display values must never rewrite the precise stored kg value. */
export function weightInputKg(
  value: string,
  unit: WeightUnit,
  originalKg: number | null = null,
): number | null {
  const parsed = decimalNumberOrNull(value);
  if (parsed === null) return null;
  if (originalKg !== null && parsed === Number(weightInputValue(originalKg, unit))) {
    return originalKg;
  }
  return weightToKg(parsed, unit);
}

export function formatWeightNumber(
  kg: number,
  unit: WeightUnit,
  decimals = weightDecimals(unit),
): string {
  return Number(weightFromKg(kg, unit).toFixed(decimals)).toLocaleString('en-GB');
}

export function formatWeight(
  kg: number,
  unit: WeightUnit,
  decimals = weightDecimals(unit),
): string {
  return `${formatWeightNumber(kg, unit, decimals)} ${unit}`;
}

/** PR responses already carry their display unit; convert from that unit only once. */
export function recordDisplayValue(
  record: Pick<PersonalRecord, 'value' | 'unit'>,
  unit: WeightUnit,
): string {
  if (record.unit === '× BW') return `${record.value.toFixed(2)}× BW`;
  // A cardio duration or the fastest time over a set distance.
  if (record.unit === 'seconds') return formatRecordTime(record.value);
  if (record.unit === 'km') return `${Number(record.value.toFixed(2))} km`;
  if (record.unit !== 'kg' && record.unit !== 'lb') {
    return `${Number(record.value.toFixed(1))} ${record.unit}`;
  }
  return formatWeight(weightToKg(record.value, record.unit), unit, 1);
}
