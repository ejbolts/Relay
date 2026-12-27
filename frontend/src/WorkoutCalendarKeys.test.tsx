// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WeekStrip, WorkoutCalendar } from './WorkoutCalendar';
import { calendarDayLook } from './calendarDayLook';
import { builtinTypeColors, DEFAULT_WORKOUT_TYPES } from './workoutTypes';
import { TrainingPreferencesContext } from './trainingPreferencesContext';
import type { HeatmapDay } from './types';

// Every day a month draws asks for its look, so the calls name the months drawn again.
vi.mock('./calendarDayLook', async (original) => {
  const module = await original<typeof import('./calendarDayLook')>();
  return { ...module, calendarDayLook: vi.fn(module.calendarDayLook) };
});

let root: Root;
let host: HTMLDivElement;
const colors = builtinTypeColors(DEFAULT_WORKOUT_TYPES);
const trained = (workout_date: string): HeatmapDay => ({
  workout_date,
  categories: ['upper'],
  workout_count: 1,
  set_count: 3,
  workouts: [],
});
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-26T12:00:00')); // A Monday.
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const render = (element: React.ReactNode) => act(async () => root.render(element));
const cell = (date: string) => host.querySelector<HTMLButtonElement>(`[data-date="${date}"]`)!;
const tabStops = () =>
  [...host.querySelectorAll<HTMLElement>('button')]
    .filter((button) => button.tabIndex === 0)
    .map((button) => button.dataset.date ?? button.textContent);
const focused = () => (document.activeElement as HTMLElement).dataset.date;
const visit = (date: string) => act(async () => cell(date).focus());
async function press(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  await act(async () => document.activeElement!.dispatchEvent(event));
  return event;
}
function drawnAgain() {
  const dates = vi.mocked(calendarDayLook).mock.calls.map(([day]) => day.date.slice(0, 7));
  vi.mocked(calendarDayLook).mockClear();
  return [...new Set(dates)];
}

const calendar = (props: Partial<Parameters<typeof WorkoutCalendar>[0]> = {}) => (
  <WorkoutCalendar
    {...({
      entries: [trained('2026-07-14')],
      categoryColors: colors,
      onDayClick: vi.fn(),
      ...props,
    } as Parameters<typeof WorkoutCalendar>[0])}
  />
);

it('is one Tab stop, on today, that follows the keyboard over the days', async () => {
  await render(calendar());
  expect(tabStops()).toEqual(['2026-10-26']);
  await visit('2026-10-26');
  await press('ArrowLeft');
  expect(focused()).toBe('2026-10-25');
  await press('ArrowUp');
  expect(focused()).toBe('2026-10-18');
  await press('Home');
  expect(focused()).toBe('2026-10-12');
  await press('End');
  expect(focused()).toBe('2026-10-18');
  await press('PageUp');
  expect(focused()).toBe('2026-09-18');
  expect(tabStops()).toEqual(['2026-09-18']);
});

it('moves the Tab stop at once, so that a Tab pressed right after a key leaves the calendar', async () => {
  await render(calendar());
  await visit('2026-10-26');
  // Without act, which would also wait for work React puts off, as drawing older months does.
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
  cell('2026-10-26').dispatchEvent(
    new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }),
  );
  await Promise.resolve();
  expect(focused()).toBe('2026-10-25');
  expect(tabStops()).toEqual(['2026-10-25']);
});

it('starts on the selected day, and moves to one opened since the last visit', async () => {
  await render(calendar({ selectedDate: '2026-09-02' }));
  expect(tabStops()).toEqual(['2026-09-02']);
  await visit('2026-09-02');
  await press('ArrowRight');
  expect(tabStops()).toEqual(['2026-09-03']);
  await render(calendar({ selectedDate: '2026-08-05' }));
  expect(tabStops()).toEqual(['2026-08-05']);
  await render(calendar({ selectedDate: null }));
  expect(tabStops()).toEqual(['2026-08-05']);
});

it('uses the first weekday the member chose', async () => {
  const preferences = {
    preferred_weight_unit: 'kg',
    week_start: 'sunday',
    zone2_goal_minutes: 150,
    weekly_muscle_set_goal: 10,
  } as const;
  await render(
    <TrainingPreferencesContext.Provider value={{ preferences, error: null, applySaved: vi.fn() }}>
      {calendar()}
    </TrainingPreferencesContext.Provider>,
  );
  await visit('2026-10-26');
  await press('Home');
  expect(focused()).toBe('2026-10-25');
});

