import { describe, expect, it } from 'vitest';
import { STRONG_MATCH, isMatchedWord, mergeSuggestions } from './exerciseMergeSuggestions';
import type { Exercise } from './types';

let id = 0;
function exercise(
  name: string,
  muscle_group: string,
  equipment: string | null,
  extra: Partial<Exercise> = {},
): Exercise {
  id += 1;
  return {
    id: `exercise-${id}`,
    name,
    category: 'push',
    kind: 'strength',
    muscle_group,
    equipment,
    is_custom: false,
    is_favorite: false,
    muscle_contributions: [],
    ...extra,
  };
}
const custom = (name: string, muscle: string, equipment: string | null) =>
  exercise(name, muscle, equipment, { is_custom: true });

const library = [
  exercise('Dumbbell Bench Press', 'Chest', 'Dumbbell'),
  exercise('Barbell Bench Press', 'Chest', 'Barbell', { alternative_names: ['Bench Press'] }),
  exercise('Lateral Raise', 'Shoulders', 'Dumbbell'),
  exercise('Cable Lateral Raise', 'Shoulders', 'Cable'),
  exercise('Overhead Press', 'Shoulders', 'Barbell', { alternative_names: ['Military Press'] }),
  exercise('Dumbbell Shoulder Press', 'Shoulders', 'Dumbbell'),
  exercise('Machine Shoulder Press', 'Shoulders', 'Machine'),
  exercise('Triceps Pushdown', 'Triceps', 'Cable'),
  exercise('EZ Bar Skullcrusher', 'Triceps', 'EZ bar'),
  exercise('Romanian Deadlift', 'Hamstrings', 'Barbell'),
  exercise('Lying Leg Curl', 'Hamstrings', 'Machine'),
  exercise('Lat Pulldown', 'Lats', 'Cable'),
  exercise('Leg Extension', 'Quads', 'Machine'),
  exercise('Dumbbell Curl', 'Biceps', 'Dumbbell'),
  exercise('Cable Biceps Curl', 'Biceps', 'Cable'),
  exercise('My other press', 'Chest', 'Dumbbell', { is_custom: true }),
  exercise('Treadmill Run', 'Cardio', null, { kind: 'cardio', category: 'cardio' }),
];
const top = (source: Exercise) => mergeSuggestions(source, library)[0]?.exercise.name;

