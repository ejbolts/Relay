// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, type SavedStartupData } from './api';
import { App } from './App';
import { finishedCardioSession } from './cardioWorkout';
import { reportSavedDataUsed } from './connectionStatus';
import { readConfirmedSaves } from './confirmedSaves';
import { rememberUser } from './deviceAccount';
import { addFinishedWorkout, readFinishedWorkouts } from './finishedWorkoutQueue';
import { defaultHomeLayout } from './homeLayout';
import { clearOffline, replaceOfflineBackend, type OfflineBackend } from './offlineStore';
import { pendingWorkoutPreview } from './pendingWorkoutPreview';
import { ToastProvider } from './Toast';
import type {
  CardioOverview,
  DashboardData,
  Exercise,
  TrackedWorkout,
  User,
  WorkoutInput,
} from './types';
import { UserContext } from './userContext';
import { localDate } from './utils';
import { readDashboardCache } from './workoutCache';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';

// A session the server confirmed is on this device's screens from then on, although the lists and
// figures it opens with are older: while the server is slow, and after the app is opened again.

vi.mock('./workoutCache', () => ({
  readDashboardCache: vi.fn(),
  writeDashboardCache: vi.fn().mockResolvedValue(undefined),
  readWorkoutCache: vi.fn().mockResolvedValue(null),
  writeWorkoutCache: vi.fn().mockResolvedValue(undefined),
}));

const SESSION_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const account = {
  id: 'member-1',
  username: 'member',
  display_name: 'Sample Member',
} as User;
const running: Exercise = {
  id: 'running',
  name: 'Running',
  category: 'cardio',
  kind: 'cardio',
  muscle_group: 'Cardio',
  equipment: 'Outdoor / Treadmill',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
  muscle_set_credits: [],
};
const dashboardWith = (workouts: number) =>
  ({
    workouts_this_week: workouts,
    recommendation: null,
    heatmap: [],
    weekly_days: [],
    recent_workouts: [],
  }) as unknown as DashboardData;
const overview = {
  current_week: {
    week_start: '2026-10-19',
    week_end: '2026-10-25',
    goal_minutes: 150,
    completed_minutes: 0,
    remaining_minutes: 150,
    percentage: 0,
    complete: false,
  },
  previous_weeks: [],
  sessions: [],
  energy_periods: [],
} as unknown as CardioOverview;
const older: TrackedWorkout = {
  ...pendingWorkoutPreview(waiting('older').pendingSave, [running], [])!,
  id: 'older',
  name: 'Older run',
  client_session_id: null,
};

function waiting(sessionId: string) {
  return finishedCardioSession(
    {
      session_date: localDate(),
      exercise_id: 'running',
      activity_type: 'Running',
      duration_minutes: 45,
      distance_km: 8.25,
      average_power_watts: 182,
      average_mets: 7.4,
      elevation_gain_m: 96,
      intensity: null,
      zone: null,
      qualifies_zone2: false,
      notes: null,
    },
    { userId: account.id, sessionId, now: Date.now() },
  );
}

/** The workout as the server answers a save: without the watts, METs and climb. */
function answerTo(payload: WorkoutInput): TrackedWorkout {
  const saved = pendingWorkoutPreview(
    { userId: account.id, finishedAt: Date.now(), workoutId: null, payload },
    [running],
    [],
  )!;
  return {
    ...saved,
    id: `saved-${payload.client_session_id}`,
    revision: 1,
    movements: saved.movements.map((movement) => ({ ...movement, cardio_metrics: undefined })),
  };
}

class MemoryBackend implements OfflineBackend {
  values = new Map<string, unknown>();
  get = async (key: string) => this.values.get(key);
  put = async (key: string, value: unknown) => void this.values.set(key, value);
  delete = async (keys: string[]) => keys.forEach((key) => this.values.delete(key));
  clear = async () => this.values.clear();
}

const copies = (): SavedStartupData => ({
  exercises: [running],
  workouts: [older],
  personalRecords: [],
  measurements: [],
  revision: 'rev-1',
  dashboardDate: localDate(),
});
/** A read's answer from this device's copy, as when the server is slow or cannot be reached. */
function savedCopy<T extends object>(value: T): T {
  reportSavedDataUsed(value);
  return value;
}
function held<T>() {
  let answer!: (value: T) => void;
  const promise = new Promise<T>((resolve) => (answer = resolve));
  return { promise, answer };
}
const never = () => new Promise<never>(() => undefined);

let root: Root;
let host: HTMLDivElement;

/** No signal: every read is answered from this device's copy, and nothing can be sent. */
function goOffline() {
  vi.mocked(api.workoutRevision).mockRejectedValue(new TypeError('Failed to fetch'));
  vi.mocked(api.dashboard).mockImplementation(async () => savedCopy(dashboardWith(1)));
  vi.mocked(api.listWorkouts).mockImplementation(async () => savedCopy([older]));
  vi.mocked(api.createWorkout).mockRejectedValue(new TypeError('Failed to fetch'));
}

async function open(section: string) {
  window.history.replaceState(null, '', `#${section}`);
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
  await settle();
}
async function close() {
  await act(async () => root.unmount());
  host.remove();
}
/** Lets the app read what it noted on this device: this read of it is asked for later. */
const settle = () =>
  act(async () => {
    await readConfirmedSaves(account.id);
    await new Promise((resolve) => setTimeout(resolve));
  });
