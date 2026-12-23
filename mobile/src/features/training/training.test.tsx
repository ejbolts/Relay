import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo, Alert, I18nManager, StyleSheet } from 'react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { prettyDate } from '../../../../frontend/src/appShared';
import { formatLastDone } from '../../../../frontend/src/exerciseLastDone';
import { shortDate } from '../../../../frontend/src/trainingSummary';
import { DEFAULT_WORKOUT_TYPES } from '../../../../frontend/src/workoutTypes';
import { apiGet } from '../../data/api';
import { chartGesture } from '../../testing/chartGestureMock';
import { showMenu } from '../../ui/prompts';
import { CardioExerciseScreen, CardioTrendScreen } from './CardioSection';
import { ExerciseDetailScreen } from './ExerciseDetailScreen';
import { SessionDetailScreen } from './SessionDetailScreen';
import { TrainingTabScreen } from './TrainingTabScreen';
import {
  bench,
  benchProgress,
  cardio,
  dashboard,
  library,
  oldPush,
  olderCalendar,
  preferences,
  recentWorkouts,
  records,
  running,
  squat,
  TODAY,
  upper,
} from './trainingFixtures';
jest.mock('react-native-reanimated', () => jest.requireActual('../../testing/reanimatedMock'));
jest.mock('react-native-worklets', () => jest.requireActual('../../testing/reanimatedMock'));

const mockRouter = { push: jest.fn(), back: jest.fn() };
const mockWorkout = {
  live: null as null | { name: string; startedAt: number },
  start: jest.fn(),
  open: jest.fn(),
  openStartMenu: jest.fn(),
  discard: jest.fn(),
};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  Stack: { Screen: () => null },
}));
// The account buttons have their own tests; Training only has to show them.
jest.mock('./TrainingHeaderActions', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    TrainingHeaderActions: () => createElement(Text, null, 'Header actions'),
  };
});
jest.mock(
  'react-native-gesture-handler',
  () =>
    jest.requireActual<typeof import('../../testing/chartGestureMock')>(
      '../../testing/chartGestureMock',
    ).chartGestureStubs,
);
jest.mock('expo-screen-orientation', () => ({
  lockAsync: jest.fn(async () => undefined),
  unlockAsync: jest.fn(async () => undefined),
  OrientationLock: { LANDSCAPE: 'landscape' },
}));
jest.mock('../../ui/prompts', () => ({
  ...jest.requireActual<typeof import('../../ui/prompts')>('../../ui/prompts'),
  showMenu: jest.fn(),
}));
jest.mock('../workout/WorkoutProvider', () => ({
  useWorkout: () => mockWorkout,
}));
jest.mock('../../data/api', () => ({
  ...jest.requireActual<typeof import('../../data/api')>('../../data/api'),
  apiGet: jest.fn(),
}));
// The native control has no test renderer; this stand-in has a tab per segment.
jest.mock('@react-native-segmented-control/segmented-control', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Pressable, Text, View } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return function SegmentedControl(props: {
    values: string[];
    selectedIndex: number;
    accessibilityLabel: string;
    onChange: (event: { nativeEvent: { selectedSegmentIndex: number } }) => void;
  }) {
    return createElement(
      View,
      { accessibilityLabel: props.accessibilityLabel },
      props.values.map((value, index) =>
        createElement(
          Pressable,
          {
            key: value,
            accessibilityRole: 'tab',
            accessibilityState: { selected: index === props.selectedIndex },
            onPress: () => props.onChange({ nativeEvent: { selectedSegmentIndex: index } }),
          },
          createElement(Text, null, value),
        ),
      ),
    );
  };
});

