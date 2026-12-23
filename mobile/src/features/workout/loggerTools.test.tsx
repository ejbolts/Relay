import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useEffect, type ReactNode } from 'react';
import { Alert, Keyboard, Platform, StyleSheet, TextInput } from 'react-native';
import {
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
} from '../../../../frontend/src/workoutDraft';
import { freshTips, parseTips, tipStorageKey } from '../../../../frontend/src/tipsState';
import { resetTipsForTests, startTipSync, tipsFor } from '../guides/tips';
import { apiGet, apiSend, currentUser } from '../../data/api';
import type {
  RoutineMovement,
  TrackedWorkout,
  WorkoutInput,
  WorkoutType,
} from '../../../../frontend/src/types';
import { DEFAULT_WORKOUT_TYPES } from '../../../../frontend/src/workoutTypes';
import { deviceStorage, writeJson } from '../../data/deviceStorage';
import { useUpNext } from '../../data/queries';
import { SessionProvider } from '../../session/SessionProvider';
import { memoryKv } from '../../testing/memoryKvStore';
import { showMenu, type MenuOption } from '../../ui/prompts';
import { showToast } from '../../ui/Toast';
import { setTrainState } from '../train/trainStore';
import { exercises, pushDay, types } from './testFixtures';
import { useWorkout, WorkoutProvider } from './WorkoutProvider';
import { setDropIndex } from './SetDrag';
import { WorkoutSheet } from './WorkoutSheet';

const mockSavedExercises: { value: Record<string, RoutineMovement[]> } = {
  value: {},
};
/** The account's workout types, for a test that needs more than the fixtures' few. */
const mockTypes: { value: WorkoutType[] | null } = { value: null };
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-sqlite/kv-store', () => jest.requireActual('../../testing/memoryKvStore'));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => children,
}));
// The set drag's pan gesture: each row's config lands on a stand-in view, so a test can run it.
jest.mock('react-native-gesture-handler', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    ...jest.requireActual<typeof import('react-native-gesture-handler')>(
      'react-native-gesture-handler',
    ),
    usePanGesture: (config: unknown) => config,
    GestureDetector: ({ gesture, children }: { gesture: unknown; children: ReactNode }) => (
      <View testID="set-drag" {...{ gesture }}>
        {children}
      </View>
    ),
  };
});
jest.mock('./restAlerts', () => ({
  askForRestAlerts: jest.fn(async () => undefined),
  syncRestAlert: jest.fn(async () => undefined),
}));
jest.mock('../../ui/prompts', () => ({
  promptText: jest.fn(),
  showMenu: jest.fn(),
  promptShowing: () => mockPromptOpen.value,
  PromptHost: () => null,
}));
jest.mock('../../ui/Toast', () => ({
  showToast: jest.fn(),
  ToastHost: () => null,
  toastShowing: () => false,
  toastAccount: () => 'u1',
  toastAccountFor: () => 'u1',
  isToastAccountCurrent: () => true,
}));
jest.mock('../../data/session', () => ({ sessionToken: jest.fn(async () => 'token') }));
jest.mock('../../data/api', () => ({
  ...jest.requireActual<typeof import('../../data/api')>('../../data/api'),
  serverOrigin: () => 'https://relay.test',
  apiOrigin: 'https://relay.test',
  currentUser: jest.fn(),
  apiSend: jest.fn(),
  apiGet: jest.fn(async () => []),
}));
/** Whether last week's push day counts as a saved workout (it is sample data otherwise). */
const mockSavedHistory = { value: false, five: false };
/** Whether a menu or text prompt is up, as ui/prompts reports it. */
const mockPromptOpen = { value: false };
jest.mock('../../data/queries', () => {
  const fixtures = jest.requireActual<typeof import('./testFixtures')>('./testFixtures');
  const sample = [fixtures.lastPush];
  const saved = [{ ...fixtures.lastPush, is_sample: false }];
  const five = [1, 2, 3, 4, 5].map((n) => ({
    ...fixtures.lastPush,
    id: `push-${n}`,
    is_sample: false,
  }));
  return {
    ...jest.requireActual<typeof import('../../data/queries')>('../../data/queries'),
    useDashboard: () => ({
      data: {
        recommendation: { category: 'push' },
        history: { first_workout_date: '2025-01-04' },
      },
    }),
    useWorkoutHistory: () => ({
      data: mockSavedHistory.five ? five : mockSavedHistory.value ? saved : sample,
    }),
    useWorkoutTypes: () => ({
      data: mockTypes.value ?? fixtures.types,
      isPlaceholderData: false,
      fetchStatus: 'idle',
    }),
    useSavedExercises: () => ({ data: mockSavedExercises.value }),
    useExercises: () => ({ data: fixtures.exercises }),
    useTrainingPreferences: () => ({
      data: { preferred_weight_unit: 'kg', default_rest_seconds: 90 },
    }),
    useUpNext: jest.fn(),
    refreshTraining: jest.fn(async () => undefined),
  };
});

const user = { id: 'u1', username: 'preview' } as Awaited<ReturnType<typeof currentUser>>;
let client: QueryClient;