const noted = () =>
  vi.waitFor(async () => {
    const [note] = await readConfirmedSaves(account.id);
    expect(note).toBeDefined();
    return note;
  }, 10_000);
const nothingNoted = () =>
  vi.waitFor(async () => expect(await readConfirmedSaves(account.id)).toEqual([]), 10_000);
const cards = () =>
  [...host.querySelectorAll('.history-card')].map((card) =>
    card.textContent!.includes('Running cardio') ? 'Running cardio' : 'Older run',
  );

beforeEach(async () => {
  replaceOfflineBackend(new MemoryBackend());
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
  rememberUser(account);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}', { status: 404 })),
  );
  vi.mocked(readDashboardCache).mockResolvedValue(dashboardWith(1));
  vi.spyOn(api, 'getHomeLayout').mockResolvedValue(defaultHomeLayout());
  vi.spyOn(api, 'savedStartupData').mockImplementation(async () => copies());
  vi.spyOn(api, 'rememberStartupData').mockResolvedValue(undefined);
  vi.spyOn(api, 'workoutRevision').mockResolvedValue({ revision: 'rev-1' });
  vi.spyOn(api, 'dashboard').mockImplementation(never);
  vi.spyOn(api, 'listWorkouts').mockImplementation(never);
  vi.spyOn(api, 'listExercises').mockResolvedValue([running]);
  vi.spyOn(api, 'listBodyMeasurements').mockResolvedValue([]);
  vi.spyOn(api, 'listPersonalRecords').mockResolvedValue([]);
  vi.spyOn(api, 'cardioOverview').mockResolvedValue(overview);
  vi.spyOn(api, 'exerciseLibrary').mockResolvedValue([]);
  vi.spyOn(api, 'getWorkoutTypes').mockResolvedValue(DEFAULT_WORKOUT_TYPES);
  vi.spyOn(api, 'getTrainingPreferences').mockResolvedValue({
    preferred_weight_unit: 'kg',
    week_start: 'monday',
    zone2_goal_minutes: 150,
    weekly_muscle_set_goal: 10,
  });
  vi.spyOn(api.trainingBlocks, 'get').mockResolvedValue({ blocks: [] });
  vi.spyOn(api, 'createWorkout').mockImplementation(async (payload) => answerTo(payload));
  vi.spyOn(api, 'workoutBorderImpact').mockResolvedValue({ borders: [] });
  vi.spyOn(api, 'deleteWorkout').mockResolvedValue(undefined);
  expect(addFinishedWorkout(waiting(SESSION_ID))).toBe(true);
});

afterEach(async () => {
  await close();
  await clearOffline();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('keeps a session confirmed before the opening copies are read, and through a slow list', async () => {
  const opening = held<SavedStartupData | null>();
  vi.mocked(api.savedStartupData).mockReturnValue(opening.promise);
  await open('history');
  const list = held<TrackedWorkout[]>();
  vi.mocked(api.listWorkouts).mockReturnValue(list.promise);
  expect(api.createWorkout).toHaveBeenCalledOnce();
  expect(readFinishedWorkouts()).toEqual([]);

  await act(async () => opening.answer(copies()));
  expect(cards()).toEqual(['Running cardio', 'Older run']);
  await act(async () => list.answer(savedCopy([older])));
  expect(cards()).toEqual(['Running cardio', 'Older run']);
});

it('shows the session again when the app is closed after the answer and opened without signal', async () => {
  await open('history');
  expect(cards()).toEqual(['Running cardio', 'Older run']);
  const note = await noted();
  // The server lists the watts, METs and climb with its cardio sessions, not with the workout.
  expect(note.workout.movements[0].cardio_metrics).toEqual({
    average_power_watts: 182,
    average_mets: 7.4,
    elevation_gain_m: 96,
  });
  await close();

  goOffline();
  await open('history');
  expect(cards()).toEqual(['Running cardio', 'Older run']);
  await close();
  await open('dashboard');
  expect(host.textContent).toContain('2 cardio');
  // The older run is only in the saved list here, so this is the confirmed session's day.
  expect(host.querySelector('.week-strip')!.textContent).toContain('Cardio');
  await close();

  // Back online, the server's own list decides: it was deleted on another device meanwhile.
  vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'rev-3' });
  vi.mocked(api.dashboard).mockResolvedValue(dashboardWith(1));
  vi.mocked(api.listWorkouts).mockResolvedValue([older]);
  await open('history');
  expect(cards()).toEqual(['Older run']);
  await nothingNoted();
  await close();
  goOffline();
  await open('history');
  expect(cards()).toEqual(['Older run']);
  await close();
  await open('dashboard');
  expect(host.querySelector('.week-strip')!.textContent).not.toContain('Cardio');
});

it('never brings back a confirmed session that was deleted here', async () => {
  await open('history');
  const button = (label: string) =>
    [...document.querySelectorAll<HTMLElement>('button, [role="menuitem"]')].find((item) =>
      [item.textContent?.trim(), item.getAttribute('aria-label')].includes(label),
    )!;
  const click = (element: HTMLElement) => act(async () => element.click());
  await noted();
  await click(host.querySelector<HTMLElement>('.history-card-summary')!);
  await click(button('Delete'));
  await click(button('Confirm delete'));
  goOffline();
  // Its Undo is still there; leaving the app deletes it.
  await close();
  await nothingNoted();
  expect(api.deleteWorkout).toHaveBeenCalledExactlyOnceWith(`saved-${SESSION_ID}`);
  await open('history');
  expect(cards()).toEqual(['Older run']);
});
