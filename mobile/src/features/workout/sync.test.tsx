import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useEffect, type ReactNode } from 'react';
import { Alert, Platform } from 'react-native';
import { readFinishedWorkouts } from '../../../../frontend/src/finishedWorkoutQueue';
import type { TrackedWorkout, WorkoutInput } from '../../../../frontend/src/types';
import {
  readActiveWorkoutDraft,
  type ActiveWorkoutDraft,
} from '../../../../frontend/src/workoutDraft';
import { ApiError, apiGet, apiSend, currentUser, signIn } from '../../data/api';
import { deviceStorage } from '../../data/deviceStorage';
import { sessionToken } from '../../data/session';
import { connectLivePresence } from '../../data/livePresence';
import { useUpNext } from '../../data/queries';
import { SessionProvider, useSession } from '../../session/SessionProvider';
import { nextSessionEpoch } from '../../session/sessionEpoch';
import { memoryKv } from '../../testing/memoryKvStore';
import { showMenu, type MenuOption } from '../../ui/prompts';
import { showToast } from '../../ui/Toast';
import { socialKeys } from '../social/socialQueries';
import { pushDay, sessionId, types } from './testFixtures';
import { useWorkout, WorkoutProvider } from './WorkoutProvider';
import { WorkoutSheet } from './WorkoutSheet';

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
jest.mock('expo-image-picker', () => ({}));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual<typeof import('react-native-gesture-handler')>(
    'react-native-gesture-handler',
  ),
  usePanGesture: (config: unknown) => config,
  GestureDetector: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('./restAlerts', () => ({
  askForRestAlerts: jest.fn(async () => undefined),
  syncRestAlert: jest.fn(async () => undefined),
}));
jest.mock('../../ui/prompts', () => ({
  promptText: jest.fn(),
  showMenu: jest.fn(),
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
jest.mock('../../data/session', () => ({
  sessionToken: jest.fn(async () => 'token'),
  forgetSessionTokenIf: jest.fn(async () => undefined),
}));
jest.mock('../../data/livePresence', () => ({
  connectLivePresence: jest.fn(() => ({ report: jest.fn(), stop: jest.fn() })),
  onSocketResume: () => () => undefined,
  presenceEngineRunning: () => false,
}));
jest.mock('../../data/api', () => ({
  ...jest.requireActual<typeof import('../../data/api')>('../../data/api'),
  serverOrigin: () => 'https://relay.test',
  apiOrigin: 'https://relay.test',
  currentUser: jest.fn(),
  apiSend: jest.fn(),
  apiGet: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(async () => undefined),
}));
jest.mock('../../data/queries', () => {
  const fixtures = jest.requireActual<typeof import('./testFixtures')>('./testFixtures');
  return {
    ...jest.requireActual<typeof import('../../data/queries')>('../../data/queries'),
    useDashboard: () => ({ data: { recommendation: { category: 'push' } } }),
    useWorkoutHistory: () => ({ data: [fixtures.lastPush] }),
    useWorkoutTypes: () => ({
      data: fixtures.types,
      isPlaceholderData: false,
      fetchStatus: 'idle',
    }),
    useSavedExercises: () => ({ data: {} }),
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

/**
 * The server's shared copy, as backend/app/active_workouts.py keeps it: a revision that moves
 * with every change, edits accepted against the copy they were based on, a conflict otherwise,
 * and the copy consumed by the save that names its revision.
 */
let server: { revision: number; draft: ActiveWorkoutDraft | null; refuseNextEdit: boolean };
let puts: {
  revision: number;
  base: ActiveWorkoutDraft | null;
  draft: ActiveWorkoutDraft | null;
  replace?: boolean;
}[];
let saved: WorkoutInput[];

const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);

function remoteDraft(values: Partial<ActiveWorkoutDraft> = {}): ActiveWorkoutDraft {
  return {
    version: 1,
    clientSessionId: sessionId,
    startedAt: Date.now() - 10 * 60_000,
    updatedAt: Date.now(),
    lastActiveAt: Date.now() - 60_000,
    name: '',
    workoutDate: '2026-11-23',
    category: 'push',
    workoutTypeExplicit: true,
    notes: 'Started on the web',
    movements: [
      {
        key: 'web-bench',
        exerciseId: 'bench',
        notes: '',
        machinePhotoIds: [],
        supersetKey: null,
        sets: [
          {
            key: 'web-set-1',
            reps: 8,
            weight_kg: 80,
            rpe: null,
            rest_seconds: 120,
            duration_seconds: null,
            distance_km: null,
            notes: null,
            completed: true,
          },
        ],
      },
    ],
    ...values,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  memoryKv.clear();
  server = { revision: 0, draft: null, refuseNextEdit: false };
  puts = [];
  saved = [];
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.mocked(currentUser).mockResolvedValue(user);
  jest.mocked(sessionToken).mockResolvedValue('token');
  onlineManager.setOnline(true);
  jest.mocked(useUpNext).mockReturnValue({
    template: pushDay,
    label: 'Push',
    recommendation: { category: 'push' },
    type: types.find((type) => type.id === 'push'),
  } as unknown as ReturnType<typeof useUpNext>);
  jest
    .mocked(apiGet)
    .mockImplementation(async (path: string) =>
      path === '/api/active-workout' ? structuredClone(server) : [],
    );
  jest.mocked(apiSend).mockImplementation(async (path, method, body) => {
    if (path === '/api/active-workout') {
      const change = body as (typeof puts)[number];
      puts.push(change);
      const answer = (conflict: boolean) => ({
        revision: server.revision,
        draft: server.draft,
        conflict,
      });
      if (same(change.draft, server.draft)) return answer(false);
      const accepts =
        (change.replace && change.revision === server.revision) ||
        (change.base === null
          ? server.draft === null && change.revision === server.revision
          : server.draft?.clientSessionId === change.base.clientSessionId &&
            (same(change.base, server.draft) || !server.refuseNextEdit));
      if (!accepts) return answer(true);
      server = { ...server, revision: server.revision + 1, draft: change.draft };
      return answer(false);
    }
    const workout = body as WorkoutInput;
    if (method === 'POST' && workout.active_workout_revision !== undefined) {
      if (workout.active_workout_revision !== server.revision) throw new Error('Changed elsewhere');
      server = { ...server, revision: server.revision + 1, draft: null };
    }
    saved.push(workout);
    return { id: 'saved-1' } as TrackedWorkout;
  });
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.at(-1)?.onPress?.();
  });
});
afterEach(() => client.clear());

async function openApp() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const captured: {
    workout?: ReturnType<typeof useWorkout>;
    session?: ReturnType<typeof useSession>;
  } = {};
  function Probe() {
    const workout = useWorkout();
    const session = useSession();
    useEffect(() => {
      captured.workout = workout;
      captured.session = session;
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
  await waitFor(() => expect(captured.workout).toBeDefined());
  return { captured, view };
}

/** Reconnecting is one of the moments the phone checks the shared copy. */
async function reconnect() {
  await act(async () => {
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);
  });
}

test('a workout started on another device opens in the app, and edits here reach it', async () => {
  server = { revision: 3, draft: remoteDraft(), refuseNextEdit: false };
  const { captured } = await openApp();
  expect(await screen.findByText('Bench Press')).toBeVisible();
  expect(captured.workout!.live?.loggedSets).toBe(1);
  expect(readActiveWorkoutDraft(deviceStorage)?.clientSessionId).toBe(sessionId);

  await fireEvent.press(screen.getByRole('button', { name: 'Add set to Bench Press' }));
  await waitFor(() => expect(server.draft?.movements[0].sets).toHaveLength(2), { timeout: 2000 });
  expect(puts.at(-1)).toMatchObject({
    revision: 3,
    base: expect.objectContaining({ notes: 'Started on the web' }),
  });
  expect(server.revision).toBe(4);
});

test('a live invalidation fetches a remote workout without polling or reconnecting', async () => {
  await openApp();
  await waitFor(() => expect(connectLivePresence).toHaveBeenCalledTimes(1));
  const live = jest.mocked(connectLivePresence).mock.calls[0][0];
  server = { revision: 1, draft: remoteDraft(), refuseNextEdit: false };
  await act(async () => live.onActiveWorkout());
  expect(await screen.findByText('Bench Press')).toBeVisible();
  expect(readActiveWorkoutDraft(deviceStorage)?.clientSessionId).toBe(sessionId);
});

test('coming back with the socket kept reads nothing; with it lost, the shared workout is read again', async () => {
  await openApp();
  await waitFor(() => expect(connectLivePresence).toHaveBeenCalledTimes(1));
  const reads = () =>
    jest.mocked(apiGet).mock.calls.filter(([path]) => path === '/api/active-workout').length;
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 100)));
  await waitFor(() => expect(reads()).toBeGreaterThan(0));
  await settle();
  const opened = reads();
  const live = jest.mocked(connectLivePresence).mock.calls[0][0];
  await act(async () => live.onResume?.('kept'));
  await settle();
  expect(reads()).toBe(opened);

  server = { revision: 1, draft: remoteDraft(), refuseNextEdit: false };
  await act(async () => live.onResume?.('lost'));
  expect(await screen.findByText('Bench Press')).toBeVisible();
  expect(reads()).toBeGreaterThan(opened);
});

test('the bell on screen is read again only when the socket was lost while away', async () => {
  await openApp();
  await waitFor(() => expect(connectLivePresence).toHaveBeenCalledTimes(1));
  const bell = jest.fn(async () => ({ items: [] }));
  const watching = new QueryObserver(client, { queryKey: socialKeys.notifications, queryFn: bell });
  const stopWatching = watching.subscribe(() => undefined);
  try {
    await waitFor(() => expect(bell).toHaveBeenCalledTimes(1));
    const live = jest.mocked(connectLivePresence).mock.calls[0][0];
    await act(async () => live.onResume?.('kept'));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(bell).toHaveBeenCalledTimes(1);
    await act(async () => live.onResume?.('lost'));
    await waitFor(() => expect(bell).toHaveBeenCalledTimes(2));
  } finally {
    stopWatching();
  }
});

test('the socket opening as the app opens reads nothing twice; a later reopen catches up', async () => {
  await openApp();
  await waitFor(() => expect(connectLivePresence).toHaveBeenCalledTimes(1));
  const reads = () =>
    jest.mocked(apiGet).mock.calls.filter(([path]) => path === '/api/active-workout').length;
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 100)));
  await waitFor(() => expect(reads()).toBeGreaterThan(0));
  await settle();
  const opened = reads();
  const live = jest.mocked(connectLivePresence).mock.calls[0][0];
  await act(async () => live.onOpen());
  await settle();
  expect(reads()).toBe(opened);

  // A minute later the socket drops and opens again: what it missed is read.
  jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000);
  server = { revision: 1, draft: remoteDraft(), refuseNextEdit: false };
  await act(async () => live.onOpen());
  expect(reads()).toBeGreaterThan(opened);
  expect(await screen.findByText('Bench Press')).toBeVisible();
});

