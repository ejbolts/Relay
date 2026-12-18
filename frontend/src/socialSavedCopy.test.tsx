// @vitest-environment jsdom
import { act } from 'react';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { reportServerReached, resetConnectionStatus } from './connectionStatus';
import { LAST_USER_KEY } from './deviceAccount';
import { FriendsActivityCard } from './FriendsActivity';
import { friendsCardSizeKey } from './friendsCardSize';
import { replaceOfflineBackend, type OfflineBackend } from './offlineStore';
import { SocialFeed } from './SocialFeed';
import {
  SAVED_FRIEND_FEED_ITEMS,
  savedFriendConnections,
  savedFriendFeed,
  savedTimelinePages,
} from './socialSavedCopy';
import { createToastRoot } from './toastTestUtils';
import type {
  FriendActivity,
  FriendConnections,
  FriendFeed,
  Timeline,
  TrackedWorkout,
} from './types';

class MemoryBackend implements OfflineBackend {
  values = new Map<string, unknown>();
  async get(key: string) {
    return this.values.get(key);
  }
  async put(key: string, value: unknown) {
    this.values.set(key, value);
  }
  async delete(keys: string[]) {
    for (const key of keys) this.values.delete(key);
  }
  async clear() {
    this.values.clear();
  }
}

const TODAY = '2026-11-15';
const fetchMock = vi.fn<typeof fetch>();
const offline = () => fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

function json(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function workout(id: string, name: string): TrackedWorkout {
  return {
    id,
    name,
    workout_date: TODAY,
    category: 'upper',
    notes: null,
    duration_minutes: 52,
    start_time: null,
    end_time: null,
    is_sample: false,
    created_at: '2026-11-15T10:00:00Z',
    updated_at: '2026-11-15T10:00:00Z',
    movements: [],
    photos: [],
  } as unknown as TrackedWorkout;
}

function page(...names: string[]): Timeline {
  return {
    items: names.map((name, index) => ({
      member: { id: 'alex', display_name: 'Alex Sample', profile_photo_url: null, is_you: false },
      workout: workout(`w${index}-${name}`, name),
      reactions: { counts: [], yours: null, comment_count: 0 },
      record_count: 0,
    })),
    has_more: true,
  };
}

const training: FriendActivity = {
  id: 'alex',
  display_name: 'Alex Sample',
  profile_photo_url: null,
  since: '2026-10-01T10:00:00Z',
  latest: null,
  recent_workout_count: 3,
  training_dates: [],
  presence: {
    online: true,
    last_active_at: '2026-11-15T09:00:00Z',
    workout: { name: 'Push day', kind: 'strength', started_at: '2026-11-15T09:00:00Z' },
  },
};
const connections: FriendConnections = { friends: [training], requests: [], sent: [], blocked: [] };

beforeEach(() => {
  replaceOfflineBackend(new MemoryBackend());
  localStorage.clear();
  localStorage.setItem(LAST_USER_KEY, JSON.stringify({ id: 'sample', display_name: 'Sample' }));
  resetConnectionStatus();
  reportServerReached();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Loads the newest page and the friends list once online, so this device keeps copies. */
async function saveOnline(timeline: Timeline) {
  fetchMock.mockResolvedValueOnce(json(timeline));
  await api.sharing.timeline(0, 10);
  fetchMock.mockResolvedValueOnce(json(connections));
  await api.sharing.friends();
  // Copies are written after the answer is returned.
  await vi.waitFor(async () => {
    expect(await api.saved.timeline()).toEqual(timeline);
    expect(await api.saved.friends()).not.toBeNull();
  });
  fetchMock.mockReset();
}

describe("Social's saved copies", () => {
  it('keeps the newest page of the feed, whatever length was read, and no older pages', async () => {
    await saveOnline(page('Leg day', 'Push day'));
    offline();
    expect((await api.sharing.timeline(0, 30)).items.map((item) => item.workout.name)).toEqual([
      'Leg day',
      'Push day',
    ]);
    reportServerReached();
    await expect(api.sharing.timeline(10, 10)).rejects.toThrow();
  });

  it('shows saved friends without live status a copy cannot vouch for', async () => {
    await saveOnline(page('Leg day'));
    offline();
    const saved = await api.sharing.friends();
    expect(saved.friends[0].presence).toEqual({
      online: null,
      last_active_at: '2026-11-15T09:00:00Z',
      workout: null,
    });
    expect((await api.saved.friends())?.friends[0].presence?.workout).toBeNull();
    // The server's own answer keeps it.
    reportServerReached();
    fetchMock.mockResolvedValueOnce(json(connections));
    expect((await api.sharing.friends()).friends[0].presence?.online).toBe(true);
  });

  it('shapes copies for the native app the same way', () => {
    expect(savedFriendConnections(connections).friends[0].presence?.online).toBeNull();
    const first = page('Leg day');
    const second = page('Older');
    expect(savedTimelinePages({ pages: [first, second], pageParams: [0, 10] })).toEqual({
      pages: [first],
      pageParams: [0],
    });
  });
});

describe('the Social feed on a flaky link', () => {
  let root: Root;
  let host: HTMLDivElement;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    host = document.createElement('div');
    document.body.append(host);
    root = createToastRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    document.body.innerHTML = '';
  });

  async function render() {
    await act(async () =>
      root.render(
        <SocialFeed
          active
          friends={[]}
          today={TODAY}
          onOpenProfile={() => undefined}
          onOpenOwnProfile={() => undefined}
          onOpenFind={() => undefined}
          onChooseSharing={() => undefined}
        />,
      ),
    );
  }

  const shownNames = () =>
    [...host.querySelectorAll('.feed-card article')].map((card) => card.getAttribute('aria-label'));

  it('opens offline on the saved feed, without an error', async () => {
    await saveOnline(page('Leg day', 'Push day'));
    offline();
    await render();
    await vi.waitFor(() => expect(shownNames()).toHaveLength(2));
    expect(host.querySelector('.feed-loading-skeleton')).toBeNull();
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.textContent).not.toContain('Cannot reach the server');
    expect(host.textContent).toContain('Show older workouts');
  });

  it('shows the saved feed while a slow refresh is under way, then the fresh one in place', async () => {
    await saveOnline(page('Leg day', 'Push day'));
    let answer!: (response: Response) => void;
    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    await render();
    await vi.waitFor(() => expect(shownNames()).toHaveLength(2));
    expect(host.querySelector('.feed-loading-skeleton')).toBeNull();
    await act(async () => answer(json(page('Pull day', 'Leg day', 'Push day'))));
    await vi.waitFor(() => expect(shownNames()).toHaveLength(3));
  });
});

