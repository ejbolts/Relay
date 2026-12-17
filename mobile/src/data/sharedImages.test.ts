import { renderHook, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { nextSessionEpoch } from '../session/sessionEpoch';
import {
  clearAuthorisedImageCache,
  useAuthorisedImage,
  useAuthorisedImageSource,
} from './authorisedImage';
import {
  clearSharedImages,
  confirmedSharedImage,
  expireConfirmedSharedImages,
  freshSharedImage,
  isSharedImage,
  revalidateSharedImage,
  sharedImageFileName,
} from './sharedImages';

/** The app's foreground changes: sharedImages listens from its first ask. */
const appStateListeners: ((state: AppStateStatus) => void)[] = [];
jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
  appStateListeners.push(listener as (state: AppStateStatus) => void);
  return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
});
const appGoes = (state: AppStateStatus) => appStateListeners.forEach((listener) => listener(state));

jest.mock('./api', () => ({
  apiOrigin: 'https://relay.test',
  clientVersionHeaders: () => ({}),
}));
jest.mock('expo-image', () => ({
  Image: { clearMemoryCache: async () => true, clearDiskCache: async () => true },
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: async () => JSON.stringify({ origin: 'https://relay.test', token: 'tok' }),
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}));

/** The phone's cache folder: file address → contents. */
const mockDisk = new Map<string, unknown>();
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(parent: { uri: string }, name: string) {
      this.uri = `${parent.uri}/${name}`;
    }
    get exists() {
      return mockDisk.has(this.uri);
    }
    async text() {
      return String(mockDisk.get(this.uri));
    }
    async write(content: unknown) {
      mockDisk.set(this.uri, content);
    }
    delete() {
      mockDisk.delete(this.uri);
    }
  }
  class Directory extends File {
    get exists() {
      return true;
    }
    create() {}
    delete() {
      for (const key of [...mockDisk.keys()])
        if (key.startsWith(`${this.uri}/`)) mockDisk.delete(key);
    }
  }
  return { File, Directory, Paths: { cache: { uri: 'file:///cache' } } };
});

type Reply = { status: number; etag?: string; body?: string } | 'offline';
const replies: Reply[] = [];
const asked: { uri: string; headers: Record<string, string> }[] = [];
const fetchMock = jest.fn(async (uri: string, init: { headers: Record<string, string> }) => {
  asked.push({ uri, headers: init.headers });
  const reply = replies.shift() ?? { status: 500 };
  if (reply === 'offline') throw new TypeError('Network request failed');
  return {
    status: reply.status,
    headers: { get: (name: string) => (name === 'ETag' ? (reply.etag ?? null) : null) },
    arrayBuffer: async () => new TextEncoder().encode(reply.body ?? '').buffer,
  };
});

const origin = 'https://relay.test';
const photo = `${origin}/api/sharing/profiles/u1/workout-photos/p1?variant=medium`;
const auth = { Authorization: 'Bearer tok' };
const kept = (uri: string) => `file:///cache/shared-images/${sharedImageFileName(uri)}`;

beforeEach(() => {
  (globalThis as { fetch: unknown }).fetch = fetchMock;
  replies.length = 0;
  asked.length = 0;
  nextSessionEpoch();
  clearAuthorisedImageCache();
  mockDisk.clear();
});

it("tells friends' shared photos from the account's own", () => {
  expect(isSharedImage(photo)).toBe(true);
  expect(isSharedImage(`${origin}/api/sharing/profiles/u1/photo?v=2&variant=small`)).toBe(true);
  expect(isSharedImage(`${origin}/api/profile/photo?v=2`)).toBe(false);
  expect(isSharedImage(`${origin}/api/workout-photos/p1/image`)).toBe(false);
});

it('keeps a first download with its ETag, then shows it only after the server answers 304', async () => {
  replies.push({ status: 200, etag: '"e1"', body: 'jpeg' });
  await expect(revalidateSharedImage(photo, auth)).resolves.toEqual({
    uri: kept(photo),
    cacheKey: `${photo}#"e1"`,
  });
  expect(asked[0].headers).toEqual(auth);
  expect(mockDisk.get(`${kept(photo)}.etag`)).toBe('"e1"');

  expireConfirmedSharedImages();
  replies.push({ status: 304 });
  await expect(revalidateSharedImage(photo, auth)).resolves.toEqual({
    uri: kept(photo),
    cacheKey: `${photo}#"e1"`,
  });
  expect(asked[1].headers).toEqual({ ...auth, 'If-None-Match': '"e1"' });
});

