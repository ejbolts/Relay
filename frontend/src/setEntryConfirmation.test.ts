import { describe, expect, it } from 'vitest';
import {
  isUnusuallyHighWeight,
  referenceSetWeight,
  unusualSetEntryWarning,
  usualExerciseReps,
} from './setEntryConfirmation';

describe('the weight a set is compared with', () => {
  const row = (
    weight_kg: number | null,
    more: Partial<Parameters<typeof referenceSetWeight>[0][number]> = {},
  ) => ({
    weight_kg,
    set_type: 'normal' as const,
    warmup: false,
    ...more,
  });
  const suggested = (weight_kg: number) =>
    row(weight_kg, { fromPrevious: true, suggested: { weight_kg, reps: 8 } });
  const asks = (sets: ReturnType<typeof row>[], index: number) =>
    unusualSetEntryWarning({
      reps: 8,
      weightKg: sets[index].weight_kg,
      referenceWeightKg: referenceSetWeight(sets, index),
    })?.title ?? null;

  it('takes the nearest set of the same kind, those before it first', () => {
    const warmup = row(40, { set_type: 'warmup', warmup: true });
    expect(referenceSetWeight([warmup, row(60), row(65), row(70)], 2)).toBe(60);
    expect(referenceSetWeight([warmup, row(60), row(65)], 1)).toBe(65);
    expect(referenceSetWeight([warmup, row(60)], 1)).toBe(40);
    expect(referenceSetWeight([row(null), row(60)], 1)).toBeNull();
  });

  it("does not question Relay's own suggestion before a much lighter set", () => {
    expect(asks([suggested(60), suggested(25)], 0)).toBeNull();
    // A small step up from it either, or with only the reps changed.
    const own = { suggested: { weight_kg: 60, reps: 8 } };
    expect(asks([row(62.5, own), suggested(25)], 0)).toBeNull();
    expect(asks([row(60, own), suggested(25)], 0)).toBeNull();
    // On its own, with nothing beside it to compare with.
    expect(asks([suggested(320)], 0)).toBeNull();
  });

  it('still questions a slip in typing', () => {
    // Left unticked in a saved workout, which is being edited or resumed: nobody suggested it.
    expect(asks([row(60), row(600), row(60)], 1)).toBe('Is 600 kg intended?');
    const typed = row(600, { suggested: { weight_kg: 60, reps: 8 } });
    expect(asks([typed, suggested(25)], 0)).toBe('Is 600 kg intended?');
    expect(asks([typed, suggested(60)], 0)).toBe('Is 600 kg intended?');
    // Typed with no suggestion to go by, as in a new exercise.
    expect(asks([row(60), row(25)], 0)).toBe('Is 60 kg intended?');
  });
});

describe('set entry confirmation', () => {
  it('suppresses rep warnings only, retaining an independent high-weight warning', () => {
    expect(
      unusualSetEntryWarning({
        reps: 30,
        weightKg: 80,
        referenceWeightKg: 80,
        skipHighRepWarning: true,
      }),
    ).toBeNull();
    const warning = unusualSetEntryWarning({
      reps: 30,
      weightKg: 300,
      referenceWeightKg: 80,
      skipHighRepWarning: true,
    });
    expect(warning?.title).toBe('Is 300 kg intended?');
    expect(warning?.highReps).toBe(false);
    expect(warning?.message).not.toContain('reps');
  });

  it('offers the rep preference on rep-only and combined warnings, but not weight-only warnings', () => {
    expect(
      unusualSetEntryWarning({ reps: 25, weightKg: 80, referenceWeightKg: 80 })?.highReps,
    ).toBe(true);
    expect(
      unusualSetEntryWarning({ reps: 25, weightKg: 300, referenceWeightKg: 80 })?.highReps,
    ).toBe(true);
    expect(
      unusualSetEntryWarning({ reps: 5, weightKg: 300, referenceWeightKg: 80 })?.highReps,
    ).toBe(false);
  });

  it('warns when a newly logged set is over 20 reps', () => {
    expect(unusualSetEntryWarning({ reps: 21, weightKg: 80, referenceWeightKg: 80 })?.title).toBe(
      'Add high rep set?',
    );
  });

  it('asks about high reps only when they are well above what is usual for the exercise', () => {
    const asks = (reps: number, usualReps: number | null) =>
      unusualSetEntryWarning({ reps, usualReps, weightKg: 80, referenceWeightKg: 80 }) !== null;
    // Calf raises: 25 is usual, and so is a good day.
    expect(asks(25, 25)).toBe(false);
    expect(asks(37, 25)).toBe(false);
    expect(asks(38, 25)).toBe(true);
    // A typing slip: 100 for 10, 250 for 25, 55 for 5.
    expect(asks(100, 10)).toBe(true);
    expect(asks(250, 25)).toBe(true);
    expect(asks(55, 5)).toBe(true);
    // Never logged before, and never below the limit however few are usual.
    expect(asks(21, null)).toBe(true);
    expect(asks(20, 3)).toBe(false);
    // The weight is still checked.
    expect(
      unusualSetEntryWarning({ reps: 25, usualReps: 25, weightKg: 300, referenceWeightKg: 80 }),
    ).toMatchObject({ title: 'Is 300 kg intended?', highReps: false });
  });

  it('takes the usual reps from the ticked sets of this workout and the last three sessions', () => {
    const set = (reps: number | null, completed = true) => ({ reps, completed });
    const session = (...reps: number[]) => ({ sets: reps.map((value) => set(value)) });
    expect(usualExerciseReps([set(25, false), set(null)], [])).toBeNull();
    expect(usualExerciseReps([set(25), set(40, false)], [session(12)])).toBe(25);
    // A heavy day last time doesn't hide the light day before it.
    expect(usualExerciseReps([], [session(12, 10), session(30, 25)])).toBe(30);
    expect(usualExerciseReps([], [session(12), session(10), session(11), session(100)])).toBe(12);
  });

  it('does not warn when editing another field on an existing high-rep set', () => {
    expect(
      unusualSetEntryWarning({
        reps: 25,
        originalReps: 25,
        weightKg: 80,
        referenceWeightKg: 80,
      }),
    ).toBeNull();
  });

  it('detects doubled loads, 100 kg jumps, and high values without a reference', () => {
    expect(isUnusuallyHighWeight(120, 60)).toBe(true);
    expect(isUnusuallyHighWeight(280, 180)).toBe(true);
    expect(isUnusuallyHighWeight(300, null)).toBe(true);
    expect(isUnusuallyHighWeight(180, 100)).toBe(false);
  });

  it('combines both warnings when reps and weight are unusually high', () => {
    expect(unusualSetEntryWarning({ reps: 30, weightKg: 300, referenceWeightKg: 100 })?.title).toBe(
      'Add high rep and weight set?',
    );
  });

  it('keeps warning thresholds in kg and describes the entered and reference loads in pounds', () => {
    const warning = unusualSetEntryWarning({ reps: 5, weightKg: 120, referenceWeightKg: 60 }, 'lb');
    expect(warning?.title).toBe('Is 264.6 lb intended?');
    expect(warning?.message).toContain('132.3 lb');
    expect(warning?.message).not.toContain('kg');
    expect(
      unusualSetEntryWarning({ reps: 5, weightKg: 100, referenceWeightKg: 80 }, 'lb'),
    ).toBeNull();
  });
});