test("another device's change shows up here, and its finish closes the workout", async () => {
  server = { revision: 3, draft: remoteDraft(), refuseNextEdit: false };
  await openApp();
  expect(await screen.findByText('Bench Press')).toBeVisible();

  const changed = remoteDraft({ notes: 'Changed on the web' });
  changed.movements[0].sets[0] = { ...changed.movements[0].sets[0], reps: 10 };
  server = { revision: 4, draft: changed, refuseNextEdit: false };
  await reconnect();
  await waitFor(() =>
    expect(screen.getByLabelText('Repetitions for set 1').props.value).toBe('10'),
  );

  server = { revision: 5, draft: null, refuseNextEdit: false };
  await reconnect();
  expect(await screen.findByText('No workout in progress')).toBeVisible();
  expect(readActiveWorkoutDraft(deviceStorage)).toBeNull();
  expect(showToast).toHaveBeenCalledWith('Workout ended on another device', undefined, {
    variant: 'warning',
  });
});

test('finishing consumes the shared copy it agreed with, exactly once', async () => {
  server = { revision: 3, draft: remoteDraft(), refuseNextEdit: false };
  await openApp();
  expect(await screen.findByText('Bench Press')).toBeVisible();
  await fireEvent.press(screen.getAllByRole('button', { name: 'Finish workout' })[0]);
  expect(await screen.findByText('Workout complete')).toBeVisible();
  await waitFor(() => expect(saved).toHaveLength(1));
  expect(saved[0]).toMatchObject({
    client_session_id: sessionId,
    active_workout_revision: 3,
    active_workout_session_id: sessionId,
  });
  expect(server.draft).toBeNull();
  await reconnect();
  await reconnect();
  expect(saved).toHaveLength(1);
  expect(readFinishedWorkouts(deviceStorage)).toEqual([]);
});

