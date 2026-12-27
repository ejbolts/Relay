import { expect, it } from 'vitest';
import { bestExerciseMatches } from './importExerciseMatches';

const exercises = [
  'Back Extension Machine',
  'Back Squat',
  'Barbell Bench Press',
  'Band Biceps Curl',
  'Dumbbell Bench Press',
  'Front Squat',
  'Machine Chest Press',
  'Dumbbell Shoulder Press',
  'Machine Shoulder Press',
  'Overhead Press',
].map((name, index) => ({ id: String(index), name }));

it('lists the closest names first, preferring names that share more words', () => {
  const names = (incoming: string) =>
    bestExerciseMatches(incoming, exercises).map((exercise) => exercise.name);
  expect(names('Bench press (paused)').slice(0, 2)).toEqual([
    'Barbell Bench Press',
    'Dumbbell Bench Press',
  ]);
  expect(names('Zercher Squatz').slice(0, 2)).toEqual(['Back Squat', 'Front Squat']);
  expect(bestExerciseMatches('Bench press', exercises, 1)).toHaveLength(1);
  expect(bestExerciseMatches('', exercises)).toEqual([]);
});

it('lists the overhead press for the other names of a shoulder press', () => {
  const names = (incoming: string) =>
    bestExerciseMatches(incoming, exercises, 3).map((exercise) => exercise.name);
  expect(names('Shoulder Press')).toEqual([
    'Overhead Press',
    'Machine Shoulder Press',
    'Dumbbell Shoulder Press',
  ]);
  expect(names('OHP')[0]).toBe('Overhead Press');
  expect(names('Shoulder Press (Dumbbell)')[0]).toBe('Dumbbell Shoulder Press');
});

it('lists the standard exercise for other ways apps word it', () => {
  const library = [
    'Cable Fly',
    'Cable Lateral Raise',
    'Triceps Pushdown',
    'Hiking',
    'Walking',
    'Running',
  ].map((name, index) => ({ id: String(index), name }));
  const first = (incoming: string) => bestExerciseMatches(incoming, library, 1)[0]?.name;
  expect(first('Single Arm Cable Crossover')).toBe('Cable Fly');
  expect(first('Triceps Pressdown')).toBe('Triceps Pushdown');
  expect(first('Hike')).toBe('Hiking');
  expect(first('Walk')).toBe('Walking');
});
