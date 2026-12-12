import { act, renderHook } from '@testing-library/react-native';
import {
  captureLaunchLink,
  LAUNCH_LINK_WAIT_MS,
  launchRoute,
  resetLaunchLinkForTests,
  useDeferredLaunchLink,
} from './launchLink';

let mockPathname = '/sign-in';
const mockRouter = { push: jest.fn() };
jest.mock('expo-router', () => ({
  usePathname: () => mockPathname,
  useRootNavigationState: () => ({ key: 'root' }),
  useRouter: () => mockRouter,
}));
// The workout link's own module is only asked whether a link is its own.
jest.mock('../features/workout/workoutLink', () => ({
  isWorkoutLink: (url: string) => /(^|\/)workout\/?$/.test(url),
}));
jest.mock('./friendInvite', () => ({
  friendInviteFromUrl: (url: string) => (url.includes('invite=1') ? 'friend' : null),
}));

type State = Parameters<typeof useDeferredLaunchLink>[0];
const LOADING: State = { loading: true, canOpen: false };
const SIGNED_OUT: State = { loading: false, canOpen: false };
const SIGNED_IN: State = { loading: false, canOpen: true };
const SUMMARY = '/blocks/summary/6817348d';

let now = new Date(2026, 11, 4, 9, 0).getTime();

function mount(state: State, pathname: string) {
  mockPathname = pathname;
  return renderHook((props: State) => useDeferredLaunchLink(props), { initialProps: state });
}

beforeEach(() => {
  mockRouter.push.mockReset();
  resetLaunchLinkForTests();
  now = new Date(2026, 11, 4, 9, 0).getTime();
  jest.useFakeTimers({ doNotFake: ['Date'] });
  jest.spyOn(Date, 'now').mockImplementation(() => now);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function wait(ms: number) {
  now += ms;
  await act(async () => jest.advanceTimersByTime(ms));
}

test('reads the screen a link names in the app, in Expo Go and as a path', () => {
  expect(launchRoute(`relay-mobile:/${SUMMARY}`)).toBe(SUMMARY);
  expect(launchRoute(`relay-mobile://${SUMMARY}`)).toBe(SUMMARY);
  expect(launchRoute(`exp://127.0.0.1:18812/--${SUMMARY}`)).toBe(SUMMARY);
  expect(launchRoute('/training?section=sessions&request=1')).toBe(
    '/training?section=sessions&request=1',
  );
  // A plain launch names no screen, and the signed-out screens open by themselves.
  for (const url of ['exp://127.0.0.1:18812', 'exp://127.0.0.1:18812/--/', 'relay-mobile://', '/'])
    expect(launchRoute(url)).toBeNull();
  for (const url of ['/sign-in', '/password-required', 'https://gym.example.com/#social'])
    expect(launchRoute(url)).toBeNull();
});

test('a link that launches Relay opens its screen once the session is known, over Home', async () => {
  const view = await mount(LOADING, '/sign-in');
  await act(() => captureLaunchLink(`exp://127.0.0.1:18812/--${SUMMARY}`, true));

  // Signed in, but the guard is still leaving Sign in for Home.
  await view.rerender(SIGNED_IN);
  expect(mockRouter.push).not.toHaveBeenCalled();
  mockPathname = '/';
  await view.rerender(SIGNED_IN);
  expect(mockRouter.push.mock.calls).toEqual([[SUMMARY]]);

  // Opened once: going back to Home doesn't open it again.
  mockPathname = SUMMARY;
  await view.rerender(SIGNED_IN);
  mockPathname = '/';
  await view.rerender(SIGNED_IN);
  expect(mockRouter.push).toHaveBeenCalledTimes(1);
});

test('a visitor who has to sign in first still gets the screen they asked for', async () => {
  const view = await mount(LOADING, '/sign-in');
  await act(() => captureLaunchLink('/social', true));
  await view.rerender(SIGNED_OUT);
  await wait(60_000);
  expect(mockRouter.push).not.toHaveBeenCalled();

  mockPathname = '/';
  await view.rerender(SIGNED_IN);
  expect(mockRouter.push.mock.calls).toEqual([['/social']]);
});

test('a link kept too long is dropped rather than opened much later', async () => {
  const view = await mount(LOADING, '/sign-in');
  await act(() => captureLaunchLink('/social', true));
  await view.rerender(SIGNED_OUT);
  await wait(LAUNCH_LINK_WAIT_MS + 1);

  mockPathname = '/';
  await view.rerender(SIGNED_IN);
  expect(mockRouter.push).not.toHaveBeenCalled();
});

test('the router opens a screen it reached by itself only once', async () => {
  const view = await mount(LOADING, '/sign-in');
  await act(() => captureLaunchLink(`${SUMMARY}?from=alert`, true));
  mockPathname = SUMMARY;
  await view.rerender(SIGNED_IN);
  expect(mockRouter.push).not.toHaveBeenCalled();
});

test('only the launch link is kept, and only before the session is known', async () => {
  const view = await mount(LOADING, '/sign-in');
  // A later link while Relay runs: the router opens it itself.
  await act(() => captureLaunchLink('/social', false));
  // Links with rules of their own.
  await act(() => captureLaunchLink('relay-mobile://workout', true));
  await act(() => captureLaunchLink('/social/profile/abc?invite=1', true));
  mockPathname = '/';
  await view.rerender(SIGNED_IN);
  expect(mockRouter.push).not.toHaveBeenCalled();

  // The session is known now, so a link is the router's to open.
  await act(() => captureLaunchLink('/social', true));
  await view.rerender(SIGNED_IN);
  expect(mockRouter.push).not.toHaveBeenCalled();
});