const responses: Record<string, unknown> = {
  '/api/workouts/snapshot?start=2026-08-01&compact=1': { revision: '1', workouts: recentWorkouts },
  '/api/workouts/snapshot?start=2026-02-01&end=2026-07-31&compact=1': {
    revision: '1',
    workouts: [oldPush],
  },
  '/api/calendar?start=2026-02-01&end=2026-07-31': olderCalendar,
  '/api/dashboard?on_date=2026-11-22&calendar_start=2026-08-01': dashboard,
  '/api/workout-types': DEFAULT_WORKOUT_TYPES,
  '/api/training-preferences': preferences,
  '/api/personal-records?include_blocks=true&include_fresh_start=true': records,
  '/api/body-measurements': [],
  '/api/exercises': [bench, squat, running],
  '/api/progress': library,
  '/api/progress/bench': benchProgress,
  '/api/training-blocks': { blocks: [] },
  '/api/exercises/bench/weight-mapping': {
    enabled: false,
    reference_machine_id: null,
    machines: [],
  },
  '/api/sharing/lifts/bench': { entries: [] },
  '/api/cardio': cardio,
  '/api/workouts/w-upper': upper,
};

let client: QueryClient;
function open(children: ReactNode) {
  // No garbage-collection timers, so Jest can exit when the tests finish.
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(withProviders(children));
}

/** The screen inside the app's providers, sharing the client `open` made. */
function withProviders(children: ReactNode) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </SafeAreaProvider>
  );
}

beforeAll(() => {
  // Only the date is fixed; timers stay real for React Query.
  jest.useFakeTimers({
    now: TODAY,
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'hrtime',
      'performance',
    ],
  });
});
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  jest.clearAllMocks();
  mockWorkout.live = null;
  jest.mocked(apiGet).mockImplementation(async (path: string) => {
    if (!(path in responses)) throw new Error(`Unexpected request ${path}`);
    return responses[path] as never;
  });
});
afterEach(() => client.clear());

test('Sessions shows the log by week, and a card opens to its sets and repeats the workout', async () => {
  await open(<TrainingTabScreen />);
  expect(await screen.findByText('5 workouts logged')).toBeVisible();
  expect(screen.getByRole('header', { name: 'Training' })).toBeVisible();
  expect(screen.getByText('Header actions')).toBeVisible();
  expect(screen.getByRole('tab', { name: 'Sessions', selected: true })).toBeVisible();

  expect(await screen.findByText('This week')).toBeVisible();
  expect(screen.getByText('2 workouts · 1 cardio · 3 sets · 1.8 t')).toBeVisible();
  expect(screen.getByText('Last week')).toBeVisible();

  const card = screen.getByRole('button', { name: /^Sample upper session/ });
  expect(within(card).getByText('SAMPLE')).toBeVisible();
  expect(within(card).getByText('1 PR')).toBeVisible();
  await fireEvent.press(card);
  expect(screen.getByText('Bench Press')).toBeVisible();
  expect(screen.getByText('Top 100 kg × 5')).toBeVisible();
  expect(screen.getByLabelText('Warm-up')).toBeVisible();
  expect(screen.getByLabelText('All time Weight PR')).toBeVisible();

  await fireEvent.press(screen.getByRole('button', { name: 'Repeat Sample upper session' }));
  expect(mockWorkout.start).toHaveBeenCalledWith({
    kind: 'template',
    name: 'Sample upper session',
    template: expect.objectContaining({
      category: 'upper',
      exercises: [expect.objectContaining({ summary: '100 kg × 5' })],
    }),
  });

  await fireEvent.press(screen.getByText('Bench Press'));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/training/exercise/[id]',
    params: { id: 'bench' },
  });
});

test('a calendar day lists its workouts, and the legend hides a type from the log', async () => {
  await open(<TrainingTabScreen />);
  const day = await screen.findByRole('button', {
    name: `View 2 workouts for ${prettyDate('2026-11-21')}`,
  });
  await fireEvent.press(day);
  expect(screen.getByText('TRAINING DAY')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Open Sample upper session' }));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/training/session/[id]',
    params: { id: 'w-upper' },
  });
  expect(screen.queryByText('TRAINING DAY')).toBeNull();

  expect(screen.getByRole('button', { name: /^Sample conditioning/ })).toBeVisible();
  await fireEvent.press(screen.getByRole('switch', { name: 'Cardio' }));
  expect(screen.getByRole('switch', { name: 'Cardio', checked: false })).toBeVisible();
  expect(screen.queryByRole('button', { name: /^Sample conditioning/ })).toBeNull();
  expect(screen.getByText('2 workouts · 3 sets · 1.8 t')).toBeVisible();
});