const workoutSends = () =>
  jest.mocked(apiSend).mock.calls.filter(([path]) => path === '/api/workouts');

test('a finish waiting through a real sign-out is sent once after signing back in', async () => {
  server = { revision: 3, draft: remoteDraft(), refuseNextEdit: false };
  const { captured } = await openApp();
  expect(await screen.findByText('Bench Press')).toBeVisible();
  // Finished offline, so it waits on the phone.
  await act(async () => onlineManager.setOnline(false));
  await fireEvent.press(screen.getAllByRole('button', { name: 'Finish workout' })[0]);
  expect(await screen.findByText('Workout complete')).toBeVisible();
  expect(readFinishedWorkouts(deviceStorage)).toHaveLength(1);

  // Signing out deletes the saved sign-in and ends the session; the engine goes with it.
  jest.mocked(sessionToken).mockResolvedValue(null);
  await act(async () => captured.session!.signOut());
  expect(captured.session!.status.kind).toBe('signed-out');
  await reconnect();
  expect(workoutSends()).toHaveLength(0);
  expect(readFinishedWorkouts(deviceStorage)).toHaveLength(1);

  // The same account signs in again with a new sign-in: a new engine sends it, once.
  jest.mocked(sessionToken).mockResolvedValue('token-2');
  jest.mocked(signIn).mockResolvedValue(user as Awaited<ReturnType<typeof signIn>>);
  await act(async () => captured.session!.signIn('preview', 'password'));
  await waitFor(() => expect(saved).toHaveLength(1));
  await reconnect();
  await reconnect();
  expect(saved).toHaveLength(1);
  expect(saved[0].client_session_id).toBe(sessionId);
  expect(workoutSends().map((call) => call[4])).toEqual(['token-2']);
  expect(readFinishedWorkouts(deviceStorage)).toEqual([]);
});

