// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import metadata from '../release.json';
import { App } from './App';
import { api } from './api';
import { announcedVersion } from './releaseMetadata';
import { UserContext, type UserSession } from './userContext';
import { localDateOf } from './utils';
import { readDashboardCache, writeDashboardCache } from './workoutCache';
import type { DashboardData, User } from './types';
import { reviewCardioWeek, reviewSet, reviewWorkout } from './weeklyReviewFixtures';

// A silent patch keeps announcing the release whose notes it ships.
const announced = announcedVersion(metadata);

vi.mock('./api', async (importOriginal) => {
  const original = await importOriginal<typeof import('./api')>();
  return {
    ...original,
    api: {
      ...original.api,
      workoutRevision: vi.fn().mockResolvedValue({ revision: 'initial' }),
      dashboard: vi.fn(),
      listExercises: vi.fn(),
      listWorkouts: vi.fn(),
      listBodyMeasurements: vi.fn(),
      listPersonalRecords: vi.fn(),
      getWorkoutTypeColors: vi.fn().mockResolvedValue({}),
      getAppNotices: vi.fn(),
      saveAppNotices: vi.fn(),
    },
    revisionAfterSave: vi.fn(() => null),
  };
});
vi.mock('./workoutCache', () => ({
  readDashboardCache: vi.fn().mockResolvedValue(null),
  writeDashboardCache: vi.fn().mockResolvedValue(undefined),
  readWorkoutCache: vi.fn().mockResolvedValue(null),
  writeWorkoutCache: vi.fn().mockResolvedValue(undefined),
}));

const lifter: User = {
  id: 'user-1',
  username: 'lifter',
  display_name: 'Lifter',
  is_admin: false,
  can_upload_videos: false,
  created_at: '2020-01-01T10:00:00Z',
};
let root: Root;
let container: HTMLDivElement;

async function mount(user: User = lifter) {
  const session: UserSession = {
    user,
    updateUser: vi.fn(),
    signOut: vi.fn(),
    accountDeleted: vi.fn(),
  };
  await act(async () =>
    root.render(
      <UserContext.Provider value={session}>
        <App />
      </UserContext.Provider>,
    ),
  );
  // Let the account's notices and the first data load settle.
  await settle(30);
}
const settle = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
/** Waits for a prompt's turn, which comes once Home has been left alone for a moment. */
async function until(check: () => boolean) {
  for (let tries = 0; tries < 200 && !check(); tries += 1) await settle(40);
}
const whatsNew = () => document.querySelector<HTMLDialogElement>('dialog.release-announcement');
const homeGuide = () => document.querySelector('.home-guide');

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'initial' });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  window.localStorage.clear();
  // The Home Screen guide is waiting its turn, as it is for an account new to this device.
  window.localStorage.setItem('gym-logger-home-screen-guide:user-1', 'waiting');
  window.history.replaceState(null, '', '#dashboard');
  vi.mocked(api.dashboard).mockResolvedValue({ recommendation: null } as unknown as DashboardData);
  vi.mocked(api.listExercises).mockResolvedValue([]);
  vi.mocked(api.listWorkouts).mockResolvedValue([]);
  vi.mocked(api.listBodyMeasurements).mockResolvedValue([]);
  vi.mocked(api.listPersonalRecords).mockResolvedValue([]);
  vi.mocked(api.getAppNotices).mockResolvedValue({ release_seen: null, weekly_review_seen: null });
  vi.mocked(api.saveAppNotices).mockResolvedValue({ release_seen: null, weekly_review_seen: null });
  vi.mocked(readDashboardCache).mockResolvedValue(null);
  vi.mocked(writeDashboardCache).mockResolvedValue(undefined);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('leaves Data & connections by its arrow while the CSV guide is open there', async () => {
  window.localStorage.setItem('gym-logger-app-guide:user-1', 'import');
  await mount();
  const button = (label: string) =>
    [...document.querySelectorAll('button')].find(
      (item) => (item.getAttribute('aria-label') ?? item.textContent?.trim()) === label,
    )!;
  await vi.waitFor(() => expect(button('Import or export')).toBeDefined(), 5000);
  await act(async () => button('Import or export').click());
  const title = () => container.querySelector('.overlay-header-copy strong')?.textContent;
  await vi.waitFor(() => expect(title()).toBe('Data & connections'));
  await act(async () => button('All settings').click());
  await vi.waitFor(() => expect(title()).toBe('Settings'));
  // Whatever the app draws next must not open the page again.
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(title()).toBe('Settings');
});

