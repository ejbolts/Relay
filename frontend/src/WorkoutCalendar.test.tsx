// @vitest-environment jsdom
import { dayRing } from './dayColors';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WeekStrip, WorkoutCalendar } from './WorkoutCalendar';
import { PanelShown } from './panelShown';
import { builtinTypeColors, DEFAULT_WORKOUT_TYPES } from './workoutTypes';
import { TrainingPreferencesContext } from './trainingPreferencesContext';
import type { HeatmapDay, TrainingPreferences } from './types';

let root: Root;
let host: HTMLDivElement;
const colors = builtinTypeColors(DEFAULT_WORKOUT_TYPES);
const entry: HeatmapDay = {
  workout_date: '2026-08-11',
  categories: ['upper'],
  workout_count: 1,
  set_count: 3,
  workouts: [],
};
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    callback(0);
    return 0;
  });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-26T12:00:00'));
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

it('updates month headings and date positions when the week-start setting changes', async () => {
  const select = vi.fn();
  const trained = { ...entry, workout_date: '2026-10-01' };
  const cases = [
    { preference: null, labels: 'MTWTFSS', leading: 3 },
    { preference: 'sunday', labels: 'SMTWTFS', leading: 4 },
    { preference: 'saturday', labels: 'SSMTWTF', leading: 5 },
    { preference: 'monday', labels: 'MTWTFSS', leading: 3 },
  ] as const;

  for (const { preference, labels, leading } of cases) {
    const preferences: TrainingPreferences | null = preference
      ? {
          preferred_weight_unit: 'kg',
          week_start: preference,
          zone2_goal_minutes: 150,
          weekly_muscle_set_goal: 10,
        }
      : null;
    await act(async () =>
      root.render(
        <TrainingPreferencesContext.Provider
          value={{ preferences, error: null, applySaved: vi.fn() }}
        >
          <WorkoutCalendar entries={[trained]} categoryColors={colors} onDayClick={select} />
        </TrainingPreferencesContext.Provider>,
      ),
    );
    expect(
      [...host.querySelectorAll('.calendar-weekdays span')].map((el) => el.textContent).join(''),
    ).toBe(labels);
    const cells = [...host.querySelectorAll<HTMLButtonElement>('.calendar-days .calendar-day')];
    expect(cells.findIndex((el) => el.dataset.date === '2026-10-01')).toBe(leading);
    const first = cells[leading];
    expect(first.style.getPropertyValue('--day-ring')).toBe('#8b5cf6');
    await act(async () => first.click());
    expect(select).toHaveBeenLastCalledWith('2026-10-01', trained);
  }
});

it('uses the chosen week start for split preview months across a year boundary', async () => {
  await act(async () =>
    root.render(
      <TrainingPreferencesContext.Provider
        value={{
          preferences: {
            preferred_weight_unit: 'kg',
            week_start: 'sunday',
            zone2_goal_minutes: 150,
            weekly_muscle_set_goal: 10,
          },
          error: null,
          applySaved: vi.fn(),
        }}
      >
        <WorkoutCalendar preview={{ from: '2026-12-01', days: [] }} />
      </TrainingPreferencesContext.Provider>,
    ),
  );
  const months = [...host.querySelectorAll('.calendar-month')];
  expect(months).toHaveLength(2);
  for (const month of months) {
    expect(
      [...month.querySelectorAll('.calendar-weekdays span')].map((el) => el.textContent).join(''),
    ).toBe('SMTWTFS');
  }
  const firstDateIndex = (month: Element) =>
    [...month.querySelectorAll('.calendar-days .calendar-day')].findIndex((el) =>
      el.hasAttribute('data-date'),
    );
  expect(firstDateIndex(months[0])).toBe(2); // 1 December 2026 is Tuesday.
  expect(firstDateIndex(months[1])).toBe(5); // 1 January 2027 is Friday.
});

