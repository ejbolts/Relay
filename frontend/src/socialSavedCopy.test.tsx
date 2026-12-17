// @vitest-environment jsdom
import { act } from 'react';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { reportServerReached, resetConnectionStatus } from './connectionStatus';
import { LAST_USER_KEY } from './deviceAccount';
import { replaceOfflineBackend, type OfflineBackend } from './offlineStore';
import { SocialFeed } from './SocialFeed';
import { savedFriendConnections, savedTimelinePages } from './socialSavedCopy';
import { createToastRoot } from './toastTestUtils';
import type { FriendActivity, FriendConnections, Timeline, TrackedWorkout } from './types';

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