it('keeps keys it uses from scrolling the page, and leaves the others and shortcuts alone', async () => {
  await render(calendar());
  await visit('2026-10-31');
  // Nothing is drawn after this day, and the page still must not jump.
  expect((await press('ArrowDown')).defaultPrevented).toBe(true);
  expect(focused()).toBe('2026-10-31');
  expect((await press('Tab')).defaultPrevented).toBe(false);
  expect((await press('Enter')).defaultPrevented).toBe(false);
  // Alt and the left arrow is the browser's Back.
  for (const held of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }])
    expect((await press('ArrowLeft', held)).defaultPrevented).toBe(false);
  expect(focused()).toBe('2026-10-31');
});

it('draws only the month it leaves and the one it enters', async () => {
  await render(calendar({ entries: [trained('2024-09-03')] }));
  expect(host.querySelectorAll('[data-month]')).toHaveLength(26);
  await visit('2026-10-02');
  drawnAgain();
  await press('ArrowLeft');
  expect(drawnAgain()).toEqual(['2026-10']);
  await press('ArrowLeft');
  expect(focused()).toBe('2026-09-30');
  expect(drawnAgain()).toEqual(['2026-09', '2026-10']);
});

it('loads older history from the oldest day, and stays on that day while it arrives', async () => {
  const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(360);
  const onLoadOlder = vi.fn();
  const older = { hasOlder: true, loadingOlder: false, olderError: null, onLoadOlder };
  await render(calendar({ olderHistory: { ...older, historyStart: '2026-07-01' } }));
  // The way in is the day; the button beside the oldest month is for a tap.
  expect(tabStops()).toEqual(['2026-10-26']);
  await visit('2026-07-01');
  onLoadOlder.mockClear();
  await press('ArrowLeft');
  expect(focused()).toBe('2026-07-01');
  expect(onLoadOlder).toHaveBeenCalled();

  const entries = [trained('2026-07-14'), trained('2026-02-03')];
  await render(
    calendar({ entries, olderHistory: { ...older, hasOlder: false, historyStart: '2026-02-01' } }),
  );
  expect(cell('2026-02-03')).not.toBeNull();
  expect(focused()).toBe('2026-07-01');
  await press('ArrowLeft');
  expect(focused()).toBe('2026-06-30');
  width.mockRestore();
});

it('moves over a friend’s empty days and a split preview, which open nothing', async () => {
  const onDayClick = vi.fn();
  await render(calendar({ readOnly: true, onDayClick }));
  await visit('2026-10-26');
  await press('ArrowUp');
  expect(focused()).toBe('2026-10-19');
  expect(cell('2026-10-19').getAttribute('aria-disabled')).toBe('true');
  await act(async () => cell('2026-10-19').click());
  expect(onDayClick).not.toHaveBeenCalled();

  // Neither today nor a selected day is in these months, so it starts on their first day.
  await render(<WorkoutCalendar preview={{ from: '2026-12-01', days: [] }} />);
  expect(tabStops()).toEqual(['2026-12-01']);
  await visit('2026-12-01');
  await press('PageDown');
  expect(focused()).toBe('2027-01-01');
  await press('PageDown');
  expect(focused()).toBe('2027-01-01');
});

it('makes this week’s days one Tab stop as well, moving sideways only', async () => {
  await render(
    <WeekStrip entries={[]} categoryColors={colors} weekStartDay={1} onDayClick={vi.fn()} />,
  );
  expect(tabStops()).toEqual(['2026-10-26']);
  await visit('2026-10-26');
  await press('ArrowRight');
  expect(focused()).toBe('2026-10-27');
  await press('End');
  await press('ArrowRight');
  expect(focused()).toBe('2026-11-01');
  // The page keeps the vertical keys, to scroll.
  expect((await press('ArrowDown')).defaultPrevented).toBe(false);
  expect(tabStops()).toEqual(['2026-11-01']);
});

it('brings this week’s days back into view when a key moves over them', async () => {
  const shown: Array<string | undefined> = [];
  Element.prototype.scrollIntoView = function (this: HTMLElement) {
    shown.push(this.dataset.date);
  };
  try {
    await render(
      <WeekStrip entries={[]} categoryColors={colors} weekStartDay={1} onDayClick={vi.fn()} />,
    );
    await visit('2026-10-26');
    // Page Down leaves the days off screen; Home then stays on Monday, which shows again too.
    for (const key of ['PageDown', 'ArrowRight', 'Home', 'Home']) await press(key);
    expect(shown).toEqual(['2026-10-27', '2026-10-26', '2026-10-26']);
  } finally {
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  }
});

it('names the calendar and its months', async () => {
  await render(calendar());
  const group = host.querySelector('[role="group"]')!;
  expect(group.getAttribute('aria-label')).toBe('Training calendar');
  expect([...group.children].map((month) => month.getAttribute('aria-label'))).toEqual([
    'July 2026',
    'August 2026',
    'September 2026',
    'October 2026',
  ]);
});