test('the workout in progress marks its day in its type’s colour, and the day resumes it', async () => {
  mockWorkout.live = {
    name: 'Legs',
    startedAt: 0,
    workoutDate: '2026-11-22',
    category: 'lower',
    workoutTypeId: null,
  } as never;
  await open(<TrainingTabScreen />);
  const day = await screen.findByRole('button', {
    name: `Resume workout in progress for ${prettyDate('2026-11-22')}`,
  });
  // Lower body's colour: the tint, the dot and today's outline, as on Home and the web.
  expect(within(day).getByTestId('live-day')).toHaveStyle({
    backgroundColor: '#f59e0b',
  });
  expect(within(day).getByTestId('live-day-dot')).toHaveStyle({
    backgroundColor: '#f59e0b',
  });
  expect(within(day).getByTestId('live-today-ring')).toHaveStyle({
    borderColor: '#f59e0b',
  });
  await fireEvent.press(day);
  expect(mockWorkout.open).toHaveBeenCalledTimes(1);
  expect(mockRouter.push).not.toHaveBeenCalled();
  // Other days are unchanged.
  expect(
    screen.getByRole('button', {
      name: `View 2 workouts for ${prettyDate('2026-11-21')}`,
    }),
  ).toBeVisible();
});

test('a live workout dated in an earlier month with no history there is still reachable', async () => {
  mockWorkout.live = {
    name: 'Legs',
    startedAt: 0,
    workoutDate: '2026-10-30',
    category: 'lower',
    workoutTypeId: null,
  } as never;
  // A new account: nothing logged, so only the live workout reaches back to October.
  jest.mocked(apiGet).mockImplementation(async (path: string) => {
    if (path === '/api/dashboard?on_date=2026-11-22&calendar_start=2026-08-01')
      return { ...dashboard, heatmap: [], history: null } as never;
    if (path === '/api/workouts/snapshot?start=2026-08-01&compact=1')
      return { revision: '1', workouts: [] } as never;
    if (!(path in responses)) throw new Error(`Unexpected request ${path}`);
    return responses[path] as never;
  });
  await open(<TrainingTabScreen />);
  const previous = await screen.findByRole('button', {
    name: 'Previous month',
  });
  expect(previous).toBeEnabled();
  await fireEvent.press(previous);
  const day = await screen.findByRole('button', {
    name: `Resume workout in progress for ${prettyDate('2026-10-30')}`,
  });
  await fireEvent.press(day);
  expect(mockWorkout.open).toHaveBeenCalledTimes(1);
});

test('an empty day ahead opens its plan, and an empty past day offers a workout dated then', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  try {
    await open(<TrainingTabScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: prettyDate('2026-11-25') }));
    // The plan reads the split from the dashboard, which loads on its own.
    expect(await screen.findByText('Nothing planned', {}, { timeout: 5000 })).toBeVisible();
    expect(alert).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: prettyDate('2026-11-12') }));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][1]).toMatch(prettyDate('2026-11-12'));
  } finally {
    alert.mockRestore();
  }
});

