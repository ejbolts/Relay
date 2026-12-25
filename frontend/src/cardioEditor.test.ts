import { describe, expect, it } from 'vitest';
import {
  cardioSetFacts,
  cardioSetFields,
  cardioTimeSeconds,
  cardioTimeText,
  cardioTotals,
  isCardioOnly,
  isSingleCardioEntry,
  lengthIsCardioTime,
} from './cardioEditor';
import type { WorkoutSetInput } from './types';
import { createWorkoutSet } from './workoutSets';

const set = (values: Partial<WorkoutSetInput> = {}): WorkoutSetInput => ({
  ...createWorkoutSet('cardio', undefined, false),
  completed: true,
  ...values,
});
const cardio = (...sets: WorkoutSetInput[]) => ({ exercise: { kind: 'cardio' as const }, sets });
const strength = (...sets: WorkoutSetInput[]) => ({
  exercise: { kind: 'strength' as const },
  sets,
});

describe('a session that is only cardio', () => {
  it('has cardio and no other exercise', () => {
    expect(isCardioOnly([cardio()])).toBe(true);
    expect(isCardioOnly([cardio(), cardio()])).toBe(true);
    expect(isCardioOnly([cardio(), strength()])).toBe(false);
    expect(isCardioOnly([])).toBe(false);
  });

  it('shows one logged entry on its own, and several or an unticked one as sets', () => {
    expect(isSingleCardioEntry([set()])).toBe(true);
    expect(isSingleCardioEntry([set({ completed: false })])).toBe(false);
    expect(isSingleCardioEntry([set(), set()])).toBe(false);
    expect(isSingleCardioEntry([])).toBe(false);
  });
});

describe('the fields of a cardio set', () => {
  const keys = (name: string, equipment: string, values: Partial<WorkoutSetInput> = {}) =>
    cardioSetFields({ name, equipment }, set(values)).map((field) => field.key);

  it('starts with time, distance and calories', () => {
    for (const [name, equipment] of [
      ['Cycling', 'Bike'],
      ['Stair Climber', 'Machine'],
      ['Running', 'Outdoor / Treadmill'],
    ])
      expect(keys(name, equipment).slice(0, 4)).toEqual([
        'duration_seconds',
        'distance_km',
        'calories_kcal',
        'average_heart_rate_bpm',
      ]);
  });

  it('asks for what the machine measures', () => {
    expect(keys('Cycling', 'Bike').slice(4)).toEqual(['speed_kph']);
    expect(keys('Stair Climber', 'Machine').slice(4)).toEqual(['steps_per_minute']);
    expect(keys('Incline Treadmill Walking', 'Treadmill').slice(4)).toEqual([
      'speed_kph',
      'incline_percent',
    ]);
  });

  it('always has a field for a value that is there', () => {
    expect(keys('Cycling', 'Bike', { incline_percent: 0, steps_per_minute: 80 }).slice(4)).toEqual([
      'speed_kph',
      'steps_per_minute',
      'incline_percent',
    ]);
    expect(keys('Stair Climber', 'Machine', { speed_kph: 3 }).slice(4)).toEqual([
      'speed_kph',
      'steps_per_minute',
    ]);
  });
});

it('lists a folded set in the order of its fields, with less of it beside strength training', () => {
  const values = set({
    duration_seconds: 450,
    distance_km: 2,
    calories_kcal: 95,
    average_heart_rate_bpm: 158,
    speed_kph: 16,
    steps_per_minute: 70,
    incline_percent: 1,
  });
  const running = { name: 'Running' };
  expect(cardioSetFacts(running, values, true)).toEqual([
    '7:30',
    '2 km',
    '95 kcal',
    '158 bpm',
    '1% incline',
    '16 km/h',
    '70 spm',
  ]);
  expect(cardioSetFacts(running, values, false)).toEqual(['7:30', '2 km', '1% incline', '16 km/h']);
  expect(cardioSetFacts({ name: 'Stair Climber' }, values, false).at(-1)).toBe('70 spm');
  expect(cardioSetFacts(running, set(), true)).toEqual([]);
});

it('adds up the finished sets and leaves out what was not measured', () => {
  expect(
    cardioTotals([
      cardio(
        set({ duration_seconds: 600, distance_km: 2.1, calories_kcal: 110 }),
        set({ duration_seconds: 450, distance_km: 2.2 }),
        set({ duration_seconds: 900, distance_km: 9, completed: false }),
      ),
      cardio(set({ duration_seconds: 300 })),
    ]),
  ).toEqual({ seconds: 1350, distanceKm: 4.3, calories: 110 });
  expect(cardioTotals([cardio(set())])).toEqual({
    seconds: null,
    distanceKm: null,
    calories: null,
  });
});

describe('the time field', () => {
  it.each([
    [null, ''],
    [0, '0'],
    [2700, '45'],
    [5400, '90'],
    [450, '7:30'],
    [1965, '32:45'],
    [3930, '1:05:30'],
  ])('shows %s seconds as "%s" and reads the same seconds back', (seconds, text) => {
    expect(cardioTimeText(seconds)).toBe(text);
    expect(cardioTimeSeconds(text)).toBe(seconds);
  });

  it.each([
    ['7.5', 450],
    ['7,5', 450],
    ['7.', 420],
    [' 45 ', 2700],
    ['1:05:00', 3900],
    ['90:00', 5400],
    [':30', 30],
    // Nothing but seconds, so there is only one way to read it.
    ['0:90', 90],
    ['0:05', 5],
  ])('reads "%s" as %s', (text, seconds) => {
    expect(cardioTimeSeconds(text)).toBe(seconds);
  });

  it.each([
    '7:',
    '7:3',
    '7:75',
    '1:60:00',
    '1:5:00',
    '1:05:60',
    '1:05:0',
    '1:05:00:00',
    '1.5:00',
    '.',
    ':',
    '-5',
    'abc',
    '1h 5',
  ])('does not read "%s", instead of guessing', (text) => {
    expect(cardioTimeSeconds(text)).toBeUndefined();
  });
});
describe("a session's length", () => {
  const session = { duration_minutes: 45, start_time: null, end_time: null };
  const ride = cardio(set({ duration_seconds: 2700 }));

  it('is its cardio time when the two are the same', () => {
    expect(lengthIsCardioTime(session, [ride])).toBe(true);
    // A part of a minute is saved as a whole one.
    expect(
      lengthIsCardioTime({ ...session, duration_minutes: 8 }, [
        cardio(set({ duration_seconds: 450 })),
      ]),
    ).toBe(true);
  });

  it('is its own when the session was longer, had clock times or held other training', () => {
    expect(lengthIsCardioTime({ ...session, duration_minutes: 60 }, [ride])).toBe(false);
    expect(lengthIsCardioTime({ ...session, duration_minutes: null }, [ride])).toBe(false);
    expect(lengthIsCardioTime({ ...session, start_time: '18:05', end_time: '18:50' }, [ride])).toBe(
      false,
    );
    expect(lengthIsCardioTime(session, [ride, strength(set())])).toBe(false);
    expect(lengthIsCardioTime({ ...session, duration_minutes: 0 }, [cardio(set())])).toBe(false);
  });
});
