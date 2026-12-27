// @vitest-environment jsdom
import { act, createElement, useSyncExternalStore, type ComponentProps } from 'react';
import { type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { SHEET_CLOSE_MS } from './PopupDialog';
import { api } from './api';
import { createToastRoot, toastButton, toastText } from './toastTestUtils';
import type {
  DashboardData,
  Exercise,
  PersonalRecord,
  ProfileUnlock,
  TrackedWorkout,
  User,
  WorkoutInput,
} from './types';
import { UserContext, type UserSession } from './userContext';
import { writeActiveWorkoutDraft, type ActiveWorkoutDraft } from './workoutDraft';
import { createWorkoutSet } from './workoutSets';

vi.mock('./api', async (importOriginal) => {
  const original = await importOriginal<typeof import('./api')>();
  return {
    ...original,
    api: {
      ...original.api,
      workoutRevision: vi.fn(),
      dashboard: vi.fn(),
      listExercises: vi.fn(),
      listWorkouts: vi.fn(),
      listBodyMeasurements: vi.fn(),
      listPersonalRecords: vi.fn(),
      getWorkoutTypeColors: vi.fn(),
      listMachinePhotos: vi.fn(),
      lastUsedMachinePhotos: vi.fn(),
      getAppNotices: vi.fn(),
      saveAppNotices: vi.fn(),
      createWorkout: vi.fn(),
      profileUnlocks: vi.fn(),
      markUnlocksSeen: vi.fn(),
    },
    revisionAfterSave: vi.fn(() => 'saved'),
  };
});
/** Whether the profile's code is in; a test can hold it back, as a slow line does. */
const profileCode = vi.hoisted(() => {
  let loaded = true;
  const listeners = new Set<() => void>();
  return {
    loaded: () => loaded,
    set: (next: boolean) => {
      loaded = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
});
vi.mock('./lazyScreens', async (importOriginal) => {
  const original = await importOriginal<typeof import('./lazyScreens')>();
  function ProfileScreen(props: ComponentProps<typeof original.ProfileScreen>) {
    const loaded = useSyncExternalStore(profileCode.subscribe, profileCode.loaded);
    return loaded ? createElement(original.ProfileScreen, props) : null;
  }
  return { ...original, ProfileScreen };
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
const bench: Exercise = {
  id: 'bench',
  name: 'Bench press',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest',
  equipment: 'Barbell',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
};
const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

let root: Root;
let container: HTMLDivElement;
let rewards: ProfileUnlock[];
/** Lets the finished workout reach the server. */
let send: () => void;

const settle = (ms = 40) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
/** Waits for something that follows a request or a short delay, however slow the machine is. */
async function until(check: () => boolean) {
  for (let tries = 0; tries < 200 && !check(); tries += 1) await settle();
}
const asked = () => vi.mocked(api.profileUnlocks).mock.calls.length;
const click = (target: Element | null | undefined) =>
  act(async () => (target as HTMLElement).click());
const popup = () => document.querySelector<HTMLDialogElement>('.finished-workout-popup');
const reward = () => document.querySelector<HTMLDialogElement>('dialog.unlock-spotlight');

const session: UserSession = {
  user: lifter,
  updateUser: vi.fn(),
  signOut: vi.fn(),
  accountDeleted: vi.fn(),
};

const tabButton = (name: string) =>
  [...container.querySelectorAll('.app-tab-navigation .app-tab')].find((item) =>
    item.textContent?.includes(name),
  );

/** Opens the app in a live workout with every set ticked, and finishes it. */
async function finishWorkout() {
  const startedAt = Date.now() - 30 * 60_000;
  const draft: ActiveWorkoutDraft = {
    version: 1,
    startedAt,
    updatedAt: startedAt,
    lastActiveAt: startedAt,
    inactiveFinishAt: startedAt + 3 * 60 * 60 * 1000,
    name: 'Push workout',
    workoutDate: today(),
    category: 'push',
    notes: '',
    movements: [
      {
        key: 'movement-0',
        exerciseId: bench.id,
        notes: '',
        machinePhotoIds: [],
        supersetKey: null,
        isComplete: false,
        sets: [
          {
            ...createWorkoutSet('strength', undefined, false),
            key: 'set-0',
            reps: 8,
            weight_kg: 80,
            rest_seconds: 0,
            completed: true,
          },
        ],
      },
    ],
  };
  writeActiveWorkoutDraft(draft);
  await act(async () =>
    root.render(
      <UserContext.Provider value={session}>
        <App />
      </UserContext.Provider>,
    ),
  );
  await settle();
  await click(container.querySelector('[aria-label="Finish workout"]'));
  const confirm = document.querySelector('.workout-finish-actions .popup-primary-action');
  if (confirm) await click(confirm);
}

async function closeFinishPopup() {
  await click(
    [...popup()!.querySelectorAll('button')].find((item) => item.textContent?.trim() === 'Done'),
  );
  await settle(SHEET_CLOSE_MS + 20);
  expect(popup()).toBeNull();
}

beforeEach(() => {
  vi.clearAllMocks();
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
  profileCode.set(true);
  window.localStorage.setItem('gym-logger-home-screen-guide:user-1', 'done');
  window.history.replaceState(null, '', '#log');

  let created: TrackedWorkout | null = null;
  rewards = [];
  vi.mocked(api.workoutRevision).mockImplementation(async () => ({
    revision: created ? 'saved' : 'initial',
  }));
  vi.mocked(api.dashboard).mockResolvedValue({ recommendation: null } as unknown as DashboardData);
  vi.mocked(api.listExercises).mockResolvedValue([bench]);
  vi.mocked(api.listWorkouts).mockImplementation(async () => (created ? [created] : []));
  vi.mocked(api.listBodyMeasurements).mockResolvedValue([]);
  vi.mocked(api.getWorkoutTypeColors).mockResolvedValue(
    {} as Awaited<ReturnType<typeof api.getWorkoutTypeColors>>,
  );
  vi.mocked(api.listMachinePhotos).mockResolvedValue([]);
  vi.mocked(api.lastUsedMachinePhotos).mockResolvedValue([]);
  const notices = { release_seen: '99.0.0', weekly_review_seen: today() };
  vi.mocked(api.getAppNotices).mockResolvedValue(notices);
  vi.mocked(api.saveAppNotices).mockResolvedValue(notices);
  const reached = new Promise<void>((resolve) => (send = resolve));
  vi.mocked(api.createWorkout).mockImplementation(async (payload: WorkoutInput) => {
    await reached;
    created = {
      id: 'saved-workout',
      name: payload.name,
      workout_date: payload.workout_date,
      category: payload.category,
      client_session_id: payload.client_session_id,
      notes: null,
      duration_minutes: payload.duration_minutes,
      start_time: null,
      end_time: null,
      is_sample: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      movements: [],
    } as unknown as TrackedWorkout;
    rewards = ['First Steps', 'Early Bird', 'Night Shift'].map((name) => ({
      kind: 'border',
      key: name.toLowerCase().replace(' ', '-'),
      name,
      requirement: 'Do the thing',
      unlocked_on: today(),
      rarity: 'common',
      family: null,
      tier: null,
    }));
    return created;
  });
  vi.mocked(api.listPersonalRecords).mockImplementation(async (filter) =>
    filter?.workoutId === 'saved-workout'
      ? [
          {
            id: 'pr-1',
            exercise_id: bench.id,
            exercise_name: 'Bench press',
            workout_id: 'saved-workout',
            record_type: 'weight',
            scope: 'all_time',
            value: 80,
            weight_kg: 80,
            bodyweight_kg: null,
          } as unknown as PersonalRecord,
        ]
      : [],
  );
  vi.mocked(api.profileUnlocks).mockImplementation(async () => ({ unlocks: rewards }));
  vi.mocked(api.markUnlocksSeen).mockImplementation(async () => {
    rewards = [];
  });
  container = document.createElement('div');
  document.body.append(container);
  root = createToastRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Closes the first of three rewards after a finished workout, which leaves the message with Open. */
async function closeFirstReward() {
  await finishWorkout();
  send();
  await until(() => popup()?.querySelector('.finished-workout-records') != null);
  await closeFinishPopup();
  await until(() => reward() !== null);
  await click(reward()!.querySelector('.popup-dialog-close'));
  await until(() => toastText() !== null);
}

it('leaves the Collection closed when another tab is opened before the profile has loaded', async () => {
  profileCode.set(false);
  await closeFirstReward();
  await click(toastButton('Open'));
  expect(window.location.hash).toBe('#profile');
  await click(tabButton('Home'));
  expect(window.location.hash).toBe('#dashboard');
  await act(async () => profileCode.set(true));
  await until(() => document.querySelector('.profile-identity') !== null);
  await settle(200);
  expect(document.querySelector('dialog.border-picker')).toBeNull();
}, 30_000);

it('asks for rewards behind the finish pop-up, and opens the Collection on what was not shown', async () => {
  await finishWorkout();
  // Opening the app asked once. The workout has not been sent yet, so nothing more to ask about.
  await until(() => asked() > 0);
  await settle(800);
  expect(asked()).toBe(1);
  send();
  await until(() => asked() > 1);
  await settle();
  expect(asked()).toBe(2);
  expect(popup()).not.toBeNull();
  expect(reward()).toBeNull();

  await closeFinishPopup();
  await until(() => reward() !== null);
  expect(reward()?.querySelector('.unlock-count')?.textContent).toBe('1 of 3');
  // The answer it already had was enough.
  expect(asked()).toBe(2);

  await click(reward()!.querySelector('.popup-dialog-close'));
  await until(() => toastText() !== null);
  expect(reward()).toBeNull();
  expect(api.markUnlocksSeen).toHaveBeenCalledTimes(1);
  expect(toastText()).toBe('2 more rewards in\u00a0your\u00a0Collection');

  await click(toastButton('Open'));
  await until(() => document.querySelector('dialog.border-picker') !== null);
  expect(window.location.hash).toBe('#profile');
  expect(document.querySelector('dialog.border-picker')).not.toBeNull();
  expect(toastText()).toBeNull();
}, 30_000);

it('shows new records before the rewards when a workout is sent after its pop-up has closed', async () => {
  await finishWorkout();
  await closeFinishPopup();
  await until(() => asked() > 0);
  send();
  await until(() => toastText() !== null && asked() > 1);
  // The rewards are in, and wait for the records' toast rather than opening under it.
  await settle(800);
  expect(toastText()).toContain('Bench press');
  expect(reward()).toBeNull();

  await click(toastButton('Close personal record summary'));
  await until(() => reward() !== null);
  expect(reward()).not.toBeNull();
  expect(toastText()).toBeNull();
}, 30_000);

it('holds back records that arrive during a reward until it has closed', async () => {
  let answer: () => void = () => undefined;
  const answered = new Promise<void>((resolve) => (answer = resolve));
  const list = vi.mocked(api.listPersonalRecords).getMockImplementation()!;
  vi.mocked(api.listPersonalRecords).mockImplementation(async (filter) => {
    if (filter?.workoutId) await answered;
    return list(filter);
  });
  await finishWorkout();
  await closeFinishPopup();
  send();
  await until(() => reward() !== null);
  answer();
  await settle(200);
  expect(reward()).not.toBeNull();
  expect(toastText()).toBeNull();

  // Then one message after the other, the records first.
  await click(reward()!.querySelector('.popup-dialog-close'));
  await until(() => toastText() !== null);
  expect(toastText()).toContain('Bench press');
  await click(toastButton('Close personal record summary'));
  await until(() => toastText() !== null);
  expect(toastText()).toBe('2 more rewards in\u00a0your\u00a0Collection');
}, 30_000);
