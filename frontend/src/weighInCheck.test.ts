import { describe, expect, it } from 'vitest';
import { goalReachedMessage, unlikelyWeighIn, weighInQuestion, type WeighIn } from './weighInCheck';
import { weightToKg } from './weightUnits';

const at = (measurement_date: string, weight_kg: number): WeighIn => ({
  measurement_date,
  weight_kg,
});
const TODAY = '2026-12-24';
/** Numbers keep to their unit with a space that never breaks; the words are read with plain ones. */
const plain = (text?: string | null) => text?.replaceAll('\u00a0', ' ') ?? null;
const ask = (weighIn: WeighIn, history: WeighIn[], unit: 'kg' | 'lb' = 'kg') => {
  const question = weighInQuestion(weighIn, history, unit);
  return question && { title: plain(question.title), message: plain(question.message)! };
};
const daily = [at('2026-12-23', 83.3), at('2026-12-22', 83.6), at('2026-12-16', 84.1)];
const asks = (kg: number, history: WeighIn[], date = TODAY) =>
  unlikelyWeighIn(at(date, kg), history) !== null;

describe('unlikelyWeighIn', () => {
  it('asks about swapped digits, a lost digit or point and pounds typed as kilograms', () => {
    for (const slip of [38.1, 73.3, 93.3, 8.33, 8.1, 183.6, 37.8]) {
      expect(asks(slip, daily), `${slip}`).toBe(true);
    }
    expect(asks(450, [at('2026-12-23', 45)])).toBe(true);
  });

  it('says nothing about a day of water, food and clothes', () => {
    for (const kg of [83.3, 80, 87.5, 76.5, 91]) expect(asks(kg, daily), `${kg}`).toBe(false);
  });

  it('allows more the longer ago the last check-in was', () => {
    expect(asks(75, [at('2026-12-23', 83.3)])).toBe(true);
    expect(asks(75, [at('2026-11-24', 83.3)])).toBe(false);
    // Half a year of losing or gaining, and years away, are not a slip…
    expect(asks(63, [at('2026-06-24', 83.3)])).toBe(false);
    expect(asks(110, [at('2026-06-24', 83.3)])).toBe(false);
    expect(asks(80, [at('2023-12-24', 140)])).toBe(false);
    // …but swapped digits and pounds still are.
    expect(asks(38.1, [at('2023-12-24', 83.3)])).toBe(true);
    expect(asks(183.6, [at('2023-12-24', 83.3)])).toBe(true);
  });

  it('treats a child-size account like any other', () => {
    const child = [at('2026-12-17', 31.4), at('2026-12-10', 31.2)];
    expect(asks(31.9, child)).toBe(false);
    expect(asks(13.4, child)).toBe(true);
    expect(asks(69.2, child)).toBe(true);
    // A year of growing.
    expect(asks(38, [at('2025-12-24', 31.4)])).toBe(false);
  });

  it('asks about a first check-in only when hardly anyone weighs that', () => {
    for (const kg of [16, 38.1, 83.3, 183.6, 290]) expect(asks(kg, []), `${kg}`).toBe(false);
    for (const kg of [8.3, 330]) expect(asks(kg, []), `${kg}`).toBe(true);
  });

  it('does not question the weight that puts a saved slip right', () => {
    // The day after a slip, and on the same day.
    expect(asks(83.1, [at('2026-12-23', 38.1), at('2026-12-22', 83.3)])).toBe(false);
    expect(asks(83.1, [at(TODAY, 38.1), at('2026-12-22', 83.3)])).toBe(false);
    // A first check-in corrected on its own day.
    expect(asks(83.1, [at(TODAY, 38.1)])).toBe(false);
  });

  it('does not question a number again once it has been saved', () => {
    expect(asks(38.1, [at(TODAY, 38.1), ...daily])).toBe(false);
    expect(asks(38.4, [at('2026-12-23', 38.1), at('2026-12-22', 83.3)])).toBe(false);
  });

  it('compares an older day with the check-ins around it', () => {
    const history = [at('2026-12-23', 70), at('2026-06-02', 90), at('2026-05-20', 91)];
    expect(asks(90.4, history, '2026-06-05')).toBe(false);
    expect(unlikelyWeighIn(at('2026-06-05', 70), history)).toEqual({ comparedWith: history[1] });
  });

  it('leaves a missing date to the save itself', () => {
    expect(asks(83.3, daily, '')).toBe(false);
  });
});

