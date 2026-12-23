import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { borderPace, challengePace } from '../../../../frontend/src/awardPace';
import { addDays, isoLocalDate } from '../../../../frontend/src/trainingSummary';
import type {
  ProfileBadge,
  ProfileBadges,
  ProfileBorder,
  ProfileBorders,
  SharedProfile,
} from '../../../../frontend/src/types';
import { ApiError, apiGet, apiSend } from '../../data/api';
import { collectionKeys, refreshTraining } from '../../data/queries';
import { reportServerRevision } from '../../data/serverRevision';
import { nextSessionEpoch } from '../../session/sessionEpoch';
import { memoryKv } from '../../testing/memoryKvStore';
import { ToastHost } from '../../ui/Toast';
import { CollectionSheet } from './CollectionSheet';
import {
  CollectionPrefetch,
  COLLECTION_SETTLE_MS,
  ownCollectionQuery,
  readCollectionCopy,
  writeCollectionCopy,
  type Collection,
} from './collectionData';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useIsFocused: () => true,
  Stack: { Screen: () => null },
}));
jest.mock('../../data/api', () => ({
  ...jest.requireActual<typeof import('../../data/api')>('../../data/api'),
  apiOrigin: 'https://relay.test',
  serverOrigin: () => 'https://relay.test',
  apiGet: jest.fn(),
  apiSend: jest.fn(),
  request: jest.fn(),
}));
jest.mock('../../data/session', () => ({ sessionToken: jest.fn(async () => 'token') }));
jest.mock('../../data/authorisedImage', () => ({
  useAuthorisedImage: () => null,
  useAuthorisedImageSource: () => ({ source: null, unavailable: false }),
}));
jest.mock('expo-sqlite/kv-store', () => jest.requireActual('../../testing/memoryKvStore'));
// The session the sheet, the toasts and the background load see.
const mockSession = {
  status: { kind: 'signed-in', user: { id: 'me', username: 'me', display_name: 'Preview' } } as {
    kind: string;
    user?: { id: string; username: string; display_name: string };
  },
  listeners: new Set<() => void>(),
};
function setSession(status: typeof mockSession.status) {
  mockSession.status = status;
  mockSession.listeners.forEach((listener) => listener());
}
jest.mock('../../session/SessionProvider', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof import('react')>('react');
  return {
    useUser: () => mockSession.status.user,
    useOptionalSession: () => ({
      updateUser: jest.fn(),
      status: useSyncExternalStore(
        (listener) => {
          mockSession.listeners.add(listener);
          return () => void mockSession.listeners.delete(listener);
        },
        () => mockSession.status,
      ),
    }),
  };
});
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
            onPress: () => props.onChange({ nativeEvent: { selectedSegmentIndex: index } }),
          },
          createElement(Text, null, value),
        ),
      ),
    );
  };
});

const today = isoLocalDate(new Date());
const me = {
  id: 'me',
  display_name: 'Preview',
  profile_photo_url: null,
  is_you: true,
  can_view: true,
} as unknown as SharedProfile;

const firstSteps = {
  key: 'first-steps',
  group: 'Consistency',
  rarity: 'common',
  name: 'First Steps',
  requirement: 'Log five workouts',
  unlocked: true,
  unlocked_on: '2026-12-10',
} as ProfileBorder;
// Everest, chased in a rolling 45 days: 3,120 m climbed two days ago.
const everest = {
  key: 'everest',
  group: 'Cardio',
  rarity: 'epic',
  name: 'Everest',
  requirement: 'Climb 8,849 m within 45 days',
  unlocked: false,
  unlocked_on: null,
  progress: { current: 3120, target: 8849, unit: 'm' },
  attempt: {
    kind: 'rolling',
    days: 45,
    starts_on: addDays(today, -44),
    ends_on: today,
    current: 3120,
    entries: [[addDays(today, -2), 3120]],
  },
} as unknown as ProfileBorder;
const badge = (key: string, name: string, extra: Partial<ProfileBadge> = {}) =>
  ({
    key,
    name,
    kind: 'badge',
    requirement: name + ' requirement',
    earned_on: '2026-12-01',
    pinned: false,
    ...extra,
  }) as ProfileBadge;