it('preserves history month order, workout colours and date selection without preview data', async () => {
  const select = vi.fn();
  await act(async () =>
    root.render(<WorkoutCalendar entries={[entry]} categoryColors={colors} onDayClick={select} />),
  );
  expect([...host.querySelectorAll('.calendar-month h3')].map((el) => el.textContent)).toEqual([
    'August 2026',
    'September 2026',
    'October 2026',
  ]);
  const trained = host.querySelector<HTMLButtonElement>('[data-date="2026-08-11"]')!;
  expect(trained.classList.contains('trained')).toBe(true);
  expect(trained.getAttribute('aria-label')).toContain('View 1 workout');
  expect(trained.style.getPropertyValue('--day-ring')).toBe('#8b5cf6');
  expect(trained.querySelector<HTMLElement>('.calendar-day-dots i')?.style.backgroundColor).toBe(
    'rgb(139, 92, 246)',
  );
  await act(async () => trained.click());
  expect(select).toHaveBeenLastCalledWith('2026-08-11', entry);
  const empty = host.querySelector<HTMLButtonElement>('[data-date="2026-10-26"]')!;
  expect(empty.hasAttribute('aria-disabled')).toBe(false);
  await act(async () => empty.click());
  expect(select).toHaveBeenLastCalledWith('2026-10-26', undefined);
});

it('retains shared-profile read-only dates and active-workout resume behavior', async () => {
  const resume = vi.fn();
  const select = vi.fn();
  await act(async () =>
    root.render(
      <WorkoutCalendar
        entries={[entry]}
        categoryColors={colors}
        onDayClick={select}
        readOnly
        activeWorkoutDate="2026-10-26"
        onActiveWorkoutClick={resume}
      />,
    ),
  );
  // An empty day is there to read, and does nothing when pressed.
  expect(cell('2026-10-25').getAttribute('aria-disabled')).toBe('true');
  await act(async () => cell('2026-10-25').click());
  expect(select).not.toHaveBeenCalled();
  expect(cell('2026-08-11').hasAttribute('aria-disabled')).toBe(false);
  // History's in-progress interaction remains unchanged when creation is available.
  await act(async () =>
    root.render(
      <WorkoutCalendar
        entries={[entry]}
        categoryColors={colors}
        onDayClick={select}
        activeWorkoutDate="2026-10-26"
        onActiveWorkoutClick={resume}
      />,
    ),
  );
  await act(async () => host.querySelector<HTMLButtonElement>('[data-date="2026-10-26"]')!.click());
  expect(resume).toHaveBeenCalledOnce();
  expect(select).not.toHaveBeenCalled();
});

it('renders two future schedule months as planned dates, without workout creation or completion styling', async () => {
  await act(async () =>
    root.render(
      <WorkoutCalendar
        preview={{
          from: '2026-12-01',
          days: [
            { date: '2026-12-30', label: 'Full body A', colors: ['#14b8a6'] },
            { date: '2026-12-31', label: 'Rest', colors: ['#828b92'] },
            { date: '2027-01-01', label: 'Not started' },
          ],
        }}
      />,
    ),
  );
  expect([...host.querySelectorAll('.calendar-month h3')].map((el) => el.textContent)).toEqual([
    'December 2026',
    'January 2027',
  ]);
  expect(host.querySelectorAll('.calendar-day.trained')).toHaveLength(0);
  expect(host.querySelector('[aria-label*="Create workout"]')).toBeNull();
  expect(host.querySelectorAll('.calendar-day:not(.empty)')).toHaveLength(62);
  expect(host.querySelectorAll('.calendar-day[aria-disabled="true"]')).toHaveLength(62);
  expect(host.querySelector('[data-date="2026-12-30"]')?.getAttribute('aria-label')).toContain(
    'Full body A',
  );
  expect(host.querySelector('.calendar-day-label')).toBeNull();
  expect(host.querySelector('[data-date="2026-12-31"]')?.getAttribute('aria-label')).toContain(
    'Rest',
  );
  expect(host.querySelector('[data-date="2027-01-01"] .calendar-day-dots i')).toBeNull();
});

const day = (workout_date: string, categories: HeatmapDay['categories']): HeatmapDay => ({
  ...entry,
  workout_date,
  categories,
});
const cell = (date: string) => host.querySelector<HTMLButtonElement>(`[data-date="${date}"]`)!;
const ring = (date: string) => cell(date).style.getPropertyValue('--day-ring');

