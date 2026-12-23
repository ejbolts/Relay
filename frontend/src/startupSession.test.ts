// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, revisionAtSignIn } from './api';
import { CLIENT_VERSION, CLIENT_VERSION_HEADER } from './clientVersion';
import { rememberUser } from './deviceAccount';
import { askSessionEarly } from './startupSession';
import type { User } from './types';

const user = { id: 'user-1', username: 'lifter', display_name: 'Lifter' } as User;
const files = ['/assets/App-1.js', '/assets/ProfileAvatar-2.js'];
let fetchMock: ReturnType<typeof vi.fn>;

const signedIn = (account = user) =>
  new Response(JSON.stringify(account), { headers: { 'X-Workout-Revision': 'rev-1' } });
const signedOut = () =>
  new Response(JSON.stringify({ error: { code: 'not_authenticated', message: 'Sign in.' } }), {
    status: 401,
  });
const preloads = () =>
  [...document.querySelectorAll('link[rel="modulepreload"]')].map((link) =>
    link.getAttribute('href'),
  );

beforeEach(() => {
  localStorage.clear();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(async () => {
  // Nothing left over for the next test.
  fetchMock.mockImplementation(async () => signedOut());
  await api.auth.me().catch(() => undefined);
  document.head.replaceChildren();
  vi.unstubAllGlobals();
});

it('uses the page’s early answer for the session check, once', async () => {
  fetchMock.mockImplementation(async () => signedIn());
  askSessionEarly(files);
  expect(fetchMock).toHaveBeenCalledOnce();
  const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(path).toBe('/api/auth/me');
  expect(init.credentials).toBe('same-origin');
  expect(new Headers(init.headers).get(CLIENT_VERSION_HEADER)).toBe(CLIENT_VERSION);

  const confirmed = await api.auth.me();
  expect(confirmed).toEqual(user);
  expect(revisionAtSignIn(confirmed)).toBe('rev-1');
  expect(fetchMock).toHaveBeenCalledOnce();

  await api.auth.me();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('starts the signed-in app’s files only for someone who is signed in', async () => {
  fetchMock.mockImplementation(async () => signedOut());
  askSessionEarly(files);
  await expect(api.auth.me()).rejects.toMatchObject({ status: 401, code: 'not_authenticated' });
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(preloads()).toEqual([]);

  fetchMock.mockImplementation(async () => signedIn());
  askSessionEarly(files);
  await api.auth.me();
  expect(preloads()).toEqual(files);
});

it('leaves a device that remembers an account to open from its saved copies', () => {
  rememberUser(user);
  askSessionEarly(files);
  expect(fetchMock).not.toHaveBeenCalled();
});

it.each([
  ['got no answer', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['reached a server that was restarting', async () => new Response('', { status: 502 })],
])('asks again when the early question %s', async (_, early) => {
  fetchMock.mockImplementationOnce(early).mockImplementationOnce(async () => signedIn());
  askSessionEarly(files);
  await expect(api.auth.me()).resolves.toEqual(user);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(preloads()).toEqual([]);
});

it.each(['before', 'while'])(
  'asks again when another tab signed in %s the app was waiting for the answer',
  async (when) => {
    const other = { ...user, id: 'user-2' };
    let answer!: (response: Response) => void;
    fetchMock
      .mockImplementationOnce(() => new Promise<Response>((resolve) => (answer = resolve)))
      .mockImplementationOnce(async () => signedIn(other));
    askSessionEarly(files);
    if (when === 'before') rememberUser(other);
    const asked = api.auth.me();
    if (when === 'while') rememberUser(other);
    answer(signedIn());
    if (when === 'before') await expect(asked).resolves.toEqual(other);
    // The account changed under this request, which its own check already refuses.
    else await expect(asked).rejects.toMatchObject({ code: 'account_changed' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  },
);