test('a finish made in the sign-out gap waits instead of being refused', async () => {
  server = { revision: 3, draft: remoteDraft(), refuseNextEdit: false };
  await openApp();
  expect(await screen.findByText('Bench Press')).toBeVisible();
  // Signing out deletes the saved sign-in before the session ends here.
  jest.mocked(sessionToken).mockResolvedValue(null);
  await fireEvent.press(screen.getAllByRole('button', { name: 'Finish workout' })[0]);
  expect(await screen.findByText('Workout complete')).toBeVisible();
  await reconnect();
  // Nothing goes out with no sign-in, and the workout isn't held as a refused save.
  expect(workoutSends()).toHaveLength(0);
  expect(readFinishedWorkouts(deviceStorage)).toHaveLength(1);
  expect(showToast).not.toHaveBeenCalledWith(
    expect.stringContaining("wasn't saved"),
    expect.anything(),
    expect.anything(),
  );
});

test("the session's refusal shows the sign-in form, and the workout waits for it", async () => {
  server = { revision: 3, draft: remoteDraft(), refuseNextEdit: false };
  const { captured } = await openApp();
  expect(await screen.findByText('Bench Press')).toBeVisible();
  // Signed out elsewhere (a password change): the server refuses this sign-in.
  const accept = jest.mocked(apiSend).getMockImplementation()!;
  jest.mocked(apiSend).mockImplementation(async (path, method, body, signal, token) => {
    if (path === '/api/workouts') throw new ApiError(401, 'Sign in to continue.');
    return accept(path, method, body, signal, token);
  });
  const checks = jest.mocked(currentUser).mock.calls.length;
  jest.mocked(currentUser).mockRejectedValue(new ApiError(401, 'Sign in to continue.'));
  await fireEvent.press(screen.getAllByRole('button', { name: 'Finish workout' })[0]);
  // The engine asks the server about this sign-in, and the app goes to the sign-in form.
  await waitFor(() => expect(captured.session!.status.kind).toBe('signed-out'));
  expect(jest.mocked(currentUser).mock.calls.length).toBeGreaterThan(checks);
  expect(readFinishedWorkouts(deviceStorage)).toHaveLength(1);
  expect(saved).toHaveLength(0);
});