it.each(['month', 'week'] as const)(
  'distinguishes past days from today, future days and the viewed date in the %s calendar',
  async (view) => {
    const entries = [day('2026-10-25', ['upper']), day('2026-10-26', ['lower'])];
    const render = (selectedDate: string | null) =>
      act(async () => {
        const props = { entries, categoryColors: colors, selectedDate, onDayClick: vi.fn() };
        root.render(
          view === 'week' ? (
            <WeekStrip {...props} weekStartDay={0} />
          ) : (
            <WorkoutCalendar {...props} />
          ),
        );
      });
    await render(null);
    expect(cell('2026-10-25').classList.contains('past')).toBe(true);
    expect(cell('2026-10-25').classList.contains('selected')).toBe(false);
    expect(cell('2026-10-26').classList.contains('past')).toBe(false);
    expect(cell('2026-10-26').getAttribute('aria-current')).toBe('date');
    expect(cell('2026-10-27').classList.contains('future')).toBe(true);
    expect(cell('2026-10-27').classList.contains('past')).toBe(false);
    await render('2026-10-25');
    expect(cell('2026-10-25').classList.contains('selected')).toBe(true);
    expect(cell('2026-10-26').classList.contains('selected')).toBe(false);
    await render(null);
    expect(cell('2026-10-25').classList.contains('selected')).toBe(false);
  },
);

it('outlines each trained day in its workout colours', async () => {
  const entries = [
    day('2026-10-19', ['upper']),
    day('2026-10-20', ['lower']),
    day('2026-10-21', ['upper', 'cardio']),
  ];
  const render = (hidden: string[]) =>
    act(async () =>
      root.render(
        <WorkoutCalendar
          entries={entries}
          categoryColors={colors}
          hiddenCategories={new Set(hidden)}
          onDayClick={vi.fn()}
        />,
      ),
    );
  await render([]);
  expect(ring('2026-10-19')).toBe('#8b5cf6');
  expect(ring('2026-10-20')).toBe('#f59e0b');
  expect(ring('2026-10-21')).toBe(dayRing(['#8b5cf6', '#22c55e']));
  expect(ring('2026-10-22')).toBe('');
  expect(cell('2026-10-21').querySelectorAll('.calendar-day-dots i')).toHaveLength(2);

  // Switching a type off in the legend drops its colour; a day left with none goes neutral.
  await render(['upper']);
  expect(ring('2026-10-21')).toBe('#22c55e');
  expect(cell('2026-10-21').classList.contains('filtered-out')).toBe(false);
  expect(cell('2026-10-21').querySelectorAll('.calendar-day-dots i.is-off')).toHaveLength(1);
  expect(ring('2026-10-19')).toBe('');
  expect(cell('2026-10-19').classList.contains('filtered-out')).toBe(true);
});

it('reports the months on screen as the calendar scrolls, for the legend', async () => {
  // Months sit side by side in the scroller: two fill the desktop card, one fills a phone.
  let layout = { width: 640, month: 314, gap: 12 };
  let scrolled = 326; // The newest two months, where the calendar opens.
  const box = (left: number, width: number) =>
    ({ left, right: left + width, width, top: 0, bottom: 400, height: 400 }) as DOMRect;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.classList.contains('calendar-scroll') ? layout.width : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.classList.contains('calendar-scroll')) return box(0, layout.width);
    const index = [...(this.parentElement?.children ?? [])].indexOf(this);
    return box(index * (layout.month + layout.gap) - scrolled, layout.month);
  });
  const report = vi.fn();
  const scrollTo = async (left: number) => {
    scrolled = left;
    await act(async () => {
      host.querySelector('.calendar-scroll')!.dispatchEvent(new Event('scroll'));
    });
  };
  try {
    await act(async () =>
      root.render(
        <WorkoutCalendar
          entries={[entry]}
          categoryColors={colors}
          onDayClick={vi.fn()}
          onVisibleMonthsChange={report}
        />,
      ),
    );
    expect(report.mock.calls).toEqual([[['2026-09', '2026-10']]]);

    await scrollTo(0);
    expect(report).toHaveBeenLastCalledWith(['2026-08', '2026-09']);
    await scrollTo(0);
    expect(report).toHaveBeenCalledTimes(2);

    // On a phone, mid-swipe neither month is half in view; the one showing more counts.
    layout = { width: 330, month: 328, gap: 10 };
    await scrollTo(0);
    expect(report).toHaveBeenLastCalledWith(['2026-08']);
    await scrollTo(169);
    expect(report).toHaveBeenLastCalledWith(['2026-09']);
  } finally {
    vi.restoreAllMocks();
  }
});

