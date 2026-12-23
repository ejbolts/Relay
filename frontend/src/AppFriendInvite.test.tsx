// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { api } from './api';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';
import {
  readDashboardCache,
  readWorkoutCache,
  writeDashboardCache,
  writeWorkoutCache,
} from './workoutCache';
import { openFriendInvite, pendingFriendInvite } from './friendInvite';
import type { DashboardData, FriendStatus, SharedProfile, TrackedWorkout, User } from './types';
import { UserContext, type UserSession } from './userContext';

vi.mock('./workoutCache', () => ({
  readDashboardCache: vi.fn().mockResolvedValue(null),
  writeDashboardCache: vi.fn().mockResolvedValue(undefined),
  readWorkoutCache: vi.fn().mockResolvedValue(null),
  writeWorkoutCache: vi.fn().mockResolvedValue(undefined),
}));

const account: User = {
  id: 'viewer-1',
  username: 'new_member',
  display_name: 'New Member',
  is_admin: false,
  can_upload_videos: true,
  created_at: '2026-10-29T10:00:00Z',
};
const inviterId = 'd7131000-7937-40be-b8ee-8b02800f5a36';
const inviter = {
  id: inviterId,
  display_name: 'Sam Rivera',
  profile_photo_url: null,
  member_since: '2026-01-04',
  visibility: 'followers',
  is_you: false,
  friend_status: 'none',
  can_view: false,
  workout_count: null,
  recent_workout_count: null,
  last_workout_date: null,
  shares: { notes: false, body_weight: false, goals: false, machine_photos: false },
  body_weight: null,
  goals: null,
  cardio_sessions: null,
} as unknown as SharedProfile;

let root: Root;
let host: HTMLDivElement;
// The server's friendship state between the signed-in member and the inviter.
let friendStatus: FriendStatus;

