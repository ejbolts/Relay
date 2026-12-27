import { describe, expect, it } from 'vitest';
import {
  activeProgressScope,
  exerciseProgressView,
  exerciseRecordWorkoutIds,
  progressChartRange,
  progressScopeBlock,
  progressScopes,
  withNormalisedRelativeStrength,
} from './exerciseProgressScope';
import type {
  ExerciseProgress,
  MachineProgressPoint,
  PersonalRecord,
  TrainingBlock,
  WeightMapping,
} from './types';

describe('progress scope tabs', () => {
  const block = (id: string, start_date: string): TrainingBlock => ({
    id,
    name: id,
    start_date,
    end_date: null,
  });
  const blocks = [block('base', '2026-07-01'), block('peak', '2026-10-01')];

  it('offers the running block first, before the time ranges', () => {
    const scopeBlock = progressScopeBlock(null, blocks, '2026-11-19');
    expect(scopeBlock?.id).toBe('peak');
    expect(progressScopes(scopeBlock)).toEqual(['block', '1m', '3m', '9m', '1y', 'all']);
  });

  it('keeps a chosen earlier block as the Block tab', () => {
    expect(progressScopeBlock(blocks[0], blocks, '2026-11-19')?.id).toBe('base');
  });

  it('leaves the Block tab out before any block has started', () => {
    expect(progressScopeBlock(null, blocks, '2026-06-01')).toBeNull();
    expect(progressScopes(null)).toEqual(['1m', '3m', '9m', '1y', 'all']);
  });

  it('selects the block while scoped to one, and shows it whole', () => {
    expect(activeProgressScope(blocks[1], '1m')).toBe('block');
    expect(progressChartRange(blocks[1], '1m')).toBe('all');
    expect(activeProgressScope(null, '1m')).toBe('1m');
    expect(progressChartRange(null, '1m')).toBe('1m');
  });
});

describe('withNormalisedRelativeStrength', () => {
  const point = (
    workoutId: string,
    machine: string | null,
    ratio: number,
    bodyweight = 82.5,
  ): MachineProgressPoint => ({
    workout_id: workoutId,
    workout_date: `2026-11-${workoutId}`,
    machine_photo_id: machine,
    relative_strength: ratio,
    bodyweight_kg: bodyweight,
    best_weight_kg: ratio * bodyweight,
    best_reps: 10,
    estimated_1rm: 0,
    volume_kg: 0,
    best_rpe: null,
  });
  // 150 kg on the Cybex feels like 120 kg on the Hammer, the reference.
  const mapping: WeightMapping = {
    enabled: true,
    reference_machine_id: 'hammer',
    machines: [
      {
        id: 'cybex',
        caption: 'Cybex',
        thumbnail_url: '',
        workout_count: 2,
        last_used_date: null,
        machine_kg: 150,
        reference_kg: 120,
      },
    ],
  };
  const progress = {
    points: [],
    machine_points: [point('10', 'cybex', 2.96), point('17', 'hammer', 2.42)],
  } as unknown as ExerciseProgress;

  it('converts each machine’s ratio to the reference machine’s weights', () => {
    const points = [point('10', null, 2.96), point('17', null, 2.42)];
    const normalised = withNormalisedRelativeStrength(points, progress, mapping);

    expect(normalised.map((item) => item.relative_strength)).toEqual([2.368, 2.42]);
  });

  it('leaves points alone without machine sessions', () => {
    const points = [point('10', null, 2.96)];
    expect(
      withNormalisedRelativeStrength(points, { ...progress, machine_points: [] }, mapping),
    ).toBe(points);
  });
});

