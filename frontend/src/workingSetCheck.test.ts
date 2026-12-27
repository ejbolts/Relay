import { describe, expect, it } from 'vitest';
import {
  countWarmupsAsWorking,
  loggedOnlyWarmups,
  untickedSetsNote,
  warmupOnlyMovements,
  warmupReminderTitle,
  warmupSetLabel,
} from './workingSetCheck';

const warmup = (weight_kg: number | null, completed = true) => ({
  set_type: 'warmup' as const,
  warmup: true,
  failed: false,
  weight_kg,
  completed,
});
const working = (weight_kg: number | null, completed = true) => ({
  set_type: 'normal' as const,
  warmup: false,
  failed: false,
  weight_kg,
  completed,
});

describe('working set check', () => {
  it('flags logged sets that are all warm-ups, ignoring planned sets', () => {
    expect(loggedOnlyWarmups([warmup(20, false)])).toBe(false);
    expect(loggedOnlyWarmups([warmup(20), working(60, false)])).toBe(true);
    expect(loggedOnlyWarmups([warmup(20), working(60)])).toBe(false);
  });
});

describe('the warm-ups-only reminder', () => {
  it('says "No working sets" only of a workout without any', () => {
    expect(warmupReminderTitle(1, 0)).toBe('No working sets');
    expect(warmupReminderTitle(1, 4)).toBe('Only warm-\u2060ups in 1 exercise');
    expect(warmupReminderTitle(2, 4)).toBe('Only warm-\u2060ups in 2 exercises');
  });

  it('names strength exercises whose logged sets are all warm-ups, never cardio', () => {
    const movements = [
      {
        name: 'squat',
        exercise: { kind: 'strength' as const },
        sets: [warmup(60), working(80, false)],
      },
      { name: 'bench', exercise: { kind: 'strength' as const }, sets: [warmup(40), working(60)] },
      { name: 'row', exercise: { kind: 'cardio' as const }, sets: [warmup(null)] },
    ];
    expect(warmupOnlyMovements(movements).map((item) => item.name)).toEqual(['squat']);
  });

  it('counts the ticked warm-ups it names as working sets and leaves everything else alone', () => {
    const strength = { kind: 'strength' as const };
    const movements = [
      { exercise: strength, sets: [warmup(60), warmup(70), warmup(80, false), working(90, false)] },
      { exercise: strength, sets: [warmup(40), working(60)] },
      { exercise: { kind: 'cardio' as const }, sets: [warmup(null)] },
      { exercise: strength, sets: [warmup(20, false)] },
    ];
    const counted = countWarmupsAsWorking(movements);
    expect(counted[0].sets).toEqual([
      working(60),
      working(70),
      warmup(80, false),
      working(90, false),
    ]);
    expect(counted.slice(1)).toEqual(movements.slice(1));
    expect(warmupOnlyMovements(counted)).toEqual([]);
  });

  it('says how many entered sets are left unticked, and nothing when none are', () => {
    expect(untickedSetsNote(0)).toBeNull();
    expect(untickedSetsNote(1)).toBe("1 set isn't ticked and won't count.");
    expect(untickedSetsNote(3)).toBe("3 sets aren't ticked and won't count.");
  });

  it('describes each warm-up by what was entered', () => {
    expect(warmupSetLabel({ weight_kg: 60, reps: 10 }, 'kg', 1)).toBe('60 kg × 10');
    expect(warmupSetLabel({ weight_kg: null, reps: 10 }, 'kg', 1)).toBe('10 reps');
    expect(warmupSetLabel({ weight_kg: 60, reps: null }, 'kg', 1)).toBe('60 kg');
    expect(warmupSetLabel({ weight_kg: null, reps: null }, 'kg', 2)).toBe('Set 2');
  });
});