test('going back past the loaded months reads older history', async () => {
  await open(<TrainingTabScreen />);
  await screen.findByText('This week');
  for (let month = 0; month < 8; month += 1)
    await fireEvent.press(screen.getByRole('button', { name: 'Previous month' }));
  expect(screen.getByText(/March 2026/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
  expect(
    await screen.findByRole('button', {
      name: `View 1 workout for ${prettyDate('2026-03-02')}`,
    }),
  ).toBeVisible();
  expect(apiGet).toHaveBeenCalledWith(
    '/api/workouts/snapshot?start=2026-02-01&end=2026-07-31&compact=1',
    expect.anything(),
  );
});

/** A swipe of the measured month pager settling on a page (`x` is the raw scroll offset). */
async function settleCalendar(x: number) {
  const list = screen.getByTestId('calendar-months');
  await fireEvent(list, 'momentumScrollEnd', {
    nativeEvent: {
      contentOffset: { x, y: 0 },
      contentSize: { width: 9 * 300, height: 300 },
      layoutMeasurement: { width: 300, height: 300 },
    },
  });
}

test('the calendar swipes between months, landing on the month it settles on', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await open(<TrainingTabScreen />);
  await screen.findByText('This week');
  await fireEvent(screen.getByTestId('calendar-pager'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 300 } },
  });
  expect(screen.getByTestId('calendar-months')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'November 2026' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();

  // Nine months, March to November: the first page is the oldest.
  await settleCalendar(0);
  expect(screen.getByRole('header', { name: 'March 2026' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Next month' })).toBeEnabled();
  expect(announce).toHaveBeenLastCalledWith('March 2026');
  expect(
    await screen.findByRole('button', {
      name: `View 1 workout for ${prettyDate('2026-03-02')}`,
    }),
  ).toBeVisible();
  // Reaching months before the loaded window reads older history.
  expect(apiGet).toHaveBeenCalledWith(
    '/api/workouts/snapshot?start=2026-02-01&end=2026-07-31&compact=1',
    expect.anything(),
  );

  // A day chosen on a page stays chosen after swiping away and back.
  const day = screen.getByRole('button', {
    name: `View 1 workout for ${prettyDate('2026-03-02')}`,
  });
  await fireEvent.press(day);
  await settleCalendar(8 * 300);
  expect(screen.getByRole('header', { name: 'November 2026' })).toBeVisible();
  await settleCalendar(0);
  expect(
    screen.getByRole('button', {
      name: `View 1 workout for ${prettyDate('2026-03-02')}`,
    }),
  ).toBeSelected();
  announce.mockRestore();
});

test('the calendar hides off-screen months from screen readers while keeping the active month reachable', async () => {
  await open(<TrainingTabScreen />);
  await screen.findByText('This week');
  await fireEvent(screen.getByTestId('calendar-pager'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 300 } },
  });
  const list = screen.getByTestId('calendar-months');
  const novDay = `View 2 workouts for ${prettyDate('2026-11-21')}`;
  expect(screen.getByRole('button', { name: novDay })).toBeVisible();

  // Off-screen months are marked hidden from accessibility; the active month stays exposed.
  const pageProps = (item: string) =>
    list.props.renderItem({ item, index: 0, separators: {} }).props as {
      accessibilityElementsHidden: boolean;
      importantForAccessibility: string;
    };
  expect(pageProps('2026-11')).toMatchObject({
    accessibilityElementsHidden: false,
    importantForAccessibility: 'auto',
  });
  expect(pageProps('2026-10')).toMatchObject({
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants',
  });

  // Moving to October hides the still-mounted November page from screen readers and exposes October.
  await fireEvent.press(screen.getByRole('button', { name: 'Previous month' }));
  expect(screen.getByRole('header', { name: 'October 2026' })).toBeVisible();
  expect(screen.queryByRole('button', { name: novDay })).toBeNull();
  expect(screen.queryByLabelText(novDay, { includeHiddenElements: true })).toBeNull();
  expect(pageProps('2026-10')).toMatchObject({
    accessibilityElementsHidden: false,
    importantForAccessibility: 'auto',
  });
  expect(pageProps('2026-11')).toMatchObject({
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants',
  });
});

test('a right-to-left calendar maps its pages from the right', async () => {
  jest.replaceProperty(I18nManager, 'isRTL', true);
  await open(<TrainingTabScreen />);
  await screen.findByText('This week');
  await fireEvent(screen.getByTestId('calendar-pager'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 300 } },
  });
  // In RTL the oldest month is the rightmost page.
  await settleCalendar(8 * 300);
  expect(screen.getByRole('header', { name: 'March 2026' })).toBeVisible();
  await settleCalendar(0);
  expect(screen.getByRole('header', { name: 'November 2026' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
});

test('Show earlier weeks skips empty weeks, reading older months to reach the next workout', async () => {
  await open(<TrainingTabScreen />);
  await screen.findByText('This week');
  expect(screen.queryByRole('button', { name: /^Old push/ })).toBeNull();
  // Nothing older is loaded yet, so the first press reads the next older months.
  await fireEvent.press(screen.getByRole('button', { name: 'Show earlier weeks' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Show earlier weeks' }));
  expect(await screen.findByRole('button', { name: /^Old push/ })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Show earlier weeks' })).toBeNull();
});

test('a cardio link opens Sessions, with this week’s cardio at the top, again after leaving it', async () => {
  await open(<TrainingTabScreen requestedSection="cardio" requestId="1" />);
  expect(await screen.findByRole('tab', { name: 'Sessions', selected: true })).toBeVisible();
  expect(screen.queryByRole('tab', { name: 'Cardio' })).toBeNull();
  expect(await screen.findByText('Cardio this week')).toBeVisible();

  await fireEvent.press(screen.getByRole('tab', { name: 'Exercises' }));
  expect(screen.getByRole('tab', { name: 'Exercises', selected: true })).toBeVisible();
  // The same section asked for again is a new request.
  await screen.rerender(
    withProviders(<TrainingTabScreen requestedSection="cardio" requestId="2" />),
  );
  expect(screen.getByRole('tab', { name: 'Sessions', selected: true })).toBeVisible();
});

test('Exercises searches the library and opens an exercise', async () => {
  await open(<TrainingTabScreen />);
  await fireEvent.press(await screen.findByRole('tab', { name: 'Exercises' }));
  expect(
    await screen.findByRole('button', {
      name: /^Bench Press, Chest · Barbell/,
    }),
  ).toBeVisible();
  expect(screen.getByRole('button', { name: /^Back Squat/ })).toBeVisible();
  // Cardio is in the library too, by its last session's minutes.
  expect(
    await screen.findByRole('button', {
      name: `Running, Cardio · Barbell · ${formatLastDone('2026-11-21', '2026-11-22')}`,
    }),
  ).toBeVisible();
  expect(screen.getByText('32 min')).toBeVisible();

  await fireEvent.changeText(screen.getByLabelText('Search exercises'), 'squat');
  expect(screen.queryByRole('button', { name: /^Bench Press/ })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /^Back Squat/ }));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/training/exercise/[id]',
    params: { id: 'squat' },
  });

  await fireEvent.changeText(screen.getByLabelText('Search exercises'), '');
  await fireEvent.press(screen.getByRole('button', { name: 'Quads' }));
  expect(screen.queryByRole('button', { name: /^Bench Press/ })).toBeNull();

  // Switching to Sessions and back to Exercises keeps the filter mounted without resetting it.
  await fireEvent.press(screen.getByRole('tab', { name: 'Sessions' }));
  expect(screen.getByText('This week')).toBeVisible();
  await fireEvent.press(screen.getByRole('tab', { name: 'Exercises' }));
  expect(screen.getByRole('button', { name: /^Back Squat/ })).toBeVisible();
  expect(screen.queryByRole('button', { name: /^Bench Press/ })).toBeNull();
});

test('Sessions shows this week’s cardio and opens logging and the trend', async () => {
  await open(<TrainingTabScreen />);
  const strip = within(await screen.findByLabelText('Cardio this week'));
  expect(strip.getByText('1 session', { exact: false })).toBeVisible();
  expect(strip.getByText('32 / 150 min')).toBeVisible();
  expect(strip.getByRole('progressbar', { name: 'Zone 2 goal' })).toHaveProp('accessibilityValue', {
    min: 0,
    max: 150,
    now: 32,
  });
  await fireEvent.press(strip.getByRole('button', { name: 'Log cardio' }));
  expect(mockRouter.push).toHaveBeenCalledWith('/cardio/log');
  await fireEvent.press(strip.getByRole('button', { name: 'Cardio trend' }));
  expect(mockRouter.push).toHaveBeenCalledWith('/cardio/trend');
});

test('the week’s cardio stays hidden for an account with no cardio and no zones', async () => {
  jest
    .mocked(apiGet)
    .mockImplementation(async (path: string) =>
      path === '/api/cardio'
        ? ({ ...cardio, sessions: [], cardio_preferences: null } as never)
        : (responses[path] as never),
    );
  await open(<TrainingTabScreen />);
  await screen.findByText('This week');
  await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/api/cardio', expect.anything()));
  expect(screen.queryByText('Cardio this week')).toBeNull();
});

test('the cardio trend shows the zone goals and opens their editor', async () => {
  await open(<CardioTrendScreen />);
  expect(await screen.findByLabelText('Weekly cardio trend')).toBeVisible();
  expect(screen.getByText('Weekly zone goals')).toBeVisible();
  expect(screen.getByText('32 / 150 min')).toBeVisible();
  expect(screen.getByText('118 min to go')).toBeVisible();
  expect(screen.getByText('120–140 bpm')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit zones' }));
  expect(mockRouter.push).toHaveBeenCalledWith('/cardio/zones');
});

test('Exercises filters cardio and adds sessions, imports and exercises from +', async () => {
  await open(<TrainingTabScreen requestedSection="exercises" requestId="1" />);
  await screen.findByRole('button', { name: /^Running, Cardio/ });
  await fireEvent.press(screen.getByRole('button', { name: 'Cardio' }));
  expect(screen.queryByRole('button', { name: /^Bench Press/ })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /^Running, Cardio/ }));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/training/exercise/[id]',
    params: { id: 'running' },
  });

  await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
  const [, choices] = jest.mocked(showMenu).mock.calls[0];
  expect(choices.map(({ label }) => label)).toEqual([
    'Log cardio session',
    'Import cardio screenshot',
    'New exercise',
  ]);
  choices[0].onPress();
  expect(mockRouter.push).toHaveBeenCalledWith('/cardio/log');
  await act(async () => choices[1].onPress());
  await waitFor(() => expect(showMenu).toHaveBeenCalledTimes(2));
  jest
    .mocked(showMenu)
    .mock.calls[1][1].find(({ label }) => label === 'Take photo')
    ?.onPress();
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/cardio/log',
    params: { import: 'camera' },
  });
  await act(async () => choices[2].onPress());
  expect(await screen.findByText('New exercise')).toBeVisible();
});