it('outlines split days with nothing logged in the planned workout colour', async () => {
  const splitDays = new Map([
    ['2026-10-23', ['lower']], // Missed.
    ['2026-10-24', ['upper']], // Logged as planned.
    ['2026-10-26', ['upper']], // Today, still to do.
    ['2026-10-27', ['lower']],
    ['2026-10-28', ['upper', 'lower']], // A mixed day.
    ['2026-10-29', ['custom-gone']], // A type since removed.
  ]);
  const render = (hidden: string[]) =>
    act(async () =>
      root.render(
        <WorkoutCalendar
          entries={[day('2026-10-24', ['upper'])]}
          categoryColors={colors}
          hiddenCategories={new Set(hidden)}
          splitDays={splitDays}
          onDayClick={vi.fn()}
        />,
      ),
    );
  await render([]);
  const scheduled = () =>
    [...host.querySelectorAll<HTMLElement>('.calendar-day.scheduled')].map((el) => [
      el.dataset.date,
      el.style.getPropertyValue('--day-ring'),
    ]);
  expect(scheduled()).toEqual([
    ['2026-10-23', '#f59e0b'],
    ['2026-10-26', '#8b5cf6'],
    ['2026-10-27', '#f59e0b'],
    ['2026-10-28', dayRing(['#8b5cf6', '#f59e0b'])],
  ]);
  expect(cell('2026-10-28').title).toMatch(/2026: Upper body \+ Lower body planned$/);
  // Dates are written in the reader's locale, so only the plan's wording is checked.
  expect(cell('2026-10-23').getAttribute('aria-label')).toMatch(
    /2026: Lower body missed\. View plan$/,
  );
  expect(cell('2026-10-27').title).toMatch(/2026: Lower body planned$/);
  // The logged day keeps its full outline and dot; the plan adds nothing to it.
  expect(cell('2026-10-24').classList.contains('scheduled')).toBe(false);
  expect(cell('2026-10-24').querySelectorAll('.calendar-day-dots i')).toHaveLength(1);
  expect(cell('2026-10-27').querySelector('.calendar-day-dots i')).toBeNull();

  // Switching a type off in the legend hides its planned outlines too.
  await render(['lower']);
  expect(scheduled()).toEqual([
    ['2026-10-26', '#8b5cf6'],
    ['2026-10-28', '#8b5cf6'],
  ]);
});

it('leaves the in-progress day to its live marker rather than a workout outline', async () => {
  await act(async () =>
    root.render(
      <WorkoutCalendar
        entries={[day('2026-10-26', ['lower'])]}
        categoryColors={colors}
        activeWorkoutDate="2026-10-26"
        onDayClick={vi.fn()}
      />,
    ),
  );
  expect(ring('2026-10-26')).toBe('');
  expect(cell('2026-10-26').querySelector('.calendar-live-dot')).not.toBeNull();
});

it('rings today in its workout colours, split like its outline on a mixed day', async () => {
  const todayRing = (date = '2026-10-26') => cell(date).querySelector('.calendar-today-ring');
  const render = (categories: HeatmapDay['categories'], hidden: string[] = [], live = false) =>
    act(async () =>
      root.render(
        <WorkoutCalendar
          entries={[day('2026-10-25', ['upper']), day('2026-10-26', categories)]}
          categoryColors={colors}
          hiddenCategories={new Set(hidden)}
          activeWorkoutDate={live ? '2026-10-26' : undefined}
          onDayClick={vi.fn()}
        />,
      ),
    );
  await render(['lower']);
  expect(todayRing()).not.toBeNull();
  expect(ring('2026-10-26')).toBe('#f59e0b');
  // Only today gets the extra ring; other trained days keep just their outline.
  expect(todayRing('2026-10-25')).toBeNull();

  // The ring reads the day's split outline, so every type on a mixed day keeps its arc.
  await render(['upper', 'cardio']);
  expect(todayRing()).not.toBeNull();
  expect(ring('2026-10-26')).toBe(dayRing(['#8b5cf6', '#22c55e']));

  // With every type switched off, or a workout live, today keeps its default outline.
  await render(['upper', 'cardio'], ['upper', 'cardio']);
  expect(todayRing()).toBeNull();
  await render(['upper'], [], true);
  expect(todayRing()).toBeNull();
});