beforeEach(() => {
  vi.mocked(readDashboardCache).mockResolvedValue(null);
  vi.mocked(readWorkoutCache).mockResolvedValue(null);
  vi.mocked(writeDashboardCache).mockResolvedValue(undefined);
  vi.mocked(writeWorkoutCache).mockResolvedValue(undefined);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.localStorage.setItem('gym-logger-reduce-motion', 'reduced');
  vi.spyOn(api, 'workoutRevision').mockResolvedValue({ revision: 'initial' });
  vi.spyOn(api, 'dashboard').mockResolvedValue({
    recommendation: null,
    heatmap: [],
  } as unknown as DashboardData);
  vi.spyOn(api, 'listExercises').mockResolvedValue([]);
  vi.spyOn(api, 'listWorkouts').mockResolvedValue([]);
  vi.spyOn(api, 'listBodyMeasurements').mockResolvedValue([]);
  vi.spyOn(api, 'listPersonalRecords').mockResolvedValue([]);
  vi.spyOn(api, 'getWorkoutTypes').mockResolvedValue(DEFAULT_WORKOUT_TYPES);
  vi.spyOn(api, 'getTrainingPreferences').mockResolvedValue({
    preferred_weight_unit: 'kg',
    week_start: 'monday',
    zone2_goal_minutes: 150,
    weekly_muscle_set_goal: 10,
  });
  friendStatus = 'none';
  vi.spyOn(api.sharing, 'profile').mockImplementation(async (id) =>
    id === inviterId
      ? { ...inviter, friend_status: friendStatus, can_view: friendStatus === 'friends' }
      : Promise.reject(new Error('unexpected profile')),
  );
  vi.spyOn(api.sharing, 'workouts').mockResolvedValue({
    workouts: [],
    personal_records: [],
    total: 0,
  });
  vi.spyOn(api.sharing, 'workoutFilters').mockResolvedValue({ exercises: [], machines: [] });
  vi.spyOn(api.sharing, 'addFriend').mockImplementation(async () => {
    friendStatus = friendStatus === 'incoming' ? 'friends' : 'outgoing';
    return { status: friendStatus };
  });
  vi.spyOn(api.sharing, 'removeFriend').mockImplementation(async () => {
    friendStatus = 'none';
  });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openLink(hash: string, strict = false) {
  window.history.replaceState(null, '', hash);
  const session: UserSession = {
    user: account,
    updateUser: vi.fn(),
    signOut: vi.fn(),
    accountDeleted: vi.fn(),
  };
  await act(async () =>
    root.render(
      strict ? (
        <StrictMode>
          <UserContext.Provider value={session}>
            <App />
          </UserContext.Provider>
        </StrictMode>
      ) : (
        <UserContext.Provider value={session}>
          <App />
        </UserContext.Provider>
      ),
    ),
  );
}

const toast = () =>
  document
    .querySelector('.toast [aria-label="Dismiss friend request notification"]')
    ?.closest('.toast') ?? null;
const buttonNamed = (name: string) =>
  [...document.querySelectorAll('button')].find((button) => button.textContent === name);

it('opens a Social workout expanded and outlined in the whole history, with no filter set', async () => {
  friendStatus = 'friends';
  Element.prototype.scrollIntoView = vi.fn();
  const workout: TrackedWorkout = {
    id: 'linked-workout',
    name: 'Upper body',
    workout_date: '2026-08-01',
    category: 'upper',
    notes: 'Sample session',
    duration_minutes: 48,
    start_time: null,
    end_time: null,
    is_sample: false,
    created_at: '2026-08-01T12:00:00Z',
    updated_at: '2026-08-01T12:00:00Z',
    movements: [],
  };
  vi.spyOn(api.sharing, 'friends').mockResolvedValue({
    friends: [
      {
        id: inviterId,
        display_name: inviter.display_name,
        profile_photo_url: null,
        since: '2026-01-01',
        latest: { workout, reactions: { counts: [], yours: null } },
        recent_workout_count: 4,
        training_dates: [],
      },
    ],
    requests: [],
    sent: [],
    blocked: [],
  });
  vi.spyOn(api.sharing, 'workoutFilters').mockResolvedValue({ exercises: [], machines: [] });
  vi.mocked(api.sharing.workouts).mockImplementation(async (_id, offset) => ({
    workouts: offset === 0 ? [{ ...workout, id: 'newer', name: 'Other session' }] : [workout],
    personal_records: [],
    total: 2,
  }));
  vi.spyOn(api.sharing, 'timeline').mockResolvedValue({
    items: [
      {
        member: {
          id: inviterId,
          display_name: inviter.display_name,
          profile_photo_url: null,
          is_you: false,
        },
        workout,
        reactions: { counts: [], yours: null, comment_count: 0 },
        record_count: 0,
      },
    ],
    has_more: false,
  });
  await openLink('/#social');
  await act(async () => host.querySelector<HTMLButtonElement>('.feed-card-title')!.click());
  await act(async () => new Promise((resolve) => window.setTimeout(resolve, 80)));
  expect(api.sharing.workouts).toHaveBeenCalledWith(
    inviterId,
    0,
    10,
    expect.objectContaining({ start_date: '', end_date: '' }),
  );
  // It is past the first page, so older workouts are read, in longer pages, until it loads.
  expect(api.sharing.workouts).toHaveBeenCalledWith(inviterId, 1, 50, expect.anything());
  expect(host.querySelector('button[aria-label="Filter workouts"]')).not.toBeNull();
  const summary = document.activeElement as HTMLButtonElement;
  expect(summary.className).toContain('history-card-summary');
  expect(summary.textContent).toContain('Upper body');
  expect(summary.getAttribute('aria-expanded')).toBe('true');
  expect(summary.closest('article')?.querySelector('.history-detail')).not.toBeNull();
  expect(summary.closest('article')?.classList).toContain('is-linked');
  // The rest of their history is there too, neither opened nor outlined.
  expect(host.querySelectorAll('.shared-workout-pages .history-card')).toHaveLength(2);
  expect(host.querySelectorAll('.is-linked, .history-card.open')).toHaveLength(1);
  expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({
    behavior: 'instant',
    block: 'start',
  });
});

it('sends the inviter a friend request once signed in, with Undo', async () => {
  // Captured before sign-in, as main.tsx does when the QR code's link opens.
  window.sessionStorage.setItem('relay.pendingFriendInvite', inviterId);
  // Strict mode loads the profile twice; the request must still be sent only once.
  await openLink('/', true);

  expect(window.location.hash).toBe('#shared-profile');
  expect(api.sharing.addFriend).toHaveBeenCalledOnce();
  expect(api.sharing.addFriend).toHaveBeenCalledWith(inviterId);
  expect(host.querySelector('.overlay-header-copy')?.textContent).toContain('Sam Rivera');
  expect(toast()?.textContent).toContain('Friend request sent to Sam Rivera');
  expect(host.querySelector('.shared-profile-screen h2')?.textContent).toBe('Friend request sent');
  expect(buttonNamed('Add friend')).toBeUndefined();
  // Used once: a reload or a later visit opens the app normally.
  expect(pendingFriendInvite()).toBeNull();

  await act(async () => buttonNamed('Undo')!.click());
  expect(api.sharing.removeFriend).toHaveBeenCalledWith(inviterId);
  expect(toast()).toBeNull();
  expect(buttonNamed('Add friend')).toBeDefined();
  expect(api.sharing.addFriend).toHaveBeenCalledOnce();
});

it.each(['', '&invite=sample-code'])(
  'sends the request from a link scanned while the app is already open (%s)',
  async (registration) => {
    await openLink('/#dashboard');
    await act(async () => {
      window.history.replaceState(window.history.state, '', `/#friend=${inviterId}${registration}`);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });

    expect(window.location.hash).toBe('#shared-profile');
    expect(api.sharing.addFriend).toHaveBeenCalledWith(inviterId);
    expect(toast()?.textContent).toContain('Friend request sent to Sam Rivera');
  },
);

it('sends the request for a code scanned inside the app', async () => {
  await openLink('/#social');
  await act(async () => openFriendInvite(inviterId));

  expect(window.location.hash).toBe('#shared-profile');
  expect(api.sharing.addFriend).toHaveBeenCalledWith(inviterId);
  expect(toast()?.textContent).toContain('Friend request sent to Sam Rivera');
  expect(pendingFriendInvite()).toBeNull();
});

it('accepts their request when the inviter already asked you', async () => {
  friendStatus = 'incoming';
  window.sessionStorage.setItem('relay.pendingFriendInvite', inviterId);
  await openLink('/');

  expect(toast()?.textContent).toContain('You and Sam Rivera are now friends');
  expect(buttonNamed('Undo')).toBeUndefined();
  expect(api.sharing.workouts).toHaveBeenCalled();
});

it('leaves existing friends and sent requests as they are', async () => {
  friendStatus = 'friends';
  window.sessionStorage.setItem('relay.pendingFriendInvite', inviterId);
  await openLink('/');

  expect(window.location.hash).toBe('#shared-profile');
  expect(api.sharing.addFriend).not.toHaveBeenCalled();
  expect(toast()).toBeNull();
});

it('falls back to Add friend when the request cannot be sent', async () => {
  vi.mocked(api.sharing.addFriend).mockRejectedValue(new Error('offline'));
  window.sessionStorage.setItem('relay.pendingFriendInvite', inviterId);
  await openLink('/');

  expect(toast()?.textContent).toContain('Could not send the friend request');
  expect(toast()?.getAttribute('data-variant')).toBe('warning');
  expect(buttonNamed('Add friend')).toBeDefined();
});

it('opens your own profile when you scan your own code', async () => {
  window.sessionStorage.setItem('relay.pendingFriendInvite', account.id);
  vi.mocked(api.sharing.profile).mockResolvedValue({
    ...inviter,
    id: account.id,
    display_name: account.display_name,
    is_you: true,
    can_view: true,
  });
  await openLink('/');

  expect(window.location.hash).toBe('#profile');
  expect(api.sharing.addFriend).not.toHaveBeenCalled();
});
