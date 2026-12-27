import { describe, expect, it } from 'vitest';
import cases from './recordRuleCases.json';
import { countedWeight, loadKind, strengthForSize, typedWeight } from './relativeStrength';
import type { Exercise, ExerciseHistoryBaseline, TrackedWorkout } from './types';
import type { WorkoutDraftMovement } from './workoutMovements';
import {
  calculateDraftPrs,
  draftPrDetail,
  initialPrCelebrations,
  newPrCelebrations,
  prToastLines,
} from './workoutPr';
import { weightToKg } from './weightUnits';
import { createWorkoutSet } from './workoutSets';

type Case = (typeof cases)[number];
type CaseSet = readonly (number | null)[];

const exerciseOf = (fields: { name: string; equipment: string | null }): Exercise => ({
  ...fields,
  id: 'lift',
  category: 'pull',
  kind: 'strength',
  muscle_group: 'Lats',
  is_custom: true,
  is_favorite: false,
  muscle_contributions: [],
});
const setOf = ([weight_kg, reps]: CaseSet, bodyweight_kg: number | null) => ({
  ...createWorkoutSet('strength', undefined, false),
  weight_kg,
  reps,
  bodyweight_kg,
  completed: true,
});
const day = (index: number) => `2026-01-${String(index + 5).padStart(2, '0')}`;

const draft = (exercise: Exercise, sets: ReturnType<typeof setOf>[]): WorkoutDraftMovement => ({
  key: 'movement',
  exercise,
  notes: '',
  machinePhotoIds: [],
  machinePhotosInitialized: true,
  supersetKey: null,
  isComplete: false,
  sets: sets.map((item, index) => ({ ...item, key: `set-${index}` })),
});

const workout = (
  exercise: Exercise,
  set: ReturnType<typeof setOf>,
  index: number,
): TrackedWorkout => ({
  id: `workout-${index}`,
  name: 'Pull',
  workout_date: day(index),
  category: 'pull',
  notes: null,
  duration_minutes: 30,
  start_time: null,
  end_time: null,
  is_sample: false,
  created_at: `${day(index)}T10:00:00Z`,
  updated_at: `${day(index)}T10:00:00Z`,
  movements: [
    {
      id: `movement-${index}`,
      order_index: 0,
      exercise,
      notes: null,
      machine_photos: [],
      superset_group_id: null,
      superset_name: null,
      sets: [
        {
          ...set,
          id: `saved-${index}`,
          order_index: 0,
          incline_percent: null,
          speed_kph: null,
          percentile: null,
          warmup: false,
          set_type: 'normal',
          failed: false,
          target_reps: null,
        },
      ],
    },
  ],
});

/** Each case set's record as the live workout works it out, one workout a day. */
function liveRecords({ exercise: fields, bodyweight_kg, sets }: Case) {
  const exercise = exerciseOf(fields);
  const logged = sets.map((item) => setOf(item, bodyweight_kg));
  return logged.map((item, index) => {
    const history = logged.slice(0, index).map((past, at) => workout(exercise, past, at));
    const detail = draftPrDetail(
      [draft(exercise, [item])],
      history,
      null,
      day(index),
      null,
      [],
      [],
      [],
      'movement',
      'set-0',
      'kg',
    );
    const label = bodyweight_kg === null ? 'Estimated 1RM' : 'Strength for size';
    return detail?.rows.find((row) => row.label === label)?.value ?? null;
  });
}

describe('which sets can be a record', () => {
  // The same cases check the server's records in backend/tests/test_record_rule.py.
  it.each(cases)('$name', (item) => {
    expect(liveRecords(item)).toEqual(
      item.records.map((value) => {
        if (value === null) return null;
        return item.bodyweight_kg === null ? `${value} kg` : `${value.toFixed(2)}× BW`;
      }),
    );
  });

  it('tells help, added weight and plain load apart', () => {
    expect(loadKind({ name: 'Pull Up (Assisted)', equipment: null })).toBe('help');
    expect(loadKind({ name: 'Assisted Squat', equipment: 'EZ bar' })).toBe('plain');
    expect(loadKind({ name: 'Assisted Squat', equipment: 'Smith machine' })).toBe('plain');
    expect(loadKind({ name: 'Pull-up', equipment: 'Body weight' })).toBe('body');
    expect(loadKind({ name: 'Pull-up' })).toBe('plain');
    expect([20, 0, null, -5].map((kg) => countedWeight('help', kg))).toEqual([-20, 0, null, null]);
    expect([20, 0, null].map((kg) => countedWeight('body', kg))).toEqual([20, 0, 0]);
    expect([20, 0, null].map((kg) => countedWeight('plain', kg))).toEqual([20, 0, null]);
  });

  it('reads pounds an import rounded as the pounds typed, and leaves kilograms alone', () => {
    for (let pounds = 2.5; pounds <= 800; pounds += 2.5) {
      const typed = weightToKg(pounds, 'lb');
      expect(typedWeight(Math.round(typed * 1000) / 1000)).toBe(typed);
      expect(typedWeight(typed)).toBe(typed);
    }
    for (let kg = 0; kg <= 400; kg += 0.25) expect(typedWeight(kg)).toBe(kg);
  });

  it.each([
    ['half', 2, 2000],
    ['tenth', 10, 500],
  ])('gives every %s pound one value, typed or imported, and each its own', (_, parts, most) => {
    const values = [];
    for (let step = 1; step <= most * parts; step += 1) {
      const typed = weightToKg(step / parts, 'lb');
      const value = typedWeight(typed);
      expect(typedWeight(Math.round(typed * 1000) / 1000)).toBe(value);
      expect(Math.abs(value - typed)).toBeLessThan(0.00051);
      values.push(value);
    }
    expect(new Set(values).size).toBe(values.length);
    // On a quarter kilogram to the gram, so it can't be told from kilograms.
    expect(typedWeight(weightToKg(167, 'lb'))).toBe(75.75);
  });

  it('reads the body weight in the same way', () => {
    for (let pounds = 100; pounds <= 300; pounds += 0.5) {
      const typed = weightToKg(pounds, 'lb');
      const imported = Math.round(typed * 1000) / 1000;
      for (const body of [false, true])
        expect(strengthForSize(27.5, 8, imported, body)).toBe(
          strengthForSize(27.5, 8, typed, body),
        );
    }
  });
});