test('the shared copy is written with the pinned sign-in', async () => {
  server = { revision: 3, draft: remoteDraft(), refuseNextEdit: false };
  await openApp();
  expect(await screen.findByText('Bench Press')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Add set to Bench Press' }));
  await waitFor(() => expect(puts.length).toBeGreaterThan(0), { timeout: 2000 });
  const writes = jest.mocked(apiSend).mock.calls.filter(([path]) => path === '/api/active-workout');
  expect(writes.length).toBeGreaterThan(0);
  expect(writes.every((call) => call[4] === 'token')).toBe(true);
});

test('a shared-copy reply that arrives after the session ends is dropped', async () => {
  await openApp();
  await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/api/active-workout'));
  // The next read is answered only after another sign-in has begun on this phone.
  let answer: (value: unknown) => void = () => undefined;
  jest
    .mocked(apiGet)
    .mockImplementation(
      (path: string) =>
        new Promise((resolve) =>
          path === '/api/active-workout' ? (answer = resolve) : resolve([]),
        ) as never,
    );
  await reconnect();
  await waitFor(() => expect(jest.mocked(apiGet).mock.calls.length).toBeGreaterThan(1));
  nextSessionEpoch();
  await act(async () => answer({ revision: 5, draft: remoteDraft() }));
  expect(readActiveWorkoutDraft(deviceStorage)).toBeNull();
  expect(screen.queryByText('Bench Press')).toBeNull();
});

test('finishing names the set and the field that is out of range, before anything is sent', async () => {
  // A cardio screenshot scan once read "1 132 bpm" as 1132, and the finish only said it failed.
  const draft = remoteDraft();
  draft.movements[0].sets[0] = { ...draft.movements[0].sets[0], average_heart_rate_bpm: 1132 };
  server = { revision: 3, draft, refuseNextEdit: false };
  await openApp();
  expect(await screen.findByText('Bench Press')).toBeVisible();
  await fireEvent.press(screen.getAllByRole('button', { name: 'Finish workout' })[0]);
  expect(Alert.alert).toHaveBeenCalledWith(
    "Can't finish yet",
    'Bench Press, set 1: average heart rate (1132 bpm) must be a whole number between 20 and 250 bpm.',
    expect.anything(),
  );
  expect(saved).toHaveLength(0);
  expect(screen.queryByText('Workout complete')).toBeNull();
});

test('a finish whose sync the server refuses says why', async () => {
  server = { revision: 3, draft: remoteDraft(), refuseNextEdit: false };
  await openApp();
  expect(await screen.findByText('Bench Press')).toBeVisible();
  // The server refuses this phone's edit and names the field at fault.
  const accept = jest.mocked(apiSend).getMockImplementation()!;
  jest.mocked(apiSend).mockImplementation(async (path, method, body) => {
    if (path === '/api/active-workout')
      throw new ApiError(422, 'Set 1: reps (20,000) must be at most 10,000.');
    return accept(path, method, body);
  });
  await fireEvent.changeText(screen.getByLabelText('Repetitions for set 1'), '9');
  await fireEvent.press(screen.getAllByRole('button', { name: 'Finish workout' })[0]);
  await waitFor(() =>
    expect(Alert.alert).toHaveBeenCalledWith(
      "Can't finish yet",
      'Could not sync the workout: Set 1: reps (20,000) must be at most 10,000.',
    ),
  );
  expect(saved).toHaveLength(0);
  expect(screen.queryByText('Workout complete')).toBeNull();
});

test('edits on both devices that cannot combine ask which to keep', async () => {
  server = { revision: 3, draft: remoteDraft(), refuseNextEdit: false };
  const { captured } = await openApp();
  expect(await screen.findByText('Bench Press')).toBeVisible();
  // Meanwhile the web changes the same set.
  const theirs = remoteDraft();
  theirs.movements[0].sets[0] = { ...theirs.movements[0].sets[0], weight_kg: 95 };
  server = { revision: 4, draft: theirs, refuseNextEdit: true };
  await fireEvent.changeText(screen.getByLabelText(/^Weight kilograms for set 1/), '85');
  await waitFor(() => expect(captured.workout!.syncConflict).not.toBeNull(), { timeout: 2000 });
  expect(screen.getByText('Workout sync conflict')).toBeVisible();
  expect(screen.getByText('This device: 85 kg × 8 reps ✓')).toBeVisible();
  expect(screen.getByText('Other device: 95 kg × 8 reps ✓')).toBeVisible();

  // Closing it leaves a way back; keeping this device replaces the other version.
  await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Resolve workout sync' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Keep this device' }));
  await waitFor(() => expect(server.draft?.movements[0].sets[0].weight_kg).toBe(85));
  expect(puts.at(-1)).toMatchObject({ replace: true, revision: 4 });
  expect(captured.workout!.syncConflict).toBeNull();
});