describe('weighInQuestion', () => {
  it('names the number, the check-in it is far from and its date', () => {
    expect(ask(at('2026-12-24', 38.1), [at('2026-12-16', 83.3)])).toEqual({
      title: 'Is 38.1 kg right?',
      message: expect.stringMatching(/^Your check-in on .*16.* was 83\.3 kg\.$/),
    });
    expect(ask(at(TODAY, 83.5), daily)).toBeNull();
  });

  it('says what the number is when it looks like the other unit', () => {
    expect(ask(at(TODAY, 183.6), daily)?.message).toMatch(
      /was 83\.3 kg\. If you typed pounds, that is 83\.3 kg\.$/,
    );
    const typed = ask(at(TODAY, weightToKg(83.3, 'lb')), daily, 'lb');
    expect(typed?.title).toBe('Is 83.3 lb right?');
    expect(typed?.message).toMatch(/was 183\.6 lb\. If you typed kilograms, that is 183\.6 lb\.$/);
  });

  it('never breaks a line between a number and its unit', () => {
    const question = weighInQuestion(at(TODAY, 183.6), daily, 'kg')!;
    expect(question.message.match(/83\.3\u00a0kg/g)).toHaveLength(2);
    expect(question.message).not.toMatch(/\d (kg|lb)/);
  });

  it('has nothing to compare a first check-in with', () => {
    expect(ask(at(TODAY, 8.3), [])?.message).toBe('Your weights are in kilograms.');
    expect(ask(at(TODAY, 330), [])?.message).toBe(
      'Your weights are in kilograms. If you typed pounds, that is 149.7 kg.',
    );
  });
});