beforeEach(() => {
  jest.clearAllMocks();
  memoryKv.clear();
  resetTipsForTests();
  mockSavedHistory.value = false;
  mockSavedHistory.five = false;
  mockSavedExercises.value = {};
  mockTypes.value = null;
  mockPromptOpen.value = false;
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.mocked(currentUser).mockResolvedValue(user);
  // No saved machines, unless a test says otherwise.
  jest.mocked(apiGet).mockImplementation(async () => []);
  jest.mocked(useUpNext).mockReturnValue({
    template: pushDay,
    label: 'Push',
    recommendation: { category: 'push' },
    type: types.find((type) => type.id === 'push'),
  } as unknown as ReturnType<typeof useUpNext>);
});
afterEach(() => client.clear());

let saved: WorkoutInput[] = [];
beforeEach(() => {
  saved = [];
  jest.mocked(apiSend).mockImplementation(async (_path, _method, body) => {
    saved.push(body as WorkoutInput);
    return { id: 'saved-1' } as TrackedWorkout;
  });
  // Pick the last button of any alert (Finish workout, Log set).
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.at(-1)?.onPress?.();
  });
});

async function openLogger(start = true) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const captured: { start?: ReturnType<typeof useWorkout>['start'] } = {};
  function Probe() {
    const workout = useWorkout();
    useEffect(() => {
      captured.start = workout.start;
    });
    return null;
  }
  const view = await render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <WorkoutProvider>
          <WorkoutSheet />
          <Probe />
        </WorkoutProvider>
      </SessionProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(currentUser).toHaveBeenCalled());
  await waitFor(() => expect(captured.start).toBeDefined());
  if (start) await act(async () => captured.start!({ kind: 'up-next' }));
  expect(await screen.findByText('Bench Press')).toBeVisible();
  return view;
}

const option = (options: MenuOption[], label: string) => {
  const found = options.find((item) => item.label.startsWith(label));
  if (!found) throw new Error(`No ${label} in ${options.map((item) => item.label).join(', ')}`);
  return found;
};

const draft = () => readActiveWorkoutDraft(deviceStorage);
const menuCall = (title: string) => {
  const call = jest
    .mocked(showMenu)
    .mock.calls.findLast(([heading]) => heading === title || heading?.startsWith(`${title} ·`));
  if (!call) throw new Error(`No menu ${title}`);
  return call[1] as MenuOption[];
};
const MINUTE = 60_000;