/** A web workout with three logged sets of bench, 6, 7 and 8 reps. */
function threeSets(values: Partial<ActiveWorkoutDraft> = {}) {
  const draft = remoteDraft(values);
  const set = draft.movements[0].sets[0];
  draft.movements[0].sets = [6, 7, 8].map((reps, index) => ({
    ...set,
    key: `web-set-${index + 1}`,
    reps,
  }));
  return draft;
}

test('a set menu opened before the set was deleted elsewhere moves nothing', async () => {
  server = { revision: 3, draft: threeSets(), refuseNextEdit: false };
  await openApp();
  expect(await screen.findByText('Bench Press')).toBeVisible();
  await fireEvent.press(screen.getAllByLabelText(/^Set 3 type: /)[0]);
  const menu = jest.mocked(showMenu).mock.calls.at(-1)![1] as MenuOption[];
  const moveUp = menu.find((item) => item.label === 'Move up')!;

  // The web deletes set 3 while the phone's menu is still open.
  const deleted = threeSets();
  deleted.movements[0].sets = deleted.movements[0].sets.slice(0, 2);
  server = { revision: 4, draft: deleted, refuseNextEdit: false };
  await reconnect();
  await waitFor(() => expect(screen.queryAllByLabelText(/^Set 3 type: /)).toHaveLength(0));

  await act(async () => moveUp.onPress());
  expect(screen.getByText('Bench Press')).toBeVisible();
  const stored = readActiveWorkoutDraft(deviceStorage)!;
  expect(stored.movements[0].sets.map((item) => item.reps)).toEqual([6, 7]);
  expect(stored.movements[0].sets.every(Boolean)).toBe(true);
});

test('a clock correction opened for one workout never reaches the workout that replaced it', async () => {
  server = { revision: 3, draft: remoteDraft(), refuseNextEdit: false };
  await openApp();
  expect(await screen.findByText('Bench Press')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: /^Correct workout time/ }));
  await fireEvent.changeText(screen.getByLabelText('Minutes'), '45');
  const setTime = screen.getByRole('button', { name: 'Set time' });

  // The web finishes that workout and starts another before Set time is tapped.
  server = {
    revision: 4,
    draft: remoteDraft({
      clientSessionId: '2c5f39cb-3fb0-42e3-9e4a-1f7d2a6b8c01',
      notes: 'Workout B',
    }),
    refuseNextEdit: false,
  };
  await reconnect();
  await waitFor(() =>
    expect(readActiveWorkoutDraft(deviceStorage)?.clientSessionId).toBe(
      '2c5f39cb-3fb0-42e3-9e4a-1f7d2a6b8c01',
    ),
  );
  // The editor closed with the workout it was opened for.
  expect(screen.queryByText('Workout time so far')).toBeNull();
  // Even a tap that was already on its way changes nothing.
  await act(async () => {
    try {
      await fireEvent.press(setTime);
    } catch {
      // The button has gone with the sheet.
    }
  });
  expect(readActiveWorkoutDraft(deviceStorage)?.adjustedMs).toBeUndefined();
  expect(server.draft?.adjustedMs).toBeUndefined();
});

test('finishing a workout resets draft owner tracking so the next workout stays bound to the account', async () => {
  const { captured } = await openApp();
  await act(async () => {
    captured.workout!.start({ kind: 'up-next' });
  });
  expect(deviceStorage.getItem('relay.mobile.active-workout-owner.v1')).toBe('"u1"');

  // Mark one set complete and finish the workout.
  await fireEvent.press(screen.getByRole('button', { name: /^Complete set 1/ }));
  await fireEvent.press(screen.getAllByRole('button', { name: 'Finish workout' })[0]);
  await waitFor(() => expect(saved).toHaveLength(1));
  expect(deviceStorage.getItem('relay.mobile.active-workout-owner.v1')).toBeNull();

  // Starting a second workout in the same session must persist DRAFT_OWNER_KEY again.
  await act(async () => {
    captured.workout!.start({ kind: 'up-next' });
  });
  expect(deviceStorage.getItem('relay.mobile.active-workout-owner.v1')).toBe('"u1"');
});