test('a cardio exercise shows its minutes, records and sessions, and opens their editors', async () => {
  await open(<CardioExerciseScreen exerciseId="running" />);
  expect(await screen.findByLabelText('Minutes per week')).toBeVisible();
  const lastDone = formatLastDone('2026-11-21', '2026-11-22');
  expect(screen.getByText(`Cardio · Barbell · 1 session · Last done ${lastDone}`)).toBeVisible();
  // The week to date, against nothing the week before.
  expect(screen.getByText('+32 min vs previous week')).toBeVisible();
  const records = within(screen.getByLabelText('Records'));
  expect(records.getByText('32 min')).toBeVisible();
  expect(records.getByText('385 kcal')).toBeVisible();
  expect(records.getByText('Longest distance')).toBeVisible();
  expect(records.getByText('4.8 km')).toBeVisible();
  await fireEvent.press(screen.getByRole('tab', { name: '1M' }));
  expect(screen.getAllByRole('button', { name: /^Week of / })).toHaveLength(5);

  const row = screen.getByRole('button', { name: /^Running, / });
  await fireEvent.press(row);
  expect(screen.getByText('385 kcal · ≈ 50 g fat burnt')).toBeVisible();
  expect(screen.getByText('142 bpm avg · 4.8 km')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit metrics' }));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/cardio/metrics/[id]',
    params: { id: cardio.sessions[0].id },
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Open workout' }));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/training/session/[id]',
    params: { id: 'w-run' },
  });
});

