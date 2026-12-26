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
    expect(
      holdUnits('Train on 12 Mondays, each with up to two missed in the seven before it'),
    ).toBe('Train on 12\u00a0Mondays, each with up to two missed in the seven before\u00a0it');
    expect(holdUnits('Rest')).toBe('Rest');
  });
});