// A seven-day run three days in with nothing done: behind, and worth starting again.
const challenge = badge('week-warrior', 'Week Warrior', {
  kind: 'challenge',
  days: 7,
  earned_on: null,
  run: {
    started_on: addDays(today, -3),
    ends_on: addDays(today, 3),
    status: 'active',
    days_left: 4,
    tiers_reached: 0,
    goals: [{ label: 'Workouts', current: 0, target: 5, unit: 'workouts' }],
  },
});

const borders = (list: ProfileBorder[] = [firstSteps, everest]): ProfileBorders => ({
  selected: null,
  sex: null,
  borders: list,
});
const badges = (pinned: string[] = ['first-pr'], list?: ProfileBadge[]): ProfileBadges => ({
  pinned,
  badges: (list ?? [badge('first-pr', 'First PR'), badge('first-5k', 'First 5K'), challenge]).map(
    (b) => ({ ...b, pinned: pinned.includes(b.key) }),
  ),
});
const collection = (frames = borders(), medals = badges()): Collection => ({ frames, medals });

/** Answers the combined endpoint, as a current server does. */
function serve(get: () => Collection | Promise<Collection>) {
  jest.mocked(apiGet).mockImplementation(async (path: string) => {
    if (path === '/api/profile/collection') {
      const { frames, medals } = await get();
      return { borders: frames, badges: medals };
    }
    throw new Error(`Unexpected GET ${path}`);
  });
}

let client: QueryClient;
function newClient() {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return client;
}
async function show(children: ReactNode) {
  const tree = (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <QueryClientProvider client={client}>
        {children}
        <ToastHost />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
  return await render(tree);
}

beforeEach(() => {
  jest.clearAllMocks();
  memoryKv.clear();
  newClient();
  setSession({ kind: 'signed-in', user: { id: 'me', username: 'me', display_name: 'Preview' } });
});
afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

test('your collection loads in one request and is kept on this phone', async () => {
  serve(() => collection());
  await show(<CollectionSheet profile={me} onClose={jest.fn()} />);
  expect(await screen.findByText('Log five workouts')).toBeVisible();
  expect(apiGet).toHaveBeenCalledTimes(1);
  expect(apiGet).toHaveBeenCalledWith('/api/profile/collection', expect.anything());
  expect(readCollectionCopy('me')?.collection).toEqual(collection());
  // Another account never reads it.
  expect(readCollectionCopy('someone-else')).toBeNull();
});

test('an older server without the combined request is asked for each list', async () => {
  jest.mocked(apiGet).mockImplementation(async (path: string) => {
    if (path === '/api/profile/collection') throw new ApiError(404, 'Not Found');
    if (path === '/api/profile/borders') return borders();
    if (path === '/api/profile/badges') return badges();
    throw new Error(`Unexpected GET ${path}`);
  });
  await show(<CollectionSheet profile={me} onClose={jest.fn()} />);
  expect(await screen.findByText('Log five workouts')).toBeVisible();
  expect(apiGet).toHaveBeenCalledWith('/api/profile/borders', expect.anything());
  expect(apiGet).toHaveBeenCalledWith('/api/profile/badges', expect.anything());
});

test('the copy shows at once, refreshes behind the scenes, and stays when a refresh fails', async () => {
  writeCollectionCopy('me', collection(borders([firstSteps])));
  let answer!: (value: Collection) => void;
  serve(
    () =>
      new Promise<Collection>((resolve) => {
        answer = resolve;
      }),
  );
  const view = await show(<CollectionSheet profile={me} onClose={jest.fn()} />);
  // Straight from the copy, with no loading state, while the server is still asked.
  expect(screen.getByText('Log five workouts')).toBeVisible();
  expect(screen.queryByLabelText('Loading collection')).toBeNull();
  expect(apiGet).toHaveBeenCalledWith('/api/profile/collection', expect.anything());
  await act(async () => answer(collection()));
  expect(await screen.findByText('Everest')).toBeVisible();
  expect(readCollectionCopy('me')?.collection.frames.borders).toHaveLength(2);
  await view.unmount();

  // Next launch, offline: the refresh fails and the copy keeps showing.
  newClient();
  jest.mocked(apiGet).mockRejectedValue(new TypeError('Network request failed'));
  await show(<CollectionSheet profile={me} onClose={jest.fn()} />);
  expect(screen.getByText('Everest')).toBeVisible();
  await waitFor(() => expect(client.getQueryState(collectionKeys.mine('me'))?.error).toBeTruthy());
  expect(screen.getByText('Everest')).toBeVisible();
  expect(screen.queryByText('Try again')).toBeNull();
});

test('a copy kept for another account is not shown', async () => {
  writeCollectionCopy('someone-else', collection());
  serve(() => new Promise<Collection>(() => undefined));
  await show(<CollectionSheet profile={me} onClose={jest.fn()} />);
  expect(screen.getByLabelText('Loading collection')).toBeVisible();
  expect(screen.queryByText('Log five workouts')).toBeNull();
});

test('the collection loads in the background once the app settles, and signing out forgets it', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  serve(() => collection());
  await show(<CollectionPrefetch />);
  expect(apiGet).not.toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(COLLECTION_SETTLE_MS);
  });
  await waitFor(() => expect(readCollectionCopy('me')).not.toBeNull());
  expect(apiGet).toHaveBeenCalledWith('/api/profile/collection', expect.anything());
  expect(client.getQueryData(collectionKeys.mine('me'))).toEqual(collection());

  await act(async () => setSession({ kind: 'signed-out' }));
  expect(readCollectionCopy('me')).toBeNull();
  expect(memoryKv.size).toBe(0);
});