describe('correcting the workout time', () => {
  // The clock reads midday, and only the date is faked. Within 45 minutes after midnight the
  // corrected start falls on the day before, where a workout saves no clock times, so on the
  // real clock the first test failed whenever it ran then.
  beforeEach(() => {
    jest.useFakeTimers({
      now: new Date(2026, 10, 24, 12, 0),
      doNotFake: [
        'hrtime',
        'nextTick',
        'performance',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
      ],
    });
  });
  afterEach(() => jest.useRealTimers());

  test('tapping the clock corrects the time so far, and the finish saves it', async () => {
    await openLogger();
    const clock = screen.getByRole('button', { name: /^Correct workout time, Live 0:0\d$/ });
    await fireEvent.press(clock);
    expect(screen.getByText('Workout time so far')).toBeVisible();
    expect(screen.getByLabelText('Hours').props.value).toBe('0');
    expect(screen.getByLabelText('Minutes').props.value).toBe('0');
    await fireEvent.changeText(screen.getByLabelText('Minutes'), '45');
    await fireEvent.press(screen.getByRole('button', { name: 'Set time' }));

    expect(
      await screen.findByRole('button', { name: /^Correct workout time, Live 45:0\d$/ }),
    ).toBeVisible();
    const stored = draft()!;
    // The real start stays; the correction is kept beside the pause, as the web stores it.
    expect(stored.adjustedMs).toBeGreaterThan(44 * MINUTE);
    expect(stored.adjustedMs).toBeLessThanOrEqual(45 * MINUTE);
    expect(stored.durationOverrideMinutes).toBeNull();

    await fireEvent.press(screen.getAllByRole('button', { name: 'Complete set 1' })[0]);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Finish workout' })[0]);
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].duration_minutes).toBe(45);
    // It ends when it was finished, and the corrected 45 minutes move its start back.
    const clockMinutes = (time: string | null | undefined) => {
      const [hours, minutes] = (time ?? '').split(':').map(Number);
      return hours * 60 + minutes;
    };
    const finished = new Date();
    const nowMinutes = finished.getHours() * 60 + finished.getMinutes();
    expect((nowMinutes - clockMinutes(saved[0].end_time) + 1440) % 1440).toBeLessThanOrEqual(1);
    expect(
      (clockMinutes(saved[0].end_time) - clockMinutes(saved[0].start_time) + 1440) % 1440,
    ).toBe(45);
  });

  test('a resumed workout opens on its whole time and saves the corrected total', async () => {
    const first = await openLogger();
    await first.unmount();
    client.clear();
    // As if this workout had been saved with 35 minutes and then resumed.
    writeActiveWorkoutDraft(
      { ...draft()!, resumingWorkoutId: 'saved-1', previousDurationMinutes: 35 },
      deviceStorage,
    );
    await openLogger(false);
    await fireEvent.press(
      await screen.findByRole('button', { name: /^Correct workout time, Live 35:0\d$/ }),
    );
    // The clock and the correction both count the 35 minutes already saved.
    expect(screen.getByLabelText('Minutes').props.value).toBe('35');
    // Below the 35 minutes already saved: it says so beside the fields and won't save.
    await fireEvent.changeText(screen.getByLabelText('Minutes'), '30');
    expect(screen.getByText('At least 35 min, already saved')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Set time' }).props.accessibilityState).toMatchObject(
      { disabled: true },
    );
    await fireEvent.changeText(screen.getByLabelText('Minutes'), '50');
    await fireEvent.press(screen.getByRole('button', { name: 'Set time' }));
    expect(
      await screen.findByRole('button', { name: /^Correct workout time, Live 50:0\d$/ }),
    ).toBeVisible();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Complete set 1' })[0]);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Finish workout' })[0]);
    await waitFor(() => expect(saved).toHaveLength(1));
    // 50 in all, not 35 + 50.
    expect(saved[0].duration_minutes).toBe(50);
  });

  test('the workout menu opens the same correction, and Cancel leaves the clock alone', async () => {
    await openLogger();
    await fireEvent.press(screen.getByRole('button', { name: 'Workout options' }));
    const options = jest.mocked(showMenu).mock.calls.at(-1)![1] as MenuOption[];
    expect(options.map((item) => item.label).slice(0, 2)).toEqual([
      'Rename workout',
      'Adjust workout time',
    ]);
    await act(async () => option(options, 'Adjust workout time').onPress());
    await fireEvent.changeText(screen.getByLabelText('Hours'), '2');
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      screen.getByRole('button', { name: /^Correct workout time, Live 0:0\d$/ }),
    ).toBeVisible();
    expect(draft()?.adjustedMs).toBeUndefined();
  });

  test('the workout menu opens the splits, minimising the workout rather than ending it', async () => {
    await openLogger();
    await fireEvent.press(screen.getByRole('button', { name: 'Workout options' }));
    const options = jest.mocked(showMenu).mock.calls.at(-1)![1] as MenuOption[];
    // Named as on Home: this account has no split yet.
    expect(options.map((item) => item.label)).toEqual([
      'Rename workout',
      'Adjust workout time',
      'Workout type',
      'Set up split',
      'Pause workout',
      'Train together',
      'Discard workout',
    ]);
    await act(async () => option(options, 'Set up split').onPress());
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith('/split');
    expect(mockRouter.back.mock.invocationCallOrder[0]).toBeLessThan(
      mockRouter.push.mock.invocationCallOrder.at(-1)!,
    );
    expect(draft()?.movements.length).toBeGreaterThan(0);
  });

  test('a new workout type offers its exercises, keeping logged ones, and can be undone', async () => {
    const overhead = exercises.find((item) => item.id === 'press')!;
    mockSavedExercises.value = {
      pull: [
        {
          exercise_id: overhead.id,
          exercise: overhead,
          sets: [{ set_type: 'normal' }],
        } as unknown as RoutineMovement,
      ],
    };
    await openLogger();
    const ids = () => draft()!.movements.map((movement) => movement.exerciseId);
    const before = ids();
    const pull = types.find((item) => item.id === 'pull')!;
    const pick = async (name: string) => {
      await fireEvent.press(screen.getByRole('button', { name: /^Workout type: / }));
      await act(async () => option(menuCall('Workout type'), name).onPress());
    };
    await pick(pull.name);
    expect(screen.getByRole('button', { name: `Workout type: ${pull.name}` })).toBeVisible();
    expect(screen.getByText(`Switch to your ${pull.name} exercises?`)).toBeVisible();
    // Nothing moves until it is answered.
    expect(ids()).toEqual(before);
    await fireEvent.press(screen.getByRole('button', { name: 'Keep current' }));
    expect(ids()).toEqual(before);
    expect(screen.queryByText(`Switch to your ${pull.name} exercises?`)).toBeNull();

    // A logged exercise stays; the others make way.
    await fireEvent.press(screen.getAllByRole('button', { name: 'Complete set 1' })[0]);
    await pick('Push');
    await pick(pull.name);
    expect(screen.getByText('Keeps (already logged)')).toBeVisible();
    await fireEvent.press(screen.getByRole('button', { name: 'Switch exercises' }));
    expect(ids()).toEqual([before[0], overhead.id]);
    const [message, action] = jest.mocked(showToast).mock.calls.at(-1)!;
    expect(message).toBe(`Swapped to your ${pull.name} exercises`);
    await act(async () => action!.run());
    expect(ids()).toEqual(before);
  });

  /** A workout under way: a logged exercise, and a second one that nothing plans or has logged. */
  const openWithTwoExercises = async () => {
    const view = await openLogger();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Complete set 1' })[0]);
    const [first] = draft()!.movements;
    await view.unmount();
    client.clear();
    const extra = {
      ...first,
      key: 'extra',
      exerciseId: 'press',
      sets: first.sets.map((item) => ({ ...item, completed: false, key: `extra-${item.key}` })),
    };
    writeActiveWorkoutDraft({ ...draft()!, movements: [first, extra] }, deviceStorage);
    writeJson('relay.mobile.active-workout-exercises.v1', exercises);
    await openLogger(false);
  };

  test('changing type asks every time, from every type to every other', async () => {
    await openWithTwoExercises();
    const custom = (id: string, name: string) => ({ ...types[0], id, name, is_custom: true });
    mockTypes.value = [...DEFAULT_WORKOUT_TYPES, custom('arms', 'Arms'), custom('core', 'Core')];
    const before = draft()!.movements.map((movement) => movement.exerciseId);
    const names = mockTypes.value.map((item) => item.name);
    let current = 'Push';
    for (const from of names)
      for (const to of names) {
        if (from === to) continue;
        for (const next of [from, to]) {
          if (next === current) continue;
          await fireEvent.press(screen.getByRole('button', { name: /^Workout type: / }));
          await act(async () => option(menuCall('Workout type'), next).onPress());
          current = next;
          expect(
            screen.getByText(new RegExp(`^(Switch to your|Clear exercises for) ${next}\\b`)),
          ).toBeVisible();
          await fireEvent.press(screen.getByRole('button', { name: 'Keep current' }));
        }
      }
    expect(draft()!.movements.map((movement) => movement.exerciseId)).toEqual(before);
  }, 60_000);

  test('a type with no exercises offers a fresh start, which can be undone', async () => {
    await openWithTwoExercises();
    const ids = () => draft()!.movements.map((movement) => movement.exerciseId);
    const before = ids();
    await fireEvent.press(screen.getByRole('button', { name: /^Workout type: / }));
    await act(async () => option(menuCall('Workout type'), 'Other').onPress());
    expect(screen.getByText('Clear exercises for Other?')).toBeVisible();
    expect(screen.getByText(/no Other exercises to bring in yet/)).toBeVisible();
    await fireEvent.press(screen.getByRole('button', { name: 'Clear exercises' }));
    expect(ids()).toEqual([before[0]]);
    const [message, action] = jest.mocked(showToast).mock.calls.at(-1)!;
    expect(message).toBe('Cleared for Other');
    await act(async () => action!.run());
    expect(ids()).toEqual(before);

    // With everything left logged there is nothing to ask, so it says why instead.
    for (const complete of screen.getAllByRole('button', { name: /^Complete set/ }))
      await fireEvent.press(complete);
    await fireEvent.press(screen.getByRole('button', { name: /^Workout type: / }));
    await act(async () => option(menuCall('Workout type'), 'Pull').onPress());
    expect(screen.queryByRole('button', { name: 'Keep current' })).toBeNull();
    expect(showToast).toHaveBeenLastCalledWith(
      'No Pull exercises to add. Your logged exercises stay.',
    );
  });

  test('Train together lives in the menu only, with a live code’s time left', async () => {
    await openLogger();
    expect(screen.queryByRole('button', { name: /^Train together/ })).toBeNull();
    setTrainState({
      invite: {
        token: 'abcdefghijklmnop1234',
        expires_at: new Date(Date.now() + 200_000).toISOString(),
        session_id: 's',
      },
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Workout options' }));
    const labels = (jest.mocked(showMenu).mock.calls.at(-1)![1] as MenuOption[]).map(
      (item) => item.label,
    );
    expect(labels).toContainEqual(
      expect.stringMatching(/^Train together, code expires in 3:\d\d$/),
    );
    setTrainState({ invite: null });
  });

  test('out-of-range time stops the save instead of being clamped or cut short', async () => {
    await openLogger();
    await fireEvent.press(screen.getByRole('button', { name: /^Correct workout time/ }));
    await fireEvent.changeText(screen.getByLabelText('Minutes'), '65');
    expect(screen.getByText('0 to 59')).toBeVisible();
    const setTime = screen.getByRole('button', { name: 'Set time' });
    expect(setTime.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(setTime);
    expect(screen.getByText('Workout time so far')).toBeVisible();
    expect(draft()?.adjustedMs).toBeUndefined();
    // A pasted 100 stays 100 (and invalid); it is never cut to 10.
    await fireEvent.changeText(screen.getByLabelText('Minutes'), '100');
    expect(screen.getByLabelText('Minutes').props.value).toBe('100');
    expect(screen.getByText('0 to 59')).toBeVisible();
    await fireEvent.changeText(screen.getByLabelText('Hours'), '24');
    expect(screen.getByText('0 to 23')).toBeVisible();
    await fireEvent.changeText(screen.getByLabelText('Hours'), '1');
    await fireEvent.changeText(screen.getByLabelText('Minutes'), '');
    await fireEvent.press(screen.getByRole('button', { name: 'Set time' }));
    expect(
      await screen.findByRole('button', { name: /^Correct workout time, Live 1:00:0\d$/ }),
    ).toBeVisible();
  });

  test('a corrected clock keeps counting after the app reopens', async () => {
    const view = await openLogger();
    await fireEvent.press(screen.getByRole('button', { name: /^Correct workout time/ }));
    await fireEvent.changeText(screen.getByLabelText('Hours'), '1');
    await fireEvent.changeText(screen.getByLabelText('Minutes'), '5');
    await fireEvent.press(screen.getByRole('button', { name: 'Set time' }));
    const startedAt = draft()!.startedAt;
    await view.unmount();
    client.clear();

    await openLogger(false);
    expect(
      await screen.findByRole('button', { name: /^Correct workout time, Live 1:05:0\d$/ }),
    ).toBeVisible();
    expect(draft()!.startedAt).toBe(startedAt);
  });

  test('correcting a paused workout keeps it paused', async () => {
    await openLogger();
    await fireEvent.press(screen.getByRole('button', { name: 'Workout options' }));
    await act(async () =>
      option(
        jest.mocked(showMenu).mock.calls.at(-1)![1] as MenuOption[],
        'Pause workout',
      ).onPress(),
    );
    await fireEvent.press(screen.getByRole('button', { name: /^Correct workout time, 0:0\d$/ }));
    await fireEvent.changeText(screen.getByLabelText('Minutes'), '20');
    await fireEvent.press(screen.getByRole('button', { name: 'Set time' }));
    expect(
      await screen.findByRole('button', { name: 'Correct workout time, 20:00' }),
    ).toBeVisible();
    expect(screen.getByText('· Paused')).toBeVisible();
    expect(draft()?.pausedAt).not.toBeNull();
  });
});

describe('folding an exercise card', () => {
  test('the chevron folds the card to a summary and opens it again', async () => {
    await openLogger();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Complete set 1' })[0]);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Collapse Bench Press' })[0]);
    expect(screen.queryByRole('button', { name: 'Complete set 2' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add set to Bench Press' })).toBeNull();
    expect(screen.getByText('1 completed set')).toBeVisible();
    const expand = screen.getByRole('button', { name: 'Expand Bench Press' });
    expect(expand.props.accessibilityState).toMatchObject({ expanded: false });

    await fireEvent.press(expand);
    expect(screen.getByRole('button', { name: 'Complete set 2' })).toBeVisible();
    expect(screen.queryByText('1 completed set')).toBeNull();
    // Folding only changes what shows: the sets are as they were.
    expect(draft()?.movements[0].sets.map((set) => set.completed)).toEqual([true, false]);
  });

  test('the collapse button under the sets folds the card and turns green once the sets are done', async () => {
    await openLogger();
    const footer = () => screen.getAllByRole('button', { name: 'Collapse Bench Press' }).at(-1)!;
    expect(screen.getAllByRole('button', { name: 'Collapse Bench Press' })).toHaveLength(2);
    const fill = () => StyleSheet.flatten(footer().props.style).backgroundColor;
    const before = fill();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Complete set 1' })[0]);
    expect(fill()).toBe(before);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Complete set 2' })[0]);
    // Every working set ticked: the collapse button takes the green done treatment.
    expect(fill()).not.toBe(before);
    // Ticking every set never folds the card by itself.
    expect(screen.getAllByRole('button', { name: 'Collapse Bench Press' })).toHaveLength(2);
    await fireEvent.press(footer());
    expect(screen.getByText('2 completed sets')).toBeVisible();
  });

  test('once green, the collapse button under the sets finishes the exercise too', async () => {
    await openLogger();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Complete set 1' })[0]);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Complete set 2' })[0]);
    // A set added as you go leaves the exercise open and unfinished once it is ticked.
    await fireEvent.press(screen.getByRole('button', { name: 'Add set to Bench Press' }));
    await fireEvent.press(screen.getAllByRole('button', { name: 'Complete set 3' })[0]);
    expect(draft()?.movements[0].isComplete).toBe(false);

    await fireEvent.press(screen.getByRole('button', { name: 'Finish and collapse Bench Press' }));
    expect(draft()?.movements[0].isComplete).toBe(true);
    expect(screen.getByText('3 completed sets')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Mark Bench Press as not finished' })).toBeVisible();
  });

  test('a finished exercise opens folded, and marking it not finished opens it', async () => {
    const view = await openLogger();
    await fireEvent.press(screen.getByRole('button', { name: 'Finish Bench Press' }));
    // Finishing it keeps it open while you are looking at it.
    expect(screen.getAllByRole('button', { name: 'Collapse Bench Press' })).toHaveLength(2);
    await view.unmount();
    client.clear();

    await openLogger(false);
    expect(screen.getByRole('button', { name: 'Expand Bench Press' })).toBeVisible();
    expect(screen.getByText(/^\d completed sets?$/)).toBeVisible();
    await fireEvent.press(screen.getByRole('button', { name: 'Mark Bench Press as not finished' }));
    expect(screen.getByRole('button', { name: 'Collapse Bench Press' })).toBeVisible();
    // Its sets are still ticked, so the green button under them would finish it again.
    expect(screen.getByRole('button', { name: 'Finish and collapse Bench Press' })).toBeVisible();
  });
});

