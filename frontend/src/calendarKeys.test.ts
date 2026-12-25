import { describe, expect, it } from 'vitest';
import { calendarDayForKey, calendarTabStop } from './calendarKeys';

const MONDAY = 1;
const drawn = { first: '2026-10-01', last: '2026-12-31' };
const press = (key: string, date: string, weekStart = MONDAY, days = drawn) =>
  calendarDayForKey(key, date, weekStart, days);

describe('the day a key moves to', () => {
  it('goes by day and by week, into the next month as well', () => {
    expect(press('ArrowLeft', '2026-12-01')).toBe('2026-11-30');
    expect(press('ArrowRight', '2026-11-30')).toBe('2026-12-01');
    expect(press('ArrowUp', '2026-12-03')).toBe('2026-11-26');
    expect(press('ArrowDown', '2026-11-26')).toBe('2026-12-03');
  });

  it('goes to the ends of the week the member starts on Monday, Sunday or Saturday', () => {
    // 16 December 2026 is a Wednesday.
    expect([press('Home', '2026-12-16'), press('End', '2026-12-16')]).toEqual([
      '2026-12-14',
      '2026-12-20',
    ]);
    expect([press('Home', '2026-12-16', 0), press('End', '2026-12-16', 0)]).toEqual([
      '2026-12-13',
      '2026-12-19',
    ]);
    expect([press('Home', '2026-12-16', 6), press('End', '2026-12-16', 6)]).toEqual([
      '2026-12-12',
      '2026-12-18',
    ]);
    expect(press('Home', '2026-12-14')).toBe('2026-12-14');
    expect(press('End', '2026-12-20')).toBe('2026-12-20');
  });

  it('goes to the same day of the next month, or its last day in a shorter one', () => {
    const years = { first: '2023-01-01', last: '2025-12-31' };
    expect(press('PageDown', '2024-03-15', MONDAY, years)).toBe('2024-04-15');
    expect(press('PageDown', '2024-01-31', MONDAY, years)).toBe('2024-02-29');
    expect(press('PageDown', '2025-01-31', MONDAY, years)).toBe('2025-02-28');
    expect(press('PageUp', '2025-03-31', MONDAY, years)).toBe('2025-02-28');
    expect(press('PageUp', '2024-01-10', MONDAY, years)).toBe('2023-12-10');
    expect(press('PageDown', '2024-12-31', MONDAY, years)).toBe('2025-01-31');
  });

  it('stays on the day when a step would leave the drawn days', () => {
    expect(press('ArrowLeft', '2026-10-01')).toBe('2026-10-01');
    expect(press('ArrowUp', '2026-10-07')).toBe('2026-10-07');
    expect(press('PageUp', '2026-10-15')).toBe('2026-10-15');
    expect(press('ArrowRight', '2026-12-31')).toBe('2026-12-31');
    expect(press('ArrowDown', '2026-12-25')).toBe('2026-12-25');
    expect(press('PageDown', '2026-12-15')).toBe('2026-12-15');
  });

  it('stops Home and End at the first and last drawn day', () => {
    // 1 October 2026 is a Thursday, and so is 31 December.
    expect(press('Home', '2026-10-03')).toBe('2026-10-01');
    expect(press('End', '2026-12-29')).toBe('2026-12-31');
  });

  it('leaves every other key alone, and the vertical ones in a single week', () => {
    for (const key of ['Tab', 'Enter', ' ', 'Escape', 'a'])
      expect(press(key, '2026-12-16')).toBeNull();
    const week = { first: '2026-12-14', last: '2026-12-20' };
    expect(press('ArrowRight', '2026-12-16', MONDAY, week)).toBe('2026-12-17');
    expect(press('End', '2026-12-16', MONDAY, week)).toBe('2026-12-20');
    for (const key of ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'])
      expect(press(key, '2026-12-16', MONDAY, week)).toBeNull();
  });

  it('counts days, not hours, across a change of the clocks', () => {
    const year = { first: '2026-01-01', last: '2026-12-31' };
    let date = year.first;
    for (let day = 1; day < 365; day++) date = press('ArrowRight', date, MONDAY, year)!;
    expect(date).toBe(year.last);
  });
});

describe('the day Tab reaches', () => {
  it('is the first one that is drawn', () => {
    expect(calendarTabStop(['2026-11-03', '2026-12-25'], drawn)).toBe('2026-11-03');
    expect(calendarTabStop([null, '2026-12-25'], drawn)).toBe('2026-12-25');
    expect(calendarTabStop(['2026-09-30', '2026-12-25'], drawn)).toBe('2026-12-25');
    // A split preview may hold neither.
    expect(calendarTabStop([null, '2027-02-01'], drawn)).toBe('2026-10-01');
  });
});
