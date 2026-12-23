import { expect, it } from 'vitest';
import { exerciseInitials } from './exerciseInitials';

it('takes the first letter or digit of the first two words', () => {
  expect(exerciseInitials('Barbell Bench Press')).toBe('BB');
  expect(exerciseInitials('Cycling (Indoor)')).toBe('CI');
  expect(exerciseInitials('  Pull-up ')).toBe('P');
  expect(exerciseInitials('45° Leg Press')).toBe('4L');
  expect(exerciseInitials('Élévation latérale')).toBe('Él');
});
