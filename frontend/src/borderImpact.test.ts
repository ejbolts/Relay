import { describe, expect, it } from 'vitest';
import { borderImpactWarning, lostBorders } from './borderImpact';
import type { WorkoutBorderImpact } from './types';

const lost = (...names: string[]): WorkoutBorderImpact => ({
  borders: names.map((name) => ({ key: name, name, rarity: 'rare', worn: false })),
});

describe('borderImpactWarning', () => {
  it('says the one border deleting would take away will be lost', () => {
    expect(borderImpactWarning(lost('Locked In'))).toBe("You'll lose this border.");
  });

  it('counts several, which the confirmation shows by name', () => {
    expect(borderImpactWarning(lost('Locked In', 'Bench Club V'))).toBe(
      "You'll lose these 2 borders.",
    );
  });

  it('says nothing when the workout costs no border, or the answer is missing', () => {
    expect(borderImpactWarning(lost())).toBeNull();
    expect(borderImpactWarning(null)).toBeNull();
    expect(borderImpactWarning(undefined)).toBeNull();
  });
});

describe('lostBorders', () => {
  it('keeps the order they came in', () => {
    expect(lostBorders(lost('Locked In', 'Bench Club V')).map((border) => border.name)).toEqual([
      'Locked In',
      'Bench Club V',
    ]);
  });

  it('is empty when the answer is missing', () => {
    expect(lostBorders(null)).toEqual([]);
    expect(lostBorders(undefined)).toEqual([]);
  });
});
