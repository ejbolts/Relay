import { describe, expect, it } from 'vitest';
import { holdUnits } from './profileBorderLabels';

describe('holdUnits', () => {
  it('keeps each number on the line of the word after it', () => {
    expect(holdUnits('Log a workout on 100 days within any 200 days')).toBe(
      'Log a workout on 100\u00a0days within any 200\u00a0days',
    );
    expect(holdUnits('Climb 8,849 m on foot')).toBe('Climb 8,849\u00a0m on\u00a0foot');
    expect(holdUnits('Tier 1, 2 or none')).toBe('Tier 1, 2\u00a0or\u00a0none');
  });

  it('leaves no word alone on the last line, and joins no more than two', () => {
    expect(holdUnits('Train 12 Mondays, with up to two missed in any eight')).toBe(
      'Train 12\u00a0Mondays, with up to two missed in any\u00a0eight',
    );
    expect(holdUnits('Rest')).toBe('Rest');
  });
});