describe('mergeSuggestions', () => {
  it.each([
    ['DB Bench Press', 'Chest', 'Dumbbell', 'Dumbbell Bench Press'],
    ['Lateral raises', 'Shoulders', 'Dumbbell', 'Lateral Raise'],
    ['Skullcrushers', 'Triceps', 'EZ bar', 'EZ Bar Skullcrusher'],
    ['Tricep rope pushdown', 'Triceps', 'Cable', 'Triceps Pushdown'],
    ['Benchpress', 'Chest', 'Barbell', 'Barbell Bench Press'],
    ['Lat pull down', 'Lats', 'Cable', 'Lat Pulldown'],
    ['RDL', 'Hamstrings', 'Barbell', 'Romanian Deadlift'],
    ['Hamstring curl', 'Hamstrings', 'Machine', 'Lying Leg Curl'],
    ['Leg ext', 'Quads', 'Machine', 'Leg Extension'],
    ['Latteral raise', 'Shoulders', 'Dumbbell', 'Lateral Raise'],
    ['Military press', 'Shoulders', 'Barbell', 'Overhead Press'],
    ['Shoulder Press', 'Shoulders', 'Barbell', 'Overhead Press'],
    ['Standing shoulder press', 'Shoulders', null, 'Overhead Press'],
    ['OHP', 'Shoulders', null, 'Overhead Press'],
    ['DB shoulder press', 'Shoulders', null, 'Dumbbell Shoulder Press'],
    ['Shoulder Press', 'Shoulders', 'Machine', 'Machine Shoulder Press'],
  ])('suggests %s → the standard exercise', (name, muscle, equipment, expected) => {
    expect(top(custom(name, muscle, equipment))).toBe(expected);
  });

  it('scores a known alternative name as a certain match', () => {
    const [suggestion] = mergeSuggestions(custom('military  PRESS', 'Shoulders', null), library);
    expect(suggestion).toMatchObject({ score: 1, ready: false });
    expect(suggestion.exercise.name).toBe('Overhead Press');
  });

  it('offers an imported shoulder press the overhead press first, with the other presses', () => {
    // An import names the exercise and credits its whole muscle group, with no equipment.
    const source = custom('Shoulder Press', 'Shoulders', null);
    const suggestions = mergeSuggestions(source, library);
    // Equally close presses list the free weights first.
    expect(suggestions.map((item) => [item.exercise.name, item.score])).toEqual([
      ['Overhead Press', 1],
      ['Dumbbell Shoulder Press', 1],
      ['Machine Shoulder Press', 1],
    ]);
    expect(mergeSuggestions(source, library, { minimum: STRONG_MATCH })[0].exercise.name).toBe(
      'Overhead Press',
    );
    const words = 'Dumbbell Shoulder Press'.split(' ');
    expect(words.filter((word) => isMatchedWord(word, suggestions[1].matchedWords))).toEqual([
      'Shoulder',
      'Press',
    ]);
  });

  it('never suggests another equipment variant than the one the name gives', () => {
    const names = mergeSuggestions(custom('DB press', 'Chest', null), library).map(
      (item) => item.exercise.name,
    );
    expect(names).toContain('Dumbbell Bench Press');
    expect(names).not.toContain('Barbell Bench Press');
  });

  it('prefers the custom exercise’s own equipment and ready merges', () => {
    expect(
      mergeSuggestions(custom('Bicep curl', 'Biceps', 'Dumbbell'), library).map(
        (item) => item.exercise.name,
      ),
    ).toEqual(['Dumbbell Curl', 'Cable Biceps Curl']);
    expect(
      mergeSuggestions(custom('Lateral raises', 'Shoulders', 'Dumbbell'), library).map((item) => [
        item.exercise.name,
        item.ready,
      ]),
    ).toEqual([
      ['Lateral Raise', true],
      ['Cable Lateral Raise', false],
    ]);
  });

  it('lowers a name match that works different muscles', () => {
    const score = (muscle: string) =>
      mergeSuggestions(custom('Rope pushdown', muscle, 'Cable'), library)[0]?.score ?? 0;
    expect(score('Triceps')).toBeGreaterThanOrEqual(0.6);
    expect(score('Lats')).toBeLessThan(0.6);
  });

  it('suggests only standard exercises of the same kind, for custom exercises', () => {
    expect(mergeSuggestions(custom('My other press', 'Chest', 'Dumbbell'), library)).toEqual([]);
    expect(mergeSuggestions(custom('Treadmill run', 'Cardio', null), library)).toEqual([]);
    expect(mergeSuggestions(library[0], library)).toEqual([]);
    expect(mergeSuggestions(custom('Neck harness', 'Neck', null), library)).toEqual([]);
  });

  it('honours the limit and minimum score', () => {
    const source = custom('Lateral raises', 'Shoulders', 'Dumbbell');
    expect(mergeSuggestions(source, library, { limit: 1 })).toHaveLength(1);
    expect(mergeSuggestions(source, library, { minimum: 0.8 })).toHaveLength(1);
  });

  it('reports the matched words for highlighting', () => {
    const [suggestion] = mergeSuggestions(custom('DB Bench', 'Chest', null), library);
    const words = 'Dumbbell Bench Press'.split(' ');
    expect(words.filter((word) => isMatchedWord(word, suggestion.matchedWords))).toEqual([
      'Dumbbell',
      'Bench',
    ]);
  });
});