it('sends one ripple from today, whether or not it has a coloured ring', async () => {
  const ripples = () =>
    [...host.querySelectorAll('.outline-ripple')].map((ripple) => [
      ripple.closest<HTMLElement>('[data-date]')!.dataset.date,
      ripple.parentElement!.className.split(' ')[0],
    ]);
  const render = (categories: HeatmapDay['categories'][], live = false) =>
    act(async () =>
      root.render(
        <WorkoutCalendar
          entries={categories.map((types, index) => day(`2026-10-${25 + index}`, types))}
          categoryColors={colors}
          activeWorkoutDate={live ? '2026-10-26' : undefined}
          onDayClick={vi.fn()}
        />,
      ),
    );
  await render([['upper'], ['lower']]);
  expect(ripples()).toEqual([['2026-10-26', 'calendar-today-ring']]);
  // Nothing logged or planned today, or a workout live: it spreads from the flat outline.
  await render([['upper']]);
  expect(ripples()).toEqual([['2026-10-26', 'calendar-day']]);
  await render([['upper'], ['lower']], true);
  expect(ripples()).toEqual([['2026-10-26', 'calendar-day']]);
});

it('rings today in its planned workout colours before anything is started', async () => {
  const todayRing = () => cell('2026-10-26').querySelector<HTMLElement>('.calendar-today-ring');
  const render = (plan: string[], hidden: string[] = [], live = false) =>
    act(async () =>
      root.render(
        <WorkoutCalendar
          entries={[]}
          categoryColors={colors}
          hiddenCategories={new Set(hidden)}
          activeWorkoutDate={live ? '2026-10-26' : undefined}
          activeWorkoutColor={live ? '#8b5cf6' : undefined}
          splitDays={new Map([['2026-10-26', plan]])}
          onDayClick={vi.fn()}
        />,
      ),
    );
  await render(['lower']);
  expect(cell('2026-10-26').classList.contains('today-ringed')).toBe(true);
  expect(todayRing()!.style.getPropertyValue('--day-ring')).toBe('#f59e0b');
  // A mixed day keeps an arc for each planned type.
  await render(['upper', 'cardio']);
  expect(todayRing()!.style.getPropertyValue('--day-ring')).toBe(dayRing(['#8b5cf6', '#22c55e']));
  // Once the workout starts, the outline takes the colour being logged.
  await render(['lower'], [], true);
  expect(todayRing()).toBeNull();
  expect(cell('2026-10-26').style.getPropertyValue('--live-color')).toBe('#8b5cf6');
  // Nothing planned, or the planned type switched off: the plain outline.
  await render([]);
  expect(todayRing()).toBeNull();
  await render(['lower'], ['lower']);
  expect(todayRing()).toBeNull();
  expect(cell('2026-10-26').classList.contains('today-ringed')).toBe(false);
});

it('colours the live day in the workout type being logged', async () => {
  const live = () => cell('2026-10-26').style.getPropertyValue('--live-color');
  await act(async () =>
    root.render(
      <WorkoutCalendar
        entries={[]}
        categoryColors={colors}
        activeWorkoutDate="2026-10-26"
        activeWorkoutColor="#8b5cf6"
        onDayClick={vi.fn()}
      />,
    ),
  );
  expect(live()).toBe('#8b5cf6');
  expect(cell('2026-10-25').style.getPropertyValue('--live-color')).toBe('');

  await act(async () =>
    root.render(
      <WeekStrip
        entries={[]}
        categoryColors={colors}
        weekStartDay={1}
        activeWorkoutDate="2026-10-26"
        activeWorkoutColor="#f59e0b"
        onDayClick={vi.fn()}
      />,
    ),
  );
  expect(live()).toBe('#f59e0b');
});