it('puts the update arrow beside Close and leaves Got it as the only footer action', async () => {
  await mount();
  await until(() => whatsNew() !== null);
  const dialog = whatsNew()!;
  const check = dialog.querySelector('header button[aria-label="Check for updates"]')!;
  expect(check.querySelector('svg')).not.toBeNull();
  expect(check.textContent).toBe('');
  expect(check.nextElementSibling).toBe(dialog.querySelector('.popup-dialog-close'));
  expect(dialog.querySelector('footer')?.textContent).toBe('Got it');
}, 30_000);

it('opens one prompt per visit: What’s new first, the Home Screen guide on a later visit', async () => {
  await mount();
  await until(() => whatsNew() !== null);
  expect(whatsNew()?.open).toBe(true);
  expect(homeGuide()).toBeNull();

  await act(async () =>
    whatsNew()!.querySelector<HTMLButtonElement>('.popup-dialog-close')!.click(),
  );
  expect(whatsNew()).toBeNull();
  // Nothing follows it this visit, and the dismissal is recorded for the account.
  await settle(1000);
  expect(homeGuide()).toBeNull();
  expect(api.saveAppNotices).toHaveBeenCalledWith({ release_seen: announced });

  // The next visit: What's new is done, so the guide takes its turn.
  await act(async () => root.unmount());
  root = createRoot(container);
  await mount();
  await until(() => homeGuide() !== null);
  expect(whatsNew()).toBeNull();
  expect(homeGuide()).not.toBeNull();
}, 30_000);

it('skips What’s new when the account dismissed it on another device', async () => {
  vi.mocked(api.getAppNotices).mockResolvedValue({
    release_seen: announced,
    weekly_review_seen: null,
  });
  await mount();
  await until(() => homeGuide() !== null);
  expect(whatsNew()).toBeNull();
  expect(homeGuide()).not.toBeNull();
}, 30_000);

it('skips What’s new for an account created after the release', async () => {
  await mount({ ...lifter, created_at: `${metadata.date}T12:00:00Z` });
  await until(() => homeGuide() !== null);
  expect(whatsNew()).toBeNull();
}, 30_000);

it.each([
  ['opens the weekly review once Home has all its figures', true],
  ['keeps the weekly review back while a part of Home could not be loaded', false],
])(
  '%s',
  async (_name, loaded) => {
    const day = (daysAgo: number) => {
      const date = new Date();
      date.setDate(date.getDate() - ((date.getDay() + 6) % 7) - daysAgo);
      return localDateOf(date.toISOString());
    };
    vi.mocked(api.getAppNotices).mockResolvedValue({
      release_seen: announced,
      weekly_review_seen: null,
    });
    vi.mocked(api.dashboard).mockResolvedValue({
      recommendation: null,
      weekly_sets: { week_start: day(0), week_end: day(-6), muscle_groups: [] },
      cardio_weeks: [reviewCardioWeek(day(0), 0, {}), reviewCardioWeek(day(7), 0, {})],
    } as unknown as DashboardData);
    vi.mocked(api.listWorkouts).mockResolvedValue([
      reviewWorkout('last', day(6), [reviewSet(100, 5)]),
    ]);
    if (!loaded) vi.mocked(api.listPersonalRecords).mockRejectedValue(new Error('No answer'));
    // Only the review is waiting.
    window.localStorage.removeItem('gym-logger-home-screen-guide:user-1');
    await mount();
    const review = () => document.querySelector('dialog.weekly-review-popup');
    if (loaded) await until(() => review() !== null);
    else await settle(2500);
    expect(review() !== null).toBe(loaded);
  },
  30_000,
);
