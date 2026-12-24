import { describe, expect, it } from 'vitest';
import { weightStep, weightStepsPlace } from './weightSteps';
import { weightInputValue, weightToKg } from './weightUnits';

describe('one weight step', () => {
  it('moves by the usual jump, the same one the progression line suggests', () => {
    expect(weightStep(80, 1, 'kg')).toEqual({ weightKg: 82.5, amount: 2.5 });
    expect(weightStep(80, -1, 'kg')).toEqual({ weightKg: 77.5, amount: 2.5 });
    // From a weight between plates it keeps the odd part.
    expect(weightStep(61.25, 1, 'kg')).toEqual({ weightKg: 63.75, amount: 2.5 });
  });

  it('moves by 5 lb for people who train in pounds', () => {
    const at185 = weightToKg(185, 'lb');
    const up = weightStep(at185, 1, 'lb');
    expect(up.amount).toBe(5);
    expect(weightInputValue(up.weightKg, 'lb')).toBe('190');
    const down = weightStep(at185, -1, 'lb');
    expect(down.amount).toBe(5);
    expect(weightInputValue(down.weightKg, 'lb')).toBe('180');
  });

  it('stops at zero and says how far it really moves', () => {
    expect(weightStep(1, -1, 'kg')).toEqual({ weightKg: 0, amount: 1 });
    expect(weightStep(0, -1, 'kg')).toEqual({ weightKg: null, amount: 2.5 });
    expect(weightStep(0, 1, 'kg')).toEqual({ weightKg: 2.5, amount: 2.5 });
    expect(weightStep(null, 1, 'kg')).toEqual({ weightKg: null, amount: 2.5 });
  });

  it('gives back exactly the weight the set was opened with', () => {
    for (const unit of ['kg', 'lb'] as const)
      for (const opened of [83.91457, 60, 20.123, 142.88, 1.3]) {
        const up = weightStep(opened, 1, unit, opened).weightKg;
        expect(weightStep(up, -1, unit, opened).weightKg).toBe(opened);
      }
  });
});

describe('where an open set offers its steps', () => {
  const set = { weight_kg: 80, rest_seconds: 150 };

  it('takes the place of the rest menu only where the line below shows the same rest', () => {
    expect(weightStepsPlace(set, false, true)).toBe('instead-of-rest');
    expect(weightStepsPlace(set, false, false)).toBe('own-line');
    expect(weightStepsPlace({ ...set, rest_seconds: null }, false, true)).toBe('own-line');
  });

  it('offers none without a weight to step from, or for cardio', () => {
    expect(weightStepsPlace({ ...set, weight_kg: null }, false, true)).toBe('none');
    expect(weightStepsPlace(set, true, true)).toBe('none');
  });
});