it('leads Home with this week, naming each day’s workout types', async () => {
  const select = vi.fn();
  const resume = vi.fn();
  const entries = [
    day('2026-10-25', ['full_body']),
    day('2026-10-26', ['upper', 'cardio']),
    day('2026-10-27', ['lower']),
    day('2026-10-28', ['push', 'pull', 'cardio']),
  ];
  const render = (weekStartDay: number, hidden: string[] = [], active: string | null = null) =>
    act(async () =>
      root.render(
        <WeekStrip
          entries={entries}
          categoryColors={colors}
          hiddenCategories={new Set(hidden)}
          weekStartDay={weekStartDay}
          activeWorkoutDate={active}
          onActiveWorkoutClick={resume}
          onDayClick={select}
        />,
      ),
    );
  const dates = () =>
    [...host.querySelectorAll<HTMLElement>('.week-strip-day')].map((el) => el.dataset.date);
  const names = (date: string) =>
    [...cell(date).querySelectorAll<HTMLElement>('.week-strip-type')].map((el) => el.textContent);
  const nameColors = (date: string) =>
    [...cell(date).querySelectorAll<HTMLElement>('.week-strip-type')].map((el) =>
      el.style.getPropertyValue('--type-color'),
    );

  // Today is Monday 26 October; a Monday week starts on it and a Sunday week the day before.
  await render(1);
  expect(dates()).toEqual([
    '2026-10-26',
    '2026-10-27',
    '2026-10-28',
    '2026-10-29',
    '2026-10-30',
    '2026-10-31',
    '2026-11-01',
  ]);
  expect(cell('2026-10-26').getAttribute('aria-current')).toBe('date');
  // A second workout type is named on its own line, each in its colour.
  expect(names('2026-10-26')).toEqual(['Upper', 'Cardio']);
  expect(nameColors('2026-10-26')).toEqual(['#8b5cf6', '#22c55e']);
  expect(ring('2026-10-26')).toBe(dayRing(['#8b5cf6', '#22c55e']));
  expect(names('2026-10-27')).toEqual(['Lower']);
  expect(ring('2026-10-27')).toBe('#f59e0b');
  // Only two lines fit, so further types are counted.
  expect(names('2026-10-28')).toEqual(['Push', '+2']);
  expect(names('2026-10-29')).toEqual([]);
  expect(cell('2026-10-29').classList.contains('future')).toBe(true);
  // Every tile reserves the names area, so letters and dates stay level across the row.
  expect(host.querySelectorAll('.week-strip-day .week-strip-types')).toHaveLength(7);

  await act(async () => cell('2026-10-27').click());
  expect(select).toHaveBeenLastCalledWith('2026-10-27', entries[2]);
  await act(async () => cell('2026-10-29').click());
  expect(select).toHaveBeenLastCalledWith('2026-10-29', undefined);

  // A type switched off in the legend keeps its name and loses its colour.
  await render(0, ['upper', 'lower']);
  expect(dates()[0]).toBe('2026-10-25');
  expect(names('2026-10-25')).toEqual(['Full']);
  expect(names('2026-10-26')).toEqual(['Upper', 'Cardio']);
  expect(nameColors('2026-10-26')).toEqual(['', '#22c55e']);
  expect(ring('2026-10-26')).toBe('#22c55e');
  expect(names('2026-10-27')).toEqual(['Lower']);
  expect(ring('2026-10-27')).toBe('');

  select.mockClear();
  await render(1, [], '2026-10-26');
  expect(cell('2026-10-26').getAttribute('aria-label')).toMatch(
    /, today: Workout in progress\. Resume$/,
  );
  expect(ring('2026-10-26')).toBe('');
  await act(async () => cell('2026-10-26').click());
  expect(resume).toHaveBeenCalledOnce();
  expect(select).not.toHaveBeenCalled();
});

