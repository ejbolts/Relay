import { describe, expect, it } from 'vitest';
import {
  carriesBodyweight,
  estimatedMax,
  strengthForSize,
  heaviestLoggedSetKey,
  heaviestSetLine,
  savedWorkoutBodyweight,
  bodyweightContext,
  bodyweightLookup,
  bodyweightOn,
  relativeStrength,
  sharedBodyweight,
} from './relativeStrength';
import { KG_TO_LB, recordDisplayValue } from './weightUnits';

describe('dated relative strength', () => {
  const weights = [
    { measurement_date: '2026-01-20', weight_kg: 70 },
    { measurement_date: '2026-01-01', weight_kg: 90 },
    { measurement_date: '2026-01-15', weight_kg: 80 },
  ];
  it('uses the newest check-in on or before the lift, or its explicit snapshot', () => {
    expect(bodyweightOn(weights, '2026-01-16')).toBe(80);
    expect(bodyweightOn(weights, '2026-01-15')).toBe(80);
    expect(bodyweightOn(weights, '2025-12-31')).toBeNull();
    expect(bodyweightOn(weights, '2026-01-16', 85)).toBe(85);
    expect(bodyweightOn(weights, '2026-01-16', 0)).toBeNull();
  });
  it('compares canonical ratios and formats bodyweight context in either unit', () => {
    expect(relativeStrength(100, 80)).toBe(1.25);
    expect(relativeStrength(100.000001, 80)).toBe(1.25);
    expect(relativeStrength(90, 70)).toBe(1.2857);
    expect(bodyweightContext(100, 80, 'kg')).toBe('1.25× BW · at 80 kg BW');
    expect(bodyweightContext(100, 80, 'lb')).toBe('1.25× BW · at 176.4 lb BW');
    expect(recordDisplayValue({ value: 1.2857, unit: '× BW' }, 'lb')).toBe('1.29× BW');
  });
  it('says how much of the body an assisted set lifted, as the saved workout does', () => {
    const at = 'at 78.3 kg BW';
    expect(bodyweightContext(60, 78.3, 'kg', 'help')).toBe(`0.23× BW · ${at}`);
    expect(bodyweightContext(20, 78.3, 'kg', 'help')).toBe(`0.74× BW · ${at}`);
    expect(bodyweightContext(0, 78.3, 'kg', 'help')).toBe(`1.00× BW · ${at}`);
    // As much help as the body, or none typed: no ratio.
    expect(bodyweightContext(80, 78.3, 'kg', 'help')).toBe(at);
    expect(bodyweightContext(null, 78.3, 'kg', 'help')).toBe(at);
    // 60 lb of help, as typed.
    expect(bodyweightContext(60 / KG_TO_LB, 78.3, 'lb', 'help')).toBe('0.65× BW · at 172.6 lb BW');
  });
  it('reads added weight and plain weight as before', () => {
    for (const kind of ['plain', 'body'] as const) {
      expect(bodyweightContext(20, 80, 'kg', kind)).toBe('0.25× BW · at 80 kg BW');
      expect(bodyweightContext(45 / KG_TO_LB, 80, 'lb', kind)).toBe('0.26× BW · at 176.4 lb BW');
      expect(bodyweightContext(0, 80, 'kg', kind)).toBe('at 80 kg BW');
    }
  });
  it.each([null, 0, -1, NaN, Infinity])(
    'does not calculate from invalid bodyweight %s',
    (weight) => {
      expect(relativeStrength(100, weight)).toBeNull();
      expect(bodyweightContext(100, weight, 'kg')).toBe('');
    },
  );
});

describe('estimatedMax', () => {
  it('gives the Epley estimate of 1-30 reps, rounded as the server rounds it', () => {
    expect(estimatedMax(100, 8)).toBe(126.6667);
    expect(estimatedMax(100, 1)).toBe(103.3333);
    expect(estimatedMax(0, 20)).toBe(0);
    expect(estimatedMax(100, 0)).toBeNull();
    expect(estimatedMax(100, 31)).toBeNull();
    expect(estimatedMax(null, 8)).toBeNull();
    expect(estimatedMax(100, null)).toBeNull();
    expect(estimatedMax(-5, 8)).toBeNull();
  });
});