/** Home's friends card: one session per friend, the first of them training now. */
function friendFeed(count: number): FriendFeed {
  return {
    items: Array.from({ length: count }, (_, index) => ({
      friend: {
        id: `friend-${index}`,
        display_name: `Friend ${index}`,
        profile_photo_url: null,
        presence: index === 0 ? training.presence : null,
      },
      workout: workout(`f${index}`, `Session ${index}`),
      reactions: { counts: [], yours: null, comment_count: 0 },
    })),
    friends: count,
    with_sessions: count,
  };
}

describe("Home's friends card from this device's copy", () => {
  let root: Root;
  let host: HTMLDivElement;
  let memory: MemoryBackend;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    memory = new MemoryBackend();
    replaceOfflineBackend(memory);
    host = document.createElement('div');
    document.body.append(host);
    root = createToastRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    document.body.innerHTML = '';
  });

  /** Reads the card once online (after "Show more"), so this device keeps a copy. */
  async function saveOnline(feed: FriendFeed) {
    fetchMock.mockResolvedValueOnce(json(feed));
    await api.sharing.feed(10);
    await vi.waitFor(async () => expect(await api.saved.friendFeed()).not.toBeNull());
    fetchMock.mockReset();
  }

  /** A reopened page: the copy is on the device but not yet read into memory. */
  function reopen() {
    const next = new MemoryBackend();
    next.values = new Map(memory.values);
    replaceOfflineBackend(next);
    expect(api.saved.friendFeedNow()).toBeNull();
  }

  async function render() {
    await act(async () =>
      root.render(
        <FriendsActivityCard
          active
          today={TODAY}
          onOpenFriend={() => undefined}
          onOpenFriends={() => undefined}
        />,
      ),
    );
  }

  const sessions = () => host.querySelectorAll('.friend-activity-list > li').length;

  it('keeps the first sessions without live status a copy cannot vouch for', () => {
    const saved = savedFriendFeed(friendFeed(8));
    expect(saved.items).toHaveLength(SAVED_FRIEND_FEED_ITEMS);
    expect(saved.items[0].friend.presence).toEqual({
      online: null,
      last_active_at: '2026-11-15T09:00:00Z',
      workout: null,
    });
    expect(saved.friends).toBe(8);
  });

  it('opens offline on the saved sessions, without an error', async () => {
    await saveOnline(friendFeed(8));
    reopen();
    offline();
    await render();
    await vi.waitFor(() => expect(sessions()).toBe(SAVED_FRIEND_FEED_ITEMS));
    expect(host.textContent).not.toContain('could not be loaded');
    expect(host.textContent).not.toContain('Working out');
  });

  it('starts from the copy in its final size, then shows the fresh read in place', async () => {
    await saveOnline(friendFeed(5));
    reopen();
    // Home's opening reads the copy alongside its other saved data.
    await api.savedStartupData(TODAY);
    await vi.waitFor(() => expect(api.saved.friendFeedNow()).not.toBeNull());
    let answer!: (response: Response) => void;
    fetchMock.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await render();
    // The first frame already has the sessions: no "Loading" line that grows when they land.
    expect(host.textContent).not.toContain('Loading your friends');
    expect(sessions()).toBe(5);
    const fresh = friendFeed(5);
    fresh.items[4].workout = workout('f-new', 'Fresh session');
    await act(async () => answer(json(fresh)));
    await vi.waitFor(() => expect(host.textContent).toContain('Fresh session'));
    expect(sessions()).toBe(5);
  });

  describe('with its size from an earlier visit', () => {
    const rememberSize = (height: number, width = window.innerWidth) =>
      localStorage.setItem(friendsCardSizeKey('sample'), JSON.stringify({ width, height }));

    /** Holds animation frames until `nextFrame()`, as a browser does until it draws one. */
    function holdFrames() {
      const frames: FrameRequestCallback[] = [];
      vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
        frames.push(callback),
      );
      vi.stubGlobal('cancelAnimationFrame', () => undefined);
      return async () =>
        act(async () => {
          for (const frame of frames.splice(0)) frame(performance.now());
          await new Promise((done) => setTimeout(done, 0));
        });
    }

    const card = () => host.querySelector<HTMLElement>('.friends-activity')!;

    it("keeps that size in Home's first frame and draws the sessions just after it", async () => {
      await saveOnline(friendFeed(5));
      reopen();
      rememberSize(663);
      await api.savedStartupData(TODAY);
      await vi.waitFor(() => expect(api.saved.friendFeedNow()).not.toBeNull());
      fetchMock.mockImplementation(() => new Promise(() => undefined));
      const nextFrame = holdFrames();
      await render();
      // The first frame: the card at its final size, without sessions or a "Loading" line.
      expect(card().style.minHeight).toBe('663px');
      expect(card().getAttribute('aria-busy')).toBe('true');
      expect(sessions()).toBe(0);
      expect(host.textContent).not.toContain('Loading your friends');
      await nextFrame();
      expect(sessions()).toBe(5);
      expect(card().style.minHeight).toBe('');
      expect(card().hasAttribute('aria-busy')).toBe(false);
    });

    it('keeps that size while the copy is still being read', async () => {
      await saveOnline(friendFeed(5));
      reopen();
      rememberSize(663);
      let release!: () => void;
      const gate = new Promise<void>((done) => (release = done));
      const slow = new MemoryBackend();
      slow.values = new Map(memory.values);
      const get = slow.get.bind(slow);
      slow.get = async (key: string) => {
        if (key.endsWith('/api/sharing/feed')) await gate;
        return get(key);
      };
      replaceOfflineBackend(slow);
      fetchMock.mockImplementation(() => new Promise(() => undefined));
      const nextFrame = holdFrames();
      await render();
      await nextFrame();
      expect(card().style.minHeight).toBe('663px');
      expect(host.textContent).toContain('Loading your friends');
      await act(async () => release());
      await vi.waitFor(() => expect(sessions()).toBe(5));
      expect(card().style.minHeight).toBe('');
    });

    it("reads Home's own copies first; without a size the card's copy is read first", async () => {
      await saveOnline(friendFeed(5));
      const order = async (withSize: boolean) => {
        const reads: string[] = [];
        const next = new MemoryBackend();
        next.values = new Map(memory.values);
        const get = next.get.bind(next);
        next.get = async (key: string) => {
          reads.push(key);
          return get(key);
        };
        replaceOfflineBackend(next);
        localStorage.removeItem(friendsCardSizeKey('sample'));
        if (withSize) rememberSize(663);
        await api.savedStartupData(TODAY);
        await vi.waitFor(() => expect(reads).toContain('response:/api/sharing/feed'));
        return reads.indexOf('startup-data-v1') < reads.indexOf('response:/api/sharing/feed');
      };
      expect(await order(true)).toBe(true);
      expect(await order(false)).toBe(false);
    });

    it('is not used at another window width', async () => {
      await saveOnline(friendFeed(5));
      reopen();
      rememberSize(663, window.innerWidth + 100);
      await api.savedStartupData(TODAY);
      await vi.waitFor(() => expect(api.saved.friendFeedNow()).not.toBeNull());
      fetchMock.mockImplementation(() => new Promise(() => undefined));
      await render();
      expect(sessions()).toBe(5);
      expect(card().style.minHeight).toBe('');
    });

    function observeSizes() {
      const observed: { callback: ResizeObserverCallback; element: Element }[] = [];
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(private callback: ResizeObserverCallback) {}
          observe(element: Element) {
            observed.push({ callback: this.callback, element });
          }
          disconnect() {}
        },
      );
      return (height: number) => {
        const [{ callback, element }] = observed;
        Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
        callback([], {} as ResizeObserver);
      };
    }

    it('remembers the size the card has with the sessions a copy shows', async () => {
      const resize = observeSizes();
      fetchMock.mockResolvedValue(json(savedFriendFeed(friendFeed(5))));
      await render();
      await vi.waitFor(() => expect(sessions()).toBe(5));
      resize(640.4);
      expect(JSON.parse(localStorage.getItem(friendsCardSizeKey('sample'))!)).toEqual({
        width: window.innerWidth,
        height: 640,
      });
    });

    it('does not remember a size with a friend working out now', async () => {
      const resize = observeSizes();
      fetchMock.mockResolvedValue(json(friendFeed(5)));
      await render();
      await vi.waitFor(() => expect(host.textContent).toContain('Working out'));
      resize(700);
      expect(localStorage.getItem(friendsCardSizeKey('sample'))).toBeNull();
    });
  });
});
