import { expect, it } from 'vitest';
import { calendarDayName } from './calendarDayName';
import type { HeatmapDay } from './types';

const today = '2026-12-24';
const trained: HeatmapDay = {
  workout_date: '2026-12-21',
  categories: ['upper'],
  workout_count: 2,
  set_count: 6,
  workouts: [],
};
// Dates are written in the reader's locale, so only their parts are checked.
const name = (day: Omit<Parameters<typeof calendarDayName>[0], 'today'>) =>
  calendarDayName({ today, ...day });

it('starts with the whole date, then what is on the day and what pressing it does', () => {
  expect(
    name({ date: '2026-12-21', entry: trained, dayTypes: [{ name: 'Push' }, { name: 'Cardio' }] }),
  ).toMatch(/^Monday\b.*\b2026: Push \+ Cardio\. View 2 workouts$/);
  expect(name({ date: '2026-12-22', scheduledNote: 'Pull missed' })).toMatch(
    /^Tuesday\b.*2026: Pull missed\. View plan$/,
  );
  expect(name({ date: '2026-12-23' })).toMatch(/2026: Create workout$/);
  expect(name({ date: '2026-12-26', scheduledNote: 'Legs planned' })).toMatch(
    /2026: Legs planned\. View plan$/,
  );
  expect(name({ date: '2026-12-27' })).toMatch(/2026: View plan$/);
});

it('says which day is today, which is selected and which holds the live workout', () => {
  expect(name({ date: today })).toMatch(/2026, today: Create workout$/);
  expect(name({ date: today, scheduledNote: 'Legs planned' })).toMatch(
    /2026, today: Legs planned\. View plan$/,
  );
  expect(name({ date: today, selected: true })).toMatch(/2026, today, selected: /);
  expect(name({ date: '2026-12-21', selected: true, entry: trained })).toMatch(
    /2026, selected: View 2 workouts$/,
  );
  expect(name({ date: today, inProgress: true, entry: trained })).toMatch(
    /today: Workout in progress\. Resume$/,
  );
});

it('offers nothing on a day that cannot be opened', () => {
  expect(name({ date: '2026-12-22', readOnly: true })).toMatch(/2026: No workouts$/);
  expect(name({ date: '2026-12-26', readOnly: true, scheduledNote: 'Legs planned' })).toMatch(
    /2026: Legs planned$/,
  );
  expect(name({ date: '2026-12-21', readOnly: true, entry: trained })).toMatch(/View 2 workouts$/);
  expect(name({ date: '2026-12-26', preview: 'Rest' })).toMatch(/2026: Rest$/);
});