test('a copy saved at the current training revision is not read again in the background', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  nextSessionEpoch();
  reportServerRevision('rev-1');
  writeCollectionCopy('me', collection());
  serve(() => collection());
  await show(<CollectionPrefetch />);
  await act(async () => {
    jest.advanceTimersByTime(COLLECTION_SETTLE_MS);
  });
  expect(apiGet).not.toHaveBeenCalled();

  // Once training has moved on, it is.
  reportServerRevision('rev-2');
  await act(async () => setSession({ kind: 'signed-out' }));
  writeCollectionCopy('me', collection());
  reportServerRevision('rev-3');
  await act(async () =>
    setSession({ kind: 'signed-in', user: { id: 'me', username: 'me', display_name: 'Preview' } }),
  );
  await act(async () => {
    jest.advanceTimersByTime(COLLECTION_SETTLE_MS);
  });
  expect(apiGet).toHaveBeenCalledWith('/api/profile/collection', expect.anything());
});

test('another account signing in drops the last account’s copy', async () => {
  writeCollectionCopy('me', collection());
  serve(() => new Promise<Collection>(() => undefined));
  setSession({ kind: 'signed-in', user: { id: 'sam', username: 'sam', display_name: 'Sam' } });
  await show(<CollectionPrefetch />);
  expect(memoryKv.size).toBe(0);
});

test('saving a workout reloads your collection in the background', async () => {
  serve(() => collection());
  await client.prefetchQuery(ownCollectionQuery('me'));
  expect(apiGet).toHaveBeenCalledTimes(1);
  serve(() => collection(borders([firstSteps])));
  await refreshTraining(client);
  await waitFor(() => expect(apiGet).toHaveBeenCalledTimes(2));
  await waitFor(() =>
    expect(client.getQueryData<Collection>(collectionKeys.mine('me'))?.frames.borders).toHaveLength(
      1,
    ),
  );
  expect(readCollectionCopy('me')?.collection.frames.borders).toHaveLength(1);
});

test('the Badges tab shows the pinned slots and count, following pin changes', async () => {
  serve(() => collection());
  jest
    .mocked(apiSend)
    .mockImplementation(async (_path, _method, body) =>
      badges((body as { badges: string[] }).badges),
    );
  await show(<CollectionSheet profile={me} onClose={jest.fn()} initialBadge="first-5k" />);
  expect(await screen.findByText('Pinned 1/4')).toBeVisible();
  expect(screen.getByLabelText('Pinned: First PR')).toBeVisible();
  expect(screen.getAllByLabelText('Empty pin slot')).toHaveLength(3);

  await fireEvent.press(screen.getByText('Pin to profile'));
  expect(await screen.findByText('Pinned 2/4')).toBeVisible();
  expect(screen.getAllByLabelText('Empty pin slot')).toHaveLength(2);
  expect(apiSend).toHaveBeenCalledWith('/api/profile/badges/pins', 'PUT', {
    badges: ['first-pr', 'first-5k'],
  });
  // The pin reaches this phone's copy too.
  expect(readCollectionCopy('me')?.collection.medals.pinned).toEqual(['first-pr', 'first-5k']);

  // A pinned slot opens its badge.
  await fireEvent.press(screen.getByLabelText('Pinned: First PR'));
  expect(screen.getByText('First PR requirement')).toBeVisible();
  // Borders show no pin row.
  await fireEvent.press(screen.getByText('Borders'));
  expect(screen.queryByText(/^Pinned \d/)).toBeNull();
});