describe('sharedBodyweight', () => {
  const at = (bodyweight_kg: number | null) => ({ bodyweight_kg });
  it('returns the single bodyweight a list was logged at', () => {
    expect(sharedBodyweight([at(82.5), at(82.5), at(null)])).toBe(82.5);
  });
  it('returns null when bodyweights differ or none was recorded', () => {
    expect(sharedBodyweight([at(82.5), at(83)])).toBeNull();
    expect(sharedBodyweight([at(null), at(null)])).toBeNull();
    expect(sharedBodyweight([])).toBeNull();
  });
});

describe('heaviestSetLine', () => {
  const set = (
    key: string,
    weight_kg: number | null,
    completed = true,
    bodyweight_kg?: number,
  ) => ({
    key,
    weight_kg,
    completed,
    bodyweight_kg,
  });

  it('names the heaviest logged set beside its ratio, in either unit', () => {
    const sets = [set('a', 80), set('b', 82.5), set('c', 90, false)];
    expect(heaviestSetLine(sets, 83.3, 'kg')).toBe('Heaviest 82.5 kg · 0.99× BW (83.3 kg)');
    expect(heaviestSetLine(sets, 83.3, 'lb')).toBe('Heaviest 181.9 lb · 0.99× BW (183.6 lb)');
  });
  it('names the least help on an assisted lift, with the share of the body it lifted', () => {
    const sets = [set('a', 60), set('b', 20), set('c', 40), set('d', 10, false)];
    expect(heaviestSetLine(sets, 78.3, 'kg', 'help')).toBe('Least help 20 kg · 0.74× BW (78.3 kg)');
    expect(heaviestSetLine([set('a', 60 / KG_TO_LB)], 78.3, 'lb', 'help')).toBe(
      'Least help 60 lb · 0.65× BW (172.6 lb)',
    );
    expect(heaviestSetLine([set('a', 0)], 78.3, 'kg', 'help')).toBe(
      'Least help 0 kg · 1.00× BW (78.3 kg)',
    );
    expect(heaviestSetLine([set('a', 80)], 78.3, 'kg', 'help')).toBe('At 78.3 kg BW');
  });
  it('keeps reading added weight on a bodyweight lift as added weight', () => {
    expect(heaviestSetLine([set('a', 20)], 80, 'kg', 'body')).toBe(
      'Heaviest 20 kg · 0.25× BW (80 kg)',
    );
  });
  it('goes by the bodyweight the set was logged at, before the current one', () => {
    expect(heaviestSetLine([set('a', 80, true, 80)], 100, 'kg')).toBe(
      'Heaviest 80 kg · 1.00× BW (80 kg)',
    );
  });
  it('says the bodyweight alone when the set has no weight', () => {
    expect(heaviestSetLine([set('a', null)], 83.3, 'kg')).toBe('At 83.3 kg BW');
    expect(heaviestSetLine([set('a', 0)], 83.3, 'kg')).toBe('At 83.3 kg BW');
  });
  it('is absent before a set is logged and without a bodyweight', () => {
    expect(heaviestSetLine([set('a', 80, false)], 83.3, 'kg')).toBeNull();
    expect(heaviestSetLine([set('a', 80)], null, 'kg')).toBeNull();
    expect(heaviestSetLine([set('a', 80)], 0, 'kg')).toBeNull();
  });
});