type DragConfig = {
  enabled: boolean;
  activateAfterLongPress: number;
  onActivate: () => void;
  onUpdate: (event: { translationY: number }) => void;
  onDeactivate: (event: { canceled: boolean }) => void;
};
const dragOf = (row: number) => screen.getAllByTestId('set-drag')[row].props.gesture as DragConfig;

async function layOutSets(height = 60) {
  const blocks = screen.getAllByTestId(/^set-block-/);
  for (const [index, block] of blocks.entries())
    await fireEvent(block, 'layout', {
      nativeEvent: { layout: { y: 100 + index * height, height } },
    });
}

async function dragSet(row: number, dy: number, canceled = false) {
  const drag = dragOf(row);
  await act(async () => drag.onActivate());
  await act(async () => drag.onUpdate({ translationY: dy }));
  await act(async () => dragOf(row).onDeactivate({ canceled }));
}

async function addOverheadPress() {
  await fireEvent.press(screen.getByRole('button', { name: 'Add exercise' }));
  await fireEvent.changeText(screen.getByLabelText('Search exercises'), 'press');
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Overhead Press' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Add 1' }));
}

describe('folded supersets', () => {
  test('a folded card that becomes next in its superset round opens and says Up next', async () => {
    await openLogger();
    await addOverheadPress();
    await fireEvent.press(screen.getByRole('button', { name: 'Actions for Bench Press' }));
    await act(async () =>
      option(
        jest.mocked(showMenu).mock.calls.at(-1)![1] as MenuOption[],
        'Superset with',
      ).onPress(),
    );
    await act(async () => option(menuCall('Superset with'), 'Overhead Press').onPress());
    await fireEvent.press(screen.getAllByRole('button', { name: 'Collapse Overhead Press' })[0]);
    expect(screen.getByRole('button', { name: 'Expand Overhead Press' })).toBeVisible();
    expect(screen.queryByText('Up next')).toBeNull();

    // Logging Bench Press's set makes Overhead Press next in the round.
    await fireEvent.press(screen.getAllByRole('button', { name: 'Complete set 1' })[0]);
    expect(await screen.findByText('Up next')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Expand Overhead Press' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Collapse Overhead Press' })).toHaveLength(2);
  });
});

