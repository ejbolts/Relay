import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Alert, Dimensions, StyleSheet, type AlertButton } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { prettyDate } from '../../../../frontend/src/appShared';
import type { BodySizeLog } from '../../../../frontend/src/bodySizes';
import { emptyBodySizeLog } from '../../../../frontend/src/bodySizeEntries';
import { bodyGoalTarget } from '../../../../frontend/src/bodyMeasurementHistory';
import { addDays, dayMonth, shortDate } from '../../../../frontend/src/trainingSummary';
import type {
  BodyMeasurement,
  BodyWeightGoal,
  TrainingPreferences,
  User,
} from '../../../../frontend/src/types';
import { tipStorageKey } from '../../../../frontend/src/tipsState';
import { localDate } from '../../../../frontend/src/utils';
import { formatWeight } from '../../../../frontend/src/weightUnits';
import { apiGet, apiSend } from '../../data/api';
import { chartGesture, type ChartGestureCallbacks } from '../../testing/chartGestureMock';
import { memoryKv } from '../../testing/memoryKvStore';
import { ToastHost } from '../../ui/Toast';
import { tipAnchorLayout } from '../guides/LoggerTips';
import { resetTipsForTests } from '../guides/tips';
import { CHART_YEAR_LINES_KEY } from '../../../../frontend/src/chartYears';
import { bodyTrendPreference, chartYearLines } from '../settings/devicePreferences';
import { bodyCheckInStatus, setBodyCheckInOwner, syncBodyCheckIns } from './bodyCheckInQueue';
import { BodyScreen, summaryFits } from './BodyScreen';
import { clearMaintainGoalRequest, requestMaintainGoal } from './maintainGoalRequest';
jest.mock('react-native-reanimated', () => jest.requireActual('../../testing/reanimatedMock'));
jest.mock('react-native-worklets', () => jest.requireActual('../../testing/reanimatedMock'));

jest.mock('expo-sqlite/kv-store', () => jest.requireActual('../../testing/memoryKvStore'));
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
jest.mock('../../data/api', () => ({
  ...jest.requireActual<typeof import('../../data/api')>('../../data/api'),
  apiOrigin: 'https://relay.test',
  apiGet: jest.fn(),
  apiSend: jest.fn(),
}));
const mockRouter = { navigate: jest.fn(), push: jest.fn() };
jest.mock('expo-router', () => ({
  router: mockRouter,
  useRouter: () => mockRouter,
  useIsFocused: () => true,
}));
const mockUser = {
  id: 'u1',
  username: 'preview',
  display_name: 'Preview',
  sex: null,
  created_at: '2026-11-01T00:00:00Z',
  profile_photo_url: null,
} as unknown as User;
jest.mock('../../session/SessionProvider', () => ({ useUser: () => mockUser }));
// A plain text box for the native date picker, so a test can type a date.
jest.mock('./DateField', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { TextInput } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    DateField: (props: { label: string; value: string; onChange: (date: string) => void }) =>
      createElement(TextInput, {
        accessibilityLabel: props.label,
        value: props.value,
        onChangeText: props.onChange,
      }),
  };
});
// The native menu has no test renderer; this stand-in lists its items as buttons.
jest.mock('../../ui/MenuButton', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Pressable, Text, View } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    MenuButton: (props: {
      accessibilityLabel: string;
      items: { label: string; onPress: () => void }[];
    }) =>
      createElement(
        View,
        { accessibilityLabel: props.accessibilityLabel },
        props.items.map((item) =>
          createElement(
            Pressable,
            { key: item.label, accessibilityRole: 'button', onPress: item.onPress },
            createElement(Text, null, item.label),
          ),
        ),
      ),
  };
});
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

const today = localDate();
const checkIn = (
  id: string,
  days: number,
  weight_kg: number,
  body_fat_pct: number | null = null,
  notes: string | null = null,
): BodyMeasurement => ({
  id,
  measurement_date: addDays(today, -days),
  weight_kg,
  body_fat_pct,
  notes,
  is_sample: false,
  created_at: '',
});
const measurements = [
  checkIn('m1', 0, 84.2),
  checkIn('m2', 2, 84.6, 18.5, 'After travel'),
  checkIn('m3', 10, 85.4),
];
const goal: BodyWeightGoal = {
  id: 'g1',
  start_date: addDays(today, -30),
  target_date: addDays(today, 60),
  start_weight_kg: 86,
  target_weight_kg: 80,
  active: true,
  created_at: '',
};
const preferences = { preferred_weight_unit: 'kg', week_start: 'monday' } as TrainingPreferences;

let responses: Record<string, unknown>;
const mockTipPlace = { y: 200 };
beforeEach(() => {
  jest.clearAllMocks();
  memoryKv.delete(tipStorageKey(mockUser.id));
  clearMaintainGoalRequest();
  resetTipsForTests();
  // The test renderer draws no layout: the maintenance tip's place is on screen unless a test says.
  mockTipPlace.y = 200;
  jest
    .spyOn(tipAnchorLayout, 'measure')
    .mockImplementation((_view, done) => done({ y: mockTipPlace.y, width: 360, height: 0 }));
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  responses = {
    '/api/body-measurements': measurements,
    '/api/body-weight-goals': [goal],
    '/api/body-sizes': [] as BodySizeLog[],
    '/api/training-preferences': preferences,
    '/api/sharing/notifications': { requests: [], accepted: [] },
    '/api/release': null,
    '/api/weekly-review': null,
    // Tips like the maintenance range wait for a first saved workout, as on the web.
    '/api/workouts/snapshot': { workouts: [{ id: 'w1', is_sample: false }] },
  };
  jest.mocked(apiGet).mockImplementation(async (path: string) => {
    const value = responses[path.split('?')[0]];
    if (value === undefined) throw new Error(`Unexpected ${path}`);
    return value;
  });
  jest.mocked(apiSend).mockImplementation(async (path: string, method: string, body?: unknown) => {
    if (method === 'DELETE') return undefined;
    if (path === '/api/body-measurements')
      return { ...checkIn('saved', 0, 0), ...(body as object) };
    if (path === '/api/body-weight-goals') return { ...(body as object), id: 'g2', created_at: '' };
    if (path === '/api/profile') return { ...mockUser, ...(body as object) };
    return body;
  });
});

let client: QueryClient;
afterEach(() => {
  client.clear();
  jest.useRealTimers();
  onlineManager.setOnline(true);
  setBodyCheckInOwner(null);
  memoryKv.clear();
});

async function renderBody(latestWeight = '84.2 kg') {
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <QueryClientProvider client={client}>
        <BodyScreen />
        <ToastHost />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
  await screen.findByLabelText(`Bodyweight: ${latestWeight}`);
}