describe('heaviestLoggedSetKey', () => {
  const set = (key: string, weight_kg: number | null, completed = true) => ({
    key,
    weight_kg,
    completed,
  });

  it('picks the heaviest logged set, the first of equal ones', () => {
    expect(heaviestLoggedSetKey([set('a', 80), set('b', 85), set('c', 85)])).toBe('b');
  });

  it('skips sets not yet logged', () => {
    expect(heaviestLoggedSetKey([set('a', 80), set('b', 100, false)])).toBe('a');
    expect(heaviestLoggedSetKey([set('a', 80, false)])).toBeNull();
  });

  it('treats a set with no weight as zero', () => {
    expect(heaviestLoggedSetKey([set('a', null), set('b', null)])).toBe('a');
  });

  it('picks the least help on an assisted lift, and an empty weight only when all are', () => {
    const sets = [set('a', null), set('b', 60), set('c', 20), set('d', 20), set('e', 0, false)];
    expect(heaviestLoggedSetKey(sets, 'help')).toBe('c');
    expect(heaviestLoggedSetKey(sets.slice(0, 1), 'help')).toBe('a');
  });

  it('reads pounds from an import and typed pounds as one weight', () => {
    const [typed, imported] = [185 / KG_TO_LB, 83.915];
    expect(heaviestLoggedSetKey([set('a', typed), set('b', imported)])).toBe('a');
    expect(heaviestLoggedSetKey([set('a', imported), set('b', typed)], 'help')).toBe('a');
  });
});

describe('savedWorkoutBodyweight', () => {
  const workout = (...weights: (number | null)[]) => ({
    movements: [{ sets: weights.map((bodyweight_kg) => ({ bodyweight_kg })) }],
  });

  it('takes the first set that recorded one', () => {
    expect(savedWorkoutBodyweight(workout(null, 80, 82))).toBe(80);
  });

  it('is null for a workout saved without one, or none at all', () => {
    expect(savedWorkoutBodyweight(workout(null, null))).toBeNull();
    expect(savedWorkoutBodyweight(null)).toBeNull();
  });
});

describe('strengthForSize', () => {
  it('divides the Epley estimated 1RM by bodyweight', () => {
    // 100 kg x 8 is an estimated 126.67 kg.
    expect(strengthForSize(100, 8, 80)).toBe(1.5833);
    expect(strengthForSize(100, 9, 80)).toBeGreaterThan(strengthForSize(100, 8, 80)!);
  });

  it('has no ratio without a bodyweight, a load, or reps an estimate covers', () => {
    expect(strengthForSize(100, 8, null)).toBeNull();
    expect(strengthForSize(0, 8, 80)).toBeNull();
    expect(strengthForSize(100, 0, 80)).toBeNull();
    expect(strengthForSize(100, 31, 80)).toBeNull();
    expect(strengthForSize(null, 8, 80)).toBeNull();
  });

  it('adds the body to a bodyweight exercise’s logged weight', () => {
    // (80 + 0) kg x 9 is 104 kg; (80 + 10) kg x 6 is 108 kg.
    expect(strengthForSize(0, 9, 80, true)).toBe(1.3);
    expect(strengthForSize(10, 6, 80, true)).toBe(1.35);
    expect(strengthForSize(0, 9, null, true)).toBeNull();
  });
});

describe('carriesBodyweight', () => {
  it('matches Bodyweight equipment however it is written', () => {
    expect(carriesBodyweight('Bodyweight')).toBe(true);
    expect(carriesBodyweight('Body weight')).toBe(true);
    expect(carriesBodyweight('Barbell')).toBe(false);
    expect(carriesBodyweight(null)).toBe(false);
  });
});

describe('body weight looked up for many days', () => {
  it('picks the same check-in as bodyweightOn for every day', () => {
    const checkIns = [
      { measurement_date: '2026-01-20', weight_kg: 70 },
      { measurement_date: '2026-01-01', weight_kg: 90 },
      { measurement_date: '2026-01-15', weight_kg: 80 },
      // Two on one date: the first listed counts, as it does for bodyweightOn.
      { measurement_date: '2026-01-15', weight_kg: 81 },
      { measurement_date: '2026-01-25', weight_kg: null as unknown as number },
    ];
    const lookup = bodyweightLookup(checkIns);
    for (const day of [
      '2025-12-31',
      '2026-01-01',
      '2026-01-14',
      '2026-01-15',
      '2026-01-19',
      '2026-01-20',
      '2026-01-24',
      '2026-01-25',
      '2026-02-01',
    ]) {
      expect(lookup(day)).toBe(bodyweightOn(checkIns, day));
    }
    expect(lookup('2026-01-16', 77)).toBe(77);
    expect(lookup('2026-01-16', 0)).toBeNull();
    expect(bodyweightLookup([])('2026-01-16')).toBeNull();
  });
});
