import { describe, expect, it } from 'vitest';
import {
  machineButtonLabel,
  machineButtonShown,
  machineMatch,
  machineRowLabel,
  machineSettingsLine,
  machineUsageDetail,
  machineUsageLine,
  normaliseStatus,
  severalMachinesNote,
  switchedNormalise,
  usesMachine,
} from './exerciseMachines';
import type {
  Exercise,
  ExerciseProgress,
  MachinePhotoUsage,
  MachineWeight,
  WeightMapping,
} from './types';

const machine = (id: string, extra: Partial<MachineWeight> = {}): MachineWeight => ({
  id,
  caption: id,
  thumbnail_url: '',
  workout_count: 1,
  last_used_date: null,
  machine_kg: null,
  reference_kg: null,
  ...extra,
});
const mapping = (extra: Partial<WeightMapping> = {}): WeightMapping => ({
  enabled: false,
  reference_machine_id: null,
  machines: [machine('Hammer', { workout_count: 3 }), machine('Life Fitness')],
  ...extra,
});
const point = (workout_date: string, id: string, estimated_1rm: number) => ({
  workout_id: `${id}-${workout_date}`,
  workout_date,
  best_weight_kg: estimated_1rm,
  best_reps: 1,
  estimated_1rm,
  volume_kg: 0,
  best_rpe: null,
  machine_photo_id: id,
});
const progress = {
  exercise: { id: 'press' } as Exercise,
  points: [],
  machine_points: [
    point('2026-10-01', 'Hammer', 100),
    point('2026-10-05', 'Life Fitness', 80),
    point('2026-10-08', 'Hammer', 100),
    point('2026-10-12', 'Life Fitness', 80),
    point('2026-10-15', 'Hammer', 100),
  ],
  personal_best_weight_kg: 100,
  personal_best_estimated_1rm: 100,
} as unknown as ExerciseProgress;

describe('where Machine shows', () => {
  it('is for equipment that differs from gym to gym', () => {
    expect(['Machine', 'Cable machine', 'Smith machine'].every(usesMachine)).toBe(true);
    expect([null, undefined, 'Barbell', 'Bodyweight'].some(usesMachine)).toBe(false);
  });

  it('sits beside the graph once it is useful, and asks for the first machine', () => {
    expect(machineButtonShown('Barbell', 0)).toBe(false);
    expect(machineButtonShown('Barbell', 1)).toBe(true);
    expect(machineButtonShown('Cable', 0)).toBe(true);
    expect([machineButtonLabel(0), machineButtonLabel(2)]).toEqual(['Add machine', 'Machine']);
    expect([machineRowLabel(0), machineRowLabel(2)]).toEqual(['Add machine', 'Choose machine']);
  });
});

describe('a machine in the list', () => {
  const usage = (count: number, last: string | null) =>
    ({ workout_count: count, last_used_date: last }) as MachinePhotoUsage;

  it('says how often and how recently it was used', () => {
    expect(machineUsageLine(usage(6, '2026-10-12'), '2026-10-14')).toBe('6 workouts · 2 days ago');
    expect(machineUsageLine(usage(1, '2026-10-14'), '2026-10-14')).toMatch(/^1 workout · /);
    expect(machineUsageLine(usage(0, null), '2026-10-14')).toBe('Not in a saved workout yet');
    // Its own page has room for the date.
    expect(machineUsageDetail(usage(6, '2026-10-12'), '2026-10-14')).toBe(
      '6 workouts · Last used 12 Oct 2026 · 2 days ago',
    );
  });

  it('lists its settings, and says when sets must choose between machines', () => {
    expect(
      machineSettingsLine([
        { name: 'Seat', value: '5' },
        { name: 'Pad', value: '3' },
      ]),
    ).toBe('Seat 5 · Pad 3');
    expect(machineSettingsLine(undefined)).toBe('');
    expect(severalMachinesNote(1)).toBeNull();
    expect(severalMachinesNote(2)).toContain('2 machines are ticked');
  });
});

describe('normalising from the Machine option', () => {
  it('needs two saved machines', () => {
    expect(normaliseStatus(null, 1)).toMatchObject({ ready: false, on: false });
    expect(normaliseStatus(mapping(), 2)).toMatchObject({ ready: true, on: false });
  });

  it('switches on with the most used machine as the reference and a match for each other one', () => {
    const on = switchedNormalise(mapping(), progress, '2026-10-20', 'kg');
    expect(on).toMatchObject({ enabled: true, reference_machine_id: 'Hammer' });
    expect(on.machines[0]).toMatchObject({ machine_kg: null, reference_kg: null });
    expect(on.machines[1]).toMatchObject({ machine_kg: 80, reference_kg: 100 });
    expect(normaliseStatus(on, 2)).toMatchObject({ ready: true, on: true });
    expect(normaliseStatus(on, 2).note).toContain('in Hammer weights');
    expect(machineMatch(on, 'Hammer', 'kg')).toEqual({ reference: true, text: 'Reference' });
    expect(machineMatch(on, 'Life Fitness', 'kg')?.text).toBe('80 kg ≈ 100 kg on the reference');
  });

  it('leaves a machine without sessions unmatched rather than guessing', () => {
    const on = switchedNormalise(
      mapping({ machines: [...mapping().machines, machine('New', { workout_count: 0 })] }),
      progress,
      '2026-10-20',
      'kg',
    );
    expect(on.machines[2]).toMatchObject({ machine_kg: null, reference_kg: null });
    expect(machineMatch(on, 'New', 'kg')).toEqual({ reference: false, text: 'No match yet' });
  });

  it('keeps your own matches when switched off and on again', () => {
    const own = mapping({
      enabled: true,
      reference_machine_id: 'Life Fitness',
      machines: [
        machine('Hammer', { workout_count: 3, machine_kg: 50, reference_kg: 42 }),
        machine('Life Fitness'),
      ],
    });
    const off = switchedNormalise(own, progress, '2026-10-20', 'kg');
    expect(off.enabled).toBe(false);
    expect(machineMatch(off, 'Hammer', 'kg')).toBeNull();
    expect(switchedNormalise(off, progress, '2026-10-20', 'kg')).toEqual(own);
  });
});
