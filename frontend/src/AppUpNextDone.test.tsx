// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, ApiError } from './api';
import { App } from './App';
import { finishedCardioSession } from './cardioWorkout';
import { rememberUser } from './deviceAccount';
import {
  addFinishedWorkout,
  readFinishedWorkouts,
  type FinishedWorkout,
} from './finishedWorkoutQueue';
import { defaultHomeLayout } from './homeLayout';
import { clearOffline, replaceOfflineBackend, type OfflineBackend } from './offlineStore';
import { pendingWorkoutPreview } from './pendingWorkoutPreview';
import { ToastProvider } from './Toast';
import { addDays } from './trainingSummary';
import type { DashboardData, Exercise, TrackedWorkout, TrainingSplit, User } from './types';
import { UserContext } from './userContext';
import { localDate } from './utils';
import { readDashboardCache } from './workoutCache';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';

// Home never offers the split day whose workout was just finished, although Up next is still as
// the server last sent it: without signal, after the app is opened again, and until it has synced.

vi.mock('./workoutCache', () => ({
  readDashboardCache: vi.fn(),
  writeDashboardCache: vi.fn().mockResolvedValue(undefined),
  readWorkoutCache: vi.fn().mockResolvedValue(null),
  writeWorkoutCache: vi.fn().mockResolvedValue(undefined),
}));

const account = { id: 'member-1', username: 'member', display_name: 'Sample Member' } as User;
const bench: Exercise = {
  id: 'bench',
  name: 'Barbell Bench Press',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Pectorals',
  equipment: 'Barbell',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
  muscle_set_credits: [],
};
const split: TrainingSplit = {
  name: 'Upper / Lower',
  enabled: true,
  start_date: '2026-01-01',
  steps: [{ workout_type_id: 'upper' }, { workout_type_id: 'lower' }],
  next_step: 0,
  next_date: localDate(),
};
/** The server's figures, with `day` as the split's next day. */
const dashboardNaming = (day: 'upper' | 'lower') =>
  ({
    workouts_this_week: 0,
    recommendation: {
      category: day,
      session_name: `${day} workout`,
      rotation_next: day,
      reason: '',
      muscle_frequency: [],
      workout_type: DEFAULT_WORKOUT_TYPES.find((type) => type.id === day),
      scheduled_date: localDate(),
      split_name: split.name,
    },
    training_split: { ...split, next_step: day === 'upper' ? 0 : 1 },
    heatmap: [],
    weekly_days: [],
    recent_workouts: [],
  }) as unknown as DashboardData;

/** An upper body workout finished on this device and waiting to be sent. */
function finishedUpper(date = localDate()): FinishedWorkout {
  const session = finishedCardioSession(
    {
      session_date: date,
      exercise_id: bench.id,
      activity_type: 'Upper',
      duration_minutes: 50,
      intensity: null,
      zone: null,
      qualifies_zone2: false,
      notes: null,
    },
    { userId: account.id, sessionId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', now: Date.now() },
  );
  const payload = session.pendingSave.payload;
  return {
    ...session,
    category: 'upper',
    pendingSave: { ...session.pendingSave, payload: { ...payload, category: 'upper' } },
  };
}

class MemoryBackend implements OfflineBackend {
  values = new Map<string, unknown>();
  get = async (key: string) => this.values.get(key);
  put = async (key: string, value: unknown) => void this.values.set(key, value);
  delete = async (keys: string[]) => keys.forEach((key) => this.values.delete(key));
  clear = async () => this.values.clear();
}

let root: Root;
let host: HTMLDivElement;
let online: boolean;

function setOnline(next: boolean) {
  online = next;
  const unreachable = new TypeError('Failed to fetch');
  if (online) return;
  vi.mocked(api.workoutRevision).mockRejectedValue(unreachable);
  vi.mocked(api.dashboard).mockRejectedValue(unreachable);
  vi.mocked(api.listWorkouts).mockRejectedValue(unreachable);
  vi.mocked(api.createWorkout).mockRejectedValue(unreachable);
}

async function open() {
  window.history.replaceState(null, '', '#dashboard');
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root.render(
      <UserContext.Provider
        value={{ user: account, updateUser: vi.fn(), signOut: vi.fn(), accountDeleted: vi.fn() }}
      >
        <ToastProvider>
          <App />
        </ToastProvider>
      </UserContext.Provider>,
    ),
  );
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
}
async function close() {
  await act(async () => root.unmount());
  host.remove();
}
const card = () => host.querySelector('.next-session')!;
const upNextInMenu = () => host.querySelector('.start-menu-option[aria-label^="Up next"]');

