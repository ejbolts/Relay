import { builtinTypeColors, DEFAULT_WORKOUT_TYPES } from '../../../../frontend/src/workoutTypes';
import {
  calendarBounds,
  calendarMonthView,
  entriesByMonth,
  monthsBetween,
  monthViews,
  settledPage,
  ringSegments,
  shiftMonth,
} from './calendarModel';
import { nearestChartIndex } from '../../../../frontend/src/chartViewport';
import { chartModel } from './ProgressChart';
import { dashboard } from './trainingFixtures';
jest.mock('react-native-reanimated', () => jest.requireActual('../../testing/reanimatedMock'));
jest.mock('react-native-worklets', () => jest.requireActual('../../testing/reanimatedMock'));

jest.mock(
  'react-native-gesture-handler',
  () =>
    jest.requireActual<typeof import('../../testing/chartGestureMock')>(
      '../../testing/chartGestureMock',
    ).chartGestureStubs,
);

const view = (
  hidden: string[] = [],
  weekStartDay = 1,
  splitDays?: ReadonlyMap<string, readonly string[]>,
) =>
  calendarMonthView({
    month: '2026-11',
    entries: dashboard.heatmap,
    types: DEFAULT_WORKOUT_TYPES,
    categoryColors: builtinTypeColors(DEFAULT_WORKOUT_TYPES),
    hidden: new Set(hidden),
    weekStartDay,
    today: '2026-11-22',
    splitDays,
  });
const day = (month: ReturnType<typeof view>, date: string) =>
  month.weeks.flat().find((item) => item?.date === date)!;

test('outlines the split’s planned and missed days, a mixed day in each of its types', () => {
  const month = view(
    [],
    1,
    new Map([
      ['2026-11-24', ['upper', 'cardio']],
      ['2026-11-17', ['lower']],
      ['2026-11-21', ['push']],
    ]),
  );
  expect(day(month, '2026-11-24')).toMatchObject({
    ring: [],
    scheduled: ['#8b5cf6', '#22c55e'],
    scheduledNote: 'Upper body + Cardio planned',
  });
  expect(day(month, '2026-11-17')).toMatchObject({
    scheduled: ['#f59e0b'],
    scheduledNote: 'Lower body missed',
  });
  // A logged day shows what was trained, not the plan.
  expect(day(month, '2026-11-21')).toMatchObject({ scheduled: [], scheduledNote: null });
  // A type switched off in the legend leaves the plan's outline too.
  expect(
    day(view(['cardio'], 1, new Map([['2026-11-24', ['upper', 'cardio']]])), '2026-11-24')
      .scheduled,
  ).toEqual(['#8b5cf6']);
});

test('names the split’s outlined types in the legend, but not the plan of a logged day', () => {
  const month = view(
    [],
    1,
    new Map([
      ['2026-11-21', ['push']],
      ['2026-11-25', ['full_body']],
      ['2026-12-01', ['other']],
    ]),
  );
  expect(month.legend.map((type) => type.name)).toEqual([
    'Upper body',
    'Lower body',
    'Pull',
    'Full body',
    'Cardio',
  ]);
});

test('pages months across year ends', () => {
  expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
});