test('an exercise shows its progress, personal bests and sessions', async () => {
  await open(<ExerciseDetailScreen exerciseId="bench" />);
  expect(await screen.findByLabelText('Personal bests')).toBeVisible();
  // The chart opens full screen in landscape, and turning back is released on Exit.
  await fireEvent.press(
    screen.getByRole('button', {
      name: 'View Bench Press Est. 1RM full screen in landscape',
    }),
  );
  const exit = await screen.findByRole('button', {
    name: 'Exit full-screen Bench Press Est. 1RM',
  });
  expect(jest.requireMock('expo-screen-orientation').lockAsync).toHaveBeenCalledWith('landscape');
  await fireEvent.press(exit);
  await waitFor(() =>
    expect(jest.requireMock('expo-screen-orientation').unlockAsync).toHaveBeenCalled(),
  );
  expect(
    screen.queryByRole('button', {
      name: 'Exit full-screen Bench Press Est. 1RM',
    }),
  ).not.toBeOnTheScreen();
  // Dates follow the device's locale ("21 Nov" or "Nov 21"), as on the web.
  const lastDone = formatLastDone('2026-11-21', '2026-11-22');
  expect(screen.getByText(`Chest · Barbell · 2 sessions · Last done ${lastDone}`)).toBeVisible();
  const bests = within(screen.getByLabelText('Personal bests'));
  expect(bests.getByText('100 kg × 5')).toBeVisible();
  expect(bests.getByText('116.7 kg')).toBeVisible();
  expect(bests.getByText('1.25× BW')).toBeVisible();

  await fireEvent.press(screen.getByRole('tab', { name: 'Top set' }));
  expect(screen.getByText('Best set · Top set')).toBeVisible();

  await fireEvent.press(
    screen.getByRole('button', {
      name: `View Bench Press in workout from ${prettyDate('2026-11-21')}`,
    }),
  );
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/training/session/[id]',
    params: { id: 'w-upper', exercise: 'bench' },
  });
});

