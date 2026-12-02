import { describe, expect, it } from 'vitest';
import { borderImpactWarning } from './borderImpact';
import type { WorkoutBorderImpact } from './types';

const lost = (...names: string[]): WorkoutBorderImpact => ({
  borders: names.map((name) => ({ key: name, name, rarity: 'rare', worn: false })),
});

describe('borderImpactWarning', () => {
  it('names the one border deleting would take away', () => {
    expect(borderImpactWarning(lost('Locked In'))).toBe(
      'Deleting this workout removes your Locked In border.',
    );
  });

  it('lists several in the order they came', () => {
    expect(borderImpactWarning(lost('Locked In', 'Bench Club V'))).toBe(
      'Deleting this workout removes these borders: Locked In, Bench Club V.',
    );
  });

  it('says nothing when the workout costs no border, or the answer is missing', () => {
    expect(borderImpactWarning(lost())).toBeNull();
    expect(borderImpactWarning(null)).toBeNull();
    expect(borderImpactWarning(undefined)).toBeNull();
  });
});