describe('mergeSuggestions for Strong and Hevy names', () => {
  const lifts = [
    exercise('Barbell Bench Press', 'Chest', 'Barbell', { alternative_names: ['Bench Press'] }),
    exercise('Barbell Curl', 'Biceps', 'Barbell'),
    exercise('EZ Bar Preacher Curl', 'Biceps', 'EZ bar'),
    exercise('EZ Bar Skullcrusher', 'Triceps', 'EZ bar'),
    exercise('Single-Arm Preacher Curl', 'Biceps', 'Dumbbell'),
    exercise('Machine Bicep Preacher Curl', 'Biceps', 'Machine'),
    exercise('Dumbbell Curl', 'Biceps', 'Dumbbell'),
    exercise('Hammer Curl', 'Biceps', 'Dumbbell'),
    exercise('Cable Hammer Curl', 'Biceps', 'Cable'),
    exercise('Back Squat', 'Quads', 'Barbell', { alternative_names: ['Squat'] }),
    exercise('Front Squat', 'Quads', 'Barbell'),
    exercise('Hack Squat', 'Quads', 'Machine'),
    exercise('Smith Machine Squat', 'Quads', 'Smith machine'),
    exercise('Deadlift', 'Posterior chain', 'Barbell'),
    exercise('Dumbbell Lunge', 'Quads', 'Dumbbell'),
    exercise('Push-up', 'Chest', 'Bodyweight', { alternative_names: ['Push Ups'] }),
    exercise('Hanging Leg Raise', 'Core', 'Bodyweight'),
    exercise('Cable Fly', 'Chest', 'Cable', { alternative_names: ['Cable Crossover'] }),
    exercise('Cable Lateral Raise', 'Shoulders', 'Cable'),
    exercise('Dumbbell Row', 'Mid / Upper Back', 'Dumbbell'),
    exercise('Seated Cable Row', 'Mid / Upper Back', 'Cable'),
    exercise('Lat Pulldown', 'Lats', 'Cable'),
    exercise('Single-Arm Cable Lat Pulldown', 'Lats', 'Cable'),
    exercise('Triceps Pushdown', 'Triceps', 'Cable'),
    exercise('Single-Arm Cable Triceps Pushdown', 'Triceps', 'Cable', {
      alternative_names: ['One Arm Tricep Rope Pushdown'],
    }),
    exercise('Walking', 'Cardio', null, { kind: 'cardio', category: 'cardio' }),
    exercise('Hiking', 'Cardio', null, { kind: 'cardio', category: 'cardio' }),
  ];
  /** The "Looks like …" card's exercise for an imported custom exercise, if any. */
  const card = (name: string, muscle: string, extra: Partial<Exercise> = {}) =>
    mergeSuggestions(exercise(name, muscle, null, { is_custom: true, ...extra }), lifts, {
      minimum: STRONG_MATCH,
      limit: 1,
    })[0]?.exercise.name ?? null;
  const listed = (name: string, muscle: string) =>
    mergeSuggestions(custom(name, muscle, null), lifts).map((item) => item.exercise.name);

  it.each([
    ['Decline Bench Press (Barbell)', 'Chest'],
    ['Sumo Deadlift (Barbell)', 'Posterior chain'],
    ['Reverse Curl (Barbell)', 'Forearms'],
    ['Concentration Curl (Dumbbell)', 'Biceps'],
    ['Zercher Squat (Barbell)', 'Quads'],
    ['Squat (Dumbbell)', 'Quads'],
    ['Flat Leg Raise', 'Core'],
    ['Kipping Pull Up', 'Lats'],
    ['Clap Push Ups', 'Chest'],
    ['One Arm Push Up', 'Chest'],
    ['Single Leg Extensions', 'Quads'],
    ['Overhead Dumbbell Lunge', 'Quads'],
  ])('points out no standard exercise for the variant %s', (name, muscle) => {
    expect(card(name, muscle)).toBeNull();
  });

  it('still lists a variant’s nearest exercise under Suggested', () => {
    expect(listed('Decline Bench Press (Barbell)', 'Chest')).toEqual(['Barbell Bench Press']);
  });

  it.each([
    ['Preacher Curl (Barbell)', 'Biceps', 'EZ Bar Preacher Curl'],
    ['Skullcrusher (Barbell)', 'Triceps', 'EZ Bar Skullcrusher'],
    ['Preacher Curl (Dumbbell)', 'Biceps', 'Single-Arm Preacher Curl'],
    ['Bicep Curl (Machine)', 'Biceps', 'Machine Bicep Preacher Curl'],
    ['Reverse Lunge (Dumbbell)', 'Quads', 'Dumbbell Lunge'],
    ['Pinwheel Curl (Dumbbell)', 'Biceps', 'Hammer Curl'],
    ['Cross Body Hammer Curl', 'Biceps', 'Hammer Curl'],
    ['Single Arm Cable Crossover', 'Chest', 'Cable Fly'],
    ['Low Cable Fly Crossovers', 'Chest', 'Cable Fly'],
    ['Seated Chest Flys (Cable)', 'Chest', 'Cable Fly'],
    ['Single Arm Lateral Raise (Cable)', 'Shoulders', 'Cable Lateral Raise'],
    ['Bent Over Row (Dumbbell)', 'Mid / Upper Back', 'Dumbbell Row'],
    ['Seated Wide-Grip Row (Cable)', 'Mid / Upper Back', 'Seated Cable Row'],
    ['Lat Pulldown - Close Grip (Cable)', 'Lats', 'Lat Pulldown'],
    ['Bench Press - Wide Grip (Barbell)', 'Chest', 'Barbell Bench Press'],
    ['Single Arm Lat Pulldown', 'Lats', 'Single-Arm Cable Lat Pulldown'],
    ['Triceps Rope Pushdown', 'Triceps', 'Triceps Pushdown'],
    ['Full Squat (Barbell)', 'Quads', 'Back Squat'],
  ])('points %s to %s', (name, muscle, expected) => {
    expect(card(name, muscle)).toBe(expected);
  });

  it('keeps hikes and walks apart, now that both are standard exercises', () => {
    const cardio = { kind: 'cardio', category: 'cardio' } as const;
    const names = (name: string) =>
      mergeSuggestions(exercise(name, 'Cardio', null, { is_custom: true, ...cardio }), lifts).map(
        (item) => item.exercise.name,
      );
    expect(names('Hikes')).toEqual(['Hiking']);
    expect(names('Walk')).toEqual(['Walking']);
  });

  it('keeps a machine squat to Suggested, since the hack squat and Smith squat both fit', () => {
    expect(card('Squat (Machine)', 'Quads')).toBeNull();
    expect(listed('Squat (Machine)', 'Quads')[0]).toBe('Hack Squat');
  });

  it('reads another name in any order as a certain match', () => {
    const [suggestion] = mergeSuggestions(custom('Squat', 'Quads', null), lifts);
    expect(suggestion).toMatchObject({ score: 1 });
    expect(mergeSuggestions(custom('Crossover cable', 'Chest', null), lifts)[0]).toMatchObject({
      score: 1,
      exercise: { name: 'Cable Fly' },
    });
  });

  it('prefers free weights among equally close matches', () => {
    expect(listed('Hammer curls', 'Biceps').slice(0, 2)).toEqual([
      'Hammer Curl',
      'Cable Hammer Curl',
    ]);
  });

  it('marks both words of a one-arm name as matched', () => {
    const [suggestion] = mergeSuggestions(custom('One arm lat pulldown', 'Lats', 'Cable'), lifts);
    expect(suggestion.exercise.name).toBe('Single-Arm Cable Lat Pulldown');
    expect(
      ['Single', 'Arm', 'Cable', 'Lat', 'Pulldown'].filter((word) =>
        isMatchedWord(word, suggestion.matchedWords),
      ),
    ).toEqual(['Single', 'Arm', 'Lat', 'Pulldown']);
  });
});