test('Body shows the latest weight, goal and body fat, the trend and the history', async () => {
  await renderBody();
  expect(screen.getByText(`3 check-ins · latest ${dayMonth(today)}`)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Edit goal, 80 kg' })).toBeVisible();
  expect(
    screen.getByLabelText(`Body fat: 18.5%, ${dayMonth(measurements[1].measurement_date)}`),
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Settings' })).toBeVisible();
  expect(screen.getByRole('button', { name: /Notifications/i })).toBeVisible();
  expect(screen.getByLabelText('Trend')).toBeVisible();
  expect(screen.getByText('7-day average')).toBeVisible();
  expect(screen.getByText('Goal')).toBeVisible();
  await fireEvent(
    screen.getByLabelText('Bodyweight, 7-day average over daily weigh-ins'),
    'layout',
    { nativeEvent: { layout: { width: 340, height: 200 } } },
  );
  expect(screen.getByLabelText('Goal 80 kg')).toBeOnTheScreen();
  expect(
    screen.getByLabelText(
      'Weight decreased by 0.4 kg since previous check-in; in line with weight-loss goal',
    ),
  ).toBeVisible();
  expect(screen.getByText('After travel')).toBeVisible();
  // As on the web, a logged body fat is marked as an estimate.
  expect(screen.getByLabelText('Body fat 18.5%, estimate')).toBeVisible();
  expect(screen.getAllByLabelText('Body fat not logged').length).toBeGreaterThan(0);

  // The weekly view averages each week's check-ins.
  await fireEvent.press(screen.getByRole('tab', { name: 'Avg Week' }));
  expect(screen.getAllByText(/^\d check-ins?$/).length).toBeGreaterThan(0);
});

test('with the median chosen in Settings, the history offers median weeks and months', async () => {
  bodyTrendPreference.set({ duration: '30d', statistic: 'median' });
  try {
    await renderBody();
    expect(screen.getByRole('tab', { name: 'Median Week' })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Median Monthly' })).toBeVisible();
    expect(screen.queryByRole('tab', { name: 'Avg Week' })).toBeNull();
  } finally {
    await act(async () => bodyTrendPreference.set({ duration: '30d', statistic: 'average' }));
  }
});

test('Log weigh-in fills today’s check-in, steps it and saves it', async () => {
  await renderBody();
  await fireEvent.press(screen.getByRole('button', { name: 'Log weigh-in' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Increase by 0.1 kg' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Update check-in' }));
  await waitFor(() =>
    expect(apiSend).toHaveBeenCalledWith('/api/body-measurements', 'POST', {
      measurement_date: today,
      weight_kg: 84.3,
      body_fat_pct: null,
      notes: null,
    }),
  );
  expect(await screen.findByText('Check-in updated')).toBeOnTheScreen();
});

test('a check-in is edited from its menu, and a deleted one comes back with Undo', async () => {
  await renderBody();
  const actions = screen.getByLabelText(
    `Actions for ${prettyDate(measurements[1].measurement_date)}`,
  );
  await fireEvent.press(within(actions).getByText('Edit'));
  expect(await screen.findByText('Edit check-in')).toBeVisible();
  await fireEvent.changeText(screen.getByLabelText('Body fat percentage'), '75');
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  expect(
    screen.getByText('Enter a body-fat percentage between 1 and 70, or leave it blank.'),
  ).toBeVisible();
  await fireEvent.changeText(screen.getByLabelText('Body fat percentage'), '18');
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() =>
    expect(apiSend).toHaveBeenCalledWith('/api/body-measurements', 'POST', {
      measurement_date: measurements[1].measurement_date,
      weight_kg: 84.6,
      body_fat_pct: 18,
      notes: 'After travel',
    }),
  );

  jest.mocked(apiSend).mockClear();
  await fireEvent.press(within(actions).getByText('Delete check-in'));
  await waitFor(() => expect(apiSend).toHaveBeenCalledWith('/api/body-measurements/m2', 'DELETE'));
  expect(await screen.findByText('Check-in deleted')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(() =>
    expect(apiSend).toHaveBeenCalledWith('/api/body-measurements', 'POST', {
      measurement_date: measurements[1].measurement_date,
      weight_kg: 84.6,
      body_fat_pct: 18.5,
      notes: 'After travel',
    }),
  );
});

test('a new goal starts from the latest weigh-in and is checked first', async () => {
  await renderBody();
  await fireEvent.press(screen.getByRole('button', { name: 'New goal' }));
  expect(await screen.findByText('Add bodyweight goal')).toBeVisible();
  await fireEvent.changeText(screen.getByLabelText('Target in kg'), '88');
  await fireEvent.changeText(screen.getByLabelText('Target date'), addDays(today, 90));
  await fireEvent.press(screen.getByRole('button', { name: 'Set goal' }));
  expect(
    screen.getByText('For a weight-loss goal, choose a target below your current 84.2 kg.'),
  ).toBeVisible();
  await fireEvent.changeText(screen.getByLabelText('Target in kg'), '79');
  await fireEvent.press(screen.getByRole('button', { name: 'Set goal' }));
  await waitFor(() =>
    expect(apiSend).toHaveBeenCalledWith('/api/body-weight-goals', 'POST', {
      start_date: today,
      target_date: addDays(today, 90),
      start_weight_kg: 84.2,
      target_weight_kg: 79,
      active: true,
    }),
  );
  expect(await screen.findByText('Goal set')).toBeOnTheScreen();
});

test('a removed goal hides at once, Undo brings it back, and otherwise it is deleted', async () => {
  await renderBody();
  jest.useFakeTimers();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit goal, 80 kg' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Remove goal' }));
  expect(screen.getByLabelText('Weight goal: –')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByRole('button', { name: 'Edit goal, 80 kg' })).toBeVisible();

  await fireEvent.press(screen.getByRole('button', { name: 'Edit goal, 80 kg' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Remove goal' }));
  expect(apiSend).not.toHaveBeenCalledWith('/api/body-weight-goals/g1', 'DELETE');
  // Nothing is deleted while Undo is still on screen; the toast's end sends it, after the
  // web's five seconds for an Undo that is hard to redo.
  await act(() => jest.advanceTimersByTimeAsync(4900));
  expect(screen.getByRole('button', { name: 'Undo' })).toBeOnTheScreen();
  expect(apiSend).not.toHaveBeenCalledWith('/api/body-weight-goals/g1', 'DELETE');
  await act(() => jest.advanceTimersByTimeAsync(200));
  expect(apiSend).toHaveBeenCalledWith('/api/body-weight-goals/g1', 'DELETE');
});

test('a late Undo on a removed goal keeps it', async () => {
  await renderBody();
  jest.useFakeTimers();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit goal, 80 kg' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Remove goal' }));
  await act(() => jest.advanceTimersByTimeAsync(4000));
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByRole('button', { name: 'Edit goal, 80 kg' })).toBeVisible();
  await act(() => jest.advanceTimersByTimeAsync(10000));
  expect(apiSend).not.toHaveBeenCalledWith('/api/body-weight-goals/g1', 'DELETE');
});