it('replaces the kept copy when the photo changed', async () => {
  replies.push(
    { status: 200, etag: '"e1"', body: 'old' },
    { status: 200, etag: '"e2"', body: 'new' },
  );
  await revalidateSharedImage(photo, auth);
  expireConfirmedSharedImages();
  const next = await revalidateSharedImage(photo, auth);
  expect(next).toEqual({ uri: kept(photo), cacheKey: `${photo}#"e2"` });
  expect(new TextDecoder().decode(mockDisk.get(kept(photo)) as Uint8Array)).toBe('new');
});

it('deletes a photo, and its other copies seen this session, once it is no longer shared', async () => {
  const small = `${origin}/api/sharing/profiles/u1/workout-photos/p1?variant=small`;
  replies.push({ status: 200, etag: '"s"', body: 's' }, { status: 200, etag: '"m"', body: 'm' });
  await revalidateSharedImage(small, auth);
  await revalidateSharedImage(photo, auth);
  expect(confirmedSharedImage(small)).not.toBeNull();

  expireConfirmedSharedImages();
  replies.push({ status: 404 });
  await expect(revalidateSharedImage(photo, auth)).resolves.toBe('gone');
  expect(mockDisk.size).toBe(0);
  expect(confirmedSharedImage(small)).toBeNull();
  expect(confirmedSharedImage(photo)).toBeNull();
});

it("doesn't show a photo it couldn't confirm, but keeps it for the next answer", async () => {
  replies.push({ status: 200, etag: '"e1"', body: 'jpeg' }, 'offline', { status: 503 });
  await revalidateSharedImage(photo, auth);
  expireConfirmedSharedImages();
  await expect(revalidateSharedImage(photo, auth)).resolves.toBeNull();
  await expect(revalidateSharedImage(photo, auth)).resolves.toBeNull();
  expect(mockDisk.has(kept(photo))).toBe(true);
  // Still kept as a placeholder, but not drawn as confirmed.
  expect(freshSharedImage(photo)).toBeNull();
});

it('asks once for a photo shown in several places at the same time', async () => {
  replies.push({ status: 200, etag: '"e1"', body: 'jpeg' });
  const [first, second] = await Promise.all([
    revalidateSharedImage(photo, auth),
    revalidateSharedImage(photo, auth),
  ]);
  expect(first).toEqual(second);
  expect(asked).toHaveLength(1);
});

it('asks once per photo until the app returns from the background', async () => {
  replies.push({ status: 200, etag: '"e1"', body: 'jpeg' });
  const first = await revalidateSharedImage(photo, auth);
  // Home, then Social, then a profile: the same avatar, confirmed once.
  await expect(revalidateSharedImage(photo, auth)).resolves.toEqual(first);
  await expect(revalidateSharedImage(photo, auth)).resolves.toEqual(first);
  expect(freshSharedImage(photo)).toEqual(first);
  expect(asked).toHaveLength(1);

  // A glance at the notification shade is not a return from the background.
  appGoes('inactive');
  appGoes('active');
  await revalidateSharedImage(photo, auth);
  expect(asked).toHaveLength(1);

  appGoes('background');
  appGoes('active');
  expect(freshSharedImage(photo)).toBeNull();
  // Still drawn as a placeholder while it is asked about again.
  expect(confirmedSharedImage(photo)).toEqual(first);
  replies.push({ status: 304 });
  await expect(revalidateSharedImage(photo, auth)).resolves.toEqual(first);
  expect(asked.map((call) => call.headers['If-None-Match'])).toEqual([undefined, '"e1"']);
});

it('asks again after a pull to refresh or a friendship change, and two minutes at most', async () => {
  const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
  try {
    expireConfirmedSharedImages();
    replies.push({ status: 200, etag: '"e1"', body: 'jpeg' });
    await revalidateSharedImage(photo, auth);
    now.mockReturnValue(1_000_000 + 119_000);
    await revalidateSharedImage(photo, auth);
    expect(asked).toHaveLength(1);

    now.mockReturnValue(1_000_000 + 120_000);
    replies.push({ status: 304 });
    await revalidateSharedImage(photo, auth);
    expect(asked).toHaveLength(2);

    expireConfirmedSharedImages();
    replies.push({ status: 403 });
    await expect(revalidateSharedImage(photo, auth)).resolves.toBe('gone');
    expect(asked).toHaveLength(3);
  } finally {
    now.mockRestore();
  }
});