beforeEach(() => {
  replaceOfflineBackend(new MemoryBackend());
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  window.localStorage.clear();
  window.sessionStorage.clear();
  rememberUser(account);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}', { status: 404 })),
  );
  vi.mocked(readDashboardCache).mockResolvedValue(dashboardNaming('upper'));
  vi.spyOn(api, 'getHomeLayout').mockResolvedValue(defaultHomeLayout());
  vi.spyOn(api, 'savedStartupData').mockResolvedValue({
    exercises: [bench],
    workouts: [],
    personalRecords: [],
    measurements: [],
    revision: 'rev-1',
    dashboardDate: localDate(),
  });
  vi.spyOn(api, 'rememberStartupData').mockResolvedValue(undefined);
  vi.spyOn(api, 'workoutRevision').mockResolvedValue({ revision: 'rev-1' });
  vi.spyOn(api, 'dashboard').mockResolvedValue(dashboardNaming('upper'));
  vi.spyOn(api, 'listWorkouts').mockResolvedValue([]);
  vi.spyOn(api, 'listExercises').mockResolvedValue([bench]);
  vi.spyOn(api, 'listBodyMeasurements').mockResolvedValue([]);
  vi.spyOn(api, 'listPersonalRecords').mockResolvedValue([]);
  vi.spyOn(api, 'exerciseLibrary').mockResolvedValue([]);
  vi.spyOn(api, 'getWorkoutTypes').mockResolvedValue(DEFAULT_WORKOUT_TYPES);
  vi.spyOn(api, 'getTrainingPreferences').mockResolvedValue({
    preferred_weight_unit: 'kg',
    week_start: 'monday',
    zone2_goal_minutes: 150,
    weekly_muscle_set_goal: 10,
  });
  vi.spyOn(api.trainingBlocks, 'get').mockResolvedValue({ blocks: [] });
  vi.spyOn(api, 'createWorkout');
  setOnline(true);
});

afterEach(async () => {
  await close();
  await clearOffline();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('offers the day while it is still to be done', async () => {
  await open();
  expect(card().textContent).toContain('Up next');
  expect(card().textContent).toContain('Upper body day');
  expect(upNextInMenu()).not.toBeNull();
});

it('shows a day finished without signal as done, also after opening the app again', async () => {
  setOnline(false);
  expect(addFinishedWorkout(finishedUpper())).toBe(true);
  for (let visit = 0; visit < 2; visit += 1) {
    await open();
    expect(card().textContent).toContain('Done today');
    expect(card().textContent).toContain('Upper body day');
    expect(card().textContent).toContain('Your next workout shows once this syncs.');
    expect(card().textContent).not.toContain('Skip');
    expect(
      [...card().querySelectorAll('.next-session-actions button')].map((item) => item.textContent),
    ).toEqual(['Start another workout']);
    expect(upNextInMenu()).toBeNull();
    if (!visit) await close();
  }
  await close();

  // Back online it is sent, and the split's next day takes its place.
  setOnline(true);
  vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'rev-2' });
  vi.mocked(api.dashboard).mockResolvedValue(dashboardNaming('lower'));
  vi.mocked(api.createWorkout).mockImplementation(async (payload) => ({
    ...(pendingWorkoutPreview(
      { userId: account.id, finishedAt: Date.now(), workoutId: null, payload },
      [bench],
      [],
    ) as TrackedWorkout),
    id: 'saved-upper',
    revision: 1,
  }));
  await open();
  await vi.waitFor(() => expect(card().textContent).toContain('Lower body day'), 5_000);
  expect(card().textContent).toContain('Up next');
  expect(readFinishedWorkouts()).toEqual([]);
  expect(upNextInMenu()).not.toBeNull();
});

it('offers the day again when the server refused its workout', async () => {
  vi.mocked(api.createWorkout).mockRejectedValue(new ApiError('Not accepted', 'invalid', 422));
  addFinishedWorkout(finishedUpper());
  await open();
  await vi.waitFor(() => expect(card().textContent).toContain('Up next'), 5_000);
  expect(readFinishedWorkouts()).toHaveLength(1);
});

it('moves a By date split on by itself after a night without signal', async () => {
  const yesterday = addDays(localDate(), -1);
  const kept = dashboardNaming('upper');
  vi.mocked(readDashboardCache).mockResolvedValue({
    ...kept,
    recommendation: { ...kept.recommendation!, scheduled_date: yesterday },
    training_split: { ...split, progression: 'calendar', start_date: yesterday, next_step: null },
  });
  setOnline(false);
  addFinishedWorkout(finishedUpper(yesterday));
  await open();
  expect(readFinishedWorkouts()).toHaveLength(1);
  expect(card().textContent).toContain('Up next');
  expect(card().textContent).toContain('Lower body day');
  expect(card().textContent).not.toContain('Done');
  expect(upNextInMenu()?.getAttribute('aria-label')).toContain('Lower body day');
});