test('a timed border shows whether it is on track, and an earned one shows nothing', async () => {
  const pace = borderPace(everest, today)!;
  expect(pace).not.toBeNull();
  serve(() => collection());
  await show(
    <CollectionSheet profile={{ ...me, profile_border: 'everest' }} onClose={jest.fn()} />,
  );
  expect(await screen.findByText(pace.label)).toBeVisible();
  expect(screen.getByText(pace.detail)).toBeVisible();
  if (pace.restart) expect(screen.getByText(pace.restart)).toBeVisible();

  await fireEvent.press(screen.getByRole('button', { name: /^First Steps/ }));
  expect(screen.queryByText(pace.label)).toBeNull();
  expect(screen.queryByText(pace.detail)).toBeNull();
});

test('a challenge behind its pace says so and restarts after confirming', async () => {
  const pace = challengePace(challenge.run!, challenge.run!.goals[0], today)!;
  expect(pace.status).toBe('behind');
  serve(() => collection());
  const restarted = badges(
    ['first-pr'],
    [
      badge('first-pr', 'First PR'),
      badge('first-5k', 'First 5K'),
      { ...challenge, run: { ...challenge.run!, started_on: today, ends_on: addDays(today, 6) } },
    ],
  );
  jest
    .mocked(apiSend)
    .mockImplementation(async (_path, method) => (method === 'POST' ? restarted : badges()));
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await show(<CollectionSheet profile={me} onClose={jest.fn()} initialBadge="week-warrior" />);
  expect(await screen.findByText(pace.label)).toBeVisible();
  expect(screen.getByText(pace.detail)).toBeVisible();
  // The restart line shows once, under the goals.
  expect(screen.getAllByText(pace.restart!)).toHaveLength(1);

  await fireEvent.press(screen.getByText('Restart challenge'));
  expect(alert).toHaveBeenCalledWith('Restart challenge?', expect.any(String), expect.any(Array));
  expect(apiSend).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0][2]!;
  await act(async () => buttons.find((button) => button.text === 'Restart')!.onPress!());
  const path = '/api/profile/badges/week-warrior/run';
  await waitFor(() => expect(apiSend).toHaveBeenCalledTimes(2));
  expect(jest.mocked(apiSend).mock.calls.map(([p, method]) => [p, method])).toEqual([
    [path, 'DELETE'],
    [path, 'POST'],
  ]);
  expect(await screen.findByText('Challenge restarted')).toBeOnTheScreen();
  // A fresh run has nothing to start over.
  await waitFor(() => expect(screen.queryByText('Restart challenge')).toBeNull());
  alert.mockRestore();
});

test("a friend's collection keeps loading fresh, with no pin row or pace", async () => {
  jest.mocked(apiGet).mockResolvedValue({
    borders: [{ ...firstSteps }],
    badges: [badge('first-pr', 'First PR')],
  });
  await show(
    <CollectionSheet
      profile={{ ...me, id: 'casey', is_you: false, profile_badges: [] }}
      onClose={jest.fn()}
    />,
  );
  expect((await screen.findAllByText('First Steps'))[0]).toBeVisible();
  expect(apiGet).toHaveBeenCalledWith('/api/sharing/profiles/casey/collection', expect.anything());
  await fireEvent.press(screen.getByText('Badges'));
  expect(screen.queryByText(/^Pinned \d/)).toBeNull();
  expect(readCollectionCopy('me')).toBeNull();
  expect(screen.queryByText('Restart challenge')).toBeNull();
});

test('distance progress follows the next goal and the inspected tier', async () => {
  const distances = [5, 10, 21.1].map((target, i) =>
    badge('distance-' + i, target + ' km', {
      family: 'distance',
      tier: i + 1,
      earned_on: i === 0 ? '2026-12-01' : null,
      progress: i === 0 ? null : { label: 'Best session', current: 7.5, target, unit: 'km' },
    }),
  );
  serve(() => collection(borders(), badges([], distances)));
  await show(<CollectionSheet profile={me} onClose={jest.fn()} initialBadge="distance-0" />);
  expect(await screen.findByText('Next · 10 km')).toBeVisible();
  expect(screen.getByText('Best session · 7.5 / 10 km')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: '21.1 km' }));
  expect(screen.getByText('Best session · 7.5 / 21.1 km')).toBeVisible();
});