describe('exerciseProgressView', () => {
  const session = (id: string, machine: string | null, weight: number): MachineProgressPoint => ({
    workout_id: id,
    workout_date: `2026-11-${id}`,
    machine_photo_id: machine,
    best_weight_kg: weight,
    best_reps: 8,
    estimated_1rm: weight * 1.25,
    volume_kg: weight * 24,
    best_rpe: null,
  });
  const machine = (id: string, workouts: number) => ({
    id,
    caption: id === 'hammer' ? 'Hammer' : 'Cybex',
    thumbnail_url: '',
    workout_count: workouts,
    last_used_date: null,
    machine_kg: id === 'cybex' ? 150 : null,
    reference_kg: id === 'cybex' ? 120 : null,
  });
  const sessions = [session('10', 'cybex', 150), session('17', 'hammer', 125)];
  const progress = {
    exercise: { id: 'press' },
    // Every session on one machine, so all machines shows the same sessions.
    points: sessions,
    machine_points: sessions,
    personal_best_weight_kg: 150,
    personal_best_estimated_1rm: 187.5,
  } as unknown as ExerciseProgress;
  const off: WeightMapping = {
    enabled: false,
    reference_machine_id: 'hammer',
    machines: [machine('cybex', 1), machine('hammer', 3)],
  };
  const records = new Set(['17']);

  it('shows every machine as logged by default, marking the counted records', () => {
    const view = exerciseProgressView(progress, off, 'all', records);
    expect(view).toMatchObject({ view: 'all', normalised: false, defaultView: true, approx: '' });
    expect(view.machineOptions.map((item) => item.id)).toEqual(['hammer', 'cybex']);
    expect(view.heaviest?.workout_id).toBe('10');
    expect(view.bestEstimatedOneRepMax).toBe(187.5);
    expect(view.recordIds).toBe(records);
  });

  it('converts All machines to the reference machine while normalising', () => {
    const view = exerciseProgressView(progress, { ...off, enabled: true }, 'all', records);
    expect(view).toMatchObject({ normalised: true, defaultView: false, approx: '≈ ' });
    expect(view.referenceMachine?.caption).toBe('Hammer');
    // 150 kg on the Cybex is 120 kg on the Hammer, so the Hammer's 125 kg is heavier.
    expect(view.heaviest).toMatchObject({ workout_id: '17', best_weight_kg: 125 });
    expect(view.points[0]).toMatchObject({ best_weight_kg: 120, raw_best_weight_kg: 150 });
    expect(view.bestEstimatedOneRepMax).toBe(156.3);
    expect([...view.recordIds]).toEqual(['10', '17']);
  });

  it('takes the least help as the best set of an assisted lift, in every view', () => {
    const assisted = { ...progress, exercise: { name: 'Assisted Dip', equipment: 'Machine' } };
    const helped = { ...assisted, machine_points: sessions } as unknown as ExerciseProgress;
    const view = exerciseProgressView(helped, off, 'all', records);
    expect(view.leastHelp).toBe(true);
    expect(view.heaviest?.workout_id).toBe('17');
    // In the Hammer's weights the Cybex's 150 kg is 120 kg, the least; one machine marks each new
    // least help.
    const normalised = exerciseProgressView(helped, { ...off, enabled: true }, 'all', records);
    expect(normalised.heaviest?.workout_id).toBe('10');
    expect([...normalised.recordIds]).toEqual(['10']);
    expect(exerciseProgressView(progress, off, 'all', records).leastHelp).toBe(false);
    // Needing none any more is the least there is, in every view too.
    const unaided = { ...session('24', 'cybex', 0), relative_strength: 1 };
    const freed = {
      ...helped,
      points: [...sessions, unaided],
      machine_points: [...sessions, unaided],
    } as unknown as ExerciseProgress;
    for (const [mapping, shown] of [
      [off, 'all'],
      [{ ...off, enabled: true }, 'all'],
      [off, 'cybex'],
    ] as const) {
      expect(exerciseProgressView(freed, mapping, shown, records).heaviest?.workout_id).toBe('24');
    }
  });

  it('shows one machine as logged, and falls back to all without its sessions', () => {
    const cybex = exerciseProgressView(progress, off, 'cybex', records);
    expect(cybex.points.map((point) => point.workout_id)).toEqual(['10']);
    expect(cybex.defaultView).toBe(false);
    expect(exerciseProgressView(progress, off, 'gone', records).view).toBe('all');
    expect(exerciseProgressView(null, off, 'cybex', records)).toMatchObject({
      view: 'all',
      points: [],
      heaviest: null,
    });
  });

  it('marks the workouts with a counted record, in the chosen block', () => {
    const record = (workout: string, date: string, scope = 'all_time') =>
      ({
        exercise_id: 'press',
        workout_id: workout,
        achieved_date: date,
        scope,
        record_type: 'weight',
        value: 100,
      }) as unknown as PersonalRecord;
    const all = [record('10', '2026-11-10'), record('17', '2026-11-17', 'block')];
    expect([...exerciseRecordWorkoutIds(all, null, 'press')]).toEqual(['10']);
    const block = { id: 'b', name: 'B', start_date: '2026-11-15', end_date: null };
    expect([...exerciseRecordWorkoutIds(all, block, 'press')]).toEqual(['17']);
  });
});
