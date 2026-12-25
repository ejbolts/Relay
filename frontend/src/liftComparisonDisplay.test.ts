import { describe, expect, it } from 'vitest';
import {
  headToHeadScore,
  leaderOf,
  liftBarShare,
  liftRowSummary,
  MAX_HEAD_TO_HEAD_LIFTS,
  orderLiftsForPicker,
  toggleLiftSelection,
} from './liftComparisonDisplay';
import type { LiftBest, LiftComparison } from './types';
import { KG_TO_LB } from './weightUnits';

function best(estimated_1rm: number, exercise_id = 'ex', normalised = false): LiftBest {
  return {
    exercise_id,
    weight_kg: 100,
    reps: 5,
    estimated_1rm,
    achieved_date: '2026-01-01',
    normalised,
  };
}

function lift(name: string, yours: number | null, theirs: number | null): LiftComparison {
  return {
    exercise_id: `mine-${name}`,
    name,
    muscle_group: 'Chest',
    equipment: 'Barbell',
    yours: yours === null ? null : best(yours, `mine-${name}`),
    theirs: theirs === null ? null : best(theirs, `theirs-${name}`),
  };
}

/** An assisted lift: the help and the reps of each side's best, whose estimate is of the help. */
function helped(yours: [number, number] | null, theirs: [number, number] | null): LiftComparison {
  const side = (figures: [number, number] | null): LiftBest | null =>
    figures && {
      ...best(figures[0] * (1 + figures[1] / 30)),
      weight_kg: figures[0],
      reps: figures[1],
      assisted: true,
    };
  return { ...lift('Assisted Pull-up', null, null), yours: side(yours), theirs: side(theirs) };
}

describe('liftComparisonDisplay', () => {
  it('determines leader, bar share and overall score', () => {
    const squat = lift('Squat', 154, 140);
    const bench = lift('Bench', 116.7, 121);
    const row = lift('Row', 100, 100);
    const curl = lift('Curl', 40, null);
    const deadlift = lift('Deadlift', null, 200);

    expect([squat, bench, row, curl, deadlift].map(leaderOf)).toEqual([
      'you',
      'them',
      'level',
      null,
      null,
    ]);
    expect(liftBarShare(squat)).toBeCloseTo((154 / 294) * 100);
    expect(liftBarShare(lift('Skewed', 1, 200))).toBeCloseTo((1 / 201) * 100);
    expect(liftBarShare(lift('Zero', 0, 0))).toBeNull();
    expect(liftBarShare(curl)).toBeNull();

    const score = headToHeadScore([squat, bench, row, curl, deadlift], 'Sam');
    expect(score).toEqual({
      yours: 1,
      theirs: 1,
      level: 1,
      scored: 3,
      label: 'You lead 1 lift, Sam leads 1 lift, 1 lift level',
    });

    const withoutLevel = headToHeadScore([squat, bench], 'Sam');
    expect(withoutLevel.label).toBe('You lead 1 lift, Sam leads 1 lift');
  });

  it('summarises each row for screen readers', () => {
    const bench = lift('Bench', 116.7, 121);
    const curl = lift('Curl', 40, null);
    expect(liftRowSummary(bench, 'Sam', 'kg')).toBe('Bench: you 116.7 kg, Sam 121 kg');
    expect(liftRowSummary(curl, 'Sam', 'kg')).toBe('Curl: you 40 kg, Sam no sets yet');
  });

  it('lets less help lead on an assisted lift, then more reps', () => {
    expect(leaderOf(helped([20, 8], [40, 12]))).toBe('you');
    expect(leaderOf(helped([40, 12], [20, 8]))).toBe('them');
    expect(leaderOf(helped([20, 8], [20, 9]))).toBe('them');
    expect(leaderOf(helped([20, 8], [20, 8]))).toBe('level');
    // 44 lb typed and 44 lb imported.
    expect(leaderOf(helped([44 / KG_TO_LB, 8], [19.958, 8]))).toBe('level');
    expect(leaderOf(helped([5, 8], [0, 3]))).toBe('them');
    expect(leaderOf(helped([20, 8], null))).toBeNull();
    expect(headToHeadScore([helped([20, 8], [40, 8]), lift('Bench', 100, 90)], 'Sam').label).toBe(
      'You lead 2 lifts, Sam leads 0 lifts',
    );
  });

  it('gives the leader of an assisted lift the longer part of the bar', () => {
    expect(liftBarShare(helped([20, 8], [40, 8]))).toBeCloseTo((40 / 60) * 100);
    expect(liftBarShare(helped([20, 10], [20, 8]))).toBeCloseTo((10 / 18) * 100);
    expect(liftBarShare(helped([20, 8], [0, 8]))).toBe(0);
    expect(liftBarShare(helped([0, 5], [0, 5]))).toBe(50);
  });

  it('ranks a weight lifted above help where the members’ own exercises differ', () => {
    const mixed = { ...helped([60, 8], null), theirs: best(10) };
    expect(leaderOf(mixed)).toBe('them');
    expect(liftBarShare(mixed)).toBeNull();
  });

  it('compares the estimates as before when an older server doesn’t say what is help', () => {
    const { yours, theirs, ...row } = helped([20, 8], [40, 8]);
    const older = {
      ...row,
      yours: best(yours!.estimated_1rm),
      theirs: best(theirs!.estimated_1rm),
    };
    expect(leaderOf(older)).toBe('them');
  });

  it('says help and reps instead of an estimate for screen readers', () => {
    expect(liftRowSummary(helped([20, 8], [0, 1]), 'Sam', 'kg')).toBe(
      'Assisted Pull-up: you 8 reps with 20 kg help, Sam 1 rep with no help',
    );
  });

  it('orders picker lifts: selected first, then both, theirs, yours, neither', () => {
    const lifts = [
      lift('Unlogged', null, null),
      lift('Curl', 40, null),
      lift('Deadlift', null, 200),
      lift('Squat', 154, 140),
      lift('Bench', 116.7, 121),
      lift('Row', 100, 100),
    ];
    const ordered = orderLiftsForPicker(lifts, ['mine-Row']);
    expect(ordered.map((item) => item.name)).toEqual([
      'Row',
      'Bench',
      'Squat',
      'Deadlift',
      'Curl',
      'Unlogged',
    ]);
  });

  it('toggles lifts and enforces the maximum cap', () => {
    let selected: string[] = [];
    for (let i = 0; i < MAX_HEAD_TO_HEAD_LIFTS + 3; i += 1) {
      selected = toggleLiftSelection(selected, `ex-${i}`);
    }
    expect(selected).toHaveLength(MAX_HEAD_TO_HEAD_LIFTS);
    expect(toggleLiftSelection(selected, 'ex-0')).toHaveLength(MAX_HEAD_TO_HEAD_LIFTS - 1);
  });
});