describe('goalReachedMessage', () => {
  const goal = (start: number, target: number, range?: [number, number]) => ({
    active: true,
    start_date: '2026-10-01',
    start_weight_kg: start,
    target_weight_kg: target,
    maintenance_min_kg: range?.[0] ?? null,
    maintenance_max_kg: range?.[1] ?? null,
  });
  const losing = goal(86, 82);
  const reached = (
    goals: Parameters<typeof goalReachedMessage>[0],
    kg: number,
    history = daily,
    sex: 'male' | 'female' | null = null,
    date = TODAY,
  ) => plain(goalReachedMessage(goals, at(date, kg), history, sex, 'kg'));

  it('says so for the check-in that reaches a loss or gain goal', () => {
    expect(reached([losing], 82)).toBe('Goal reached: 82 kg');
    expect(reached([losing], 82.1)).toBeNull();
    expect(reached([goal(80, 84.5)], 84.6)).toBe('Goal reached: 84.5 kg');
    expect(reached([goal(80, 84.5)], 84.4)).toBeNull();
    expect(plain(goalReachedMessage([losing], at(TODAY, 81.5), daily, null, 'lb'))).toBe(
      'Goal reached: 180.8 lb',
    );
  });

  it('says it once, not each time the weight crosses the target', () => {
    const before = [at('2026-12-23', 82.4), at('2026-12-20', 81.9), at('2026-12-16', 84.1)];
    expect(reached([losing], 81.8, before)).toBeNull();
    // Saving the same day again, for example with a body fat.
    expect(reached([losing], 81.9, [at(TODAY, 81.9), ...daily])).toBeNull();
    // Being there before the goal began does not count.
    expect(reached([losing], 81.8, [...daily, at('2026-08-01', 81)])).toBe('Goal reached: 82 kg');
  });

  it('only speaks for the newest check-in', () => {
    expect(reached([losing], 81.8, daily, null, '2026-12-20')).toBeNull();
    expect(reached([losing], 81.8, [], null, '2026-09-20')).toBeNull();
  });

  it('stays quiet without a goal, in a maintenance range and after a likely slip', () => {
    expect(reached([], 82)).toBeNull();
    expect(reached([{ ...losing, active: false }], 82)).toBeNull();
    expect(reached([goal(82, 82, [81, 83])], 82)).toBeNull();
    expect(reached([goal(82, 82)], 82)).toBeNull();
    expect(reached([losing], 38.1)).toBeNull();
  });

  it('never marks a loss that goes far past the goal', () => {
    const before = [at('2026-12-01', 83)];
    expect(reached([losing], 79.6, before)).toBe('Goal reached: 82 kg');
    expect(reached([losing], 79.4, before)).toBeNull();
  });

  it('never marks a fast loss, which daily swings are not', () => {
    // Four weeks at 0.5% a week, with a low reading on the day, and at 2% a week.
    const falling = (...kg: number[]) =>
      ['2026-11-26', '2026-12-03', '2026-12-10', '2026-12-17'].map((date, i) => at(date, kg[i]!));
    const lately = { ...goal(83.8, 81.5), start_date: '2026-11-26' };
    expect(reached([lately], 81.4, falling(83.8, 83.4, 83.7, 82.6))).toBe('Goal reached: 81.5 kg');
    const fast = { ...goal(88.6, 81.5), start_date: '2026-11-26' };
    expect(reached([fast], 81.4, falling(88.6, 86.7, 84.9, 83.2))).toBeNull();
    // The weight the goal began at counts, also when no check-in was made that day.
    expect(reached([fast], 81.4, [at('2026-12-17', 83.2)])).toBeNull();
    // So does a loss that turned fast lately, however long ago the goal began.
    const slowStart = { ...fast, start_date: '2026-06-01' };
    expect(reached([slowStart], 81.4, falling(88.6, 86.7, 84.9, 83.2))).toBeNull();
    expect(reached([slowStart], 81.4, falling(83.8, 83.4, 83.7, 82.6))).toBe(
      'Goal reached: 81.5 kg',
    );
    // Three weeks at 2% a week.
    const threeWeeks = { ...goal(85, 80), start_date: '2026-12-03' };
    expect(reached([threeWeeks], 80, [at('2026-12-17', 81.7)])).toBeNull();
    // Gaining quickly is not a loss.
    expect(reached([{ ...fast, start_weight_kg: 76 }], 81.6, falling(76, 77, 79, 81))).toBe(
      'Goal reached: 81.5 kg',
    );
  });

  it('never marks losing weight to below a healthy one', () => {
    const light = [at('2026-12-23', 52.4)];
    expect(reached([goal(58, 52)], 52, light, 'female')).toBe('Goal reached: 52 kg');
    expect(reached([goal(58, 52)], 52, light, 'male')).toBeNull();
    expect(reached([goal(58, 52)], 52, light)).toBeNull();
    expect(reached([goal(52.5, 49)], 49, light, 'female')).toBeNull();
    // The target can be healthy while the weight itself is not.
    expect(reached([goal(66, 62)], 57, [at('2026-12-23', 62.5)], 'male')).toBeNull();
    expect(reached([goal(62, 60)], 59.9, [at('2026-12-23', 60.4)], 'male')).toBeNull();
    expect(reached([goal(56, 50)], 47, [at('2026-12-23', 50.4)], 'female')).toBeNull();
    // Gaining towards a healthy weight is.
    expect(reached([goal(44, 48)], 48, [at('2026-12-23', 47.8)])).toBe('Goal reached: 48 kg');
  });
});