describe('an assisted lift in the live workout', () => {
  const pullUp = exerciseOf({ name: 'Assisted Pull-up', equipment: 'Machine' });
  const older = (value: number, weight_kg: number): Map<string, ExerciseHistoryBaseline> =>
    new Map([
      [
        pullUp.id,
        {
          exercise_id: pullUp.id,
          best_weight_kg: 60,
          reps_by_weight: [{ weight_kg: 60, reps: 8 }],
          strength_best: {
            value,
            weight_kg,
            reps: 8,
            bodyweight_kg: 80,
            workout_date: '2025-06-01',
          },
          latest: null,
        },
      ],
    ]);
  const isRecord = (weight: number, history: Map<string, ExerciseHistoryBaseline>) =>
    calculateDraftPrs([draft(pullUp, [setOf([weight, 8], 80)])], [], null, day(0), history).get(
      'movement',
    )!.size > 0;

  it('has to beat the best the server condensed', () => {
    expect(isRecord(10, older(0.95, 20))).toBe(true);
    expect(isRecord(20, older(0.95, 20))).toBe(false);
    expect(isRecord(60, older(0.95, 20))).toBe(false);
  });

  it('scores a set from a server that still read help as load again', () => {
    // 60 kg of help x 8 was 0.95x there; it lifts 20 kg of the body, 0.3167x.
    expect(isRecord(60, older(0.95, 60))).toBe(false);
    expect(isRecord(40, older(0.95, 60))).toBe(true);
  });

  it('says what the set lifted in the toast and the record details', () => {
    const before = [workout(pullUp, setOf([40, 8], 80), 0)];
    const movements = [draft(pullUp, [setOf([20, 8], 80)])];
    const badges = calculateDraftPrs(movements, before, null, day(1));
    const { entries } = newPrCelebrations(
      movements,
      badges,
      initialPrCelebrations([], badges),
      (recorded) => recorded ?? null,
    );
    expect(prToastLines(entries, 'kg').map((line) => line.detail)).toEqual([
      'Assisted Pull-up · 8 reps with 20 kg help · Est. 1RM 0.95× BW · at 80 kg BW',
    ]);
    const detail = draftPrDetail(
      movements,
      before,
      null,
      day(1),
      null,
      [],
      [],
      [],
      'movement',
      'set-0',
      'kg',
    );
    expect(detail?.subtitle).toBe('Assisted Pull-up · 20 kg × 8');
    expect(detail?.rows).toEqual([
      { label: 'Load', value: '80 kg body − 20 kg help' },
      { label: 'Estimated 1RM', value: '76 kg' },
      { label: 'Bodyweight', value: '80 kg' },
      { label: 'Strength for size', value: '0.95× BW' },
      { label: 'Previous best', value: '0.63× BW', detail: '40 kg × 8', when: expect.any(String) },
    ]);
  });
});

it('says the reps alone of a record with the weight left empty on a bodyweight lift', () => {
  const pullUp = exerciseOf({ name: 'Pull-up', equipment: 'Bodyweight' });
  const movements = [draft(pullUp, [setOf([null, 12], 80)])];
  const before = [workout(pullUp, setOf([null, 8], 80), 0)];
  const badges = calculateDraftPrs(movements, before, null, day(1));
  const { entries } = newPrCelebrations(
    movements,
    badges,
    initialPrCelebrations([], badges),
    (recorded) => recorded ?? null,
  );
  expect(prToastLines(entries, 'kg').map((line) => line.detail)).toEqual([
    'Pull-up · 12 reps · Est. 1RM 1.40× BW · at 80 kg BW',
  ]);
  const detail = draftPrDetail(
    movements,
    before,
    null,
    day(1),
    null,
    [],
    [],
    [],
    'movement',
    'set-0',
    'kg',
  );
  expect(detail?.subtitle).toBe('Pull-up · 12 reps');
  expect(detail?.rows).toContainEqual({ label: 'Load', value: '80 kg body' });
  expect(detail?.rows.at(-1)).toMatchObject({ label: 'Previous best', detail: '8 reps' });
});