test('pinching an exercise progress graph zooms it, lights the nearest range and zooms back out', async () => {
  await open(<ExerciseDetailScreen exerciseId="bench" />);
  expect(await screen.findByLabelText('Personal bests')).toBeVisible();
  const rangeControl = screen.getByLabelText('Exercise progress graph range');
  const rangeTab = (label: string) => within(rangeControl).getByRole('tab', { name: label });
  expect(rangeTab('3M')).toBeSelected();
  // The card's graph, under the card that shares its name.
  const graph = () =>
    screen.getAllByLabelText('Bench Press Est. 1RM').find((view) => view.props.gestures)!;
  await fireEvent(graph(), 'layout', { nativeEvent: { layout: { width: 340, height: 200 } } });

  // Spreading two fingers zooms in about them; on release the range tabs follow the zoom.
  const drawing = () =>
    screen
      .root!.queryAll((node) => node.type === 'RNSVGPath' || node.type === 'RNSVGTSpan')
      .map((node) => node.props.d ?? node.props.content);
  // The layers the UI thread moves and stretches: the settled view, and (a moment after the graph
  // first draws) the graph a view wider on each side, kept for fingers to move.
  const movingLayers = () =>
    screen.root!.queryAll(
      (node) =>
        typeof node.type === 'string' &&
        (StyleSheet.flatten(node.props.style)?.transform ?? []).some(
          (step: object) => 'scaleX' in step,
        ),
    );
  expect(movingLayers()).toHaveLength(1);
  await act(async () => new Promise((resolve) => setTimeout(resolve, 700)));
  expect(movingLayers().map((node) => StyleSheet.flatten(node.props.style).opacity)).toEqual([
    1, 0.01,
  ]);
  const atRest = drawing();
  const pinch = chartGesture(graph(), 'pinch');
  await act(async () => pinch.onActivate!({ scale: 1, focalX: 200 }));
  // While the fingers move, the graph as drawn at rest moves: nothing is drawn again, not even as
  // the pinch starts.
  for (const scale of [1.25, 1.6, 2]) {
    await act(async () => pinch.onUpdate!({ scale, focalX: 200 }));
  }
  expect(drawing()).toEqual(atRest);
  await act(async () => pinch.onFinalize!({}));
  expect(drawing()).not.toEqual(atRest);
  expect(movingLayers()).toHaveLength(2);
  expect(rangeTab('1M')).toBeSelected();
  const zoomOut = screen.getByRole('button', {
    name: /^Showing .+\. Zoom out to the whole range$/,
  });
  await fireEvent.press(zoomOut);
  expect(screen.queryByRole('button', { name: /Zoom out to the whole range$/ })).toBeNull();

  // A finger reads the session under it.
  await act(async () => chartGesture(graph(), 'pan').onBegin!({ x: 0, y: 100 }));
  expect(screen.getByText(new RegExp(`^${shortDate('2026-11-10')} · `))).toBeVisible();
});