it('draws the newest months first, then older ones, and only while it is on screen', async () => {
  // Two years of history: 26 months up to October 2026.
  const oldest = { ...entry, workout_date: '2024-09-03' };
  const calendar = (shown: boolean) => (
    <PanelShown.Provider value={shown}>
      <WorkoutCalendar entries={[oldest, entry]} categoryColors={colors} onDayClick={vi.fn()} />
    </PanelShown.Provider>
  );
  const months = () =>
    [...host.querySelectorAll('[data-month]')].map((month) =>
      month.getAttribute('data-month-start'),
    );

  // A hidden screen's calendar keeps only the months a swipe or two from today.
  await act(async () => root.render(calendar(false)));
  expect(months()).toEqual(['2026-08', '2026-09', '2026-10']);

  // On screen, the older months follow until the whole history is there, oldest first.
  await act(async () => root.render(calendar(true)));
  expect(months()).toHaveLength(26);
  expect(months()[0]).toBe('2024-09');
  expect(months().at(-1)).toBe('2026-10');
  expect(host.querySelector('[data-date="2024-09-03"]')?.classList.contains('trained')).toBe(true);
});

it('colours the week strip like the calendar: today’s ring, and days planned or missed', async () => {
  const splitDays = new Map([
    ['2026-10-25', ['pull']],
    ['2026-10-26', ['upper']],
    ['2026-10-27', ['lower', 'cardio']],
    ['2026-10-29', ['push']],
  ]);
  const render = (
    entries: HeatmapDay[],
    live: { color: string } | null = null,
    plans: typeof splitDays | undefined = splitDays,
  ) =>
    act(async () =>
      root.render(
        <>
          <WeekStrip
            entries={entries}
            categoryColors={colors}
            weekStartDay={0}
            activeWorkoutDate={live ? '2026-10-26' : null}
            activeWorkoutColor={live?.color}
            onDayClick={vi.fn()}
            splitDays={plans}
          />
          <WorkoutCalendar
            entries={entries}
            categoryColors={colors}
            activeWorkoutDate={live ? '2026-10-26' : null}
            activeWorkoutColor={live?.color}
            onDayClick={vi.fn()}
            splitDays={plans}
          />
        </>,
      ),
    );
  const strip = (date: string) =>
    host.querySelector<HTMLElement>(`.week-strip [data-date="${date}"]`)!;
  const month = (date: string) =>
    host.querySelector<HTMLElement>(`.calendar-days [data-date="${date}"]`)!;
  const look = (day: HTMLElement) => ({
    ring: day.style.getPropertyValue('--day-ring'),
    live: day.style.getPropertyValue('--live-color'),
    scheduled: day.classList.contains('scheduled'),
  });
  const todayRing = (day = strip('2026-10-26')) =>
    day.querySelector<HTMLElement>('.calendar-today-ring')?.style.getPropertyValue('--day-ring');
  const sameAsCalendar = () => {
    for (let day = 25; day <= 31; day++)
      expect(look(strip(`2026-10-${day}`))).toEqual(look(month(`2026-10-${day}`)));
  };

  // Before anything starts, today pulses in the colour the split plans for it.
  await render([]);
  sameAsCalendar();
  expect(todayRing()).toBe(colors.upper);
  expect(todayRing()).toBe(todayRing(month('2026-10-26')));
  expect(host.querySelectorAll('.week-strip .calendar-today-ring')).toHaveLength(1);
  // Yesterday's missed day and the days ahead are outlined faintly, a mixed one in arcs.
  expect(look(strip('2026-10-25'))).toMatchObject({ ring: colors.pull, scheduled: true });
  expect(look(strip('2026-10-27')).ring).toBe(dayRing([colors.lower, colors.cardio]));
  expect(look(strip('2026-10-28'))).toEqual({ ring: '', live: '', scheduled: false });
  expect(strip('2026-10-25').getAttribute('aria-label')).toMatch(/: Pull missed\. View plan$/);
  expect(strip('2026-10-29').getAttribute('aria-label')).toMatch(/: Push planned\. View plan$/);

  // Once logged, today takes the logged type instead of the plan.
  await render([{ ...entry, workout_date: '2026-10-26', categories: ['lower'] }]);
  sameAsCalendar();
  expect(todayRing()).toBe(colors.lower);

  // While one is live, the type being logged.
  await render([], { color: '#ec4899' });
  sameAsCalendar();
  expect(look(strip('2026-10-26'))).toEqual({ ring: '', live: '#ec4899', scheduled: false });
  expect(todayRing()).toBe('#ec4899');

  // With no split and nothing logged it still pulses, in the accent (the style's fallback).
  await render([], null, new Map());
  expect(todayRing()).toBe('');
});