describe('dragging to reorder sets', () => {
  test('the drop place is the block under the dragged set’s middle', () => {
    const blocks = [
      { y: 0, height: 60 },
      { y: 60, height: 100 },
      { y: 160, height: 60 },
    ];
    expect(setDropIndex(blocks, 0, 20)).toBe(0);
    expect(setDropIndex(blocks, 0, 40)).toBe(1);
    expect(setDropIndex(blocks, 0, 200)).toBe(2);
    expect(setDropIndex(blocks, 2, -150)).toBe(0);
    expect(setDropIndex(blocks, 2, -400)).toBe(0);
    expect(setDropIndex([undefined, ...blocks.slice(1)], 0, 100)).toBe(0);
  });

  test('holding a set and dragging it moves the set, its numbers following', async () => {
    await openLogger();
    await fireEvent.changeText(
      screen.getByLabelText('Weight kilograms for set 1, suggested value'),
      '100',
    );
    expect(dragOf(0)).toMatchObject({ enabled: true, activateAfterLongPress: 500 });
    await layOutSets();
    await dragSet(0, 70);

    expect(draft()?.movements[0].sets.map((set) => set.weight_kg)).toEqual([80, 100]);
    expect(screen.getByLabelText(/^Weight kilograms for set 2/).props.value).toBe('100');
  });

  test('a release batched with the last move drops where the finger was', async () => {
    await openLogger();
    await fireEvent.changeText(
      screen.getByLabelText('Weight kilograms for set 1, suggested value'),
      '100',
    );
    await layOutSets();
    const drag = dragOf(0);
    await act(async () => drag.onActivate());
    // The final move and the release reach React together, before any re-render.
    await act(async () => {
      drag.onUpdate({ translationY: 70 });
      drag.onDeactivate({ canceled: false });
    });
    expect(draft()?.movements[0].sets.map((set) => set.weight_kg)).toEqual([80, 100]);
  });

  test('a short or cancelled drag leaves the sets where they were', async () => {
    await openLogger();
    await fireEvent.changeText(
      screen.getByLabelText('Weight kilograms for set 1, suggested value'),
      '100',
    );
    await layOutSets();
    await dragSet(0, 20);
    await dragSet(0, 90, true);
    expect(draft()?.movements[0].sets.map((set) => set.weight_kg)).toEqual([100, 80]);
  });

  test('screen readers move a set with Move up and Move down in its menu', async () => {
    await openLogger();
    await fireEvent.changeText(
      screen.getByLabelText('Weight kilograms for set 1, suggested value'),
      '100',
    );
    await fireEvent.press(screen.getAllByLabelText(/^Set 1 type: /)[0]);
    await act(async () => option(menuCall('Set 1'), 'Move down').onPress());
    expect(draft()?.movements[0].sets.map((set) => set.weight_kg)).toEqual([80, 100]);
  });

  test('a single set has nothing to reorder', async () => {
    await openLogger();
    await fireEvent.press(screen.getAllByLabelText(/^Set 2 type: /)[0]);
    await act(async () => option(menuCall('Set 2'), 'Delete set').onPress());
    expect(dragOf(0).enabled).toBe(false);
    // The Undo clears after the web's 2.5 seconds for a deleted set.
    expect(showToast).toHaveBeenLastCalledWith(
      'Set deleted',
      expect.objectContaining({ label: 'Undo' }),
      { duration: 'quick' },
    );
  });

  test('starting a drag blurs any focused input and dismisses the keyboard', async () => {
    const blur = jest.fn();
    const focused = jest
      .spyOn(TextInput.State, 'currentlyFocusedInput')
      .mockReturnValue({ blur } as unknown as ReturnType<
        typeof TextInput.State.currentlyFocusedInput
      >);
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    try {
      await openLogger();
      await layOutSets();
      await act(async () => dragOf(0).onActivate());
      expect(blur).toHaveBeenCalledTimes(1);
      expect(dismiss).toHaveBeenCalledTimes(1);
    } finally {
      focused.mockRestore();
      dismiss.mockRestore();
    }
  });
});