test('lists the month pager’s pages, oldest first, across a year end', () => {
  expect(monthsBetween('2025-11', '2026-02')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  expect(monthsBetween('2026-11', '2026-11')).toEqual(['2026-11']);
});

test('reaches from the oldest workout to this month', () => {
  expect(calendarBounds('2026-11-22', ['2026-03-02', null, '2026-11-10'])).toEqual({
    first: '2026-03',
    last: '2026-11',
  });
  expect(calendarBounds('2026-11-22', [undefined])).toEqual({ first: '2026-11', last: '2026-11' });
});

test('rings each day in its workout types’ colours, with arcs for a mixed day', () => {
  const month = view();
  expect(month.title).toMatch(/November 2026/);
  expect(month.weeks).toHaveLength(6);
  expect(month.weekdays).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
  // 1 November 2026 is a Sunday, so a Monday-first week leaves six empty days before it.
  expect(month.weeks[0].slice(0, 6)).toEqual([null, null, null, null, null, null]);
  expect(day(month, '2026-11-21').ring).toEqual(['#8b5cf6', '#22c55e']);
  expect(day(month, '2026-11-19').ring).toEqual(['#f59e0b']);
  expect(day(month, '2026-11-22')).toMatchObject({ today: true, ring: [], entry: undefined });
  expect(day(month, '2026-11-23').future).toBe(true);
  expect(month.legend.map((type) => type.name)).toEqual([
    'Upper body',
    'Lower body',
    'Pull',
    'Cardio',
  ]);
});

test('greys out the types switched off in the legend', () => {
  const month = view(['cardio', 'lower']);
  expect(day(month, '2026-11-21')).toMatchObject({ ring: ['#8b5cf6'], dots: ['#8b5cf6', null] });
  expect(day(month, '2026-11-19')).toMatchObject({ ring: [], filteredOut: true });
});

test('starts the week on the preferred day', () => {
  expect(view([], 0).weekdays[0]).toBe('S');
  expect(view([], 0).weeks[0][0]?.date).toBe('2026-11-01');
});

test('splits a mixed day’s outline into equal arcs with gaps', () => {
  expect(ringSegments(['red'], 100)).toEqual([{ color: 'red', length: 100, offset: 0 }]);
  const arcs = ringSegments(['red', 'blue'], 360);
  expect(arcs.map((arc) => [arc.length, arc.offset])).toEqual([
    [170, 5],
    [170, 185],
  ]);
});

test('lays out the progress chart and finds the session under a finger', () => {
  const points = [
    { date: '2026-11-01', value: 100, id: 'a', detail: '' },
    { date: '2026-11-08', value: 95, id: 'b', detail: '' },
    { date: '2026-11-15', value: 110, id: 'c', detail: '' },
  ];
  const model = chartModel(points, 300, 200)!;
  expect(model.coords[0].x).toBeLessThan(model.coords[2].x);
  // Higher values sit higher up.
  expect(model.coords[2].y).toBeLessThan(model.coords[0].y);
  expect([...model.records]).toEqual([0, 2]);
  expect(
    nearestChartIndex(
      model.coords.map((point) => point.x),
      model.coords[1].x + 5,
    ),
  ).toBe(1);
  expect(chartModel([], 300, 200)).toBeNull();
});

test('reads a settled page from the scroll offset, measured from the right in RTL', () => {
  const event = (x: number) => ({
    contentOffset: { x },
    contentSize: { width: 1200 },
    layoutMeasurement: { width: 300 },
  });
  expect(settledPage(event(0), false, 4)).toBe(0);
  expect(settledPage(event(900), false, 4)).toBe(3);
  expect(settledPage(event(610), false, 4)).toBe(2);
  // Right to left: the first page sits at the far right.
  expect(settledPage(event(900), true, 4)).toBe(0);
  expect(settledPage(event(0), true, 4)).toBe(3);
  expect(settledPage({ ...event(0), layoutMeasurement: { width: 0 } }, false, 4)).toBe(0);
});

test('groups history by month once and builds each month view once', () => {
  const byMonth = entriesByMonth(dashboard.heatmap);
  const months = [...byMonth.keys()];
  expect(months.length).toBeGreaterThan(0);
  for (const [month, entries] of byMonth)
    expect(entries.every((entry) => entry.workout_date.startsWith(month))).toBe(true);
  const viewFor = monthViews({
    byMonth,
    types: DEFAULT_WORKOUT_TYPES,
    categoryColors: builtinTypeColors(DEFAULT_WORKOUT_TYPES),
    hidden: new Set(),
    weekStartDay: 1,
    today: '2026-11-22',
  });
  expect(viewFor(months[0])).toBe(viewFor(months[0]));
  expect(viewFor(months[0])).toEqual(
    calendarMonthView({
      month: months[0],
      entries: dashboard.heatmap,
      types: DEFAULT_WORKOUT_TYPES,
      categoryColors: builtinTypeColors(DEFAULT_WORKOUT_TYPES),
      hidden: new Set(),
      weekStartDay: 1,
      today: '2026-11-22',
    }),
  );
});

test('the workout in progress takes over its day, in its type’s colour, as the web’s calendar', () => {
  const live = (category: 'lower' | null) =>
    calendarMonthView({
      month: '2026-11',
      entries: dashboard.heatmap,
      types: DEFAULT_WORKOUT_TYPES,
      categoryColors: builtinTypeColors(DEFAULT_WORKOUT_TYPES),
      hidden: new Set(),
      weekStartDay: 1,
      today: '2026-11-22',
      live: { date: '2026-11-21', category, workoutTypeId: null },
    });
  // A resumed workout on a logged day: the live tint and dot replace the logged outline and dots.
  expect(day(live('lower'), '2026-11-21')).toMatchObject({
    live: true,
    liveColor: '#f59e0b',
    ring: [],
    dots: [],
    filteredOut: false,
  });
  expect(day(live(null), '2026-11-21')).toMatchObject({ live: true, liveColor: null });
  expect(day(live('lower'), '2026-11-20')).toMatchObject({ live: false, liveColor: null });
  // Without a live workout (a friend's calendar), the day keeps what was logged.
  expect(day(view(), '2026-11-21')).toMatchObject({ live: false, liveColor: null });
  expect(day(view(), '2026-11-21').ring.length).toBeGreaterThan(0);
});

test('a live workout whose type is switched off in the legend keeps its colour, as on the web', () => {
  const month = calendarMonthView({
    month: '2026-11',
    entries: dashboard.heatmap,
    types: DEFAULT_WORKOUT_TYPES,
    categoryColors: builtinTypeColors(DEFAULT_WORKOUT_TYPES),
    hidden: new Set(['lower']),
    weekStartDay: 1,
    today: '2026-11-22',
    live: { date: '2026-11-22', category: 'lower', workoutTypeId: null },
  });
  expect(day(month, '2026-11-22')).toMatchObject({ live: true, liveColor: '#f59e0b' });
});