test('scrubbing an exercise progress graph redraws only its readout', async () => {
  await open(<ExerciseDetailScreen exerciseId="bench" />);
  expect(await screen.findByLabelText('Personal bests')).toBeVisible();
  const graph = () =>
    screen.getAllByLabelText('Bench Press Est. 1RM').find((view) => view.props.gestures)!;
  await fireEvent(graph(), 'layout', { nativeEvent: { layout: { width: 340, height: 200 } } });
  // Once the graph has drawn what it keeps for pinches (a moment after it first draws)...
  await act(async () => new Promise((resolve) => setTimeout(resolve, 700)));
  // The graph's cursor works out its animated styles each time the graph renders.
  const reanimated =
    jest.requireMock<typeof import('../../testing/reanimatedMock')>('react-native-reanimated');
  const styles = jest.spyOn(reanimated, 'useAnimatedStyle');
  try {
    const scrub = chartGesture(graph(), 'pan');
    await act(async () => scrub.onBegin!({ x: 0, y: 100 }));
    expect(screen.getByText(new RegExp(`^${shortDate('2026-11-10')} · `))).toBeVisible();
    await act(async () => scrub.onUpdate!({ x: 340, numberOfPointers: 1 }));
    expect(screen.queryByText(new RegExp(`^${shortDate('2026-11-10')} · `))).toBeNull();
    expect(styles).not.toHaveBeenCalled();
  } finally {
    styles.mockRestore();
  }
});

test('a session opens in full and can be repeated', async () => {
  await open(<SessionDetailScreen workoutId="w-upper" exerciseId="bench" />);
  expect(await screen.findByText('Bench Press')).toBeVisible();
  expect(screen.getByText('Upper body')).toBeVisible();
  // A set's partial and assisted reps sit under its row; its Reps stay the full reps.
  expect(screen.getByText('+3 partial · +1 assisted')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Repeat Sample upper session' }));
  expect(mockWorkout.start).toHaveBeenCalledWith(
    expect.objectContaining({ kind: 'template', name: 'Sample upper session' }),
  );
});

test('while a workout is live, repeating reopens it instead', async () => {
  mockWorkout.live = { name: 'Push', startedAt: 0 };
  await open(<SessionDetailScreen workoutId="w-upper" />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Open current workout' }));
  expect(mockWorkout.open).toHaveBeenCalled();
  expect(mockWorkout.start).not.toHaveBeenCalled();
});