const storedTips = () => parseTips(deviceStorage.getItem(tipStorageKey('u1')));
const TIP_WAIT = { timeout: 8000 };
const pause = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)));

async function logWarmup() {
  await fireEvent.press(screen.getAllByLabelText(/^Set 1 type: /)[0]);
  await act(async () => option(menuCall('Set 1'), 'Warm-up').onPress());
  await fireEvent.press(screen.getAllByRole('button', { name: 'Complete set 1' })[0]);
}

describe('tips beside the logger', () => {
  test('logging a warm-up shows the set type tip, and Dismiss puts it away everywhere', async () => {
    await openLogger();
    await logWarmup();
    // A priority tip, so it shows even before the account has saved a workout.
    expect(await screen.findByText('Warm-up or working set?', {}, TIP_WAIT)).toBeVisible();
    expect(screen.getByLabelText('Quick tip')).toBeVisible();
    expect(storedTips().shows?.setType).toBe(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Dismiss tip' }));
    expect(screen.queryByText('Warm-up or working set?')).toBeNull();
    expect(storedTips().seen.setType).toBe('dismissed');
  }, 30000);

  test('Show tips off keeps the logger quiet', async () => {
    deviceStorage.setItem(tipStorageKey('u1'), JSON.stringify({ ...freshTips(), enabled: false }));
    await openLogger();
    await logWarmup();
    await pause(3000);
    expect(screen.queryByText('Warm-up or working set?')).toBeNull();
    expect(storedTips().shows?.setType).toBeUndefined();
  }, 30000);

  test('changing a warm-up to a working set learns the set type tip', async () => {
    await openLogger();
    await fireEvent.press(screen.getAllByLabelText(/^Set 1 type: /)[0]);
    await act(async () => option(menuCall('Set 1'), 'Warm-up').onPress());
    await fireEvent.press(screen.getAllByLabelText(/^Set 1 type: /)[0]);
    await act(async () => option(menuCall('Set 1'), 'Working set').onPress());
    expect(storedTips().seen.setType).toBe('learned');
  });

  test('deleting sets from the menu suggests swiping, after a logged set', async () => {
    mockSavedHistory.value = true;
    await openLogger();
    for (let i = 0; i < 3; i++)
      await fireEvent.press(screen.getByRole('button', { name: 'Add set to Bench Press' }));
    for (let i = 0; i < 3; i++) {
      await fireEvent.press(screen.getAllByLabelText(/^Set 3 type: /)[0]);
      await act(async () => option(menuCall('Set 3'), 'Delete set').onPress());
    }
    expect(storedTips().counts['menu-delete']).toBe(3);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Complete set 1' })[0]);
    expect(await screen.findByText('One less tap', {}, TIP_WAIT)).toBeVisible();
  }, 30000);

  test('moving a set learns the reorder tip', async () => {
    await openLogger();
    await fireEvent.press(screen.getAllByLabelText(/^Set 1 type: /)[0]);
    await act(async () => option(menuCall('Set 1'), 'Move down').onPress());
    expect(storedTips().seen.reorder).toBe('learned');
  });

  test('swapping an exercise learns the swap tip', async () => {
    await openLogger();
    expect(storedTips().seen.swap).toBeUndefined();
    await fireEvent.press(screen.getByRole('button', { name: 'Actions for Bench Press' }));
    await act(async () =>
      option(
        jest.mocked(showMenu).mock.calls.at(-1)![1] as MenuOption[],
        'Swap exercise',
      ).onPress(),
    );
    // One saved machine, for another exercise: the list shows it once the machines are known,
    // and only then does a tap on a replacement with none swap at once.
    jest.mocked(apiGet).mockImplementation(async (path: string) =>
      path === '/api/machine-photos'
        ? [
            {
              id: 'rower',
              exercise_id: 'row',
              caption: 'Concept rower',
              thumbnail_url: '',
              full_url: '',
              width: 1,
              height: 1,
              created_at: '',
              exercise_name: 'Rowing Machine',
              workout_count: 1,
              last_used_date: '2026-11-18',
            },
          ]
        : [],
    );
    await fireEvent.press(await screen.findByRole('button', { name: 'Browse all exercises' }));
    await screen.findByRole('button', { name: 'Show machines for Rowing Machine' });
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Overhead Press' }));
    expect(draft()?.movements.map((item) => item.exerciseId)).toEqual(['press']);
    expect(storedTips().seen.swap).toBe('learned');
  });

  test('removing an exercise and adding another soon after counts as replacing it', async () => {
    mockSavedHistory.five = true;
    await openLogger();
    await fireEvent.press(screen.getByRole('button', { name: 'Actions for Bench Press' }));
    await act(async () =>
      option(
        jest.mocked(showMenu).mock.calls.at(-1)![1] as MenuOption[],
        'Remove exercise',
      ).onPress(),
    );
    expect(storedTips().counts['replace-exercise']).toBeUndefined();
    await addOverheadPress();
    expect(storedTips().counts['replace-exercise']).toBe(1);
  });

  test('a drag whose set is deleted mid-drag ends, and the tips go again', async () => {
    await openLogger();
    await logWarmup();
    await layOutSets();
    await act(async () => dragOf(1).onActivate());
    // Set 2 goes while it is held (deleted elsewhere); no release ever arrives.
    await fireEvent.press(screen.getAllByLabelText(/^Set 2 type: /)[0]);
    await act(async () => option(menuCall('Set 2'), 'Delete set').onPress());
    expect(await screen.findByText('Warm-up or working set?', {}, TIP_WAIT)).toBeVisible();
  }, 30000);

  test('a pending tip waits while a set is dragged or a menu is open', async () => {
    await openLogger();
    await logWarmup();
    // Pick a set up and keep holding it: the set type tip waits.
    await layOutSets();
    await act(async () => dragOf(1).onActivate());
    await pause(3000);
    expect(screen.queryByText('Warm-up or working set?')).toBeNull();
    // A menu opens as the drag ends: still waiting.
    mockPromptOpen.value = true;
    await act(async () => dragOf(1).onDeactivate({ canceled: true }));
    await pause(2500);
    expect(screen.queryByText('Warm-up or working set?')).toBeNull();
    expect(storedTips().shows?.setType).toBeUndefined();
    // Once nothing is in the way, the quiet moment starts again and the tip shows.
    mockPromptOpen.value = false;
    expect(await screen.findByText('Warm-up or working set?', {}, TIP_WAIT)).toBeVisible();
  }, 30000);

  test('a nudge interrupted soon after appearing rolls back at most once without replaying indefinitely', async () => {
    await openLogger();
    await logWarmup();
    expect(await screen.findByText('Warm-up or working set?', {}, TIP_WAIT)).toBeVisible();
    // First interruption: a menu opens right away before the reader could take in the tip.
    mockPromptOpen.value = true;
    await waitFor(() => expect(screen.queryByText('Warm-up or working set?')).toBeNull(), TIP_WAIT);
    expect(storedTips().shows?.setType).toBeUndefined();
    expect(storedTips().lastShown).toBe(0);
    // Once the menu closes and things are quiet again, the nudge comes back once.
    mockPromptOpen.value = false;
    expect(await screen.findByText('Warm-up or working set?', {}, TIP_WAIT)).toBeVisible();
    expect(storedTips().shows?.setType).toBe(1);
    // Second interruption of the same request counts as a normal showing and does not replay.
    mockPromptOpen.value = true;
    await waitFor(() => expect(screen.queryByText('Warm-up or working set?')).toBeNull(), TIP_WAIT);
    expect(storedTips().shows?.setType).toBe(1);
    expect(storedTips().lastShown).toBeGreaterThan(0);
    mockPromptOpen.value = false;
    await pause(3000);
    expect(screen.queryByText('Warm-up or working set?')).toBeNull();
  }, 30000);

  test('an interrupted nudge leaves a newer showing synced from another device', async () => {
    await openLogger();
    await logWarmup();
    expect(await screen.findByText('Warm-up or working set?', {}, TIP_WAIT)).toBeVisible();
    // The account's tips arrive from the web with a later showing of the same tip.
    const later = storedTips().lastShown + 100;
    await act(async () =>
      tipsFor('u1').update((state) => ({ ...state, lastShown: later, shows: { setType: 2 } })),
    );
    mockPromptOpen.value = true;
    await waitFor(() => expect(screen.queryByText('Warm-up or working set?')).toBeNull(), TIP_WAIT);
    expect(storedTips().shows?.setType).toBe(2);
    expect(storedTips().lastShown).toBe(later);
    mockPromptOpen.value = false;
    await pause(3000);
    expect(screen.queryByText('Warm-up or working set?')).toBeNull();
  }, 30000);

  test('a nudge goes at once when a sync brings its dismissal', async () => {
    await openLogger();
    await logWarmup();
    expect(await screen.findByText('Warm-up or working set?', {}, TIP_WAIT)).toBeVisible();
    // A restore the sync adopted, or another device, dismissed it.
    await act(async () =>
      tipsFor('u1').update((state) => ({
        ...state,
        seen: { ...state.seen, setType: 'dismissed' },
      })),
    );
    expect(screen.queryByText('Warm-up or working set?')).toBeNull();
    await pause(3000);
    expect(screen.queryByText('Warm-up or working set?')).toBeNull();
    expect(storedTips().seen.setType).toBe('dismissed');
  }, 30000);

  test('an interrupted nudge’s showing never reaches the account', async () => {
    const sent: { shows?: Record<string, number>; lastShown: number }[] = [];
    const sync = startTipSync('u1', {
      send: async (state) => {
        sent.push(state);
        return state;
      },
      current: () => true,
    });
    await openLogger();
    await logWarmup();
    expect(await screen.findByText('Warm-up or working set?', {}, TIP_WAIT)).toBeVisible();
    // Coming back to the app asks for a sync while the nudge shows.
    await act(async () => sync.refresh());
    mockPromptOpen.value = true;
    await waitFor(() => expect(screen.queryByText('Warm-up or working set?')).toBeNull(), TIP_WAIT);
    // After the pause before saving, only the rolled-back tips have been sent.
    await pause(6000);
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.every((state) => !state.shows?.setType && state.lastShown === 0)).toBe(true);
    mockPromptOpen.value = false;
    sync.stop();
  }, 30000);
});