it("doesn't count an answer to a request made before the confirmations expired", async () => {
  let answer!: () => void;
  const gate = new Promise<void>((resolve) => (answer = resolve));
  fetchMock.mockImplementationOnce(async (uri, init) => {
    asked.push({ uri, headers: init.headers });
    await gate;
    return {
      status: 200,
      headers: { get: () => '"e1"' },
      arrayBuffer: async () => new TextEncoder().encode('jpeg').buffer,
    };
  });
  const early = revalidateSharedImage(photo, auth);
  expireConfirmedSharedImages();
  answer();
  await expect(early).resolves.not.toBeNull();
  expect(freshSharedImage(photo)).toBeNull();
});

it('forgets everything on sign-out, including a download that finishes afterwards', async () => {
  replies.push({ status: 200, etag: '"e1"', body: 'jpeg' });
  await revalidateSharedImage(photo, auth);
  expireConfirmedSharedImages();
  let answer!: () => void;
  const gate = new Promise<void>((resolve) => (answer = resolve));
  fetchMock.mockImplementationOnce(async (uri, init) => {
    asked.push({ uri, headers: init.headers });
    await gate;
    return {
      status: 200,
      headers: { get: () => '"e2"' },
      arrayBuffer: async () => new TextEncoder().encode('late').buffer,
    };
  });
  const late = revalidateSharedImage(photo, auth);
  clearSharedImages();
  answer();
  await expect(late).resolves.toBeNull();
  expect(mockDisk.size).toBe(0);
  expect(confirmedSharedImage(photo)).toBeNull();
});

describe('in a view', () => {
  const url = '/api/sharing/profiles/u1/workout-photos/p1?variant=medium';

  it("draws a friend's photo from its file after confirming it, out of the disk cache", async () => {
    replies.push({ status: 200, etag: '"e1"', body: 'jpeg' });
    const { result } = await renderHook(() => useAuthorisedImageSource(url));
    await waitFor(() => expect(result.current.source).not.toBeNull());
    expect(result.current).toEqual({
      source: { uri: kept(photo), cacheKey: `${photo}#"e1"` },
      unavailable: false,
      shared: true,
    });
    expect(asked[0].headers.Authorization).toBe('Bearer tok');
  });

  it('draws a photo another screen confirmed from the first frame, and asks again after a return', async () => {
    replies.push({ status: 200, etag: '"e1"', body: 'jpeg' }, { status: 304 });
    const first = await renderHook(() => useAuthorisedImageSource(url));
    await waitFor(() => expect(first.result.current.source).not.toBeNull());
    await first.unmount();
    const again = await renderHook(() => useAuthorisedImageSource(url));
    expect(again.result.current.source).toEqual({ uri: kept(photo), cacheKey: `${photo}#"e1"` });
    await again.unmount();
    expect(asked).toHaveLength(1);

    appGoes('background');
    appGoes('active');
    const resumed = await renderHook(() => useAuthorisedImageSource(url));
    await waitFor(() => expect(resumed.result.current.source).not.toBeNull());
    expect(asked.map((call) => call.headers['If-None-Match'])).toEqual([undefined, '"e1"']);
  });

  it('tells the view a photo is no longer shared, or could not be confirmed', async () => {
    replies.push({ status: 403 });
    const revoked = await renderHook(() => useAuthorisedImageSource(url));
    await waitFor(() => expect(revoked.result.current.unavailable).toBe(true));
    expect(revoked.result.current.source).toBeNull();

    replies.push('offline');
    const offline = await renderHook(() => useAuthorisedImageSource(url));
    await waitFor(() => expect(offline.result.current.unavailable).toBe(true));
  });

  it("uses a friend's photo as a placeholder only once confirmed, without asking again", async () => {
    const placeholder = await renderHook(() => useAuthorisedImage(url));
    expect(placeholder.result.current).toBeNull();
    expect(asked).toHaveLength(0);
    replies.push({ status: 200, etag: '"e1"', body: 'jpeg' });
    await revalidateSharedImage(photo, auth);
    const later = await renderHook(() => useAuthorisedImage(url));
    expect(later.result.current).toEqual({ uri: kept(photo), cacheKey: `${photo}#"e1"` });
    expect(asked).toHaveLength(1);
  });
});