test('a part typed on the figure is saved into today’s measurements', async () => {
  responses['/api/body-sizes'] = [{ ...emptyBodySizeLog(addDays(today, -5)), waist_cm: 82 }];
  await renderBody();
  // Body sizes load separately from the weigh-ins renderBody waits for.
  await fireEvent(await screen.findByLabelText('Measurements on the body'), 'layout', {
    nativeEvent: { layout: { width: 350, height: 426 } },
  });
  expect(screen.getByRole('button', { name: 'Update waist, 82 cm' })).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Add neck' }));
  await fireEvent.changeText(screen.getByLabelText('Neck (cm)'), '38,5');
  await fireEvent(screen.getByLabelText('Neck (cm)'), 'submitEditing');
  await waitFor(() =>
    expect(apiSend).toHaveBeenCalledWith('/api/body-sizes', 'PUT', {
      ...emptyBodySizeLog(today),
      neck_cm: 38.5,
    }),
  );
  // Today's entry is shown now, with the earlier waist carried onto the figure.
  expect(screen.getByRole('button', { name: 'Update neck, 38.5 cm' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Add waist, last 82 cm' })).toBeVisible();
});

test('a saved measurement, not the outline picker, offers to save the account’s sex', async () => {
  await renderBody();
  const asked = () =>
    jest.mocked(Alert.alert).mock.calls.filter(([title]) => title?.startsWith('Save your sex'));
  const addNeck = async (value: string) => {
    await fireEvent.press(await screen.findByRole('button', { name: /^(Add|Update) neck/ }));
    await fireEvent.changeText(screen.getByLabelText('Neck (cm)'), value);
    await fireEvent(screen.getByLabelText('Neck (cm)'), 'submitEditing');
  };
  const answer = async (text: string) => {
    const buttons = asked().at(-1)![2] as AlertButton[];
    await act(async () => buttons.find((item) => item.text === text)!.onPress?.());
  };
  await fireEvent(await screen.findByLabelText('Measurements on the body'), 'layout', {
    nativeEvent: { layout: { width: 350, height: 426 } },
  });
  // Looking at each outline asks nothing.
  await fireEvent.press(screen.getByRole('tab', { name: 'Female' }));
  await fireEvent.press(screen.getByRole('tab', { name: 'Male' }));
  await fireEvent.press(screen.getByRole('tab', { name: 'Female' }));
  expect(asked()).toHaveLength(0);

  await addNeck('38');
  await waitFor(() => expect(asked()).toHaveLength(1));
  expect(asked()[0][0]).toBe('Save your sex as Female?');
  // Turned down, it isn't asked again for this outline.
  await answer('Not now');
  await addNeck('39');
  await waitFor(() =>
    expect(apiSend).toHaveBeenCalledWith(
      '/api/body-sizes',
      'PUT',
      expect.objectContaining({ neck_cm: 39 }),
    ),
  );
  expect(asked()).toHaveLength(1);
  expect(apiSend).not.toHaveBeenCalledWith('/api/profile', 'PATCH', expect.anything());

  await fireEvent.press(screen.getByRole('tab', { name: 'Male' }));
  await addNeck('40');
  await waitFor(() => expect(asked()).toHaveLength(2));
  expect(asked()[1][0]).toBe('Save your sex as Male?');
  await answer('Save');
  expect(apiSend).toHaveBeenCalledWith('/api/profile', 'PATCH', { sex: 'male' });
  // The profile save and re-render can take more than findBy's default second on a cold run.
  expect(
    await screen.findByLabelText('Male, set on your profile', {}, { timeout: 5000 }),
  ).toBeVisible();
});

/** The maintenance tip appears after the web's quiet moment, which can take a few seconds here. */
const findTip = () => screen.findByLabelText('Quick tip', {}, { timeout: 5000 });
/** Long enough for the tip to have appeared if it were going to. */
const quietMoment = () => act(async () => jest.advanceTimersByTimeAsync(4000));
const storedTips = () => JSON.parse(memoryKv.get(tipStorageKey(mockUser.id)) ?? '{}');

test('reaching a loss goal suggests a maintenance range until it is dismissed', async () => {
  jest.useFakeTimers();
  responses['/api/body-measurements'] = [checkIn('m1', 0, 79.6), ...measurements.slice(1)];
  await renderBody('79.6 kg');
  const tip = await findTip();
  expect(within(tip).getByText('Maintain a range, not a single number')).toBeVisible();
  await fireEvent.press(within(tip).getByRole('button', { name: 'Set a goal' }));
  // The goal form opens on Maintain, and the tip doesn't come back.
  expect(await screen.findByLabelText('Minimum in kg')).toBeVisible();
  expect(screen.queryByLabelText('Quick tip')).toBeNull();
});

test('the maintenance tip waits while a chart is open full screen', async () => {
  jest.useFakeTimers();
  responses['/api/body-measurements'] = [checkIn('m1', 0, 79.6), ...measurements.slice(1)];
  await renderBody('79.6 kg');
  await fireEvent.press(
    screen.getByRole('button', { name: 'View Bodyweight trend full screen in landscape' }),
  );
  const exit = await screen.findByRole('button', { name: 'Exit full-screen Bodyweight trend' });
  await quietMoment();
  await quietMoment();
  expect(screen.queryByLabelText('Quick tip')).toBeNull();
  await fireEvent.press(exit);
  expect(await findTip()).toBeVisible();
});

test('Home’s maintenance tip opens the goal form on Maintain', async () => {
  requestMaintainGoal();
  await renderBody();
  expect(await screen.findByLabelText('Minimum in kg')).toBeVisible();
});

test('the maintenance tip waits until the goal is reached', async () => {
  jest.useFakeTimers();
  await renderBody();
  expect(await screen.findByText('Log weigh-in')).toBeVisible();
  expect(screen.queryByLabelText('Quick tip')).toBeNull();
});

test('the maintenance tip stays away while tips are switched off', async () => {
  jest.useFakeTimers();
  responses['/api/body-measurements'] = [checkIn('m1', 0, 79.6), ...measurements.slice(1)];
  memoryKv.set(tipStorageKey(mockUser.id), JSON.stringify({ enabled: false, seen: {} }));
  await renderBody('79.6 kg');
  expect(await screen.findByText('Log weigh-in')).toBeVisible();
  expect(screen.queryByLabelText('Quick tip')).toBeNull();
});

test('dismissing the maintenance tip retires it for the account', async () => {
  jest.useFakeTimers();
  responses['/api/body-measurements'] = [checkIn('m1', 0, 79.6), ...measurements.slice(1)];
  await renderBody('79.6 kg');
  const tip = await findTip();
  await fireEvent.press(within(tip).getByRole('button', { name: 'Dismiss tip' }));
  expect(screen.queryByLabelText('Quick tip')).toBeNull();
  // Home's bulb leaves out dismissed tips (homeTipList), so it goes from there too.
  expect(JSON.parse(memoryKv.get(tipStorageKey(mockUser.id))!).seen.maintenance).toBe('dismissed');
});

test('the maintenance tip spends the day’s tip and counts a showing, as on the web', async () => {
  jest.useFakeTimers();
  responses['/api/body-measurements'] = [checkIn('m1', 0, 79.6), ...measurements.slice(1)];
  const before = Date.now();
  await renderBody('79.6 kg');
  await findTip();
  expect(storedTips().lastShown).toBeGreaterThanOrEqual(before);
  expect(storedTips().shows.maintenance).toBe(1);
});

test('the maintenance tip waits for tomorrow once today’s tip has shown', async () => {
  jest.useFakeTimers();
  responses['/api/body-measurements'] = [checkIn('m1', 0, 79.6), ...measurements.slice(1)];
  const lastShown = Date.now() - 60 * 60 * 1000;
  memoryKv.set(
    tipStorageKey(mockUser.id),
    JSON.stringify({ enabled: true, lastShown, seen: {}, counts: {} }),
  );
  await renderBody('79.6 kg');
  expect(await screen.findByText('Log weigh-in')).toBeVisible();
  await quietMoment();
  expect(screen.queryByLabelText('Quick tip')).toBeNull();
  expect(storedTips().lastShown).toBe(lastShown);
});

test('the maintenance tip comes back the next day, up to three showings', async () => {
  jest.useFakeTimers();
  responses['/api/body-measurements'] = [checkIn('m1', 0, 79.6), ...measurements.slice(1)];
  const yesterday = Date.now() - 25 * 60 * 60 * 1000;
  memoryKv.set(
    tipStorageKey(mockUser.id),
    JSON.stringify({
      enabled: true,
      lastShown: yesterday,
      seen: {},
      counts: {},
      shows: { maintenance: 2 },
    }),
  );
  await renderBody('79.6 kg');
  // Its third showing stays for the visit, then it has been seen.
  expect(await findTip()).toBeVisible();
  expect(storedTips().seen.maintenance).toBe('seen');
  expect(storedTips().shows.maintenance).toBe(3);
});

test('the maintenance tip waits while a sheet is open, without spending a showing', async () => {
  jest.useFakeTimers();
  responses['/api/body-measurements'] = [checkIn('m1', 0, 79.6), ...measurements.slice(1)];
  await renderBody('79.6 kg');
  await fireEvent.press(await screen.findByText('Log weigh-in'));
  await quietMoment();
  expect(screen.queryByLabelText('Quick tip')).toBeNull();
  expect(storedTips().shows?.maintenance).toBeUndefined();
});

/** Moves the fake clock through the tip's ticks. */
const elapse = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

test('the maintenance tip waits until its place is on screen', async () => {
  jest.useFakeTimers();
  responses['/api/body-measurements'] = [checkIn('m1', 0, 79.6), ...measurements.slice(1)];
  mockTipPlace.y = -400;
  await renderBody('79.6 kg');
  expect(await screen.findByText('Log weigh-in')).toBeVisible();
  await elapse(4000);
  expect(screen.queryByLabelText('Quick tip')).toBeNull();
  expect(storedTips().shows?.maintenance).toBeUndefined();
  // Scrolled back to the top of Body, it appears after the quiet moment.
  mockTipPlace.y = 200;
  await elapse(1000);
  expect(screen.queryByLabelText('Quick tip')).toBeNull();
  await elapse(1500);
  expect(screen.getByLabelText('Quick tip')).toBeVisible();
  expect(storedTips().shows.maintenance).toBe(1);
});

test('the maintenance tip decides on the latest measurement only', async () => {
  jest.useFakeTimers();
  const answers: ((frame: { y: number; width: number; height: number }) => void)[] = [];
  jest.mocked(tipAnchorLayout.measure).mockImplementation((_view, done) => {
    answers.push(done);
  });
  const answer = (y: number, which: 'latest' | 'stale') =>
    act(async () => {
      const due = which === 'latest' ? answers.splice(0) : answers.splice(0, answers.length - 1);
      due.forEach((done) => done({ y, width: 360, height: 0 }));
    });
  responses['/api/body-measurements'] = [checkIn('m1', 0, 79.6), ...measurements.slice(1)];
  await renderBody('79.6 kg');
  expect(await screen.findByText('Log weigh-in')).toBeVisible();
  answers.splice(0);
  // On screen, but every answer arrives after the next tick has asked again: all are ignored.
  for (let step = 0; step < 8; step += 1) {
    await elapse(500);
    await answer(200, 'stale');
  }
  expect(screen.queryByLabelText('Quick tip')).toBeNull();
  expect(storedTips().shows?.maintenance).toBeUndefined();
  // Scrolled away: the newest answer says so, even after older on-screen ones.
  for (let step = 0; step < 6; step += 1) {
    await elapse(500);
    await answer(200, 'stale');
    await answer(-400, 'latest');
  }
  expect(storedTips().shows?.maintenance).toBeUndefined();
  // Answers on time and on screen: it appears once the moment has been quiet long enough.
  for (let step = 0; step < 6; step += 1) {
    await elapse(500);
    await answer(200, 'latest');
  }
  expect(screen.getByLabelText('Quick tip')).toBeVisible();
  expect(storedTips().shows.maintenance).toBe(1);
});

test('the maintenance tip waits for a first saved workout', async () => {
  jest.useFakeTimers();
  responses['/api/body-measurements'] = [checkIn('m1', 0, 79.6), ...measurements.slice(1)];
  responses['/api/workouts/snapshot'] = { workouts: [{ id: 'sample', is_sample: true }] };
  await renderBody('79.6 kg');
  expect(await screen.findByText('Log weigh-in')).toBeVisible();
  await quietMoment();
  expect(screen.queryByLabelText('Quick tip')).toBeNull();
});

test('the maintenance tip never shows once a goal has used a range', async () => {
  jest.useFakeTimers();
  responses['/api/body-measurements'] = [checkIn('m1', 0, 79.6)];
  responses['/api/body-weight-goals'] = [
    goal,
    { ...goal, id: 'old', active: false, maintenance_min_kg: 80, maintenance_max_kg: 82 },
  ];
  await renderBody('79.6 kg');
  expect(await screen.findByText('Log weigh-in')).toBeVisible();
  expect(screen.queryByLabelText('Quick tip')).toBeNull();
});

test('the trend draws on its first frame at the card width, before the plot is laid out', async () => {
  await renderBody();
  const drawing = () => {
    const [svg] = screen.root!.queryAll(
      (node) => node.props.pointerEvents === 'none' && node.props.height === 200,
    );
    return svg;
  };
  // The window less the page gutter, the card's border and its padding on each side.
  const cardWidth = Dimensions.get('window').width - 2 * (14 + 1 + 16);
  expect(screen.getByLabelText('Goal 80 kg')).toBeOnTheScreen();
  expect(drawing().props.width).toBe(cardWidth);
  const plot = screen.getByLabelText('Bodyweight, 7-day average over daily weigh-ins');
  // Layout rounds to the screen's pixels: a fraction off keeps the first drawing.
  await fireEvent(plot, 'layout', {
    nativeEvent: { layout: { width: cardWidth + 0.3, height: 200 } },
  });
  expect(drawing().props.width).toBe(cardWidth);
  await fireEvent(plot, 'layout', { nativeEvent: { layout: { width: 340, height: 200 } } });
  expect(drawing().props.width).toBe(340);
});

test('pinching the trend zooms through the readings and lights the nearest range, and it opens full screen in landscape', async () => {
  await renderBody();
  const chip = (name: string) => screen.getByRole('button', { name });
  expect(chip('3 months')).toBeSelected();
  const plot = () => screen.getByLabelText('Bodyweight, 7-day average over daily weigh-ins');
  await fireEvent(plot(), 'layout', { nativeEvent: { layout: { width: 340, height: 200 } } });

  // Spreading two fingers zooms in about them; on release the range chips follow the zoom.
  const pinch = chartGesture(plot(), 'pinch');
  await act(async () => pinch.onActivate!({ scale: 1, focalX: 300 }));
  for (const scale of [1.2, 1.5, 1.9, 2.4, 3]) {
    await act(async () => pinch.onUpdate!({ scale, focalX: 300 }));
  }
  await act(async () => pinch.onFinalize!({}));
  expect(chip('1 month')).toBeSelected();
  // A double tap zooms back out.
  expect(screen.getByRole('button', { name: /Zoom out to the whole range$/ })).toBeVisible();
  await act(async () => chartGesture(plot(), 'tap').onActivate!({}));
  expect(screen.queryByRole('button', { name: /Zoom out to the whole range$/ })).toBeNull();

  // A second finger on the plot doesn't open the day readout.
  await act(async () => chartGesture(plot(), 'pan').onUpdate!({ x: 300, numberOfPointers: 2 }));
  expect(screen.queryByRole('button', { name: /^Close .+ details$/ })).toBeNull();

  await fireEvent.press(
    screen.getByRole('button', { name: 'View Bodyweight trend full screen in landscape' }),
  );
  const exit = await screen.findByRole('button', { name: 'Exit full-screen Bodyweight trend' });
  expect(jest.requireMock('expo-screen-orientation').lockAsync).toHaveBeenCalledWith('landscape');
  await fireEvent.press(exit);
  await waitFor(() =>
    expect(jest.requireMock('expo-screen-orientation').unlockAsync).toHaveBeenCalled(),
  );
});

// The trend keeps its series drawn a view's width either side of the settled view a moment after
// it first draws.
const drawnAhead = () => act(async () => new Promise((resolve) => setTimeout(resolve, 700)));
// The layers the UI thread moves and stretches.
const movingLayers = () =>
  screen.root!.queryAll(
    (node) =>
      typeof node.type === 'string' &&
      (StyleSheet.flatten(node.props.style)?.transform ?? []).some(
        (step: object) => 'scaleX' in step,
      ),
  );
// How opaque a node is drawn (its nearest view that sets an opacity).
type DrawnNode = NonNullable<typeof screen.root>;
const opacityOf = (node: DrawnNode) => {
  for (let at: DrawnNode | null = node; at; at = at.parent) {
    const opacity = StyleSheet.flatten(at.props.style)?.opacity;
    if (typeof opacity === 'number') return opacity;
  }
  return 1;
};

test('a pinch moves the trend as drawn at rest without redrawing anything, and redraws once when the fingers lift', async () => {
  await renderBody();
  const plot = () => screen.getByLabelText('Bodyweight, 7-day average over daily weigh-ins');
  await fireEvent(plot(), 'layout', { nativeEvent: { layout: { width: 340, height: 200 } } });
  // Everything drawn: the series' paths and every label.
  const drawing = () =>
    screen
      .root!.queryAll((node) => node.type === 'RNSVGPath' || node.type === 'RNSVGTSpan')
      .map((node) => node.props.d ?? node.props.content);
  const pill = () => screen.queryByRole('button', { name: /Zoom out to the whole range$/ });
  // The series sit in a moving layer at rest too, unmoved. A moment later a drawing a view wider
  // on each side is kept beside it, all but invisible until fingers move the view.
  expect(movingLayers()).toHaveLength(1);
  await drawnAhead();
  const layers = movingLayers();
  expect(layers.map(opacityOf)).toEqual([1, 0.01]);
  const atRest = drawing();
  expect(atRest.length).toBeGreaterThan(0);

  const pinch = chartGesture(plot(), 'pinch');
  // Zooming in stays inside what is drawn: the same layers move, and nothing is drawn again.
  await act(async () => pinch.onActivate!({ scale: 1, focalX: 300 }));
  for (const scale of [1.2, 1.5, 1.9, 2.4, 3]) {
    await act(async () => pinch.onUpdate!({ scale, focalX: 300, numberOfPointers: 2 }));
  }
  expect(drawing()).toEqual(atRest);
  expect(movingLayers()).toEqual(layers);
  // ...while the pill names the live window as it goes.
  expect(pill()).toBeVisible();

  // On release both are drawn for the new view, at once.
  await act(async () => pinch.onFinalize!({}));
  expect(drawing()).not.toEqual(atRest);
  expect(movingLayers().map(opacityOf)).toEqual([1, 0.01]);
  expect(pill()).toBeVisible();
  expect(screen.getByRole('button', { name: '1 month' })).toBeSelected();
});

test('a pinch out within the drawing kept beside the view redraws nothing; past it, a wider one is drawn at once, then at most four times a second', async () => {
  responses['/api/body-measurements'] = Array.from({ length: 240 }, (_, index) =>
    checkIn(`d${index}`, index, 80 + (index % 7) * 0.3),
  );
  let clock = Date.now();
  const now = jest.spyOn(Date, 'now').mockImplementation(() => clock);
  try {
    await renderBody('80 kg');
    const plot = () => screen.getByLabelText('Bodyweight, 7-day average over daily weigh-ins');
    await fireEvent(plot(), 'layout', { nativeEvent: { layout: { width: 340, height: 200 } } });
    await drawnAhead();
    const paths = () =>
      screen.root!.queryAll((node) => node.type === 'RNSVGPath').map((node) => node.props.d);
    // Zoom well in first.
    let pinch = chartGesture(plot(), 'pinch');
    await act(async () => pinch.onActivate!({ scale: 1, focalX: 200 }));
    for (const scale of [1.2, 1.5, 1.9, 2.4, 3, 3.8, 4.8, 6]) {
      await act(async () => pinch.onUpdate!({ scale, focalX: 200, numberOfPointers: 2 }));
    }
    await act(async () => pinch.onFinalize!({}));

    pinch = chartGesture(plot(), 'pinch');
    await act(async () => pinch.onActivate!({ scale: 1, focalX: 200 }));
    const atRest = paths();
    // Zooming in, or out as far as the drawing beside the view reaches, draws nothing.
    for (const scale of [1.15, 0.9, 0.7, 0.55, 0.45]) {
      clock += 40;
      await act(async () => pinch.onUpdate!({ scale, focalX: 200, numberOfPointers: 2 }));
    }
    expect(paths()).toEqual(atRest);
    // Past it, a layer a view wider on each side of the moving view is drawn straight away...
    // (Each step is small: the pinch skips a jump in spread, as when a finger lifts.)
    clock += 40;
    await act(async () => pinch.onUpdate!({ scale: 0.34, focalX: 200, numberOfPointers: 2 }));
    const wider = paths();
    expect(wider).not.toEqual(atRest);
    // ...which the rest of a pinch out finds already drawn.
    clock += 40;
    await act(async () => pinch.onUpdate!({ scale: 0.27, focalX: 200, numberOfPointers: 2 }));
    expect(paths()).toEqual(wider);
    // Leaving that too draws again, but not within a quarter of a second of the last drawing.
    for (const scale of [0.2, 0.15, 0.11]) {
      clock += 40;
      await act(async () => pinch.onUpdate!({ scale, focalX: 200, numberOfPointers: 2 }));
    }
    expect(paths()).toEqual(wider);
    clock += 300;
    await act(async () => pinch.onUpdate!({ scale: 0.105, focalX: 200, numberOfPointers: 2 }));
    const redrawn = paths();
    expect(redrawn).not.toEqual(wider);
    clock += 300;
    await act(async () => pinch.onUpdate!({ scale: 0.104, focalX: 200, numberOfPointers: 2 }));
    expect(paths()).toEqual(redrawn);
    await act(async () => pinch.onFinalize!({}));
  } finally {
    now.mockRestore();
  }
});

test('the months beside the view are labelled before a pinch out brings them in, shown only while fingers move', async () => {
  responses['/api/body-measurements'] = Array.from({ length: 240 }, (_, index) =>
    checkIn(`d${index}`, index, 80 + (index % 7) * 0.3),
  );
  await renderBody('80 kg');
  const plot = () => screen.getByLabelText('Bodyweight, 7-day average over daily weigh-ins');
  await fireEvent(plot(), 'layout', { nativeEvent: { layout: { width: 340, height: 200 } } });
  const spans = () => screen.root!.queryAll((node) => node.type === 'RNSVGTSpan');
  const texts = () => spans().map((node) => node.props.content);
  const month = (date: Date) => date.toLocaleString('en-GB', { month: 'short' });
  const before = new Date();
  before.setMonth(before.getMonth() - 4, 1);
  const earlier = () => spans().filter((node) => node.props.content === month(before));
  const own = texts();
  expect(own).not.toContain(month(before));
  // Once the drawing beside the view is kept, so are its labels, all but invisible.
  await drawnAhead();
  const atRest = texts();
  expect(atRest).toEqual(expect.arrayContaining(own));
  expect(earlier().map(opacityOf)).toEqual([0.01]);

  // A pinch out within that drawing labels nothing new: the earlier months are already there.
  const pinch = chartGesture(plot(), 'pinch');
  await act(async () => pinch.onActivate!({ scale: 1, focalX: 200 }));
  await act(async () => pinch.onUpdate!({ scale: 0.9, focalX: 200, numberOfPointers: 2 }));
  expect(texts()).toEqual(atRest);
  // Back where it started, the chart settles on the usual view with the same labels.
  await act(async () => pinch.onUpdate!({ scale: 1, focalX: 200, numberOfPointers: 2 }));
  await act(async () => pinch.onFinalize!({}));
  expect(texts()).toEqual(atRest);
});

test('the dates pill catches up with the last pinch move once the fingers stop', async () => {
  const clock = Date.now();
  const now = jest.spyOn(Date, 'now').mockImplementation(() => clock);
  try {
    await renderBody();
    const plot = () => screen.getByLabelText('Bodyweight, 7-day average over daily weigh-ins');
    await fireEvent(plot(), 'layout', { nativeEvent: { layout: { width: 340, height: 200 } } });
    const pill = () =>
      screen.getByRole('button', { name: /^Showing .+\. Zoom out to the whole range$/ }).props
        .accessibilityLabel as string;
    const pinch = chartGesture(plot(), 'pinch');
    await act(async () => pinch.onActivate!({ scale: 1, focalX: 200 }));
    await act(async () => pinch.onUpdate!({ scale: 1.2, focalX: 200, numberOfPointers: 2 }));
    const first = pill();
    // Moves within a tenth of a second of the last label don't reach the pill straight away...
    for (const scale of [1.4, 1.6]) {
      await act(async () => pinch.onUpdate!({ scale, focalX: 200, numberOfPointers: 2 }));
    }
    expect(pill()).toBe(first);
    // ...but once they stop, it names where the view is.
    await act(async () => new Promise((resolve) => setTimeout(resolve, 200)));
    expect(pill()).not.toBe(first);
    await act(async () => pinch.onFinalize!({}));
  } finally {
    now.mockRestore();
  }
});

test('two fingers moving sideways pan the zoomed trend without spreading', async () => {
  await renderBody();
  const plot = () => screen.getByLabelText('Bodyweight, 7-day average over daily weigh-ins');
  await fireEvent(plot(), 'layout', { nativeEvent: { layout: { width: 340, height: 200 } } });
  const showing = () =>
    screen.queryByRole('button', { name: /^Showing .+\. Zoom out to the whole range$/ })?.props
      .accessibilityLabel as string | undefined;
  const twoFingers = () =>
    (plot().props.gestures as (ChartGestureCallbacks & { minPointers?: number })[]).find(
      (gesture) => gesture.kind === 'pan' && gesture.minPointers === 2,
    )!;
  // Zoom in first, so there is room to pan.
  const pinch = chartGesture(plot(), 'pinch');
  await act(async () => pinch.onActivate!({ scale: 1, focalX: 200 }));
  for (const scale of [1.2, 1.5, 1.9, 2.4, 3]) {
    await act(async () => pinch.onUpdate!({ scale, focalX: 200, numberOfPointers: 2 }));
  }
  await act(async () => pinch.onFinalize!({}));
  const zoomed = showing();
  expect(zoomed).toBeDefined();

  // Dragging both fingers right brings earlier days into view, the same length of time.
  const pan = twoFingers();
  await act(async () => pan.onActivate!({ translationX: 8 } as never));
  for (const x of [20, 40, 60, 80]) {
    await act(async () => pan.onUpdate!({ translationX: x, numberOfPointers: 2 } as never));
  }
  // A finger lifting (the centre jumps to the other finger) doesn't move it further.
  await act(async () => pan.onUpdate!({ translationX: 200, numberOfPointers: 2 } as never));
  await act(async () => pan.onUpdate!({ translationX: 200, numberOfPointers: 1 } as never));
  await act(async () => pan.onFinalize!({}));
  const panned = showing();
  expect(panned).toBeDefined();
  expect(panned).not.toBe(zoomed);
  const days = (label: string) => {
    const [from, to] = label.replace(/^Showing (.+)\. Zoom.*$/, '$1').split(' – ');
    const year = to.slice(-4);
    const start = new Date(/\d{4}$/.test(from) ? from : `${from} ${year}`);
    return [start.getTime(), new Date(to).getTime()];
  };
  const [zoomStart, zoomEnd] = days(zoomed!);
  const [panStart, panEnd] = days(panned!);
  expect(panStart).toBeLessThan(zoomStart);
  // About 72 of the plot's 288 points: a quarter of the window.
  expect(Math.round((zoomStart - panStart) / 86_400_000)).toBeGreaterThan(0);
  expect(Math.abs(panEnd - panStart - (zoomEnd - zoomStart))).toBeLessThanOrEqual(86_400_000);
});

test('a finger lifting before the other leaves the zoomed trend where both fingers left it', async () => {
  await renderBody();
  const plot = () => screen.getByLabelText('Bodyweight, 7-day average over daily weigh-ins');
  await fireEvent(plot(), 'layout', { nativeEvent: { layout: { width: 340, height: 200 } } });
  const zoomTo = async (lift: boolean) => {
    // Start each pinch from the 3-month view.
    await fireEvent.press(screen.getByRole('button', { name: '3 months' }));
    const pinch = chartGesture(plot(), 'pinch');
    await act(async () => pinch.onActivate!({ scale: 1, focalX: 300 }));
    for (const scale of [1.2, 1.5, 1.9, 2.4, 3]) {
      await act(async () => pinch.onUpdate!({ scale, focalX: 300, numberOfPointers: 2 }));
    }
    if (lift) {
      // Android moves the centre to the remaining finger; iOS reports one finger left.
      await act(async () => pinch.onUpdate!({ scale: 3, focalX: 200, numberOfPointers: 2 }));
      await act(async () => pinch.onUpdate!({ scale: 3, focalX: 200, numberOfPointers: 1 }));
    }
    await act(async () => pinch.onFinalize!({}));
    return screen.getByRole('button', { name: /^Showing .+\. Zoom out to the whole range$/ }).props
      .accessibilityLabel as string;
  };
  const steady = await zoomTo(false);
  expect(await zoomTo(true)).toBe(steady);
});

test('touching the trend reads the day under the finger, in the card and full screen', async () => {
  await renderBody();
  const plot = () => screen.getAllByLabelText('Bodyweight, 7-day average over daily weigh-ins');
  const oldest = shortDate(measurements[2].measurement_date);
  const newest = shortDate(today);
  await fireEvent(plot()[0], 'layout', { nativeEvent: { layout: { width: 340, height: 200 } } });
  // Unevenly spaced check-ins (10 days, then 2): each edge reads its own day.
  await act(async () => chartGesture(plot()[0], 'pan').onBegin!({ x: 0, y: 100 }));
  expect(plot()[0]).toHaveAccessibilityValue({
    text: `${oldest}, 85.4 kg 7-day average, weighed 85.4 kg`,
  });
  // The readout's text is drawn for sight; screen readers get it as the chart's value.
  const drawn = { includeHiddenElements: true };
  expect(screen.getByText(oldest, drawn)).toBeOnTheScreen();
  expect(screen.getByText('weighed 85.4 kg', drawn)).toBeOnTheScreen();
  await act(async () => chartGesture(plot()[0], 'pan').onUpdate!({ x: 340, numberOfPointers: 1 }));
  expect(screen.getByText(newest, drawn)).toBeOnTheScreen();
  expect(plot()[0]).toHaveAccessibilityValue({
    text: `${newest}, 84.4 kg 7-day average, weighed 84.2 kg`,
  });
  await fireEvent.press(screen.getByRole('button', { name: `Close ${newest} details` }));
  expect(screen.queryByRole('button', { name: `Close ${newest} details` })).toBeNull();

  // A screen reader hears the latest reading and steps back a day at a time.
  expect(plot()[0].props.accessibilityValue.text).toMatch(new RegExp(`^${newest}`));
  await fireEvent(plot()[0], 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  const middle = shortDate(measurements[1].measurement_date);
  expect(plot()[0].props.accessibilityValue.text).toMatch(new RegExp(`^${middle}`));
  expect(screen.getByRole('button', { name: `Close ${middle} details` })).toBeVisible();

  // Full screen draws the same plot at its own size.
  await fireEvent.press(
    screen.getByRole('button', { name: 'View Bodyweight trend full screen in landscape' }),
  );
  await screen.findByRole('button', { name: 'Exit full-screen Bodyweight trend' });
  const wide = plot().at(-1)!;
  await fireEvent(wide, 'layout', { nativeEvent: { layout: { width: 700, height: 300 } } });
  await act(async () => chartGesture(wide, 'pan').onBegin!({ x: 0, y: 100 }));
  expect(plot().at(-1)).toHaveAccessibilityValue({
    text: `${oldest}, 85.4 kg 7-day average, weighed 85.4 kg`,
  });
  await fireEvent.press(screen.getAllByRole('button', { name: `Close ${oldest} details` }).at(-1)!);
  expect(screen.queryAllByRole('button', { name: `Close ${oldest} details` })).toHaveLength(0);
});

test('full screen offers year lines once the trend crosses a new year, and a pill sums a year up', async () => {
  // Fixed dates either side of 1 January 2025, so the test does not depend on today.
  const dated = (id: string, date: string, weight: number) => ({
    ...checkIn(id, 0, weight),
    measurement_date: date,
  });
  responses['/api/body-measurements'] = [
    dated('m1', '2025-06-01', 84.2),
    dated('m2', '2025-02-01', 86),
    dated('m3', '2024-10-01', 88),
  ];
  responses['/api/body-weight-goals'] = [];
  try {
    await renderBody();
    await fireEvent.press(screen.getByRole('button', { name: 'All time' }));
    await fireEvent.press(
      screen.getByRole('button', { name: 'View Bodyweight trend full screen in landscape' }),
    );
    await screen.findByRole('button', { name: 'Exit full-screen Bodyweight trend' });
    await fireEvent(screen.getByTestId('landscape-chart-area'), 'layout', {
      nativeEvent: { layout: { width: 700, height: 300 } },
    });
    const toggle = () => screen.getByRole('button', { name: 'Year lines' });
    expect(toggle()).not.toBeSelected();
    expect(screen.queryByRole('button', { name: '2025' })).toBeNull();

    await fireEvent.press(toggle());
    expect(toggle()).toBeSelected();
    expect(memoryKv.get(CHART_YEAR_LINES_KEY)).toBe('on');
    const wide = screen.getAllByLabelText('Bodyweight, 7-day average over daily weigh-ins').at(-1)!;
    await fireEvent(wide, 'layout', { nativeEvent: { layout: { width: 700, height: 300 } } });
    expect(screen.getByRole('button', { name: '2024' })).toBeOnTheScreen();
    const year = () => screen.getByRole('button', { name: '2025' });
    await fireEvent.press(year());
    expect(year()).toBeSelected();
    expect(year()).toHaveAccessibilityValue({ text: '2025 · 86.0 → 84.2 kg · −1.8 kg' });

    // Turning them off clears the pills and the picked year.
    await fireEvent.press(toggle());
    expect(screen.queryByRole('button', { name: '2025' })).toBeNull();
    expect(memoryKv.get(CHART_YEAR_LINES_KEY)).toBe('off');
  } finally {
    chartYearLines.set(false);
  }
});

test('in pounds, a weigh-in is saved in kilograms and a long maintenance range stays whole', async () => {
  responses['/api/training-preferences'] = { ...preferences, preferred_weight_unit: 'lb' };
  responses['/api/body-weight-goals'] = [
    { ...goal, target_weight_kg: 85, maintenance_min_kg: 80, maintenance_max_kg: 90 },
  ];
  await renderBody(formatWeight(84.2, 'lb'));
  const range = bodyGoalTarget(
    { ...goal, target_weight_kg: 85, maintenance_min_kg: 80, maintenance_max_kg: 90 },
    'lb',
  );
  // The range gets its own row rather than shrinking or cutting off.
  expect(screen.getByText(range).props.numberOfLines).toBeUndefined();

  await fireEvent.press(screen.getByRole('button', { name: 'Log weigh-in' }));
  await fireEvent.changeText(screen.getByLabelText('Bodyweight in pounds'), '185');
  await fireEvent.press(screen.getByRole('button', { name: 'Update check-in' }));
  await waitFor(() =>
    expect(apiSend).toHaveBeenCalledWith('/api/body-measurements', 'POST', expect.anything()),
  );
  const [, , body] = jest
    .mocked(apiSend)
    .mock.calls.find(([path]) => path === '/api/body-measurements')!;
  expect((body as { weight_kg: number }).weight_kg).toBeCloseTo(185 / 2.20462, 1);
  expect(body).toMatchObject({ measurement_date: today });
});

test('summaryFits keeps the summary in one row only while every value fits', () => {
  expect(summaryFits(['82.5 kg', '80 kg', '17.2%'], 393, 1)).toBe(true);
  expect(summaryFits(['181.9 lb', '176.4–198.4 lb', '17.2%'], 320, 1)).toBe(false);
  expect(summaryFits(['82.5 kg', '80 kg', '17.2%'], 393, 3)).toBe(false);
});

test('earlier and later measurements step between days, and Edit saves the day shown', async () => {
  responses['/api/body-sizes'] = [
    { ...emptyBodySizeLog(addDays(today, -5)), waist_cm: 82 },
    { ...emptyBodySizeLog(addDays(today, -20)), waist_cm: 84 },
  ];
  await renderBody();
  // The card's own date format, as it shows it.
  const cardDate = (date: string) =>
    new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  const later = cardDate(addDays(today, -5));
  const earlier = cardDate(addDays(today, -20));
  expect(await screen.findByText(later)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Later measurements' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Earlier measurements' }));
  expect(screen.getByText(earlier)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Earlier measurements' })).toBeDisabled();

  const card = screen.getByLabelText('Body measurements');
  await fireEvent.press(within(card).getAllByRole('button', { name: 'Edit' })[0]);
  await fireEvent.changeText(await screen.findByLabelText('Waist (cm)'), '83');
  await fireEvent.press(screen.getByRole('button', { name: 'Update measurements' }));
  await waitFor(() =>
    expect(apiSend).toHaveBeenCalledWith('/api/body-sizes', 'PUT', {
      ...emptyBodySizeLog(addDays(today, -20)),
      waist_cm: 83,
    }),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Later measurements' }));
  expect(screen.getByText(later)).toBeVisible();
});

const posts = () =>
  jest
    .mocked(apiSend)
    .mock.calls.filter(([path, method]) => path === '/api/body-measurements' && method === 'POST');

test('a weigh-in logged in airplane mode is queued on the phone before reconnecting', async () => {
  setBodyCheckInOwner('u1');
  await renderBody();
  onlineManager.setOnline(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Log weigh-in' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Increase by 0.1 kg' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Update check-in' }));
  // Saved on the phone at once, without waiting for the network.
  expect(await screen.findByText('1 check-in saved on this phone')).toBeVisible();
  expect(bodyCheckInStatus().pending).toBe(1);
  expect(posts()).toHaveLength(0);

  onlineManager.setOnline(true);
  await act(async () => void (await syncBodyCheckIns()));
  expect(posts()).toHaveLength(1);
  expect(posts()[0][2]).toMatchObject({ measurement_date: today, weight_kg: 84.3 });
  expect(bodyCheckInStatus().pending).toBe(0);
});

test('pulling Body down retries a check-in that is still waiting', async () => {
  setBodyCheckInOwner('u1');
  await renderBody();
  jest.mocked(apiSend).mockRejectedValueOnce(new Error('Relay took too long to answer.'));
  await fireEvent.press(screen.getByRole('button', { name: 'Log weigh-in' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Increase by 0.1 kg' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Update check-in' }));
  expect(await screen.findByText('Waiting to sync')).toBeVisible();
  // A failed connection attempt also offers Retry sync; pulling down retries it too.
  expect(screen.getByRole('button', { name: 'Retry sync' })).toBeVisible();
  // The page's scroll view carries the pull-to-refresh control.
  let page = screen.getByText('Log weigh-in') as {
    parent: typeof page | null;
    props: { refreshControl?: { props: { onRefresh: () => void } } };
  } | null;
  while (page && !page.props.refreshControl) page = page.parent;
  const pull = page!.props.refreshControl!.props.onRefresh;
  await act(async () => pull());
  await waitFor(() => expect(bodyCheckInStatus().pending).toBe(0));
  expect(posts()).toHaveLength(2);
  expect(screen.queryByText('Waiting to sync')).toBeNull();
});
