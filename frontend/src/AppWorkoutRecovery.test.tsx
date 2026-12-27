// @vitest-environment jsdom
import { act } from 'react';
import { type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { REMOTE_WORKOUT_APPLIED } from './activeWorkoutEvents';
import { preparedWorkoutAutoSave, useActiveWorkoutSync } from './activeWorkoutSync';
import { createAppHistoryState } from './appNavigation';
import { browserBack } from './historyTestUtils';
import { BEFORE_APP_REFRESH_EVENT } from './appUpdates';
import { api, ApiError, revisionAfterSave } from './api';
import { reportSavedDataUsed, reportServerReached } from './connectionStatus';
import { WORKOUT_SAVE_TIMEOUT_MS } from './useFinishedWorkoutQueue';
import * as push from './push';
import { readDashboardCache, writeDashboardCache } from './workoutCache';
import {
  ACTIVE_WORKOUT_DRAFT_KEY,
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
  type ActiveWorkoutDraft,
} from './workoutDraft';
import {
  addFinishedWorkout,
  clearFinishedWorkouts,
  readFinishedWorkouts,
  type FinishedWorkout,
} from './finishedWorkoutQueue';
import { storedExercise } from './missingExercises';
import { isStrengthPrEligible } from './workoutPr';
import { createWorkoutSet } from './workoutSets';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';
import type {
  DashboardData,
  Exercise,
  TrackedWorkout,
  WorkoutInput,
  WorkoutSetInput,
  WeeklyMuscleContribution,
} from './types';
import { UserContext, type UserSession } from './userContext';
import { createToastRoot, toastButton, toastElement, toastText } from './toastTestUtils';
import { TOAST_MS } from './Toast';
import { localDate, localDateOf } from './utils';

vi.mock('./api', async (importOriginal) => {
  const original = await importOriginal<typeof import('./api')>();
  return {
    ...original,
    api: {
      ...original.api,
      workoutRevision: vi.fn().mockResolvedValue({ revision: 'initial' }),
      dashboard: vi.fn(),
      listExercises: vi.fn(),
      listServerExercises: vi.fn(),
      listWorkouts: vi.fn(),
      listBodyMeasurements: vi.fn(),
      listPersonalRecords: vi.fn(),
      getWorkoutTypeColors: vi.fn().mockResolvedValue({}),
      listMachinePhotos: vi.fn().mockResolvedValue([]),
      lastUsedMachinePhotos: vi.fn().mockResolvedValue([]),
      createWorkout: vi.fn(),
      updateWorkout: vi.fn(),
    },
    revisionAfterSave: vi.fn(() => null),
  };
});
// Passes through to the real hook unless a test sets a sync state.
vi.mock('./activeWorkoutSync', async (importOriginal) => {
  const original = await importOriginal<typeof import('./activeWorkoutSync')>();
  return { ...original, useActiveWorkoutSync: vi.fn(original.useActiveWorkoutSync) };
});
const autoSave = vi.hoisted(() => ({ minutes: null as number | null }));
vi.mock('./workoutAutoSaveChoice', async (importOriginal) => {
  const original = await importOriginal<typeof import('./workoutAutoSaveChoice')>();
  return {
    ...original,
    useWorkoutAutoSaveAccount: vi.fn(),
    useWorkoutAutoSaveMinutes: () => autoSave.minutes,
    workoutAutoSaveMinutes: () => autoSave.minutes,
  };
});
vi.mock('./workoutCache', () => ({
  readDashboardCache: vi.fn().mockResolvedValue(null),
  writeDashboardCache: vi.fn().mockResolvedValue(undefined),
  readWorkoutCache: vi.fn().mockResolvedValue(null),
  writeWorkoutCache: vi.fn().mockResolvedValue(undefined),
}));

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
const row: Exercise = { ...bench, id: 'row', name: 'Cable row', category: 'pull' };
let root: Root;
let container: HTMLDivElement;

function storedDraft(overrides: Partial<ActiveWorkoutDraft> = {}): ActiveWorkoutDraft {
  const startedAt = Date.now() - 600_000;
  return {
    version: 1,
    startedAt,
    updatedAt: startedAt,
    lastActiveAt: startedAt,
    inactiveFinishAt: startedAt + 3 * 60 * 60 * 1000,
    name: 'Recovery workout',
    // Its own day: a workout dated before it was started has no running clock.
    workoutDate: localDateOf(new Date(overrides.startedAt ?? startedAt).toISOString()),
    category: 'upper',
    notes: 'Workout notes survive',
    movements: [bench, row].map((exercise, index) => ({
      key: `movement-${index}`,
      exerciseId: exercise.id,
      notes: `${exercise.name} notes survive`,
      machinePhotoIds: [`sample-photo-${index}`],
      supersetKey: 'sample-superset',
      isComplete: false,
      sets: [
        {
          ...createWorkoutSet('strength'),
          key: `set-${index}`,
          reps: 8,
          weight_kg: 80,
          rest_seconds: 180,
          set_type: 'normal',
          warmup: false,
          notes: 'Set notes survive',
          completed: true,
        },
      ],
    })),
    ...overrides,
  };
}

async function mount() {
  await act(async () => root.render(<App />));
}

describe('muscle contribution workout links', () => {
  const contribution: WeeklyMuscleContribution = {
    workout_id: 'saved-upper',
    workout_name: 'Saved upper body',
    workout_date: '2026-10-19',
    movement_id: 'second-row',
    exercise_id: 'row',
    exercise_name: 'Cable row',
    working_sets: 1,
    credit_per_set: 0.5,
    set_credits: 0.5,
  };
  function savedWorkout(): TrackedWorkout {
    return {
      id: contribution.workout_id,
      name: contribution.workout_name,
      workout_date: contribution.workout_date,
      category: 'upper',
      notes: null,
      duration_minutes: 30,
      start_time: null,
      end_time: null,
      is_sample: true,
      created_at: '2026-10-19T10:00:00Z',
      updated_at: '2026-10-19T10:00:00Z',
      movements: ['first-bench', 'second-row'].map((id, index) => ({
        id,
        order_index: index,
        notes: index ? 'Second appearance' : 'First appearance',
        exercise: index ? row : bench,
        machine_photos: [],
        superset_group_id: null,
        superset_name: null,
        sets: [
          {
            id: `${id}-set`,
            order_index: 0,
            reps: 8,
            weight_kg: index ? 90 : 80,
            rpe: 8,
            rest_seconds: 180,
            duration_seconds: null,
            distance_km: null,
            incline_percent: null,
            speed_kph: null,
            bodyweight_kg: null,
            percentile: null,
            warmup: false,
            set_type: 'normal',
            failed: false,
            target_reps: null,
            notes: null,
            completed: true,
          },
        ],
      })),
    };
  }
  async function openSheet() {
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[aria-label="Exercises contributing to Biceps"]')!
        .click(),
    );
  }
  async function openExercise() {
    await act(async () =>
      document.querySelector<HTMLButtonElement>('.muscle-contribution-list button')!.click(),
    );
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 60)));
  }
  beforeEach(() => {
    window.history.replaceState(null, '', '#dashboard');
    HTMLElement.prototype.scrollIntoView = vi.fn();
    vi.mocked(api.dashboard).mockResolvedValue({
      recommendation: null,
      weekly_sets: {
        week_start: '2026-10-19',
        week_end: '2026-10-25',
        muscle_groups: [
          {
            muscle_group: 'Biceps',
            raw_sets: 0.5,
            effective_sets: 0.5,
            average_rpe: 8,
            contributions: [contribution],
          },
        ],
      },
    } as unknown as DashboardData);
  });
  it('opens the source workout read-only at the chosen exercise, including on a second opening', async () => {
    const anotherWorkout = {
      ...savedWorkout(),
      id: 'newer-upper',
      name: 'Another saved session',
      created_at: '2026-10-19T12:00:00Z',
    };
    vi.mocked(api.listWorkouts).mockResolvedValue([anotherWorkout, savedWorkout()]);
    await mount();
    await openSheet();
    await openExercise();
    expect(window.location.hash).toBe('#history');
    expect(document.querySelector('dialog')).toBeNull();
    expect(container.querySelector('.history-card.open')?.textContent).toContain(
      'Saved upper body',
    );
    const firstTarget = container.querySelector('.targeted-exercise')!;
    expect(container.querySelectorAll('.targeted-exercise')).toHaveLength(1);
    expect(firstTarget.textContent).toContain('Second appearance');
    expect(document.activeElement).toBe(firstTarget);
    expect(container.querySelector('.logger-screen')).toBeNull();
    const home = [...container.querySelectorAll<HTMLButtonElement>('nav button')].find(
      (button) => button.textContent?.trim() === 'Home',
    )!;
    await act(async () => home.click());
    await openSheet();
    await openExercise();
    const secondTarget = container.querySelector('.targeted-exercise')!;
    expect(secondTarget).not.toBe(firstTarget);
    expect(document.activeElement).toBe(secondTarget);
    expect(api.createWorkout).not.toHaveBeenCalled();
    expect(api.updateWorkout).not.toHaveBeenCalled();
  });
  it('loads the source day if the dashboard is newer than the local workout snapshot', async () => {
    const load = vi
      .spyOn(api, 'listOlderHistory')
      .mockResolvedValue({ workouts: [savedWorkout()], heatmap: [] });
    await mount();
    await openSheet();
    await openExercise();
    expect(load).toHaveBeenCalledWith('2026-10-19', '2026-10-19');
    expect(container.querySelector('.targeted-exercise')?.textContent).toContain(
      'Second appearance',
    );
    expect(window.location.hash).toBe('#history');
    expect(api.createWorkout).not.toHaveBeenCalled();
    expect(api.updateWorkout).not.toHaveBeenCalled();
  });
  it('preserves an active workout while viewing the contributing exercise', async () => {
    const draft = storedDraft({ workoutDate: '2026-10-18' });
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.listWorkouts).mockResolvedValue([savedWorkout()]);
    await mount();
    await openSheet();
    await openExercise();
    expect(window.location.hash).toBe('#history');
    expect(container.querySelector('.targeted-exercise')?.textContent).toContain(
      'Second appearance',
    );
    expectPreserved(draft);
    expect(container.querySelector('.logger-screen')?.closest('[hidden]')).not.toBeNull();
    expect(api.createWorkout).not.toHaveBeenCalled();
    expect(api.updateWorkout).not.toHaveBeenCalled();
  });
  it('keeps the sheet open with a useful message when a linked workout was removed', async () => {
    vi.spyOn(api, 'listOlderHistory').mockResolvedValue({ workouts: [], heatmap: [] });
    await mount();
    await openSheet();
    await openExercise();
    expect(window.location.hash).toBe('#dashboard');
    expect(document.querySelector('dialog [role="alert"]')?.textContent).toContain(
      'no longer available',
    );
    expect(api.createWorkout).not.toHaveBeenCalled();
    expect(api.updateWorkout).not.toHaveBeenCalled();
  });
});

function retry(label = 'Retry loading exercises') {
  const button = [...container.querySelectorAll('button')].find(
    (item) => item.textContent === label,
  );
  expect(button).toBeDefined();
  button!.click();
}

/** The pop-up over Home that sums up the workout just finished. */
function finishedPopup() {
  return document.querySelector<HTMLDialogElement>('.finished-workout-popup');
}

function toasts() {
  return [...document.querySelectorAll('.toast')];
}

/** The finished workout waiting to sync on this device, if any. */
function finishedSave() {
  return readFinishedWorkouts()[0]?.pendingSave;
}

/** The workout's entries are still on this device: in the logger, or finished and waiting. */
function expectPreserved(draft: ActiveWorkoutDraft) {
  const recovered =
    readActiveWorkoutDraft() ??
    readFinishedWorkouts().find((item) => item.startedAt === draft.startedAt) ??
    null;
  expect(recovered).toMatchObject({
    startedAt: draft.startedAt,
    name: draft.name,
    workoutDate: draft.workoutDate,
    category: draft.category,
    notes: draft.notes,
    movements: draft.movements,
  });
}

function pendingButton(label: string) {
  return [...container.querySelectorAll<HTMLButtonElement>('.pending-workout-actions button')].find(
    (button) => button.textContent === label,
  )!;
}

function inactivePrompt() {
  return document.querySelector<HTMLDialogElement>('.inactive-workout-dialog');
}

async function chooseInactive(label: string) {
  const button = [...inactivePrompt()!.querySelectorAll('button')].find(
    (item) => item.textContent === label,
  )!;
  await act(async () => button.click());
}

async function confirmFinish() {
  const finish = [...container.querySelectorAll('button')].find(
    (button) => button.textContent === 'Finish workout',
  )!;
  await act(async () => finish.click());
  // With every entered set ticked, Finish saves straight away without asking.
  const confirm = document.querySelector<HTMLButtonElement>(
    '.workout-finish-dialog .popup-primary-action',
  );
  if (confirm) await act(async () => confirm.click());
}

/** Taps Finish workout on a workout that cannot save, checking the popup explains why. */
async function openFinishBlocker() {
  const finish = [...container.querySelectorAll('button')].find(
    (button) => button.textContent === 'Finish workout',
  )!;
  await act(async () => finish.click());
  const dialog = document.querySelector('.workout-finish-dialog')!;
  expect(dialog.querySelector('h2')?.textContent).toContain("Can't finish yet");
  // Only a way back to the workout: there is nothing to confirm yet.
  expect(
    [...dialog.querySelectorAll('.popup-dialog-actions button')].map((b) => b.textContent),
  ).toEqual(['Keep working out']);
  // The reason sits in the popup rather than at the top of the logger.
  expect(container.querySelector('.logger-screen .inline-error')).toBeNull();
}

function finishBlocker() {
  return document.querySelector('.workout-finish-dialog .workout-finish-blocker')?.textContent;
}

async function keepWorkingOut() {
  const keep = document.querySelector<HTMLButtonElement>(
    '.workout-finish-dialog .popup-primary-action',
  )!;
  expect(keep.textContent).toBe('Keep working out');
  await act(async () => keep.click());
  expect(document.querySelector('.workout-finish-dialog')).toBeNull();
}

async function closeFinishConfirmation() {
  const keep = [
    ...document.querySelectorAll<HTMLButtonElement>('.workout-finish-dialog button'),
  ].find((button) => button.textContent === 'Keep working out')!;
  await act(async () => keep.click());
  expect(document.querySelector('.workout-finish-dialog')).toBeNull();
}

function restoreOldLoggerLocation() {
  const state = createAppHistoryState('log', 0);
  window.history.replaceState(state, '', '#log');
  window.dispatchEvent(new PopStateEvent('popstate', { state }));
}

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
  document.documentElement.setAttribute('data-reduce-motion', '');
  window.history.replaceState(null, '', '#log');
  vi.mocked(api.dashboard).mockResolvedValue({ recommendation: null } as unknown as DashboardData);
  vi.mocked(api.listExercises).mockResolvedValue([bench, row]);
  vi.mocked(api.listServerExercises).mockResolvedValue([bench, row]);
  vi.mocked(api.listWorkouts).mockResolvedValue([]);
  vi.mocked(api.listBodyMeasurements).mockResolvedValue([]);
  vi.mocked(api.listPersonalRecords).mockResolvedValue([]);
  vi.mocked(api.getWorkoutTypeColors).mockResolvedValue({
    upper: '#8b5cf6',
    lower: '#f59e0b',
    push: '#ef476f',
    pull: '#3b82f6',
    full_body: '#14b8a6',
    cardio: '#22c55e',
    other: '#94a3b8',
  });
  vi.mocked(api.listMachinePhotos).mockResolvedValue([]);
  vi.mocked(api.lastUsedMachinePhotos).mockResolvedValue([]);
  vi.mocked(readDashboardCache).mockResolvedValue(null);
  vi.mocked(writeDashboardCache).mockResolvedValue(undefined);
  container = document.createElement('div');
  document.body.append(container);
  root = createToastRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute('data-reduce-motion');
});

describe('workout sync status in the logger', () => {
  // Back to the real hook (the mock's original implementation) for later tests.
  afterEach(() => vi.mocked(useActiveWorkoutSync).mockReset());
  const syncState = (state: Partial<ReturnType<typeof useActiveWorkoutSync>>) =>
    vi.mocked(useActiveWorkoutSync).mockReturnValue({
      conflict: null,
      retry: vi.fn(),
      resolve: vi.fn(),
      ...state,
    });

  it('keeps retrying a failed sync in the background without a pill above the workout', async () => {
    const failed = vi
      .spyOn(api, 'activeWorkout')
      .mockRejectedValue(new TypeError('Failed to fetch'));
    writeActiveWorkoutDraft(storedDraft());
    // Only a signed-in account's workout is synced.
    const session: UserSession = {
      user: {
        id: 'user-1',
        username: 'lifter',
        display_name: 'Lifter',
        is_admin: false,
        can_upload_videos: false,
        created_at: '2020-01-01T10:00:00Z',
      },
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
    expect(failed).toHaveBeenCalled();
    expect(container.querySelector('.movement-card')).not.toBeNull();
    expect(document.body.textContent).not.toContain('Retry sync');
    expect(document.body.textContent).not.toContain('Saved on device');
    expect(container.querySelector('[aria-label="Sync workout across devices"]')).toBeNull();
  });

  it('floats the resolve button over the workout after the conflict dialog is closed', async () => {
    const draft = storedDraft();
    syncState({
      conflict: { local: draft, remote: { revision: 2, draft: { ...draft, name: 'Phone edit' } } },
    });
    writeActiveWorkoutDraft(draft);
    await mount();
    const close = document.querySelector<HTMLButtonElement>(
      '[aria-label="Close Workout sync conflict"]',
    );
    expect(close).not.toBeNull();
    await act(async () => close!.click());
    const reopen = [...container.querySelectorAll<HTMLButtonElement>('.workout-sync-reopen')];
    expect(reopen.map((button) => button.textContent)).toEqual(['Resolve workout sync']);
    expect(document.body.textContent).not.toContain('Resolve sync');
    await act(async () => reopen[0].click());
    expect(document.querySelector('[aria-label="Close Workout sync conflict"]')).not.toBeNull();
  });
});

describe('cross-device live workout updates', () => {
  it('records the dated bodyweight when logging and retains it through recovery', async () => {
    const draft = storedDraft({ workoutDate: '2026-10-13' });
    draft.movements = [draft.movements[0]];
    draft.movements[0].sets[0].completed = false;
    draft.movements[0].sets[0].weight_kg = 100;
    draft.movements[0].supersetKey = null;
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.listBodyMeasurements).mockResolvedValue([
      {
        id: 'future',
        measurement_date: '2026-10-14',
        weight_kg: 70,
        body_fat_pct: null,
        notes: null,
        is_sample: false,
        created_at: '',
      },
      {
        id: 'then',
        measurement_date: '2026-10-13',
        weight_kg: 80,
        body_fat_pct: null,
        notes: null,
        is_sample: false,
        created_at: '',
      },
    ]);
    await mount();
    // A set still to lift shows no ratio yet, but its line is kept so that nothing moves on the tick.
    expect(container.querySelector('.heaviest-set-line')?.textContent).toBe('');
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Complete set 1"]')!.click(),
    );
    expect(container.querySelector('.heaviest-set-line')?.textContent).toBe(
      'Heaviest 100 kg · 1.25× BW (80 kg)',
    );
    expect(readActiveWorkoutDraft()?.movements[0].sets[0].bodyweight_kg).toBe(80);
    await act(async () => root.unmount());
    root = createToastRoot(container);
    await mount();
    expect(container.querySelector('.heaviest-set-line')?.textContent).toBe(
      'Heaviest 100 kg · 1.25× BW (80 kg)',
    );
    expect(readActiveWorkoutDraft()?.movements[0].sets[0].bodyweight_kg).toBe(80);
  });
  it('updates the mounted logger without replacing its focused set input or echoing old data', async () => {
    const draft = storedDraft({ clientSessionId: crypto.randomUUID() });
    draft.movements[0].sets[0].completed = false;
    writeActiveWorkoutDraft(draft);
    await mount();
    const weight = container.querySelector<HTMLInputElement>('[aria-label="Weight kilograms"]')!;
    await act(async () => weight.focus());
    const remote = structuredClone(readActiveWorkoutDraft()!);
    remote.movements[0].sets[0].weight_kg = 92.5;
    remote.notes = 'Updated on phone';
    remote.pausedAt = Date.now();
    remote.pausedMs = 120000;
    remote.adjustedMs = -60000;
    remote.movements[0].repRange = { min: 8, max: 12 };
    await act(async () => {
      writeActiveWorkoutDraft(remote);
      window.dispatchEvent(new CustomEvent(REMOTE_WORKOUT_APPLIED, { detail: remote }));
    });
    expect(container.querySelector('[aria-label="Weight kilograms"]')).toBe(weight);
    expect(document.activeElement).toBe(weight);
    expect(weight.value).toBe('92.5');
    expect(readActiveWorkoutDraft()?.notes).toBe('Updated on phone');
    expect(readActiveWorkoutDraft()?.pausedMs).toBe(120000);
    expect(readActiveWorkoutDraft()?.adjustedMs).toBe(-60000);
    expect(readActiveWorkoutDraft()?.movements[0].repRange).toEqual({ min: 8, max: 12 });
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Workout options"]')!.click(),
    );
    expect(container.querySelector('[aria-label="Resume workout"]')).not.toBeNull();
  });

  it('records workout interactions while ignoring activity elsewhere in the app', async () => {
    vi.useFakeTimers();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const draft = storedDraft({ clientSessionId: crypto.randomUUID() });
    draft.movements[0].sets[0].completed = false;
    writeActiveWorkoutDraft(draft);
    await mount();
    const before = readActiveWorkoutDraft()!.lastActiveAt!;
    await act(async () => vi.advanceTimersByTimeAsync(20000));
    await act(async () => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })));
    expect(readActiveWorkoutDraft()!.lastActiveAt).toBe(before);
    const input = container.querySelector<HTMLInputElement>('[aria-label="Weight kilograms"]')!;
    await act(async () =>
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })),
    );
    expect(readActiveWorkoutDraft()!.lastActiveAt).toBeGreaterThan(before);
  });
});

it('uses the top header to return from settings sections before leaving settings', async () => {
  window.history.replaceState(null, '', '#settings');
  HTMLElement.prototype.scrollIntoView = vi.fn();
  await mount();
  const headerBack = () => container.querySelector<HTMLButtonElement>('.overlay-header-back')!;
  expect(headerBack().getAttribute('aria-label')).toBe('Go back');
  const cards = [...container.querySelectorAll<HTMLButtonElement>('.settings-category-card')];
  expect(cards.length).toBeGreaterThan(0);
  for (const card of cards) {
    await act(async () => card.click());
    expect(headerBack().getAttribute('aria-label')).toBe('All settings');
    expect(container.querySelector('.overlay-header-copy')?.textContent).toBe(
      card.querySelector('strong')?.textContent,
    );
    expect(container.querySelector('.settings-all-button')).toBeNull();
    // The arrow is the browser's Back, which arrives a moment later.
    const wentBack = new Promise((resolve) =>
      window.addEventListener('popstate', resolve, { once: true }),
    );
    await act(async () => headerBack().click());
    await act(async () => void (await wentBack));
    expect(window.location.hash).toBe('#settings');
    expect(container.querySelector('.settings-overview')?.hasAttribute('hidden')).toBe(false);
    expect(headerBack().getAttribute('aria-label')).toBe('Go back');
  }
  await act(async () => headerBack().click());
  expect(window.location.hash).toBe('#dashboard');
});

describe('mixed-session timelines', () => {
  const cardio: Exercise = {
    ...bench,
    id: 'bike',
    name: 'Exercise bike',
    category: 'cardio',
    kind: 'cardio',
  };

  it('reorders the live title and saves the same strength/cardio sequence', async () => {
    const draft = storedDraft({ name: 'Upper body workout', workoutTypeExplicit: true });
    draft.movements = [
      {
        ...draft.movements[0],
        exerciseId: cardio.id,
        supersetKey: null,
        sets: [
          {
            ...createWorkoutSet('cardio'),
            key: 'bike-set',
            completed: true,
            duration_seconds: 600,
          },
        ],
      },
      { ...draft.movements[1], exerciseId: bench.id, supersetKey: null },
    ];
    vi.mocked(api.listExercises).mockResolvedValue([bench, row, cardio]);
    writeActiveWorkoutDraft(draft);
    await mount();
    const heading = () =>
      container.querySelector('.logger-screen .overlay-header-copy strong')?.textContent;
    expect(heading()).toBe('Cardio + Upper body workout');
    const cards = () => [...container.querySelectorAll('.movement-card')];
    expect(cards().map((card) => card.querySelector('h2')?.textContent)).toEqual([
      'Exercise bike',
      'Bench press',
    ]);
    const reorder = [...cards()[0].querySelectorAll<HTMLButtonElement>('button')].find((button) =>
      button.textContent?.includes('Reorder exercises'),
    )!;
    // The exercise menu reads in sentence case, and removing names what it removes.
    expect(
      [...cards()[0].querySelectorAll('.movement-overflow-menu button')].map((button) =>
        button.textContent?.replace('⇄', '').trim(),
      ),
    ).toEqual([
      'Recent history',
      'Edit note',
      'Muscle credits',
      'Group as superset',
      'Swap exercise',
      'Reorder exercises',
      'Remove exercise',
    ]);
    await act(async () => reorder.click());
    // The sheet lists the exercises by name; the bike's handle moves it a place with the keys.
    const sheet = document.querySelector('.exercise-reorder')!;
    expect(
      [...sheet.querySelectorAll('.exercise-reorder-name')].map((name) => name.textContent),
    ).toEqual(['Exercise bike', 'Bench press']);
    const handle = sheet.querySelector<HTMLButtonElement>(
      '[aria-label="Move Exercise bike, place 1 of 2"]',
    )!;
    await act(async () =>
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })),
    );
    expect(heading()).toBe('Upper body + Cardio workout');
    expect(cards().map((card) => card.querySelector('h2')?.textContent)).toEqual([
      'Bench press',
      'Exercise bike',
    ]);
    vi.mocked(api.createWorkout).mockReturnValueOnce(new Promise<TrackedWorkout>(() => {}));
    await confirmFinish();
    const payload = vi.mocked(api.createWorkout).mock.calls.at(-1)![0];
    expect(payload.name).toBe('Upper body + Cardio workout');
    expect(payload.movements.map((movement) => movement.exercise_id)).toEqual([
      bench.id,
      cardio.id,
    ]);
  });
});

describe('RPE and set type presentation', () => {
  async function click(label: string) {
    const button = container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
    expect(button).not.toBeNull();
    await act(async () => button.click());
  }

  it('keeps edited RPE values on the number through folding, clearing and draft recovery', async () => {
    const draft = storedDraft();
    draft.movements = [draft.movements[0]];
    draft.movements[0].sets[0].rpe = 9;
    writeActiveWorkoutDraft(draft);
    await mount();
    const summary = () => container.querySelector<HTMLButtonElement>('.completed-set-rpe')!;
    expect(summary().textContent).toBe('9');
    expect(summary().dataset.rpe).toBe('9');

    for (const value of ['10', '9.5', '8', '6.5', '5', '']) {
      await click('Edit RPE for set 1');
      const editor = container.querySelector<HTMLSelectElement>('[data-set-field="rpe"]')!;
      await act(async () => {
        editor.value = value;
        editor.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect(editor.dataset.rpe).toBe(value || undefined);
      expect(readActiveWorkoutDraft()?.movements[0].sets[0].rpe).toBe(value ? Number(value) : null);
      await click('Done editing set 1');
      expect(summary().textContent).toBe(value || '–');
      expect(summary().dataset.rpe).toBe(value || undefined);
      expect(container.querySelector('.set-details')?.getAttribute('data-set-type')).toBe('normal');
    }

    await act(async () => root.unmount());
    root = createToastRoot(container);
    await mount();
    expect(summary().textContent).toBe('–');
    expect(summary().hasAttribute('data-rpe')).toBe(false);
  });

  it('keeps type and RPE independent when changing a completed set, reopening and unticking it', async () => {
    const draft = storedDraft();
    draft.movements = [draft.movements[0]];
    draft.movements[0].sets[0].rpe = 10;
    writeActiveWorkoutDraft(draft);
    await mount();
    const row = () => container.querySelector<HTMLElement>('.set-details')!;
    for (const [label, kind, name] of [
      ['Warm-up', 'warmup', 'warm-up'],
      ['Drop set', 'drop', 'drop set'],
      ['Attempted', 'failure', 'attempted set'],
      ['Working set', 'normal', 'set 1'],
    ]) {
      await act(async () => row().querySelector<HTMLButtonElement>('.set-number-cell')!.click());
      const option = [
        ...container.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'),
      ].find((button) => button.textContent?.endsWith(label))!;
      await act(async () => option.click());
      expect(row().dataset.setType).toBe(kind);
      expect(row().classList.contains('completed')).toBe(true);
      expect(row().querySelector<HTMLElement>('.completed-set-rpe')?.dataset.rpe).toBe('10');
      expect(readActiveWorkoutDraft()?.movements[0].sets[0].rpe).toBe(10);
      await click(`Edit RPE for ${name}`);
      expect(row().dataset.setType).toBe(kind);
      expect(row().querySelector<HTMLElement>('[data-set-field="rpe"]')?.dataset.rpe).toBe('10');
      await click(`Done editing ${name}`);
    }
    await click('Complete set 1');
    expect(row().classList.contains('completed')).toBe(false);
    expect(row().dataset.setType).toBe('normal');
    expect(row().querySelector<HTMLElement>('[data-set-field="rpe"]')?.dataset.rpe).toBe('10');
  });
});

it.each(['Home', 'Training', 'Body'])(
  'opens All settings from the %s header after visiting a section',
  async (page) => {
    window.history.replaceState(null, '', '#settings');
    HTMLElement.prototype.scrollIntoView = vi.fn();
    await mount();
    const appearance = [
      ...container.querySelectorAll<HTMLButtonElement>('.settings-category-card'),
    ].find((button) => button.textContent?.includes('Appearance'))!;
    await act(async () => appearance.click());
    expect(container.querySelector('.settings-overview')?.hasAttribute('hidden')).toBe(true);
    await act(async () =>
      [...container.querySelectorAll<HTMLButtonElement>('nav[aria-label="Main navigation"] button')]
        .find((button) => button.textContent?.trim() === page)!
        .click(),
    );
    const settings = [
      ...container.querySelectorAll<HTMLButtonElement>('[aria-label="Settings"]'),
    ].find((button) => !button.closest('[hidden]'))!;
    expect(settings).toBeDefined();
    await act(async () => settings.click());
    expect(window.location.hash).toBe('#settings');
    expect(container.querySelector('.settings-overview')?.hasAttribute('hidden')).toBe(false);
    expect(container.querySelector('.overlay-header-back')?.getAttribute('aria-label')).toBe(
      'Go back',
    );
  },
);

it('keeps settings search navigation working after the header resets a previous search jump', async () => {
  window.history.replaceState(null, '', '#settings');
  HTMLElement.prototype.scrollIntoView = vi.fn();
  await mount();
  const searchRest = async () => {
    const input = container.querySelector<HTMLInputElement>('.settings-search input')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
        input,
        'Rest timer',
      );
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const result = [
      ...container.querySelectorAll<HTMLButtonElement>('.settings-search button'),
    ].find((button) => button.querySelector('strong')?.textContent === 'Rest timer')!;
    await act(async () => result.click());
    expect(container.querySelector('.settings-hub')?.classList.contains('has-selection')).toBe(
      true,
    );
    expect(
      container.querySelector('[data-settings-group="training"]')?.hasAttribute('hidden'),
    ).toBe(false);
  };
  await searchRest();
  await navigateTo('Body');
  await act(async () =>
    [...container.querySelectorAll<HTMLButtonElement>('[aria-label="Settings"]')]
      .find((button) => !button.closest('[hidden]'))!
      .click(),
  );
  expect(container.querySelector('.settings-overview')?.hasAttribute('hidden')).toBe(false);
  await searchRest();
});

function savedMovement(exercise: Exercise) {
  return {
    exercise_id: exercise.id,
    exercise,
    sets: [
      {
        reps: 12,
        weight_kg: 40,
        rest_seconds: 90,
        duration_seconds: null,
        distance_km: null,
        set_type: 'normal' as const,
      },
    ],
  };
}

describe('live PR badges', () => {
  it('names a record set by its scope and opens its details without editing the set', async () => {
    const draft = storedDraft();
    const first = draft.movements[0].sets[0];
    // 80 kg x 10 is an estimated 106.67 kg, beyond 80 kg x 8's 101.33 kg.
    draft.movements = [
      { ...draft.movements[0], sets: [first, { ...first, key: 'set-1', reps: 10 }] },
    ];
    writeActiveWorkoutDraft(draft);
    await mount();
    const badges = container.querySelectorAll<HTMLButtonElement>('button.pr-badge');
    expect([...badges].map((badge) => badge.textContent)).toEqual(['All time PR']);
    expect(badges[0].getAttribute('aria-label')).toBe('All time PR details for set 2');
    expect(container.querySelector('.pr-badge')?.closest('[aria-label^="Edit weight"]')).toBeNull();

    await act(async () => badges[0].click());
    const dialog = document.querySelector<HTMLElement>('.pr-detail-dialog')!;
    expect(dialog.querySelector('h2')?.textContent).toBe('All time PR');
    expect(dialog.querySelector('.pr-detail-set')?.textContent).toBe(`${bench.name} · 80 kg × 10`);
    const rows = [...dialog.querySelectorAll('.pr-detail-rows > div')].map((row) => [
      row.querySelector('dt')?.textContent,
      row.querySelector('dd')?.textContent,
    ]);
    expect(rows).toContainEqual(['Estimated 1RM', '106.7 kg']);
    expect(rows).toContainEqual(['Previous best', '101.3 kg80 kg × 8Today']);
    // The badge opens the details only: the set stays folded.
    expect(container.querySelector('[aria-label="Done editing set 2"]')).toBeNull();

    await act(async () =>
      dialog.querySelector<HTMLButtonElement>('[aria-label="Close All time PR"]')!.click(),
    );
    await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
    expect(document.querySelector('.pr-detail-dialog')).toBeNull();
    // The weight beside the badge still opens the set's weight.
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Edit weight for set 2"]')!.click(),
    );
    expect(container.querySelector('[aria-label="Done editing set 2"]')).not.toBeNull();
  });
});

describe('saved training splits on Home', () => {
  const custom = {
    id: 'custom-a',
    name: 'Full body A',
    color: '#123456',
    is_custom: true,
    archived: false,
  };
  const recommendation = {
    category: 'other',
    session_name: 'Full body A workout',
    rotation_next: 'other',
    reason: 'Day 1',
    muscle_frequency: [],
    workout_type: custom,
    split_name: 'My split',
    scheduled_date: '2026-10-26',
  };
  beforeEach(() => {
    window.history.replaceState(null, '', '#dashboard');
    vi.spyOn(api.routines, 'list').mockResolvedValue([]);
    vi.spyOn(api, 'getWorkoutTypes').mockResolvedValue([custom]);
    vi.mocked(api.dashboard).mockResolvedValue({ recommendation } as unknown as DashboardData);
  });

  it('opens the unified splits page from the Home shortcut', async () => {
    vi.spyOn(api, 'getTrainingSplit').mockResolvedValue(null);
    await mount();
    const edit = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
      (item) => item.textContent === 'Edit split',
    )!;
    await act(async () => edit.click());
    expect(window.location.hash).toBe('#split');
    expect(container.querySelector('[aria-label="Your splits"]')).not.toBeNull();
    expect(container.querySelector('.tab-bar')).toBeNull();
  });

  it('keeps Edit split on the in-progress card while a workout runs', async () => {
    vi.spyOn(api, 'getTrainingSplit').mockResolvedValue(null);
    writeActiveWorkoutDraft(storedDraft());
    await mount();
    const card = container.querySelector('.live-session')!;
    expect(card.querySelector('h2')?.textContent).toBe('Recovery workout');
    const edit = [...card.querySelectorAll<HTMLButtonElement>('button')].find(
      (item) => item.textContent === 'Edit split',
    )!;
    expect(edit).toBeDefined();
    await act(async () => edit.click());
    expect(window.location.hash).toBe('#split');
    expect(container.querySelector('[aria-label="Your splits"]')).not.toBeNull();
    expect(readActiveWorkoutDraft()?.movements).toHaveLength(2);
  });

  it('edits the split from the workout options and comes back to the running workout', async () => {
    vi.spyOn(api, 'getTrainingSplit').mockResolvedValue(null);
    writeActiveWorkoutDraft(storedDraft());
    window.history.replaceState(null, '', '#log');
    await mount();
    const menuItems = () =>
      [...container.querySelectorAll('.live-workout-menu [role="menuitem"]')].map(
        (item) => item.textContent,
      );
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Workout options"]')!.click(),
    );
    expect(menuItems()).toContain('Edit split');
    await act(async () =>
      [...container.querySelectorAll<HTMLButtonElement>('.live-workout-menu button')]
        .find((item) => item.textContent === 'Edit split')!
        .click(),
    );
    expect(window.location.hash).toBe('#split');
    expect(container.querySelector('[aria-label="Your splits"]')).not.toBeNull();
    expect(readActiveWorkoutDraft()?.movements).toHaveLength(2);
    await browserBack();
    expect(window.location.hash).toBe('#log');
    expect(container.querySelector('.live-workout-header strong')?.textContent).toBe(
      'Recovery workout',
    );
    expect(readActiveWorkoutDraft()?.movements).toHaveLength(2);
  });

  it('preserves later navigation when a split save finishes in the background', async () => {
    const split = {
      name: 'My split',
      enabled: true,
      start_date: '2026-10-26',
      steps: [{ workout_type_id: custom.id }],
    };
    vi.spyOn(api, 'getTrainingSplit').mockResolvedValue(split);
    const plan = {
      id: 'saved-plan',
      name: split.name,
      shared: false,
      days: [{ workout_type_id: custom.id, workout_type: custom, movements: [] }],
    };
    let finish!: (value: typeof plan) => void;
    vi.spyOn(api.routines, 'create').mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await mount();
    await act(async () =>
      [...container.querySelectorAll<HTMLButtonElement>('button')]
        .find((item) => item.textContent === 'Edit split')!
        .click(),
    );
    await act(async () =>
      container.querySelector<HTMLButtonElement>('.routine-actions button')!.click(),
    );
    await act(async () =>
      document
        .querySelector('.routine-editor')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
    );
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('.overlay-screen-header [aria-label="Settings"]')!
        .click(),
    );
    expect(window.location.hash).toBe('#settings');
    await act(async () => finish(plan));
    expect(window.location.hash).toBe('#settings');
  });

  it('starts the scheduled custom type even without a previous workout of that type', async () => {
    await mount();
    const start = container.querySelector<HTMLButtonElement>('.next-session-actions button')!;
    await act(async () => start.click());
    expect(window.location.hash).toBe('#log');
    expect(readActiveWorkoutDraft()).toMatchObject({
      category: 'other',
      workoutTypeId: 'custom-a',
      workoutTypeExplicit: true,
    });
  });

  it('prefills a saved routine with its adapted sets unchecked, rather than previous performance', async () => {
    vi.mocked(api.dashboard).mockResolvedValue({
      recommendation: {
        ...recommendation,
        routine_day: {
          workout_type_id: custom.id,
          workout_type: custom,
          movements: [
            {
              exercise_id: bench.id,
              exercise: bench,
              sets: [
                {
                  reps: 10,
                  weight_kg: 35,
                  rest_seconds: 120,
                  duration_seconds: null,
                  distance_km: null,
                  set_type: 'normal',
                },
                {
                  reps: 8,
                  weight_kg: 37.5,
                  rest_seconds: 90,
                  duration_seconds: null,
                  distance_km: null,
                  set_type: 'drop',
                },
              ],
            },
          ],
        },
      },
    } as unknown as DashboardData);
    await mount();
    const start = container.querySelector<HTMLButtonElement>('.next-session-actions button')!;
    await act(async () => start.click());
    const draft = readActiveWorkoutDraft()!;
    expect(draft.workoutTypeId).toBe(custom.id);
    expect(draft.movements[0].exerciseId).toBe(bench.id);
    expect(draft.movements[0].sets).toMatchObject([
      {
        reps: 10,
        weight_kg: 35,
        rest_seconds: 120,
        completed: false,
        fromPrevious: true,
        restRevealed: false,
      },
      { reps: 8, weight_kg: 37.5, rest_seconds: 90, completed: false, set_type: 'drop' },
    ]);
    expect(api.createWorkout).not.toHaveBeenCalled();
  });

  it("prefills a ranged routine day's rows with last time's reps at last time's weight", async () => {
    const last = remoteWorkout();
    last.movements[0].sets = [7, 6, 5].map((reps, index) => ({
      ...last.movements[0].sets[0],
      id: `last-set-${index}`,
      order_index: index,
      reps,
      weight_kg: 100,
    }));
    vi.mocked(api.listWorkouts).mockResolvedValue([last]);
    const planned = {
      reps: 8,
      weight_kg: null,
      rest_seconds: 120,
      duration_seconds: null,
      distance_km: null,
      set_type: 'normal',
    };
    vi.mocked(api.dashboard).mockResolvedValue({
      recommendation: {
        ...recommendation,
        routine_day: {
          workout_type_id: custom.id,
          workout_type: custom,
          movements: [
            {
              exercise_id: bench.id,
              exercise: bench,
              rep_range: { min: 6, max: 10 },
              sets: [planned, planned, planned, { ...planned, weight_kg: 90 }],
            },
          ],
        },
      },
    } as unknown as DashboardData);
    await mount();
    const start = container.querySelector<HTMLButtonElement>('.next-session-actions button')!;
    await act(async () => start.click());
    // The range is the target, so untouched rows show what was lifted; a new weight keeps 8.
    expect(readActiveWorkoutDraft()!.movements[0].sets).toMatchObject([
      { weight_kg: 100, reps: 7, completed: false, fromPrevious: true },
      { weight_kg: 100, reps: 6, completed: false, fromPrevious: true },
      { weight_kg: 100, reps: 5, completed: false, fromPrevious: true },
      { weight_kg: 90, reps: 8, completed: false, fromPrevious: true },
    ]);
    const rows = [...container.querySelectorAll('.completed-set-summary')].slice(0, 3);
    expect(rows.map((row) => row.querySelector('.completed-set-reps')?.textContent)).toEqual([
      '7',
      '6',
      '5',
    ]);
  });

  it('fills a workout from the exercises saved to its type when the split day has none', async () => {
    vi.spyOn(api, 'getWorkoutTypeExercises').mockResolvedValue([
      { workout_type_id: custom.id, movements: [savedMovement(row)] },
    ]);
    await mount();
    expect(container.querySelector('.next-session-exercises')?.textContent).toContain('Cable row');
    expect(container.querySelector('.next-session-head small')?.textContent).toBe('Saved');
    const start = container.querySelector<HTMLButtonElement>('.next-session-actions button')!;
    await act(async () => start.click());
    const draft = readActiveWorkoutDraft()!;
    expect(draft.workoutTypeId).toBe(custom.id);
    expect(draft.movements.map((movement) => movement.exerciseId)).toEqual([row.id]);
    expect(draft.movements[0].sets).toMatchObject([
      { reps: 12, weight_kg: 40, completed: false, fromPrevious: true },
    ]);
  });

  it("fills what saved exercises leave blank from last time's sets, as a hand-added exercise", async () => {
    const last = remoteWorkout();
    last.movements[0].sets = [
      [100, 7, 150],
      [100, 6, 120],
    ].map(([weight_kg, reps, rest_seconds], index) => ({
      ...last.movements[0].sets[0],
      id: `last-set-${index}`,
      order_index: index,
      weight_kg,
      reps,
      rest_seconds,
    }));
    vi.mocked(api.listWorkouts).mockResolvedValue([last]);
    const blank = {
      reps: null,
      weight_kg: null,
      rest_seconds: null,
      duration_seconds: null,
      distance_km: null,
      set_type: 'normal' as const,
    };
    vi.spyOn(api, 'getWorkoutTypeExercises').mockResolvedValue([
      {
        workout_type_id: custom.id,
        movements: [
          {
            exercise_id: bench.id,
            exercise: bench,
            // The second keeps its planned rest; the third has no last-time match.
            sets: [blank, { ...blank, rest_seconds: 90 }, { ...blank, reps: 5 }],
          },
        ],
      },
    ]);
    await mount();
    const start = container.querySelector<HTMLButtonElement>('.next-session-actions button')!;
    await act(async () => start.click());
    expect(readActiveWorkoutDraft()!.movements[0].sets).toMatchObject([
      { weight_kg: 100, reps: 7, rest_seconds: 150, fromPrevious: true, completed: false },
      { weight_kg: 100, reps: 6, rest_seconds: 90, fromPrevious: true, completed: false },
      { weight_kg: 100, reps: 5, rest_seconds: 120, fromPrevious: true, completed: false },
    ]);
  });

  it.each([
    [undefined, null],
    [null, null],
    [150, 150],
  ])(
    'gives a planned set with no rest and no last time the default rest (%s), not 3:00',
    async (defaultRest, expected) => {
      vi.mocked(api.listWorkouts).mockResolvedValue([]);
      vi.spyOn(api, 'getTrainingPreferences').mockResolvedValue({
        preferred_weight_unit: 'kg',
        week_start: 'monday',
        zone2_goal_minutes: 150,
        weekly_muscle_set_goal: 10,
        weekly_muscle_set_goals: {},
        ...(defaultRest !== undefined && { default_rest_seconds: defaultRest }),
      });
      const blank = {
        reps: 8,
        weight_kg: null,
        rest_seconds: null,
        duration_seconds: null,
        distance_km: null,
        set_type: 'normal' as const,
      };
      vi.spyOn(api, 'getWorkoutTypeExercises').mockResolvedValue([
        {
          workout_type_id: custom.id,
          movements: [{ exercise_id: bench.id, exercise: bench, sets: [blank, blank] }],
        },
      ]);
      await mount();
      const start = container.querySelector<HTMLButtonElement>('.next-session-actions button')!;
      await act(async () => start.click());
      expect(readActiveWorkoutDraft()!.movements[0].sets.map((item) => item.rest_seconds)).toEqual([
        expected,
        expected,
      ]);
    },
  );

  it('fills an empty workout when its type changes, but never replaces exercises', async () => {
    const upper = { ...custom, id: 'upper', name: 'Upper body', is_custom: false };
    vi.spyOn(api, 'getWorkoutTypes').mockResolvedValue([custom, upper]);
    vi.spyOn(api, 'getWorkoutTypeExercises').mockResolvedValue([
      { workout_type_id: 'upper', movements: [savedMovement(bench)] },
      { workout_type_id: custom.id, movements: [savedMovement(row)] },
    ]);
    vi.mocked(api.dashboard).mockResolvedValue({
      recommendation: null,
    } as unknown as DashboardData);
    await mount();
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Start workout"]')!.click(),
    );
    const empty = [...document.querySelectorAll<HTMLButtonElement>('.start-menu button')].find(
      (item) => item.textContent?.includes('Empty'),
    )!;
    await act(async () => empty.click());
    expect(readActiveWorkoutDraft()?.movements ?? []).toEqual([]);
    const select = () =>
      [...container.querySelectorAll('label')]
        .find((label) => label.textContent?.startsWith('Workout type'))!
        .querySelector('select')!;
    async function choose(id: string) {
      await act(async () => {
        select().value = id;
        select().dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
    await choose('upper');
    expect(readActiveWorkoutDraft()!.movements.map((movement) => movement.exerciseId)).toEqual([
      bench.id,
    ]);
    await choose(custom.id);
    const draft = readActiveWorkoutDraft()!;
    expect(draft.workoutTypeId).toBe(custom.id);
    expect(draft.movements.map((movement) => movement.exerciseId)).toEqual([bench.id]);
  });

  it('shows a rest day without offering it as a workout in the Start menu', async () => {
    vi.mocked(api.dashboard).mockResolvedValue({
      recommendation: { ...recommendation, workout_type: null, is_rest_day: true },
    } as unknown as DashboardData);
    await mount();
    expect(container.querySelector('#next-session-title')?.textContent).toBe('Rest day');
    expect(container.querySelector('.next-session-exercises')).toBeNull();
    // Start workout already starts an empty workout, so there is no second Empty button.
    expect(container.querySelector('.next-session-empty')).toBeNull();
    expect(container.querySelector('.next-session-actions')?.textContent).toBe('Start workout');
    const start = container.querySelector<HTMLButtonElement>('[aria-label="Start workout"]')!;
    await act(async () => start.click());
    expect(container.querySelector('.start-menu')?.textContent).not.toContain('Rest day');
  });

  it('refreshes the scheduled day after local midnight even when training has not changed', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-26T23:59:59'));
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    await mount();
    const before = vi.mocked(api.dashboard).mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(vi.mocked(api.dashboard).mock.calls.length).toBeGreaterThan(before);
  });

  it('rechecks the day when a dashboard response crosses local midnight', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-26T23:59:59'));
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    let finish!: (value: DashboardData) => void;
    vi.mocked(api.dashboard).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await mount();
    expect(api.dashboard).toHaveBeenCalledOnce();
    vi.setSystemTime(new Date('2026-10-27T00:00:01'));
    await act(async () => finish({ recommendation } as unknown as DashboardData));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(vi.mocked(api.dashboard).mock.calls.length).toBeGreaterThan(1);
  });
});

describe('rest time controls', () => {
  it('adds a logged working set to its weekly totals above the rest, but not a warm-up', async () => {
    vi.mocked(api.dashboard).mockResolvedValue({
      recommendation: null,
      weekly_sets: {
        week_start: localDate(),
        week_end: localDate(),
        muscle_groups: [{ muscle_group: 'Chest', raw_sets: 4, contributions: [] }],
      },
    } as unknown as DashboardData);
    const draft = storedDraft();
    draft.movements[0].sets[0].completed = false;
    draft.movements[0].sets[0].rest_seconds = 90;
    draft.movements[0].sets.push({
      ...draft.movements[0].sets[0],
      key: 'set-warmup',
      set_type: 'warmup',
      warmup: true,
    });
    writeActiveWorkoutDraft(draft);
    await mount();
    const shelf = () => container.querySelector('.weekly-sets-shelf');
    await click('Complete warm-up');
    expect(shelf()).toBeNull();
    await click('Complete set 1');
    // The row's completed set already counts towards Chest, so this set moves it from 5 to 6.
    expect(shelf()?.classList.contains('is-pill')).toBe(true);
    expect(container.querySelector('.rest-pill')?.classList.contains('has-weekly-shelf')).toBe(
      true,
    );
    expect(container.querySelector('.weekly-shelf-name')?.textContent).toBe('Chest');
    expect(container.querySelector('.weekly-shelf-gain')?.textContent).toBe('+1');
    expect(container.querySelector('.weekly-shelf-roll')?.textContent).toBe('56');
    await click('Complete set 1');
    expect(shelf()).toBeNull();
  });

  it("shows a suggested set's rest dim until the set is logged, and after reload", async () => {
    const draft = storedDraft();
    const suggested = draft.movements[0].sets[0];
    suggested.completed = false;
    suggested.fromPrevious = true;
    suggested.restRevealed = false;
    writeActiveWorkoutDraft(draft);
    await mount();
    expect(restControl()?.value).toBe('180');
    expect(restSuggested()).toBe(true);
    await act(async () => container.querySelector<HTMLButtonElement>('.add-set-button')!.click());
    expect(container.querySelector('[aria-label="Rest after set 2"]')).not.toBeNull();
    await click('Complete set 1');
    expect(restControl()?.value).toBe('180');
    expect(restSuggested()).toBe(false);
    expect(container.querySelector('[role="timer"]')).not.toBeNull();
    await click('Complete set 1');
    expect(restControl()).not.toBeNull();
    await act(async () => root.unmount());
    root = createToastRoot(container);
    await mount();
    expect(restControl()).not.toBeNull();
    expect(container.querySelector('[aria-label="Rest after set 2"]')).not.toBeNull();
  });

  it('keeps a suggested rest dim when only its weight is edited', async () => {
    const draft = storedDraft();
    const set = draft.movements[0].sets[0];
    set.completed = false;
    set.fromPrevious = true;
    set.restRevealed = false;
    writeActiveWorkoutDraft(draft);
    await mount();
    await click('Edit weight for set 1');
    const input = container.querySelector<HTMLInputElement>('[data-set-key="set-0"] input')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '85');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(readActiveWorkoutDraft()?.movements[0].sets[0].fromPrevious).toBe(false);
    expect(restSuggested()).toBe(true);
    await click('Complete set 1');
    expect(restSuggested()).toBe(false);
  });

  function restControl() {
    return (
      container
        .querySelector('.movement-card')
        ?.querySelector<HTMLSelectElement>('[aria-label="Rest after set 1"]') ?? null
    );
  }

  function restSuggested() {
    return restControl()?.closest('.rest-between')?.classList.contains('rest-is-suggested');
  }

  const headerMeta = () => container.querySelector('.logger-screen .workout-header-meta');

  async function click(label: string) {
    const button = container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`);
    expect(button).not.toBeNull();
    await act(async () => button!.click());
  }

  async function choose(label: string, value: string) {
    const select = container.querySelector<HTMLSelectElement>(`[aria-label="${label}"]`)!;
    await act(async () => {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  async function startRest(serverScheduled = false) {
    vi.useFakeTimers();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    vi.spyOn(push, 'pushNotificationsSupported').mockReturnValue(serverScheduled);
    vi.spyOn(push, 'existingPhonePushSubscription').mockResolvedValue(
      serverScheduled
        ? ({ endpoint: 'https://push.example.com/sample' } as PushSubscription)
        : null,
    );
    vi.spyOn(api, 'scheduleRestTimerNotification').mockResolvedValue(undefined);
    vi.spyOn(api, 'scheduleActiveWorkoutReminder').mockResolvedValue(undefined);
    vi.spyOn(api, 'cancelActiveWorkoutReminder').mockResolvedValue(undefined);
    const systemNotification = vi
      .spyOn(push, 'showRestTimerNotification')
      .mockResolvedValue(undefined);
    const draft = storedDraft();
    draft.movements[0].sets[0].completed = false;
    draft.movements[0].sets[0].rest_seconds = 30;
    writeActiveWorkoutDraft(draft);
    await mount();
    await click('Complete set 1');
    return systemNotification;
  }

  it('minimises to the live Start bubble without saving or losing sets, notes or the running rest', async () => {
    await startRest();
    const before = readActiveWorkoutDraft()!;
    // Behind the open sheet the tab bar already shows the live Start bubble, so pulling the sheet
    // down reveals it instead of it popping in; the bar stays inert until the sheet closes.
    expect(container.querySelector('.app-tab-start.live')).not.toBeNull();
    expect(container.querySelector('.app-tab-bar')?.hasAttribute('inert')).toBe(true);
    const minimise = container.querySelector<HTMLButtonElement>('[aria-label="Minimise workout"]')!;
    minimise.focus();
    await act(async () => minimise.click());
    expect(window.location.hash).toBe('#dashboard');
    const start = () => container.querySelector<HTMLButtonElement>('.app-tab-start.live')!;
    expect(start().getAttribute('aria-label')).toBe('Resume active workout, rest 0:30 left');
    expect(document.activeElement).toBe(start());
    expect(container.querySelector('.live-workout-resume')).toBeNull();
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(start().getAttribute('aria-label')).toBe('Resume active workout, rest 0:25 left');
    expect(api.createWorkout).not.toHaveBeenCalled();
    await act(async () => start().click());
    expect(window.location.hash).toBe('#log');
    expect(container.querySelector('.rest-pill [role="timer"]')?.textContent).toBe('0:25');
    expect(readActiveWorkoutDraft()?.movements).toEqual(before.movements);
    expect(readActiveWorkoutDraft()?.notes).toBe(before.notes);
  });

  it('keeps Add exercise and Finish after the last movement, with Discard in the header menu', async () => {
    writeActiveWorkoutDraft(storedDraft());
    await mount();
    const actions = container.querySelector('.live-workout-actions')!;
    const last = [...container.querySelectorAll('.movement-card')].at(-1)!;
    expect(last.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    expect(actions.querySelector('.finish-workout-bottom')).toBeNull();
    // Throwing the workout away is no longer one slip below Add exercise; finishing is.
    expect([...actions.querySelectorAll('button')].map((item) => item.textContent?.trim())).toEqual(
      ['＋ Add exercise', 'Finish workout'],
    );
    expect(container.querySelector('.live-workout-header [aria-label="Add exercise"]')).toBeNull();
    expect(container.querySelector('.live-workout-header [aria-label="Rest timer"]')).toBeNull();
    expect(
      container.querySelector('.live-workout-header [aria-label="Finish workout"]'),
    ).not.toBeNull();
    await click('Workout options');
    await click('Discard workout');
    const confirm = document.querySelector('.workout-discard-dialog')!;
    expect(confirm.querySelector('h2')?.textContent).toBe('Discard this workout?');
    expect(
      [...confirm.querySelectorAll('.popup-dialog-actions button')].map((item) => item.textContent),
    ).toEqual(['Keep workout', 'Discard workout']);
    expect(api.createWorkout).not.toHaveBeenCalled();
  });

  it('finishes from the bottom Finish button as from the header', async () => {
    writeActiveWorkoutDraft(storedDraft());
    vi.mocked(api.createWorkout).mockReturnValueOnce(new Promise<TrackedWorkout>(() => {}));
    await mount();
    const bottom = container.querySelector<HTMLButtonElement>(
      '.live-workout-actions .live-workout-finish-bottom',
    )!;
    // Every entered set is ticked, so it saves straight away, as the header's Finish does.
    await act(async () => bottom.click());
    expect(api.createWorkout).toHaveBeenCalledOnce();
  });

  it('collapses details by default and opens the notes from the workout menu', async () => {
    writeActiveWorkoutDraft(storedDraft());
    await mount();
    const details = container.querySelector<HTMLElement>('.workout-details-disclosure')!;
    const toggle = details.querySelector<HTMLButtonElement>('.workout-details-toggle')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(details.classList.contains('is-collapsed')).toBe(true);
    await click('Workout options');
    await click('Add note');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(details.classList.contains('is-collapsed')).toBe(false);
    expect(details.querySelector<HTMLTextAreaElement>('.workout-notes textarea')?.value).toBe(
      'Workout notes survive',
    );
  });

  it('opens and folds the workout details from their own toggle', async () => {
    writeActiveWorkoutDraft(storedDraft());
    await mount();
    const details = container.querySelector<HTMLElement>('.workout-details-disclosure')!;
    const toggle = details.querySelector<HTMLButtonElement>('.workout-details-toggle')!;
    const body = document.getElementById(toggle.getAttribute('aria-controls')!);
    expect(body?.getAttribute('aria-label')).toBe('Workout summary and notes');
    await act(async () => toggle.click());
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(details.classList.contains('is-collapsed')).toBe(false);
    await act(async () => toggle.click());
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(details.classList.contains('is-collapsed')).toBe(true);
  });

  it('changes the workout type from the workout menu, and its automatic name with it', async () => {
    vi.spyOn(api, 'getWorkoutTypes').mockResolvedValue(DEFAULT_WORKOUT_TYPES);
    vi.spyOn(api, 'getWorkoutTypeExercises').mockResolvedValue([]);
    writeActiveWorkoutDraft(storedDraft({ name: '' }));
    await mount();
    const title = () => container.querySelector('.live-workout-header strong')?.textContent;
    expect(title()).toBe('Upper body workout');
    await click('Workout options');
    await click('Workout type: Upper body');
    await click('Push');
    expect(readActiveWorkoutDraft()!.category).toBe('push');
    expect(title()).toBe('Push workout');
    // The details' own menu shows the same choice.
    const select = [...container.querySelectorAll('label')]
      .find((label) => label.textContent?.startsWith('Workout type'))!
      .querySelector('select')!;
    expect(select.value).toBe('push');
    await click('Workout options');
    expect(container.querySelector('[aria-label="Workout type: Push"]')).not.toBeNull();
  });

  it.each([false, true])(
    'alerts above other tabs after a dismissed countdown (server push scheduled: %s)',
    async (scheduled) => {
      const systemNotification = await startRest(scheduled);
      await click('Hide rest timer');
      await act(async () =>
        container.querySelector<HTMLButtonElement>('.workout-sheet-grab')!.click(),
      );
      await act(async () =>
        container.querySelector<HTMLButtonElement>('.app-tab[data-guide-target="body"]')!.click(),
      );
      expect(window.location.hash).toBe('#body');
      await act(async () => vi.advanceTimersByTimeAsync(30_000));
      // The minimised workout's Start button rings a bell instead of showing a popup.
      const start = () => container.querySelector<HTMLButtonElement>('.app-tab-start');
      expect(start()?.classList.contains('ringing')).toBe(true);
      expect(start()?.querySelector('.ringing-bell')).not.toBeNull();
      expect(start()?.getAttribute('aria-label')).toBe(
        'Rest complete. Resume workout at the next set',
      );
      expect(start()?.textContent).toContain('+0:00');
      expect(document.querySelector('.rest-done-bell')).toBeNull();
      expect(systemNotification).not.toHaveBeenCalled();
      if (scheduled) expect(api.scheduleRestTimerNotification).toHaveBeenCalled();
      // Tapping it opens the workout and stops the bell; returning focus must not ring again.
      await act(async () => {
        start()!.click();
        await vi.advanceTimersByTimeAsync(100);
      });
      expect(window.location.hash).toBe('#log');
      await act(async () => {
        window.dispatchEvent(new Event('focus'));
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(start()?.classList.contains('ringing')).toBe(false);
      expect(document.querySelector('.rest-done-bell')).toBeNull();
    },
  );

  it('does not announce a rest ended by taking all of it off', async () => {
    await startRest();
    await click('Take 30 seconds off the rest');
    expect(container.querySelector('[role="timer"]')).toBeNull();
    expect(container.querySelector('.workout-timer-dock')).toBeNull();
    await act(async () => vi.advanceTimersByTimeAsync(31_000));
    expect(document.querySelector('.rest-done-bell')).toBeNull();
  });

  it('logs a tri-set round before starting the rest', async () => {
    const curl: Exercise = { ...bench, id: 'curl', name: 'Biceps curl', category: 'pull' };
    vi.mocked(api.listExercises).mockResolvedValue([bench, row, curl]);
    const draft = storedDraft();
    draft.movements.push({ ...draft.movements[1], key: 'movement-2', exerciseId: curl.id });
    draft.movements.forEach((movement) => {
      movement.sets = [{ ...movement.sets[0], completed: false, rest_seconds: 30 }];
    });
    writeActiveWorkoutDraft(draft);
    const scrolledTo: Array<string | null | undefined> = [];
    HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) {
      if (this.classList.contains('movement-card'))
        scrolledTo.push(this.querySelector('h2')?.textContent);
    };
    await mount();
    const cards = () => [...container.querySelectorAll<HTMLElement>('.movement-card')];
    const upNext = () =>
      cards()
        .filter((card) => card.querySelector('.superset-up-next'))
        .map((card) => card.querySelector('h2')?.textContent);
    const logRound = async (index: number) => {
      await act(async () =>
        cards()[index].querySelector<HTMLButtonElement>('[aria-label="Complete set 1"]')!.click(),
      );
      await act(() => new Promise((resolve) => window.requestAnimationFrame(resolve)));
    };

    expect(cards()[0].querySelector('.superset-ribbon')?.textContent).toBe(
      'Tri-set · Bench press + Cable row + Biceps curl',
    );
    await logRound(0);
    expect(container.querySelector('[role="timer"]')).toBeNull();
    expect(upNext()).toEqual(['Cable row']);
    await logRound(1);
    expect(container.querySelector('[role="timer"]')).toBeNull();
    expect(upNext()).toEqual(['Biceps curl']);
    await logRound(2);
    expect(container.querySelector('[role="timer"]')).not.toBeNull();
    expect(upNext()).toEqual([]);
    expect(scrolledTo).toEqual(['Cable row', 'Biceps curl']);
  });

  it('docks its toasts above the rest pill, and ends them when the workout is minimised', async () => {
    await startRest();
    const lane = () => document.querySelector<HTMLElement>('.toast-viewport')!;
    expect(lane().classList.contains('is-bottom')).toBe(true);
    expect(lane().style.getPropertyValue('--toast-bottom')).toBe(
      'calc(5rem + env(safe-area-inset-bottom))',
    );
    await choose('Rest after set 1', '0');
    expect(toastText()).toBe('Rest time removed');
    expect(lane().contains(toastElement())).toBe(true);
    expect(lane().classList.contains('is-bottom')).toBe(true);
    await click('Minimise workout');
    expect(window.location.hash).toBe('#dashboard');
    expect(toastElement()).toBeNull();
    expect(lane().classList.contains('is-top')).toBe(true);
  });

  it('moves the rest fill by the whole 30 seconds when time is added or taken off', async () => {
    await startRest();
    await act(async () => vi.advanceTimersByTimeAsync(5_000));
    const fill = () => container.querySelector<HTMLElement>('.rest-pill-fill');
    expect(fill()?.style.transform).toBe(`scaleX(${25 / 30})`);
    await click('Add 30 seconds to the rest');
    expect(container.querySelector('.rest-pill [role="timer"]')?.textContent).toBe('0:55');
    expect(fill()?.style.transform).toBe('scaleX(1)');
    expect(fill()?.classList.contains('is-jump')).toBe(true);
    await click('Take 30 seconds off the rest');
    expect(container.querySelector('.rest-pill [role="timer"]')?.textContent).toBe('0:25');
    expect(fill()?.style.transform).toBe(`scaleX(${25 / 55})`);
  });

  it('ends the rest from its X without announcing it or pausing the workout', async () => {
    await startRest(true);
    vi.spyOn(api, 'cancelRestTimerNotification').mockResolvedValue(undefined);
    await click('End rest timer');
    expect(container.querySelector('.workout-timer-dock')).toBeNull();
    expect(container.querySelector('.logger-screen')?.classList.contains('has-rest-pill')).toBe(
      false,
    );
    expect(api.cancelRestTimerNotification).toHaveBeenCalled();
    expect(headerMeta()?.textContent).toMatch(/^Live /);
    await act(async () => vi.advanceTimersByTimeAsync(31_000));
    expect(document.querySelector('.rest-done-bell')).toBeNull();
  });

  it('pauses the live time and the rest together, keeps the rest alert waiting, then resumes both', async () => {
    const systemNotification = await startRest(true);
    await act(async () => vi.advanceTimersByTimeAsync(5_000));
    vi.spyOn(api, 'cancelRestTimerNotification').mockResolvedValue(undefined);
    vi.mocked(api.scheduleRestTimerNotification).mockClear();
    await click('Pause workout and rest timer');
    expect(headerMeta()?.textContent).toMatch(/^10:0\d•Paused$/);
    const frozenHeader = headerMeta()?.textContent;
    expect(container.querySelector('.rest-pill [role="timer"]')?.textContent).toBe('0:25');
    expect(api.cancelRestTimerNotification).toHaveBeenCalled();
    expect(readActiveWorkoutDraft()?.pausedAt).toEqual(expect.any(Number));
    // A minute later nothing has moved and no rest alert has fired.
    await act(async () => vi.advanceTimersByTimeAsync(60_000));
    expect(headerMeta()?.textContent).toBe(frozenHeader);
    expect(container.querySelector('.rest-pill [role="timer"]')?.textContent).toBe('0:25');
    expect(document.querySelector('.rest-done-bell')).toBeNull();
    // Adjusting a paused rest changes what is left without starting it.
    await click('Add 30 seconds to the rest');
    expect(container.querySelector('.rest-pill [role="timer"]')?.textContent).toBe('0:55');
    expect(api.scheduleRestTimerNotification).not.toHaveBeenCalled();
    await click('Resume workout and rest timer');
    expect(headerMeta()?.textContent).toMatch(/^Live 10:0\d$/);
    expect(readActiveWorkoutDraft()).toMatchObject({ pausedAt: null, pausedMs: 60_000 });
    expect(api.scheduleRestTimerNotification).toHaveBeenCalledWith(
      expect.objectContaining({ delay_seconds: 55 }),
    );
    await act(async () => vi.advanceTimersByTimeAsync(55_000));
    expect(document.querySelector('.rest-done-bell')?.getAttribute('aria-label')).toContain(
      'Rest complete',
    );
    expect(systemNotification).not.toHaveBeenCalled();
  });

  it('pauses from the workout menu with no rest, and completing a set resumes the workout', async () => {
    vi.useFakeTimers();
    const draft = storedDraft();
    draft.movements[0].sets[0].completed = false;
    draft.movements[0].sets[0].rest_seconds = 30;
    writeActiveWorkoutDraft(draft);
    await mount();
    expect(container.querySelector('[role="timer"]')).toBeNull();
    expect(container.querySelector('.workout-timer-dock')).toBeNull();
    await click('Workout options');
    await click('Pause workout');
    expect(headerMeta()?.textContent).toContain('Paused');
    expect(headerMeta()?.querySelector('.workout-header-pause')).toBeNull();
    await click('Workout options');
    expect(
      container.querySelector('[role="menuitem"][aria-label="Resume workout"]'),
    ).not.toBeNull();
    await click('Workout options');
    await act(async () => vi.advanceTimersByTimeAsync(120_000));
    await click('Complete set 1');
    expect(headerMeta()?.textContent).toMatch(/^Live 10:0\d$/);
    expect(container.querySelector('.rest-pill [role="timer"]')?.textContent).toBe('0:30');
    expect(readActiveWorkoutDraft()).toMatchObject({ pausedAt: null, pausedMs: 120_000 });
  });

  it('keeps a pause through a reload and leaves paused time out of the saved duration', async () => {
    const now = Date.now();
    // Started 10 minutes ago: 3 minutes paused earlier, and paused again 1 minute ago.
    writeActiveWorkoutDraft(
      storedDraft({ pausedMs: 180_000, pausedAt: now - 60_000, startedAt: now - 600_000 }),
    );
    await mount();
    expect(headerMeta()?.textContent).toBe('6:00•Paused');
    await click('Workout options');
    expect(
      container.querySelector('[role="menuitem"][aria-label="Resume workout"]'),
    ).not.toBeNull();
    await click('Workout options');
    vi.mocked(api.createWorkout).mockReturnValueOnce(new Promise<TrackedWorkout>(() => {}));
    await confirmFinish();
    const payload = vi.mocked(api.createWorkout).mock.calls.at(-1)![0];
    expect(payload.duration_minutes).toBe(6);
  });

  it.each([false, true])(
    'preserves background notification delivery (server scheduled: %s)',
    async (scheduled) => {
      const systemNotification = await startRest(scheduled);
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      await act(async () => vi.advanceTimersByTimeAsync(30_000));
      expect(systemNotification).toHaveBeenCalledTimes(scheduled ? 0 : 1);
      // The bell is ringing when the app is opened again.
      expect(document.querySelector('.rest-done-bell')).not.toBeNull();
    },
  );

  it('checks an overdue timer immediately when the visible app regains focus', async () => {
    await startRest();
    vi.setSystemTime(Date.now() + 31_000);
    await act(async () => window.dispatchEvent(new Event('focus')));
    expect(document.querySelector('.rest-done-bell')?.getAttribute('aria-label')).toContain(
      'Rest complete',
    );
  });

  it('rings a bell when the rest ends, with no popup, and tapping it goes to the next set', async () => {
    vi.useFakeTimers();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const draft = storedDraft();
    const [benchMovement] = draft.movements;
    benchMovement.supersetKey = null;
    benchMovement.sets = [
      { ...benchMovement.sets[0], completed: false, rest_seconds: 30 },
      { ...benchMovement.sets[0], key: 'set-0b', completed: false, rest_seconds: 30 },
      { ...benchMovement.sets[0], key: 'set-0c', completed: false, rest_seconds: 30 },
    ];
    draft.movements = [benchMovement];
    writeActiveWorkoutDraft(draft);
    const scrolled: Element[] = [];
    HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) {
      scrolled.push(this);
    };
    await mount();
    const bell = () => document.querySelector<HTMLButtonElement>('.rest-done-bell');
    await click('Complete set 1');
    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    // The rest timer's bottom-edge notch rings; there is no GO popup any more.
    expect(bell()?.getAttribute('aria-label')).toBe('Rest complete. Go to Bench press, set 2');
    expect(bell()?.querySelector('.ringing-bell')).not.toBeNull();
    expect(document.querySelector('.rest-complete-pill')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    expect(container.querySelector('.logger-screen')?.classList.contains('has-rest-notch')).toBe(
      true,
    );
    // It counts the time since the rest ended.
    await act(async () => vi.advanceTimersByTimeAsync(12_000));
    expect(bell()?.querySelector('.rest-done-over')?.textContent).toBe('+0:12');
    // Tapping it brings the next set into view and stops the bell.
    await act(async () => {
      bell()!.click();
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(bell()).toBeNull();
    expect(scrolled.some((element) => element.getAttribute('data-set-key') === 'set-0b')).toBe(
      true,
    );
    // Logging the next set also stops a ringing bell.
    await click('Complete set 2');
    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(bell()?.getAttribute('aria-label')).toBe('Rest complete. Go to Bench press, set 3');
    await click('Complete set 3');
    expect(bell()).toBeNull();
    expect(container.querySelector('.app-tab-start')?.classList.contains('ringing')).toBe(false);
  });

  it("explains in a timed popup that an exercise's only set can't be deleted", async () => {
    vi.useFakeTimers();
    const draft = storedDraft();
    draft.movements[0].sets[0].completed = false;
    writeActiveWorkoutDraft(draft);
    await mount();
    // An unticked set is open, with Delete among its own actions.
    const remove = [...container.querySelectorAll('button')].find(
      (button) => button.getAttribute('aria-label') === 'Delete set 1',
    )!;
    await act(async () => remove.click());
    const notice = toastElement();
    expect(notice?.dataset.variant).toBe('warning');
    expect(notice?.getAttribute('role')).toBe('alert');
    expect(notice?.closest('.toast-viewport')?.classList.contains('is-bottom')).toBe(true);
    expect(notice?.textContent).toContain(
      'An exercise needs at least one set. Remove the exercise instead.',
    );
    expect(container.querySelector('.logger-screen .inline-error')).toBeNull();
    expect(readActiveWorkoutDraft()?.movements[0].sets).toHaveLength(1);
    await act(async () => vi.advanceTimersByTimeAsync(TOAST_MS.important));
    expect(toastElement()).toBeNull();
  });

  it('removes only a rest, offers Undo, persists removal and restores it only on a saved edit', async () => {
    vi.useFakeTimers();
    writeActiveWorkoutDraft(storedDraft());
    await mount();
    expect(restControl()?.value).toBe('180');
    expect(container.querySelector('.rest-between button')).toBeNull();
    await choose('Rest after set 1', '0');
    expect(restControl()).toBeNull();
    expect(toastText()).toContain('Rest time removed');
    expect(container.querySelectorAll('.set-details')).toHaveLength(2);
    await act(async () => toastButton('Undo')!.click());
    expect(restControl()?.value).toBe('180');
    await choose('Rest after set 1', '0');
    expect(restControl()).toBeNull();
    await act(async () => vi.advanceTimersByTimeAsync(TOAST_MS.quick));
    expect(toastElement()).toBeNull();
    expect(readActiveWorkoutDraft()?.movements[0].sets[0].rest_seconds).toBeNull();
    // Reload the app to prove no default rest row is recreated from the saved draft.
    await act(async () => root.unmount());
    root = createToastRoot(container);
    await mount();
    expect(restControl()).toBeNull();
    await click('Edit weight for set 1');
    expect(
      container.querySelector<HTMLSelectElement>('[aria-label="Rest time for set 1"]')?.value,
    ).toBe('0');
    await click('Done editing set 1');
    expect(restControl()).toBeNull();
    expect(readActiveWorkoutDraft()?.movements[0].sets[0].rest_seconds).toBeNull();
    await click('Edit weight for set 1');
    await choose('Rest time for set 1', '30');
    expect(restControl()).toBeNull();
    await click('Done editing set 1');
    expect(restControl()?.value).toBe('30');
    expect(container.querySelector('[role="timer"]')).toBeNull();
    await click('Edit weight for set 1');
    await choose('Rest time for set 1', '0');
    await click('Done editing set 1');
    expect(restControl()).toBeNull();
    expect(toastText()).toContain('Rest time removed');
    await act(async () => toastButton('Undo')!.click());
    expect(restControl()?.value).toBe('30');
  });

  it('logs a set with no rest without starting a timer or restoring the removed rest', async () => {
    const draft = storedDraft();
    draft.movements[0].sets[0].completed = false;
    draft.movements[0].sets[0].rest_seconds = null;
    writeActiveWorkoutDraft(draft);
    await mount();
    expect(
      container.querySelector<HTMLSelectElement>('[aria-label="Rest time for set 1"]')?.value,
    ).toBe('0');
    await click('Complete set 1');
    expect(restControl()).toBeNull();
    expect(container.querySelector('[role="timer"]')).toBeNull();
    const savedSet = readActiveWorkoutDraft()?.movements[0].sets[0];
    expect(savedSet?.rest_seconds).toBeNull();
    expect(savedSet?.completed).toBe(true);
  });

  it('hides rest rows without removing saved durations or disabling the countdown', async () => {
    window.localStorage.setItem('gym-logger-show-rest-times', 'disabled');
    const draft = storedDraft();
    draft.movements[0].sets[0].completed = false;
    writeActiveWorkoutDraft(draft);
    await mount();
    expect(restControl()).toBeNull();
    await click('Complete set 1');
    expect(container.querySelector('[role="timer"]')).not.toBeNull();
    expect(readActiveWorkoutDraft()?.movements[0].sets[0].rest_seconds).toBe(180);
  });

  it('keeps cancelled swipes and removes rest with a completed touch swipe and Undo', async () => {
    vi.useFakeTimers();
    writeActiveWorkoutDraft(storedDraft());
    await mount();
    const shell = restControl()!.closest<HTMLElement>('.set-swipe-shell')!;
    shell.setPointerCapture = vi.fn();
    shell.hasPointerCapture = vi.fn().mockReturnValue(false);
    async function swipe(x: number, y = 0) {
      await act(async () => {
        for (const [type, clientX, clientY] of [
          ['pointerdown', 220, 10],
          ['pointermove', 220 + x, 10 + y],
          ['pointerup', 220 + x, 10 + y],
        ] as const) {
          const event = new Event(type, { bubbles: true, cancelable: true });
          Object.assign(event, {
            pointerId: 1,
            isPrimary: true,
            pointerType: 'touch',
            clientX,
            clientY,
          });
          shell.dispatchEvent(event);
        }
      });
      await act(async () => vi.advanceTimersByTimeAsync(300));
    }
    await swipe(-30);
    expect(restControl()).not.toBeNull();
    await swipe(-120, 180);
    expect(restControl()).not.toBeNull();
    await swipe(-160);
    expect(restControl()).toBeNull();
    expect(container.querySelectorAll('.set-details')).toHaveLength(2);
    await act(async () => toastButton('Undo')!.click());
    expect(restControl()?.value).toBe('180');
  });
});

describe('empty sets', () => {
  const emptySet = (
    key: string,
    update: Partial<ActiveWorkoutDraft['movements'][0]['sets'][0]>,
  ) => ({
    ...createWorkoutSet('strength', undefined, false),
    key,
    restRevealed: true,
    ...update,
  });

  it('opens an empty set at its reps instead of ticking it', async () => {
    const draft = storedDraft();
    draft.movements = [draft.movements[0]];
    draft.movements[0].sets.push(emptySet('empty', {}));
    writeActiveWorkoutDraft(draft);
    await mount();

    const tick = () => container.querySelector<HTMLButtonElement>('[aria-label="Complete set 2"]')!;
    await act(async () => tick().click());
    expect(readActiveWorkoutDraft()!.movements[0].sets[1].completed).toBe(false);
    const row = container.querySelector('[data-set-key="empty"]')!;
    const reps = row.querySelector<HTMLInputElement>('[data-set-field="reps"]')!;
    expect(row.querySelector('.set-entry-error')?.textContent).toBe('Enter reps to log this set.');
    expect(reps.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(reps);

    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(reps, '12');
      reps.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(row.querySelector('.set-entry-error')).toBeNull();
    expect(reps.hasAttribute('aria-invalid')).toBe(false);

    await act(async () => tick().click());
    expect(readActiveWorkoutDraft()!.movements[0].sets[1]).toMatchObject({
      reps: 12,
      completed: true,
    });
  });

  it('saves an already ticked set with nothing entered as unticked', async () => {
    const draft = storedDraft();
    // Ticked before the check existed: only the automatic bodyweight is attached.
    draft.movements[0].sets.unshift(
      emptySet('ticked-empty', {
        set_type: 'warmup',
        warmup: true,
        bodyweight_kg: 83.3,
        completed: true,
      }),
    );
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.createWorkout).mockReturnValueOnce(new Promise<TrackedWorkout>(() => {}));
    await mount();
    await confirmFinish();

    const payload = vi.mocked(api.createWorkout).mock.calls[0][0] as WorkoutInput;
    expect(payload.movements[0].sets.map((set) => set.completed)).toEqual([false, true]);
    expect(payload.movements[1].sets.map((set) => set.completed)).toEqual([true]);
  });
});

describe('inserting sets', () => {
  const insertButton = (label: string) =>
    container.querySelector<HTMLButtonElement>(`.movement-card [aria-label="${label}"]`);

  it('adds a set at the start or between sets, copying the neighbouring set', async () => {
    const draft = storedDraft();
    const movement = draft.movements[0];
    draft.movements = [movement];
    movement.sets = [
      { ...movement.sets[0], key: 'first', weight_kg: 60, reps: 10, rest_seconds: 120 },
      { ...movement.sets[0], key: 'second', weight_kg: 85, reps: 6, completed: false },
    ];
    writeActiveWorkoutDraft(draft);
    await mount();

    // The completed first set shows its rest divider, which carries the between-sets "+".
    expect(insertButton('Add set before set 2')?.closest('.rest-between')).not.toBeNull();
    // Nothing after the last set: the Add set button covers the end of the list.
    expect(insertButton('Add set before set 3')).toBeNull();

    await act(async () => insertButton('Add set at start')!.click());
    let sets = readActiveWorkoutDraft()!.movements[0].sets;
    expect(sets.map((set) => set.key).slice(1)).toEqual(['first', 'second']);
    expect(sets[0]).toMatchObject({ weight_kg: 60, reps: 10, completed: false });
    // The inserted set copies the rest too, shown dim until it is ticked.
    expect(
      container
        .querySelector('.movement-card [aria-label="Rest after set 1"]')
        ?.closest('.rest-between')
        ?.classList.contains('rest-is-suggested'),
    ).toBe(true);
    expect(insertButton('Add set before set 2')?.closest('.rest-between')).not.toBeNull();

    await act(async () => insertButton('Add set before set 3')!.click());
    sets = readActiveWorkoutDraft()!.movements[0].sets;
    expect(sets).toHaveLength(4);
    expect(sets[1].key).toBe('first');
    expect(sets[2]).toMatchObject({ weight_kg: 60, completed: false });
    expect(sets[3].key).toBe('second');
  });

  it("slots a set in between suggestions, showing each one's rest dim until it is ticked", async () => {
    const draft = storedDraft();
    const movement = draft.movements[0];
    draft.movements = [movement];
    movement.sets = [1, 2].map((number) => ({
      ...movement.sets[0],
      key: `suggested-${number}`,
      completed: false,
      fromPrevious: true,
      restRevealed: false,
      weight_kg: number * 40,
    }));
    writeActiveWorkoutDraft(draft);
    await mount();

    const restAfter = (number: number) =>
      container.querySelector<HTMLSelectElement>(
        `.movement-card [aria-label="Rest after set ${number}"]`,
      );
    const dim = (number: number) =>
      restAfter(number)?.closest('.rest-between')?.classList.contains('rest-is-suggested');
    // Last time's rest shows dim under each suggestion, with the between-sets "+" on it.
    const between = insertButton('Add set before set 2');
    expect(between?.closest('.rest-between')).not.toBeNull();
    expect(dim(1)).toBe(true);
    await act(async () => between!.click());
    const sets = readActiveWorkoutDraft()!.movements[0].sets;
    expect(sets.map((set) => set.weight_kg)).toEqual([40, 40, 80]);
    expect(sets[1].key).not.toMatch(/^suggested-/);
    expect(restAfter(2)?.value).toBe(String(sets[0].rest_seconds));
    expect(dim(2)).toBe(true);

    // Ticking the inserted set confirms the rest it copied and starts the timer.
    await act(async () => insertButton('Complete set 2')!.click());
    expect(restAfter(2)?.value).toBe(String(sets[0].rest_seconds));
    expect(dim(2)).toBe(false);
    expect(container.querySelector('[role="timer"]')).not.toBeNull();
  });

  it('adds the rest chosen from the menu in the gap below a set', async () => {
    const draft = storedDraft();
    const movement = draft.movements[0];
    draft.movements = [movement];
    movement.sets = [
      { ...movement.sets[0], key: 'no-rest', completed: false, rest_seconds: null },
      { ...movement.sets[0], key: 'next', completed: false, rest_seconds: 90 },
    ];
    writeActiveWorkoutDraft(draft);
    await mount();

    const addRest = container.querySelector<HTMLSelectElement>(
      '.movement-card select[aria-label="Add rest after set 1"]',
    );
    expect(addRest?.closest('.set-insert-row')).not.toBeNull();
    // Only between sets: nothing before the first set or after the last.
    expect(container.querySelectorAll('.movement-card .set-add-rest')).toHaveLength(1);
    // Opening the menu adds nothing until a time is picked.
    await act(async () => addRest!.click());
    expect(readActiveWorkoutDraft()!.movements[0].sets[0].rest_seconds).toBeNull();
    await act(async () => {
      addRest!.value = '150';
      addRest!.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // The chosen rest is stored, and the gap becomes a rest divider.
    expect(readActiveWorkoutDraft()!.movements[0].sets[0].rest_seconds).toBe(150);
    expect(insertButton('Add rest after set 1')).toBeNull();
    expect(
      container.querySelector<HTMLSelectElement>('.rest-between [aria-label="Rest after set 1"]')
        ?.value,
    ).toBe('150');
    expect(insertButton('Add set before set 2')?.closest('.rest-between')).not.toBeNull();
  });
});

describe('hold to reorder workout sets', () => {
  afterEach(() => {
    Reflect.deleteProperty(document, 'elementFromPoint');
  });
  it.each(['strength', 'cardio'] as const)(
    'requires half a second before highlighting and moving a %s set',
    async (kind) => {
      const draft = storedDraft();
      const movement = draft.movements[0];
      movement.machinePhotoIds = [];
      movement.sets = [1, 2, 3].map((number) => ({
        ...movement.sets[0],
        key: `hold-set-${number}`,
        reps: number * 5,
      }));
      if (kind === 'cardio') {
        vi.mocked(api.listExercises).mockResolvedValue([{ ...bench, kind, category: 'cardio' }]);
      }
      draft.movements = [movement];
      writeActiveWorkoutDraft(draft);
      await mount();
      vi.useFakeTimers();
      const rows = () => [...container.querySelectorAll<HTMLElement>('.set-details')];
      const handle = container.querySelector<HTMLButtonElement>('.set-drag-handle')!;
      handle.setPointerCapture = vi.fn();
      handle.hasPointerCapture = vi.fn().mockReturnValue(false);
      Object.defineProperty(document, 'elementFromPoint', {
        configurable: true,
        value: vi.fn(() => rows()[2]),
      });
      const pointer = async (type: string) => {
        const event = new Event(type, { bubbles: true, cancelable: true });
        Object.assign(event, {
          pointerId: 1,
          isPrimary: true,
          pointerType: 'touch',
          button: 0,
          clientX: 100,
          clientY: 200,
        });
        await act(async () => {
          handle.dispatchEvent(event);
        });
      };
      await pointer('pointerdown');
      await act(async () => {
        vi.advanceTimersByTime(499);
      });
      expect(container.querySelector('.set-dragging')).toBeNull();
      expect(handle.setPointerCapture).not.toHaveBeenCalled();
      await act(async () => {
        vi.advanceTimersByTime(1);
      });
      expect(rows()[0].classList.contains('set-dragging')).toBe(true);
      expect(handle.setPointerCapture).toHaveBeenCalledWith(1);
      await pointer('pointermove');
      expect(rows()[2].classList.contains('set-drop-target')).toBe(true);
      await pointer('pointerup');
      expect(rows().map((row) => row.dataset.setKey)).toEqual([
        'hold-set-2',
        'hold-set-3',
        'hold-set-1',
      ]);
      expect(container.querySelector('.set-dragging, .set-drop-target')).toBeNull();
      expect(readActiveWorkoutDraft()?.movements[0].sets.map((set) => set.key)).toEqual([
        'hold-set-2',
        'hold-set-3',
        'hold-set-1',
      ]);
    },
  );
});

describe('active workout recovery at startup', () => {
  it('flushes the live draft before an update and blocks refresh if device storage fails', async () => {
    const draft = storedDraft();
    writeActiveWorkoutDraft(draft);
    await mount();
    const refresh = new Event(BEFORE_APP_REFRESH_EVENT, { cancelable: true });
    expect(window.dispatchEvent(refresh)).toBe(true);
    expectPreserved(draft);
    const save = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('device storage is full');
    });
    const blocked = new Event(BEFORE_APP_REFRESH_EVENT, { cancelable: true });
    expect(window.dispatchEvent(blocked)).toBe(false);
    expectPreserved(draft);
    save.mockRestore();
    expect(window.dispatchEvent(new Event(BEFORE_APP_REFRESH_EVENT, { cancelable: true }))).toBe(
      true,
    );
  });

  it('restores every movement, set and note before the first draft write on a normal reload', async () => {
    const draft = storedDraft();
    writeActiveWorkoutDraft(draft);
    await mount();
    expect(container.textContent).toContain('Bench press');
    expect(container.textContent).toContain('Cable row');
    expectPreserved(draft);
  });

  it('keeps multiline set notes when editing, closing and recovering a workout', async () => {
    writeActiveWorkoutDraft(storedDraft());
    await mount();
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Edit note for set 1"]')!.click(),
    );
    const editor = container.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Note for set 1"]',
    )!;
    expect(editor).not.toBeNull();
    expect(document.activeElement).toBe(editor);
    const note = `Keep the elbows tucked and lower slowly.\n${'LongNote'.repeat(20)}`;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
        editor,
        note,
      );
      editor.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Done editing set 1"]')!.click(),
    );
    expect(container.querySelector('[aria-label="Edit note for set 1"]')?.textContent).toBe(note);
    expect(readActiveWorkoutDraft()?.movements[0].sets[0].notes).toBe(note);
    await act(async () => root.unmount());
    root = createToastRoot(container);
    await mount();
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Edit note for set 1"]')!.click(),
    );
    expect(
      container.querySelector<HTMLTextAreaElement>('[aria-label="Note for set 1"]')?.value,
    ).toBe(note);
  });

  it('keeps the original draft while the catalogue request is delayed, then restores it', async () => {
    const draft = storedDraft();
    writeActiveWorkoutDraft(draft);
    let resolveCatalogue!: (exercises: Exercise[]) => void;
    vi.mocked(api.listExercises).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveCatalogue = resolve;
      }),
    );
    await mount();
    expect(container.querySelector('.workout-movements')).toBeNull();
    expect(readActiveWorkoutDraft()).toEqual(draft);
    await act(async () => resolveCatalogue([bench, row]));
    expect(container.textContent).toContain('Cable row');
    expectPreserved(draft);
  });

  it('preserves a failed startup draft and restores it through the retry control', async () => {
    const draft = storedDraft();
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.listExercises).mockRejectedValueOnce(new Error('Catalogue unavailable'));
    await mount();
    expect(container.textContent).toContain('Your saved workout is safe on this device');
    expect(container.textContent).toContain('Catalogue unavailable');
    expect(readActiveWorkoutDraft()).toEqual(draft);
    await act(async () => retry());
    expect(container.textContent).toContain('Bench press');
    expect(container.textContent).toContain('Cable row');
    expectPreserved(draft);
  });

  it('never writes a partial workout when one saved exercise is missing from the catalogue', async () => {
    const draft = storedDraft();
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.listExercises).mockResolvedValueOnce([bench]);
    const serverList = vi.spyOn(api, 'listServerExercises').mockResolvedValueOnce([bench]);
    await mount();
    expect(container.textContent).toContain("An exercise in this workout can't be found any more.");
    expect(readActiveWorkoutDraft()).toEqual(draft);
    serverList.mockResolvedValueOnce([bench, row]);
    await act(async () => retry('Try again'));
    expect(container.textContent).toContain('Cable row');
    expectPreserved(draft);
  });
});

describe('phantom workout prevention', () => {
  beforeEach(() => {
    vi.mocked(api.createWorkout).mockReset();
  });

  function expectNoActiveWorkout() {
    expect(readActiveWorkoutDraft()).toBeNull();
    expect(container.querySelector('.logger-screen')).toBeNull();
    expect(container.querySelector('[aria-label="Resume active workout"]')).toBeNull();
    expect(container.querySelector('[aria-label="Start workout"]')).not.toBeNull();
  }

  it('does not start a workout from an old logger link, including after eight hours and background events', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await mount();
    expect(window.location.hash).toBe('#dashboard');
    expectNoActiveWorkout();

    vi.setSystemTime(Date.now() + 8 * 60 * 60 * 1000);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pagehide'));
    });
    expectNoActiveWorkout();
    expect(api.createWorkout).not.toHaveBeenCalled();
    expect(api.updateWorkout).not.toHaveBeenCalled();
  });

  it('does not recreate a workout when browser history returns to the logger after a successful save', async () => {
    writeActiveWorkoutDraft(storedDraft());
    vi.mocked(api.createWorkout).mockResolvedValueOnce(remoteWorkout());
    await mount();
    await confirmFinish();
    expect(api.createWorkout).toHaveBeenCalledOnce();
    expectNoActiveWorkout();

    await act(async () => restoreOldLoggerLocation());
    expect(window.location.hash).toBe('#dashboard');
    await act(async () => window.dispatchEvent(new Event('pagehide')));
    expectNoActiveWorkout();
    expect(api.createWorkout).toHaveBeenCalledOnce();
  });

  it('refreshes from the revision the save reported instead of asking for it again', async () => {
    writeActiveWorkoutDraft(storedDraft());
    vi.mocked(api.createWorkout).mockResolvedValueOnce(remoteWorkout());
    vi.mocked(revisionAfterSave).mockReturnValueOnce('after-save');
    await mount();
    const revisionChecks = vi.mocked(api.workoutRevision).mock.calls.length;

    await confirmFinish();

    await vi.waitFor(() =>
      expect(api.listWorkouts).toHaveBeenLastCalledWith(
        expect.any(String),
        'after-save',
        expect.any(String),
        expect.any(Function),
      ),
    );
    expect(api.dashboard).toHaveBeenCalledTimes(2);
    expect(api.workoutRevision).toHaveBeenCalledTimes(revisionChecks);
  });

  it('closes the original logger without replacing it when a save succeeds after returning to the logger', async () => {
    writeActiveWorkoutDraft(storedDraft());
    let finishSave!: (workout: TrackedWorkout) => void;
    vi.mocked(api.createWorkout).mockReturnValueOnce(
      new Promise((resolve) => {
        finishSave = resolve;
      }),
    );
    await mount();
    await confirmFinish();
    expect(window.location.hash).toBe('#dashboard');
    // Really back, from the finish popup's entry to one of an older release.
    const popup = window.history.state;
    expect(popup).toMatchObject({ view: 'popup', index: 1 });
    window.history.replaceState(createAppHistoryState('log', 0), '', '#log');
    window.history.pushState(popup, '', '#dashboard');
    await browserBack();
    expect(window.history.state).toMatchObject({ tab: 'dashboard', index: 0 });
    expect(window.location.hash).toBe('#dashboard');
    expect(container.querySelector('.logger-screen')).toBeNull();
    expect(finishedSave()).toBeDefined();

    await act(async () => finishSave(remoteWorkout()));
    expect(window.location.hash).toBe('#dashboard');
    await act(async () => window.dispatchEvent(new Event('pagehide')));
    expectNoActiveWorkout();
    expect(api.createWorkout).toHaveBeenCalledOnce();
  });

  it.each(['clears', 'replaces'] as const)(
    'stops a stale logger when another tab %s its draft, before background handlers can rewrite or auto-save it',
    async (change) => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.mocked(api.createWorkout).mockResolvedValue(remoteWorkout());
      const original = storedDraft();
      writeActiveWorkoutDraft(original);
      await mount();
      const oldValue = window.localStorage.getItem(ACTIVE_WORKOUT_DRAFT_KEY);
      vi.setSystemTime(Date.now() + 8 * 60 * 60 * 1000);
      const replacement = storedDraft({
        startedAt: Date.now(),
        updatedAt: Date.now(),
        lastActiveAt: Date.now(),
        inactiveFinishAt: Date.now() + 3 * 60 * 60 * 1000,
        name: 'Workout started in the other tab',
        notes: 'New session must survive the stale tab',
      });
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');

      await act(async () => {
        if (change === 'clears') window.localStorage.removeItem(ACTIVE_WORKOUT_DRAFT_KEY);
        else writeActiveWorkoutDraft(replacement);
        window.dispatchEvent(
          new StorageEvent('storage', {
            key: ACTIVE_WORKOUT_DRAFT_KEY,
            oldValue,
            newValue: window.localStorage.getItem(ACTIVE_WORKOUT_DRAFT_KEY),
            storageArea: window.localStorage,
          }),
        );
        // These events run before React commits the storage listener's state update.
        window.dispatchEvent(new Event('pagehide'));
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new Event('focus'));
      });

      if (change === 'clears') expectNoActiveWorkout();
      else expect(readActiveWorkoutDraft()).toMatchObject(replacement);
      expect(api.createWorkout).not.toHaveBeenCalled();
      expect(api.updateWorkout).not.toHaveBeenCalled();
    },
  );

  it('keeps one client session identity across a failed save, reload and retry', async () => {
    writeActiveWorkoutDraft(storedDraft());
    vi.mocked(api.createWorkout).mockRejectedValueOnce(new Error('Connection lost.'));
    await mount();
    const clientSessionId = readActiveWorkoutDraft()?.clientSessionId;
    expect(clientSessionId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    await confirmFinish();
    expect(vi.mocked(api.createWorkout).mock.calls[0][0].client_session_id).toBe(clientSessionId);
    expect(readFinishedWorkouts()[0]?.clientSessionId).toBe(clientSessionId);
    expect(readActiveWorkoutDraft()).toBeNull();

    await act(async () => root.unmount());
    vi.mocked(api.createWorkout).mockResolvedValueOnce(remoteWorkout());
    root = createToastRoot(container);
    await mount();
    expect(api.createWorkout).toHaveBeenCalledTimes(2);
    expect(vi.mocked(api.createWorkout).mock.calls[1][0].client_session_id).toBe(clientSessionId);
    expectNoActiveWorkout();
  });
});

describe('finishing workouts in the background', () => {
  it('says how many sets are ticked before finishing a workout with unticked sets', async () => {
    const draft = storedDraft();
    draft.movements[0].sets.push({
      ...draft.movements[0].sets[0],
      key: 'set-unticked',
      completed: false,
    });
    writeActiveWorkoutDraft(draft);
    await mount();
    const finish = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Finish workout',
    )!;
    await act(async () => finish.click());
    expect(
      document.querySelector('.workout-finish-dialog .workout-finish-summary')?.textContent,
    ).toBe('2 of 3 working sets ticked');
    expect(document.querySelector('.workout-finish-dialog')?.textContent).toContain(
      "Unticked sets won't count.",
    );
    await closeFinishConfirmation();
    expect(api.createWorkout).not.toHaveBeenCalled();
  });

  it('finishes without asking when every entered set is ticked, offering to resume it', async () => {
    const draft = storedDraft();
    // An empty row left unticked is not a set and needs no decision.
    draft.movements[0].sets.push({
      ...draft.movements[0].sets[0],
      key: 'set-empty',
      reps: null,
      weight_kg: null,
      completed: false,
    });
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.createWorkout).mockImplementation(async (payload) => {
      const saved = {
        ...remoteWorkout(),
        client_session_id: payload.client_session_id,
        workout_date: payload.workout_date,
      };
      // The refresh after saving lists it, as the server would, so its pop-up stays open.
      vi.mocked(api.listWorkouts).mockResolvedValue([saved]);
      return saved;
    });
    await mount();
    const finish = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Finish workout',
    )!;
    await act(async () => finish.click());
    expect(document.querySelector('.workout-finish-dialog')).toBeNull();
    expect(api.createWorkout).toHaveBeenCalledOnce();
    const resume = [...finishedPopup()!.querySelectorAll('button')].find(
      (button) => button.textContent === 'Resume workout',
    )!;
    await vi.waitFor(() => expect(resume.disabled).toBe(false));
    await act(async () => resume.click());
    expect(window.location.hash).toBe('#log');
    expect(finishedPopup()).toBeNull();
  });

  it('explains how to finish an empty workout without discarding it', async () => {
    const draft = storedDraft({ movements: [] });
    writeActiveWorkoutDraft(draft);
    await mount();
    await openFinishBlocker();
    expect(finishBlocker()).toContain(
      'Your workout has no exercises yet. Add an exercise, enter a set and tap its tick',
    );
    await keepWorkingOut();
    expect(api.createWorkout).not.toHaveBeenCalled();
    expectPreserved(draft);
  });

  it.each(['no sets', 'blank set', 'unticked set'])(
    'explains the completion tick when an exercise has %s and preserves the workout',
    async (state) => {
      const draft = storedDraft();
      draft.movements = draft.movements.map((movement) => ({
        ...movement,
        sets:
          state === 'no sets'
            ? []
            : [
                {
                  ...(state === 'blank set' ? createWorkoutSet('strength') : movement.sets[0]),
                  key: movement.sets[0].key,
                  completed: false,
                },
              ],
      }));
      writeActiveWorkoutDraft(draft);
      await mount();
      await openFinishBlocker();
      expect(finishBlocker()).toContain(
        'No sets have been marked complete. Add or fill in a set, then tap the tick beside that set or its exercise.',
      );
      await keepWorkingOut();
      expect(api.createWorkout).not.toHaveBeenCalled();
      expectPreserved(draft);
    },
  );

  it.each([false, true])(
    'keeps a 23:30–00:30 workout on its start day (restored after midnight: %s)',
    async (restoreAfterMidnight) => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const startedAt = new Date(2026, 9, 27, 23, 30).getTime();
      const endedAt = new Date(2026, 9, 28, 0, 30).getTime();
      vi.setSystemTime(startedAt);
      const draft = storedDraft({
        startedAt,
        updatedAt: startedAt,
        lastActiveAt: startedAt,
        inactiveFinishAt: startedAt + 3 * 60 * 60 * 1000,
        workoutDate: '2026-10-27',
      });
      writeActiveWorkoutDraft(draft);
      vi.mocked(api.createWorkout).mockImplementationOnce(async (payload) => ({
        ...payload,
        id: 'overnight-workout',
        movements: [],
        is_sample: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }));
      if (restoreAfterMidnight) vi.setSystemTime(endedAt);
      await mount();
      if (!restoreAfterMidnight) vi.setSystemTime(endedAt);
      await confirmFinish();
      expect(api.createWorkout).toHaveBeenCalledOnce();
      expect(vi.mocked(api.createWorkout).mock.calls[0][0]).toMatchObject({
        workout_date: '2026-10-27',
        duration_minutes: 60,
      });
    },
  );

  it('returns to Today before the server responds, preserves recovery, and does not interrupt later navigation', async () => {
    const draft = storedDraft();
    writeActiveWorkoutDraft(draft);
    let finishSave!: (workout: TrackedWorkout) => void;
    vi.mocked(api.createWorkout).mockReturnValueOnce(
      new Promise((resolve) => {
        finishSave = resolve;
      }),
    );
    await mount();
    await confirmFinish();
    expect(api.createWorkout).toHaveBeenCalledOnce();
    expect(window.location.hash).toBe('#dashboard');
    // The finished workout syncs from its own queue, so another can start straight away.
    expect(
      container.querySelector<HTMLButtonElement>('[aria-label="Start workout"]')?.disabled,
    ).toBe(false);
    expect(container.querySelector('.app-tab-start.live')).toBeNull();
    expect(container.querySelector('.pending-workout-save')).toBeNull();
    expect(container.querySelector('.background-activity-bar')).toBeNull();
    expect(toasts()).toEqual([]);
    expectPreserved(draft);
    expect(window.dispatchEvent(new Event(BEFORE_APP_REFRESH_EVENT, { cancelable: true }))).toBe(
      true,
    );

    const history =
      container.querySelector<HTMLButtonElement>('[data-tab="history"]') ??
      [...container.querySelectorAll('button')].find(
        (button) => button.textContent === 'Training',
      )!;
    await act(async () => history.click());
    expect(window.location.hash).toBe('#training');
    await act(async () =>
      finishSave({
        ...vi.mocked(api.createWorkout).mock.calls[0][0],
        id: 'finished-workout',
        movements: [],
        is_sample: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }),
    );
    expect(window.location.hash).toBe('#training');
    expect(readActiveWorkoutDraft()).toBeNull();
    expect(container.querySelector('.background-activity-bar')).toBeNull();
  });

  it('keeps the configured calendar week and workout colour while showing an offline finish', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 23, 12));
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    vi.mocked(api.dashboard).mockResolvedValue({
      recommendation: null,
      heatmap: [],
      weekly_sets: { week_start: '2026-10-18', week_end: '2026-10-24', muscle_groups: [] },
    } as unknown as DashboardData);
    writeActiveWorkoutDraft(storedDraft({ workoutDate: '2026-10-23' }));
    await mount();
    await confirmFinish();
    const days = container.querySelectorAll<HTMLButtonElement>('.week-strip .week-strip-day');
    expect(days[0].dataset.date).toBe('2026-10-18');
    // The card opens on this week; its calendar isn't drawn until asked for.
    expect(container.querySelector('.week-card .week-strip')).not.toBeNull();
    expect(container.querySelector('.home-sections .calendar-month')).toBeNull();
    const finishedDay = container.querySelector<HTMLButtonElement>(
      '.week-strip [data-date="2026-10-23"]',
    )!;
    expect(finishedDay.getAttribute('aria-label')).toContain('View 1 workout');
    expect(finishedDay.style.getPropertyValue('--day-ring')).toBe('#8b5cf6');
    await act(async () => finishedDay.click());
    expect(document.querySelector('.calendar-day-detail')?.textContent).toContain(
      'Recovery workout',
    );
    // Only the tapped day is marked.
    expect(
      [...container.querySelectorAll('.home-sections [data-date="2026-10-23"].selected')].map(
        (day) => day.closest('.week-card') !== null,
      ),
    ).toEqual([true]);
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>('.calendar-day-detail .popup-dialog-close')!
        .click(),
    );
    expect(container.querySelector('.home-sections .selected')).toBeNull();
    expect(container.querySelector('.background-activity-bar')).toBeNull();
    expect(api.createWorkout).not.toHaveBeenCalled();
  });

  it('lists the finished workout from this device while it syncs, then swaps in the saved one', async () => {
    const draft = storedDraft();
    writeActiveWorkoutDraft(draft);
    let finishSave!: (workout: TrackedWorkout) => void;
    vi.mocked(api.createWorkout).mockReturnValueOnce(
      new Promise((resolve) => {
        finishSave = resolve;
      }),
    );
    await mount();
    await confirmFinish();
    await navigateTo('Training');
    const card = () =>
      [...container.querySelectorAll('.history-card')].find((item) =>
        item.textContent?.includes('Recovery workout'),
      );
    expect(card()).toBeDefined();
    expect(card()?.querySelector('.syncing-tag')).toBeNull();
    await act(async () =>
      card()!.querySelector<HTMLButtonElement>('.history-card-summary')!.click(),
    );
    const buttonLabels = () =>
      [...card()!.querySelectorAll('button')].map((button) => button.textContent?.trim());
    expect(buttonLabels()).not.toContain('Edit');
    expect(buttonLabels()).not.toContain('Delete');

    const payload = vi.mocked(api.createWorkout).mock.calls[0][0];
    const saved = {
      ...remoteWorkout('Recovery workout'),
      id: 'finished-workout',
      client_session_id: payload.client_session_id,
      workout_date: payload.workout_date,
      is_sample: false,
    };
    vi.mocked(api.listWorkouts).mockResolvedValue([saved]);
    await act(async () => finishSave(saved));
    expect(card()).toBeDefined();
    expect(card()!.querySelector('.syncing-tag')).toBeNull();
    expect(
      [...container.querySelectorAll('.history-card')].filter((item) =>
        item.textContent?.includes('Recovery workout'),
      ),
    ).toHaveLength(1);
  });

  it('finishes quietly and does not show a saved popup after the upload completes', async () => {
    const draft = storedDraft();
    writeActiveWorkoutDraft(draft);
    let finishSave!: (workout: TrackedWorkout) => void;
    vi.mocked(api.createWorkout).mockReturnValueOnce(
      new Promise((resolve) => {
        finishSave = resolve;
      }),
    );
    await mount();
    await confirmFinish();
    const toast = () => toasts()[0] ?? null;
    expect(toast()).toBeNull();
    expect(container.querySelector('.background-activity-bar')).toBeNull();

    const payload = vi.mocked(api.createWorkout).mock.calls[0][0];
    await act(async () =>
      finishSave({
        ...remoteWorkout('Recovery workout'),
        id: 'finished-workout',
        client_session_id: payload.client_session_id,
      }),
    );
    expect(readActiveWorkoutDraft()).toBeNull();
    expect(toast()).toBeNull();
    expect(container.querySelector('.background-activity-bar')).toBeNull();
  });

  function queuedWorkout(name: string, minutesAgo: number): FinishedWorkout {
    const startedAt = Date.now() - minutesAgo * 60_000;
    const clientSessionId = crypto.randomUUID();
    const draft = storedDraft({
      name,
      clientSessionId,
      startedAt,
      updatedAt: startedAt,
      lastActiveAt: startedAt,
      inactiveFinishAt: startedAt + 3 * 60 * 60 * 1000,
    });
    return {
      ...draft,
      pendingSave: {
        userId: null,
        finishedAt: startedAt + 30 * 60_000,
        workoutId: null,
        payload: {
          client_session_id: clientSessionId,
          name,
          workout_date: draft.workoutDate,
          category: draft.category,
          notes: null,
          duration_minutes: 30,
          start_time: null,
          end_time: null,
          movements: [
            {
              exercise_id: bench.id,
              notes: null,
              machine_photo_ids: [],
              sets: [
                {
                  ...createWorkoutSet('strength'),
                  reps: 8,
                  weight_kg: 80,
                  set_type: 'normal',
                  warmup: false,
                  completed: true,
                },
              ],
            },
          ],
        },
      },
    };
  }

  it('moves a finished workout from an earlier release out of the way, then syncs it once', async () => {
    const legacy = queuedWorkout('Earlier release workout', 90);
    // Releases before the queue kept the finished workout inside the active draft.
    writeActiveWorkoutDraft(legacy);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    window.history.replaceState(null, '', '#dashboard');
    await mount();
    expect(readActiveWorkoutDraft()).toBeNull();
    expect(readFinishedWorkouts().map((item) => item.name)).toEqual(['Earlier release workout']);
    expect(container.querySelector('.pending-workout-save')).toBeNull();
    expect(container.querySelector('.background-activity-bar')).toBeNull();
    expect(
      container.querySelector<HTMLButtonElement>('[aria-label="Start empty workout"]')?.disabled,
    ).toBe(false);

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    vi.mocked(api.createWorkout).mockResolvedValue({
      ...remoteWorkout('Earlier release workout'),
      client_session_id: legacy.clientSessionId,
    });
    await act(async () => window.dispatchEvent(new Event('online')));
    await vi.waitFor(() => expect(readFinishedWorkouts()).toEqual([]));
    expect(api.createWorkout).toHaveBeenCalledOnce();
    expect(vi.mocked(api.createWorkout).mock.calls[0][0]).toEqual(legacy.pendingSave.payload);
    expect(container.querySelector('.pending-workout-save')).toBeNull();
  });

  it('holds a refused workout for review without stopping the next one from syncing', async () => {
    addFinishedWorkout(queuedWorkout('Refused workout', 180));
    addFinishedWorkout(queuedWorkout('Later workout', 90));
    writeActiveWorkoutDraft(storedDraft({ name: 'Workout in progress' }));
    vi.mocked(api.createWorkout)
      .mockRejectedValueOnce(new ApiError('Choose an available workout type.', 'invalid_type', 422))
      .mockImplementationOnce(async (payload) => ({
        ...remoteWorkout(payload.name),
        id: 'later-workout',
        client_session_id: payload.client_session_id,
      }));
    window.history.replaceState(null, '', '#dashboard');
    await mount();
    await vi.waitFor(() =>
      expect(readFinishedWorkouts().map((item) => item.name)).toEqual(['Refused workout']),
    );
    expect(vi.mocked(api.createWorkout).mock.calls.map(([payload]) => payload.name)).toEqual([
      'Refused workout',
      'Later workout',
    ]);
    const card = container.querySelector('.pending-workout-save')!;
    expect(card.textContent).toContain('Choose an available workout type.');
    // Reviewing reopens it in the logger, which is busy with the workout in progress.
    expect(card.textContent).toContain('Finish your current workout to review this one.');
    expect(pendingButton('Review workout').disabled).toBe(true);
    expect(readActiveWorkoutDraft()?.name).toBe('Workout in progress');
  });

  it('keeps a finished snapshot after a failed background save and quietly retries on reconnect', async () => {
    const draft = storedDraft();
    writeActiveWorkoutDraft(draft);
    let failSave!: (error: Error) => void;
    vi.mocked(api.createWorkout).mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        failSave = reject;
      }),
    );
    await mount();
    await confirmFinish();
    expect(window.location.hash).toBe('#dashboard');
    await act(async () => failSave(new Error('Server unavailable; try again.')));
    expect(window.location.hash).toBe('#dashboard');
    expect(container.querySelector('.pending-workout-save')).toBeNull();
    expectPreserved(draft);
    expect(container.querySelector('.background-activity-bar')).toBeNull();
    vi.mocked(api.createWorkout).mockReturnValueOnce(new Promise(() => {}));
    await act(async () => window.dispatchEvent(new Event('online')));
    expect(api.createWorkout).toHaveBeenCalledTimes(2);
    expect(window.location.hash).toBe('#dashboard');
  });

  it('discards a finished workout that has not synced, after confirming', async () => {
    const draft = storedDraft();
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.createWorkout).mockRejectedValueOnce(
      new ApiError('Review this workout before saving.', 'invalid_workout', 422),
    );
    await mount();
    await confirmFinish();
    expect(container.textContent).toContain('Review this workout before saving.');
    await act(async () => pendingButton('Discard').click());
    expect(container.querySelector('.pending-workout-save')?.textContent).toContain(
      'This workout has not synced and will be lost.',
    );
    expect(finishedSave()).toBeDefined();
    await act(async () => pendingButton('Cancel').click());
    expect(finishedSave()).toBeDefined();
    await act(async () => pendingButton('Discard').click());
    await act(async () => pendingButton('Discard workout').click());
    expect(readActiveWorkoutDraft()).toBeNull();
    expect(container.querySelector('.pending-workout-save')).toBeNull();
    expect(document.body.textContent).toContain('Workout discarded.');
    expect(api.createWorkout).toHaveBeenCalledOnce();
    // Nothing is left to replay when the connection returns.
    await act(async () => window.dispatchEvent(new Event('online')));
    expect(api.createWorkout).toHaveBeenCalledOnce();
  });

  it('cannot discard a finished workout while its save is in flight', async () => {
    writeActiveWorkoutDraft(storedDraft());
    vi.mocked(api.createWorkout).mockReturnValueOnce(new Promise<TrackedWorkout>(() => {}));
    await mount();
    await confirmFinish();
    expect(container.querySelector('.pending-workout-save')).toBeNull();
    expect(finishedSave()).toBeDefined();
  });

  it('files a workout started as Cardio by its exercises when it has no cardio', async () => {
    writeActiveWorkoutDraft(
      storedDraft({ name: '', category: 'cardio', workoutTypeExplicit: true }),
    );
    vi.mocked(api.createWorkout).mockReturnValueOnce(new Promise<TrackedWorkout>(() => {}));
    await mount();
    expect(container.querySelector('.logger-screen')?.textContent).toContain('Upper body workout');
    await confirmFinish();
    expect(vi.mocked(api.createWorkout).mock.calls[0][0]).toMatchObject({
      category: 'upper',
      name: 'Upper body workout',
    });
  });

  it('keeps later navigation after a failed new-workout save and preserves recovery', async () => {
    const draft = storedDraft();
    writeActiveWorkoutDraft(draft);
    let fail!: (reason: Error) => void;
    vi.mocked(api.createWorkout).mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );
    await mount();
    await confirmFinish();
    await navigateTo('Training');
    await act(async () => fail(new Error('Connection lost.')));
    expect(window.location.hash).toBe('#training');
    expectPreserved(draft);
    expect(container.querySelector('.pending-workout-save')).toBeNull();
    expect(document.querySelector('[aria-modal="true"]')).toBeNull();
  });

  it('shows completion records without locking navigation, scrolling, or focus', async () => {
    writeActiveWorkoutDraft(storedDraft());
    vi.mocked(api.createWorkout).mockResolvedValue(remoteWorkout());
    await mount();
    vi.mocked(api.listPersonalRecords).mockResolvedValueOnce([
      {
        id: 'record',
        exercise_id: bench.id,
        exercise_name: bench.name,
        workout_id: 'remote-workout',
        set_id: 'remote-set',
        record_type: 'weight',
        value: 90,
        weight_kg: 90,
        unit: 'kg',
        normalized_weight: 90,
        formula: null,
        achieved_date: '2026-10-23',
      } as import('./types').PersonalRecord,
    ]);
    await confirmFinish();
    const records = () => document.querySelector('.toast[data-variant="celebrate"]');
    expect(records()?.textContent).toContain(bench.name);
    expect(records()?.textContent).toContain('Weight PR');
    expect(document.querySelector('[aria-modal="true"], #root[inert]')).toBeNull();
    expect(document.body.style.overflow).not.toBe('hidden');
    expect(document.body.classList.contains('live-workout-sheet-open')).toBe(false);
    await navigateTo('Training');
    expect(window.location.hash).toBe('#training');
    expect(records()).not.toBeNull();
    await act(async () => toastButton('Close personal record summary')!.click());
    expect(records()).toBeNull();
  });
});

describe('durable workout completion', () => {
  beforeEach(() => {
    vi.mocked(api.createWorkout).mockReset();
  });

  it.each(['pagehide', 'hidden', 'pageshow'])(
    'retries a waiting save at %s without showing progress or duplicating an in-flight request',
    async (event) => {
      writeActiveWorkoutDraft(storedDraft());
      vi.mocked(api.createWorkout)
        .mockRejectedValueOnce(new TypeError('Connection interrupted'))
        .mockReturnValueOnce(new Promise(() => {}));
      await mount();
      await confirmFinish();
      expect(api.createWorkout).toHaveBeenCalledOnce();
      if (event === 'hidden')
        vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      const dispatch = () =>
        event === 'hidden'
          ? document.dispatchEvent(new Event('visibilitychange'))
          : window.dispatchEvent(new Event(event));
      await act(async () => {
        dispatch();
        dispatch();
      });
      expect(api.createWorkout).toHaveBeenCalledTimes(2);
      expect(vi.mocked(api.createWorkout).mock.calls[1][0]).toEqual(
        vi.mocked(api.createWorkout).mock.calls[0][0],
      );
      expect(vi.mocked(api.createWorkout).mock.calls[1][1]?.aborted).toBe(false);
      expect(readFinishedWorkouts()).toHaveLength(1);
      expect(container.querySelector('.background-activity-bar')).toBeNull();
      expect(container.querySelector('.pending-workout-save')).toBeNull();
    },
  );

  it('keeps a new workout intact when an earlier save finishes', async () => {
    writeActiveWorkoutDraft(storedDraft());
    let finish!: (workout: TrackedWorkout) => void;
    vi.mocked(api.createWorkout).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await mount();
    await confirmFinish();
    const first = vi.mocked(api.createWorkout).mock.calls[0][0];
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Start empty workout"]')!.click(),
    );
    const second = readActiveWorkoutDraft()!;
    expect(second.clientSessionId).not.toBe(first.client_session_id);
    await act(async () =>
      finish({ ...remoteWorkout(), client_session_id: first.client_session_id }),
    );
    expect(window.location.hash).toBe('#log');
    expect(container.querySelector('.logger-screen')).not.toBeNull();
    expect(readActiveWorkoutDraft()?.clientSessionId).toBe(second.clientSessionId);
    expect(readFinishedWorkouts()).toEqual([]);
    expect(container.querySelector('.background-activity-bar')).toBeNull();
  });

  it('keeps another workout open for editing when a queued save finishes', async () => {
    const earlier = {
      ...remoteWorkout('Earlier session'),
      id: 'earlier-session',
      is_sample: false,
    };
    vi.mocked(api.listWorkouts).mockResolvedValue([earlier]);
    writeActiveWorkoutDraft(storedDraft({ workoutDate: '2026-10-13' }));
    let finish!: (workout: TrackedWorkout) => void;
    vi.mocked(api.createWorkout).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await mount();
    await confirmFinish();
    await navigateTo('Training');
    const card = [...container.querySelectorAll('.history-card')].find((item) =>
      item.textContent?.includes('Earlier session'),
    )!;
    await act(async () => card.querySelector<HTMLButtonElement>('.history-card-summary')!.click());
    await act(async () =>
      [...card.querySelectorAll('button')]
        .find((button) => button.textContent?.trim() === 'Edit')!
        .click(),
    );
    expect(window.location.hash).toBe('#log');
    const loggerName = () =>
      container.querySelector('.logger-screen .overlay-screen-header')?.textContent;
    expect(loggerName()).toContain('Earlier session');
    await act(async () => finish(remoteWorkout('Finished session')));
    expect(window.location.hash).toBe('#log');
    expect(loggerName()).toContain('Earlier session');
    expect(api.updateWorkout).not.toHaveBeenCalled();
  });

  it('stores the exact completion before sending, closes mid-request, and replays it hours later without the catalogue', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    writeActiveWorkoutDraft(storedDraft());
    vi.mocked(api.createWorkout).mockImplementation((_payload) => {
      expect(finishedSave()?.payload).toEqual(_payload);
      return new Promise(() => {});
    });
    await mount();
    await confirmFinish();
    const first = structuredClone(vi.mocked(api.createWorkout).mock.calls[0][0]);
    expect(first.duration_minutes).toBe(10);
    await act(async () => {
      window.dispatchEvent(new Event('pagehide'));
      root.unmount();
    });
    vi.setSystemTime(Date.now() + 8 * 60 * 60_000);
    vi.mocked(api.listExercises).mockRejectedValue(new Error('Catalogue offline'));
    vi.mocked(api.createWorkout).mockResolvedValueOnce(remoteWorkout());
    root = createToastRoot(container);
    await mount();
    expect(api.createWorkout).toHaveBeenCalledTimes(2);
    expect(vi.mocked(api.createWorkout).mock.calls[1][0]).toEqual(first);
    expect(readActiveWorkoutDraft()).toBeNull();
    expect(container.querySelector('.logger-screen')).toBeNull();
    expect(document.querySelector('.toast')?.textContent).not.toContain('Workout saved');
    expect(container.querySelector('.pending-workout-save')).toBeNull();
    expect(container.querySelector('.background-activity-bar')).toBeNull();
  });

  it('blocks Finish when local storage fails and preserves the editable workout', async () => {
    writeActiveWorkoutDraft(storedDraft());
    await mount();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Storage full');
    });
    await confirmFinish();
    expect(api.createWorkout).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('#log');
    expect(container.textContent).toContain('free some storage');
    expect(container.querySelector<HTMLElement>('.logger-screen')?.inert).not.toBe(true);
    expect(finishedSave()).toBeUndefined();
  });

  it('finishes offline, starts and finishes another workout, then syncs each once in order', async () => {
    writeActiveWorkoutDraft(storedDraft({ durationOverrideMinutes: 45 }));
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await mount();
    await confirmFinish();
    expect(api.createWorkout).not.toHaveBeenCalled();
    expect(container.querySelector('.logger-screen')).toBeNull();
    expect(container.querySelector('.pending-workout-save')).toBeNull();
    expect(container.querySelector('.background-activity-bar')).toBeNull();
    expect(toasts()).toEqual([]);
    expect(finishedSave()?.payload.duration_minutes).toBe(45);
    expect(readActiveWorkoutDraft()).toBeNull();

    // The finished workout waits in its own queue, so the next one can start offline.
    const start = container.querySelector<HTMLButtonElement>('[aria-label="Start empty workout"]')!;
    expect(start.disabled).toBe(false);
    const secondStartedAt = Date.now() - 300_000;
    writeActiveWorkoutDraft(
      storedDraft({
        name: 'Second workout',
        startedAt: secondStartedAt,
        updatedAt: secondStartedAt,
        lastActiveAt: secondStartedAt,
        inactiveFinishAt: secondStartedAt + 3 * 60 * 60 * 1000,
        durationOverrideMinutes: 30,
      }),
    );
    await act(async () => start.click());
    expect(container.querySelector('.logger-screen')).not.toBeNull();
    expect(container.querySelector('.pending-workout-save')).toBeNull();
    await confirmFinish();
    expect(api.createWorkout).not.toHaveBeenCalled();
    expect(readFinishedWorkouts().map((item) => item.pendingSave.payload.name)).toEqual([
      'Recovery workout',
      'Second workout',
    ]);
    expect(container.querySelector('.pending-workout-save')).toBeNull();
    expect(toasts()).toEqual([]);

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    vi.mocked(api.createWorkout).mockImplementation(async (payload) => ({
      ...remoteWorkout(payload.name),
      id: payload.name,
      client_session_id: payload.client_session_id,
    }));
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await vi.waitFor(() => expect(readFinishedWorkouts()).toEqual([]));
    expect(vi.mocked(api.createWorkout).mock.calls.map(([payload]) => payload.name)).toEqual([
      'Recovery workout',
      'Second workout',
    ]);
    expect(container.querySelector('.pending-workout-save')).toBeNull();
    expect(readActiveWorkoutDraft()).toBeNull();
  });

  it('times out a hung request and retries the unchanged snapshot with backoff', async () => {
    vi.useFakeTimers();
    writeActiveWorkoutDraft(storedDraft());
    vi.mocked(api.createWorkout)
      .mockImplementationOnce(
        (_payload, signal) =>
          new Promise((_resolve, reject) => {
            signal!.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            );
          }),
      )
      .mockResolvedValueOnce(remoteWorkout());
    await mount();
    await confirmFinish();
    const first = vi.mocked(api.createWorkout).mock.calls[0][0];
    await act(async () => {
      await vi.advanceTimersByTimeAsync(WORKOUT_SAVE_TIMEOUT_MS);
    });
    expect(finishedSave()).toBeDefined();
    expect(container.querySelector('.pending-workout-save')).toBeNull();
    expect(container.querySelector('.background-activity-bar')).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(api.createWorkout).toHaveBeenCalledTimes(2);
    expect(vi.mocked(api.createWorkout).mock.calls[1][0]).toEqual(first);
    expect(readActiveWorkoutDraft()).toBeNull();
  });

  it('replays a resumed workout to its original ID with a fixed total duration', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    writeActiveWorkoutDraft(
      storedDraft({ resumingWorkoutId: 'existing', previousDurationMinutes: 35 }),
    );
    vi.mocked(api.updateWorkout)
      .mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValueOnce(remoteWorkout());
    await mount();
    await confirmFinish();
    const first = vi.mocked(api.updateWorkout).mock.calls[0];
    expect(first[0]).toBe('existing');
    expect(first[1].duration_minutes).toBe(45);
    await act(async () => root.unmount());
    vi.setSystemTime(Date.now() + 60 * 60_000);
    root = createToastRoot(container);
    await mount();
    expect(vi.mocked(api.updateWorkout).mock.calls[1].slice(0, 2)).toEqual(first.slice(0, 2));
    expect(api.createWorkout).not.toHaveBeenCalled();
  });

  it('pauses rejected saves and opens a review with the original duration, sets and notes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const draft = storedDraft();
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.createWorkout).mockRejectedValueOnce(
      new ApiError('Choose an available workout type.', 'invalid_type', 422),
    );
    await mount();
    await confirmFinish();
    await act(async () => window.dispatchEvent(new Event('online')));
    expect(api.createWorkout).toHaveBeenCalledOnce();
    expect(container.textContent).toContain('Choose an available workout type.');
    // The summary gives way, so the review it needs is in reach.
    expect(finishedPopup()).toBeNull();
    const review = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Review workout',
    )!;
    vi.setSystemTime(Date.now() + 8 * 60 * 60_000);
    await act(async () => review.click());
    expect(api.createWorkout).toHaveBeenCalledOnce();
    expect(window.location.hash).toBe('#log');
    expect(finishedSave()).toBeUndefined();
    expect(readActiveWorkoutDraft()?.durationOverrideMinutes).toBe(10);
    expectPreserved(draft);
    // Back on Home, a workout open for review is not summed up as finished.
    await navigateTo('Home');
    expect(window.location.hash).toBe('#dashboard');
    expect(finishedPopup()).toBeNull();
  });

  it('sums up a resumed workout, with its new records, once it has saved again', async () => {
    const earlier = remoteWorkout();
    earlier.movements[0].sets[0].weight_kg = 75;
    vi.mocked(api.listWorkouts).mockResolvedValue([earlier]);
    writeActiveWorkoutDraft(
      storedDraft({ resumingWorkoutId: 'existing', previousDurationMinutes: 35 }),
    );
    let save!: (workout: TrackedWorkout) => void;
    vi.mocked(api.updateWorkout).mockReturnValueOnce(
      new Promise((resolve) => {
        save = resolve;
      }),
    );
    vi.mocked(api.listPersonalRecords).mockImplementation(async (filter) =>
      filter?.workoutId === 'existing'
        ? [
            {
              id: 'pr-1',
              exercise_id: bench.id,
              exercise_name: bench.name,
              workout_id: 'existing',
              record_type: 'weight',
              scope: 'all_time',
              value: 80,
              weight_kg: 80,
              bodyweight_kg: null,
            } as unknown as import('./types').PersonalRecord,
          ]
        : [],
    );
    await mount();
    await confirmFinish();
    const button = (label: string) =>
      [...finishedPopup()!.querySelectorAll('button')].find(
        (item) => item.textContent?.trim() === label,
      )!;
    expect(button('Share').disabled).toBe(true);
    expect(button('Resume workout').disabled).toBe(true);
    // Named at once, as far as this device knows.
    const lifts = () => finishedPopup()!.querySelector('.finished-workout-lifts')?.textContent;
    expect(lifts()).toMatch(/^Bench press80\skg\s×\s8 · best since \d+\s\w+$/);

    const saved = { ...remoteWorkout(), id: 'existing' };
    vi.mocked(api.listWorkouts).mockResolvedValue([saved, earlier]);
    await act(async () => save(saved));
    await vi.waitFor(() => expect(button('Share').disabled).toBe(false));
    expect(button('Resume workout').disabled).toBe(false);
    // The server knows it is a record: said in the same line, and nowhere else.
    await vi.waitFor(() => expect(lifts()).toMatch(/^Bench pressRecord: 80\skg\s×\s8 · new best$/));
    expect(toasts()).toEqual([]);
  });

  it('stops listing a finished workout the server refused, leaving it for review', async () => {
    writeActiveWorkoutDraft(storedDraft());
    let reject!: (reason: unknown) => void;
    vi.mocked(api.createWorkout).mockReturnValueOnce(
      new Promise((_resolve, fail) => {
        reject = fail;
      }),
    );
    await mount();
    await confirmFinish();
    await navigateTo('Training');
    const listed = () =>
      [...container.querySelectorAll('.history-card')].some((item) =>
        item.textContent?.includes('Recovery workout'),
      );
    expect(listed()).toBe(true);

    await act(async () =>
      reject(new ApiError('Choose an available workout type.', 'invalid_type', 422)),
    );
    expect(listed()).toBe(false);
    expect(container.textContent).toContain('Choose an available workout type.');
    expect(finishedSave()).toBeDefined();
  });

  it('keeps a completion on the device without a review while this release is too old to save', async () => {
    const draft = storedDraft();
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.createWorkout).mockRejectedValueOnce(
      new ApiError('Relay needs to update before it can save this.', 'client_outdated', 426),
    );
    await mount();
    await confirmFinish();
    expect(api.createWorkout).toHaveBeenCalledOnce();
    expect(container.textContent).toContain('Saved on this device. Update Relay to sync it.');
    expect(
      [...container.querySelectorAll('button')].some(
        (button) => button.textContent === 'Review workout',
      ),
    ).toBe(false);
    await act(async () => window.dispatchEvent(new Event('online')));
    expect(api.createWorkout).toHaveBeenCalledOnce();
    expect(finishedSave()?.payload.name).toBe(draft.name);
  });

  it('does not replay another account’s completion even if old device metadata is missing', async () => {
    writeActiveWorkoutDraft(storedDraft());
    vi.mocked(api.createWorkout).mockReturnValue(new Promise(() => {}));
    await mount();
    await confirmFinish();
    await act(async () => root.unmount());
    const finished = readFinishedWorkouts()[0];
    clearFinishedWorkouts();
    addFinishedWorkout({
      ...finished,
      pendingSave: { ...finished.pendingSave, userId: 'other-account' },
    });
    // A release before the queue kept a finished workout in the active draft instead.
    const legacy = storedDraft({ name: 'Legacy workout', clientSessionId: crypto.randomUUID() });
    writeActiveWorkoutDraft({
      ...legacy,
      pendingSave: {
        ...finished.pendingSave,
        userId: 'other-account',
        payload: {
          ...finished.pendingSave.payload,
          client_session_id: legacy.clientSessionId,
          workout_date: legacy.workoutDate,
        },
      },
    });
    root = createToastRoot(container);
    await mount();
    expect(api.createWorkout).toHaveBeenCalledOnce();
    expect(readFinishedWorkouts()).toEqual([]);
    expect(readActiveWorkoutDraft()).toBeNull();
    expect(container.querySelector('.pending-workout-save')).toBeNull();
  });

  it('never clears a replacement draft when an old request completes after the app unmounts', async () => {
    writeActiveWorkoutDraft(storedDraft());
    let resolve!: (workout: TrackedWorkout) => void;
    vi.mocked(api.createWorkout).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    await mount();
    await confirmFinish();
    await act(async () => root.unmount());
    const replacement = storedDraft({
      startedAt: Date.now(),
      lastActiveAt: Date.now(),
      inactiveFinishAt: Date.now() + 3 * 60 * 60_000,
      name: 'Replacement',
    });
    writeActiveWorkoutDraft(replacement);
    await act(async () => resolve(remoteWorkout()));
    expect(readActiveWorkoutDraft()).toEqual(replacement);
    root = createToastRoot(container);
  });
});

describe('exercise completion stays consistent with its sets', () => {
  function completionDraft(kind: 'strength' | 'cardio' = 'strength', warmup = false) {
    const draft = storedDraft();
    draft.movements = [
      {
        ...draft.movements[0],
        machinePhotoIds: [],
        supersetKey: null,
        sets: [0, 1, 2].map((index) => ({
          ...createWorkoutSet(kind, undefined, false),
          key: `completion-${index}`,
          reps: kind === 'strength' ? 8 : null,
          weight_kg: kind === 'strength' ? 40 : null,
          duration_seconds: kind === 'cardio' ? 600 : null,
          warmup: warmup && index === 0,
          set_type: warmup && index === 0 ? 'warmup' : 'normal',
          completed: index === 1,
          notes: `Keep set ${index}`,
        })),
      },
    ];
    vi.mocked(api.listExercises).mockResolvedValue([{ ...bench, kind }]);
    return draft;
  }
  const exerciseTick = () =>
    container.querySelector<HTMLButtonElement>('.exercise-complete-button')!;
  const setTicks = () => [...container.querySelectorAll<HTMLButtonElement>('.row-complete-button')];
  const savedMovement = () => readActiveWorkoutDraft()!.movements[0];
  const click = async (button: HTMLButtonElement) => act(async () => button.click());

  it.each([
    ['strength', false],
    ['strength', true],
    ['cardio', false],
  ] as const)(
    'clears the exercise after unticking a %s set (warmup: %s), then completes remaining sets',
    async (kind, warmup) => {
      writeActiveWorkoutDraft(completionDraft(kind, warmup));
      await mount();
      await click(exerciseTick());
      expect(exerciseTick().getAttribute('aria-pressed')).toBe('true');
      expect(savedMovement().sets.map((set) => set.completed)).toEqual([true, true, true]);
      // Finishing keeps the card open, so its sets stay in reach.
      expect(container.querySelector('.movement-card')!.classList).not.toContain('is-collapsed');
      await click(setTicks()[0]);
      expect(exerciseTick().getAttribute('aria-pressed')).toBe('false');
      expect(savedMovement().isComplete).toBe(false);
      expect(savedMovement().sets.map((set) => set.completed)).toEqual([false, true, true]);
      await act(async () => root.unmount());
      root = createToastRoot(container);
      await mount();
      expect(exerciseTick().getAttribute('aria-pressed')).toBe('false');
      await click(exerciseTick());
      expect(savedMovement().isComplete).toBe(true);
      expect(savedMovement().sets.map((set) => set.completed)).toEqual([true, true, true]);
      expect(savedMovement().sets.map((set) => set.notes)).toEqual([
        'Keep set 0',
        'Keep set 1',
        'Keep set 2',
      ]);
      await click(setTicks()[2]);
      expect(exerciseTick().getAttribute('aria-pressed')).toBe('false');
    },
  );

  it('clears completion when adding a set', async () => {
    writeActiveWorkoutDraft(completionDraft());
    await mount();
    await click(exerciseTick());
    await click(container.querySelector<HTMLButtonElement>('.add-set-button')!);
    expect(savedMovement().isComplete).toBe(false);
    expect(exerciseTick().getAttribute('aria-pressed')).toBe('false');
    expect(savedMovement().sets.map((set) => set.completed)).toEqual([true, true, true, false]);
    await click(exerciseTick());
    expect(savedMovement().sets.every((set) => set.completed)).toBe(true);
    expect(exerciseTick().getAttribute('aria-pressed')).toBe('true');
  });

  it('does not mark an exercise finished while a blank set remains', async () => {
    const draft = completionDraft();
    draft.movements[0].sets.push({ ...createWorkoutSet('strength'), key: 'blank' });
    writeActiveWorkoutDraft(draft);
    await mount();
    await click(exerciseTick());
    expect(savedMovement().sets.map((set) => set.completed)).toEqual([true, true, true, false]);
    expect(savedMovement().isComplete).toBe(false);
    expect(exerciseTick().getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelector('.movement-card')?.classList.contains('exercise-finished')).toBe(
      false,
    );
  });

  it('clears completion when Undo brings back an unfinished set', async () => {
    writeActiveWorkoutDraft(completionDraft());
    await mount();
    // The unticked first set is open, so its Delete set is the first one on screen.
    await click(container.querySelector<HTMLButtonElement>('[aria-label="Delete set 1"]')!);
    expect(savedMovement().sets).toHaveLength(2);
    await click(exerciseTick());
    expect(savedMovement().isComplete).toBe(true);
    await click(toastButton('Undo')!);
    expect(savedMovement().sets.map((set) => set.completed)).toEqual([false, true, true]);
    expect(savedMovement().isComplete).toBe(false);
    expect(exerciseTick().getAttribute('aria-pressed')).toBe('false');
  });

  it('leaves logged sets intact when manually unticking the exercise', async () => {
    writeActiveWorkoutDraft(completionDraft());
    await mount();
    await click(exerciseTick());
    const sets = savedMovement().sets;
    await click(exerciseTick());
    expect(savedMovement().isComplete).toBe(false);
    expect(savedMovement().sets).toEqual(sets);
  });

  it('repairs a recovered exercise marked complete with unfinished sets', async () => {
    const draft = completionDraft();
    draft.movements[0].isComplete = true;
    writeActiveWorkoutDraft(draft);
    await mount();
    expect(exerciseTick().getAttribute('aria-pressed')).toBe('false');
    expect(savedMovement().isComplete).toBe(false);
    expect(savedMovement().sets.map((set) => set.completed)).toEqual([false, true, false]);
  });
});

describe('high-rep warning preference', () => {
  function highRepDraft() {
    const draft = storedDraft();
    draft.movements = draft.movements.map((movement) => ({
      ...movement,
      machinePhotoIds: [],
      supersetKey: null,
      sets: movement.sets.map((set) => ({ ...set, completed: false, reps: 25, weight_kg: 80 })),
    }));
    return draft;
  }
  const tick = (index: number) =>
    container.querySelectorAll<HTMLButtonElement>('.row-complete-button')[index];
  const preference = () =>
    document.querySelector<HTMLInputElement>('.set-entry-warning-preference input')!;
  const confirm = () => document.querySelector<HTMLButtonElement>('.confirm-unusual-set')!;
  const popup = () => document.querySelector('.set-entry-confirmation-dialog');

  it('keeps warning by default and does not apply a checked preference when cancelled', async () => {
    writeActiveWorkoutDraft(highRepDraft());
    await mount();
    await act(async () => tick(0).click());
    expect(preference().checked).toBe(false);
    await act(async () => preference().click());
    await act(async () =>
      [...popup()!.querySelectorAll<HTMLButtonElement>('button')]
        .find((b) => b.textContent === 'Go back')!
        .click(),
    );
    expect(readActiveWorkoutDraft()!.skipHighRepWarning).toBe(false);
    expect(readActiveWorkoutDraft()!.movements[0].sets[0].completed).toBe(false);
    await act(async () => tick(0).click());
    expect(preference().checked).toBe(false);
    await act(async () => confirm().click());
    await act(async () => tick(1).click());
    expect(popup()?.textContent).toContain('Add high rep set?');
  });

  it('asks once in a workout about an exercise, then only about far more reps', async () => {
    const draft = highRepDraft();
    const [first] = draft.movements[0].sets;
    draft.movements[0].sets = [
      first,
      { ...first, key: 'same-again' },
      { ...first, key: 'typing-slip', reps: 250 },
    ];
    writeActiveWorkoutDraft(draft);
    await mount();
    await act(async () => tick(0).click());
    await act(async () => confirm().click());
    await act(async () => tick(1).click());
    expect(popup()).toBeNull();
    expect(readActiveWorkoutDraft()!.movements[0].sets[1].completed).toBe(true);
    await act(async () => tick(2).click());
    expect(popup()?.textContent).toContain('You entered 250 reps.');
  });

  it('does not ask about reps that were usual in the last session', async () => {
    const last = { ...remoteWorkout(), workout_date: '2026-10-06' };
    last.movements[0].sets = last.movements[0].sets.map((set) => ({ ...set, reps: 25 }));
    vi.mocked(api.listWorkouts).mockResolvedValue([last]);
    writeActiveWorkoutDraft(highRepDraft());
    await mount();
    await act(async () => tick(0).click());
    expect(popup()).toBeNull();
    expect(readActiveWorkoutDraft()!.movements[0].sets[0].completed).toBe(true);
  });

  it('suppresses across exercises and recovery, keeps weight warnings, and resets for a new workout', async () => {
    const draft = highRepDraft();
    draft.movements[1].sets.push({
      ...draft.movements[1].sets[0],
      key: 'heavy-set',
      weight_kg: 300,
    });
    writeActiveWorkoutDraft(draft);
    await mount();
    await act(async () => tick(0).click());
    await act(async () => preference().click());
    await act(async () => confirm().click());
    expect(readActiveWorkoutDraft()!.skipHighRepWarning).toBe(true);
    await act(async () => tick(1).click());
    expect(popup()).toBeNull();
    expect(readActiveWorkoutDraft()!.movements[1].sets[0].completed).toBe(true);
    await act(async () => root.unmount());
    root = createToastRoot(container);
    await mount();
    await act(async () => tick(2).click());
    expect(popup()?.textContent).toContain('Is 300 kg intended?');
    expect(preference()).toBeNull();
    expect(readActiveWorkoutDraft()!.movements[1].sets[1].completed).toBe(false);
    await act(async () => root.unmount());
    writeActiveWorkoutDraft(highRepDraft());
    root = createToastRoot(container);
    await mount();
    await act(async () => tick(0).click());
    expect(popup()?.textContent).toContain('Add high rep set?');
    expect(preference().checked).toBe(false);
  });
});

describe('cardio set editing defaults', () => {
  it('saves cardio inside a workout without showing a zone popup', async () => {
    const saved = remoteWorkout();
    saved.movements[0].exercise = { ...bench, kind: 'cardio' };
    vi.spyOn(api, 'cardioOverview').mockResolvedValue({
      cardio_preferences: {
        heart_rate_zones: [{ zone: 2, min_bpm: 110, max_bpm: 139 }],
        goals: [{ zone: 2, minutes: 150 }],
      },
      sessions: [
        {
          source_workout_id: saved.id,
          zone: 'Zone 2',
          average_heart_rate_bpm: 120,
          duration_minutes: 30,
        },
      ],
    } as import('./types').CardioOverview);
    vi.mocked(api.createWorkout).mockImplementation(async (payload) => {
      const listed = {
        ...saved,
        client_session_id: payload.client_session_id,
        workout_date: payload.workout_date,
      };
      // The refresh after saving lists it, as the server would, so its pop-up stays open.
      vi.mocked(api.listWorkouts).mockResolvedValue([listed]);
      return listed;
    });
    writeActiveWorkoutDraft(storedDraft());
    await mount();
    await confirmFinish();
    expect(document.querySelector('.toast')).toBeNull();
    // Only the finished pop-up; no cardio share or zone popup.
    expect([...document.querySelectorAll('[aria-modal="true"]')]).toEqual([finishedPopup()]);
    expect(api.cardioOverview).not.toHaveBeenCalled();
  });

  const treadmill: Exercise = {
    ...bench,
    id: 'treadmill',
    name: 'Incline Treadmill Walking',
    kind: 'cardio',
    category: 'cardio',
    equipment: 'Treadmill',
  };

  function cardioDraft(overrides: Partial<ActiveWorkoutDraft> = {}) {
    const draft = storedDraft({ category: 'cardio', ...overrides });
    draft.movements = [
      {
        ...draft.movements[0],
        exerciseId: treadmill.id,
        machinePhotoIds: [],
        supersetKey: null,
        sets: [
          {
            ...createWorkoutSet('cardio'),
            key: 'cardio-set',
            duration_seconds: 1800,
            completed: false,
            fromPrevious: true,
          },
        ],
      },
    ];
    vi.mocked(api.listExercises).mockResolvedValue([treadmill]);
    return draft;
  }

  const workoutTime = () => container.querySelector('.workout-summary-metrics strong')?.textContent;

  it('keeps live time unchanged by logging cardio, recovery and unticking', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    writeActiveWorkoutDraft(cardioDraft());
    await mount();
    expect(workoutTime()).toBe('10:00');
    const tick = () => container.querySelector<HTMLButtonElement>('.row-complete-button')!;
    await act(async () => tick().click());
    expect(workoutTime()).toBe('10:00');
    expect(container.querySelector('.logger-screen .overlay-screen-header')?.textContent).toContain(
      'Live 10:00',
    );
    await act(async () => root.unmount());
    root = createToastRoot(container);
    await mount();
    expect(workoutTime()).toBe('10:00');
    await act(async () => tick().click());
    expect(workoutTime()).toBe('10:00');
    await act(async () => {
      container.querySelector<HTMLButtonElement>('.logger-screen .workout-sheet-grab')!.click();
      await new Promise((resolve) => window.setTimeout(resolve, 30));
    });
    expect(container.querySelector('.app-tab-live-time')?.textContent).toBe('10:00');
    await act(async () =>
      container.querySelector<HTMLButtonElement>('.app-tab-start.live')!.click(),
    );
    await act(async () => tick().click());
    await act(async () => {
      container.querySelector<HTMLButtonElement>('.logger-screen .workout-sheet-grab')!.click();
      await new Promise((resolve) => window.setTimeout(resolve, 30));
    });
    expect(container.querySelector('.app-tab-live-time')?.textContent).toBe('10:00');
  });

  it.each([
    { label: 'new', overrides: {}, live: 10, expected: 30 },
    {
      label: 'longer timer',
      overrides: { startedAt: Date.now() - 40 * 60_000 },
      live: 40,
      expected: 40,
    },
    {
      label: 'resumed',
      overrides: { resumingWorkoutId: 'existing', previousDurationMinutes: 45 },
      live: 55,
      expected: 55,
    },
    { label: 'corrected', overrides: { durationOverrideMinutes: 15 }, live: 15, expected: 30 },
    {
      label: 'paused',
      overrides: { pausedMs: 5 * 60_000, pausedAt: Date.now() },
      live: 5,
      expected: 30,
    },
  ])(
    'saves $label workout time without double-counting cardio',
    async ({ overrides, live, expected }) => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const draft = cardioDraft({
        ...overrides,
        ...(overrides.startedAt && { startedAt: Date.now() - 40 * 60_000 }),
        ...(overrides.pausedAt && { pausedAt: Date.now() }),
      });
      draft.movements[0].sets[0].completed = true;
      writeActiveWorkoutDraft(draft);
      vi.mocked(api.createWorkout).mockResolvedValue(remoteWorkout());
      vi.mocked(api.updateWorkout).mockResolvedValue(remoteWorkout());
      await mount();
      expect(workoutTime()).toBe(`${live}:00`);
      await confirmFinish();
      const payload = overrides.resumingWorkoutId
        ? vi.mocked(api.updateWorkout).mock.lastCall![1]
        : vi.mocked(api.createWorkout).mock.lastCall![0];
      expect(payload.duration_minutes).toBe(expected);
    },
  );

  it('includes entered cardio promoted to completed when an inactive workout is saved', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const draft = cardioDraft({
      startedAt: Date.now() - 181 * 60_000,
      inactiveFinishAt: Date.now() - 60_000,
    });
    draft.lastActiveAt = draft.updatedAt = draft.startedAt;
    Object.assign(draft.movements[0].sets[0], { duration_seconds: 240 * 60, fromPrevious: false });
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.createWorkout).mockResolvedValue(remoteWorkout());
    await mount();
    await act(async () => window.dispatchEvent(new Event('focus')));
    expect(api.createWorkout).not.toHaveBeenCalled();
    await chooseInactive('Save workout');
    expect(vi.mocked(api.createWorkout).mock.lastCall![0]).toMatchObject({ duration_minutes: 240 });
  });

  it.each([45, 1440, 1441])(
    'keeps saved timing consistent when cardio is edited to %i minutes',
    async (minutes) => {
      window.history.replaceState(null, '', '#training');
      const saved = remoteWorkout();
      saved.start_time = '23:45';
      saved.end_time = '00:15';
      saved.movements[0].exercise = treadmill;
      saved.movements[0].sets[0] = {
        ...saved.movements[0].sets[0],
        ...createWorkoutSet('cardio'),
        duration_seconds: 1800,
        completed: true,
      };
      vi.mocked(api.listExercises).mockResolvedValue([treadmill]);
      vi.mocked(api.listWorkouts).mockResolvedValue([saved]);
      vi.mocked(api.updateWorkout).mockResolvedValue(saved);
      await mount();
      await act(async () =>
        container.querySelector<HTMLButtonElement>('.history-card-summary')!.click(),
      );
      const edit = [
        ...container.querySelectorAll<HTMLButtonElement>('.workout-actions button'),
      ].find((button) => button.textContent === 'Edit')!;
      await act(async () => edit.click());
      const duration = container.querySelector<HTMLInputElement>(
        '[aria-label="Duration minutes"]',
      )!;
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
          duration,
          String(minutes),
        );
        duration.dispatchEvent(new Event('input', { bubbles: true }));
      });
      if (minutes >= 1440) {
        await act(async () =>
          container.querySelector<HTMLButtonElement>('.finish-workout-bottom')!.click(),
        );
        expect(api.updateWorkout).not.toHaveBeenCalled();
        expect(container.textContent).toContain(
          minutes === 1440 ? 'Clear the start and end times' : 'Correct the cardio durations',
        );
        return;
      }
      expect(container.querySelector('.logger-screen .overlay-header-copy')?.textContent).toContain(
        '30:00',
      );
      expect(
        container.querySelector<HTMLInputElement>('[aria-label="Workout end time"]')?.value,
      ).toBe('00:15');
      await act(async () =>
        container.querySelector<HTMLButtonElement>('.finish-workout-bottom')!.click(),
      );
      expect(vi.mocked(api.updateWorkout).mock.lastCall![1]).toMatchObject({
        duration_minutes: 45,
        start_time: '23:45',
        end_time: '00:30',
      });
    },
  );

  it.each([treadmill, bench])(
    'starts $kind suggestions with the expected editor and preserves uncompleted values',
    async (exercise) => {
      window.history.replaceState(null, '', '#dashboard');
      const saved = remoteWorkout();
      saved.category = exercise.category;
      vi.mocked(api.dashboard).mockResolvedValue({
        recommendation: { category: exercise.category, rotation_next: exercise.category },
      } as unknown as DashboardData);
      saved.movements[0].exercise = exercise;
      Object.assign(saved.movements[0].sets[0], {
        duration_seconds: 3120,
        distance_km: 4.06,
        calories_kcal: 613,
        average_heart_rate_bpm: 133,
        speed_kph: 4.7,
        incline_percent: 15,
      });
      vi.mocked(api.listExercises).mockResolvedValue([exercise]);
      vi.mocked(api.listWorkouts).mockResolvedValue([saved]);
      await mount();
      await act(async () => container.querySelector<HTMLButtonElement>('.app-tab-start')!.click());
      const option = [...container.querySelectorAll<HTMLButtonElement>('.start-menu-option')].find(
        (button) => button.textContent?.includes(exercise.kind === 'cardio' ? 'Cardio' : 'Up next'),
      )!;
      await act(async () => option.click());

      const isCardio = exercise.kind === 'cardio';
      expect(container.querySelector('.set-details')?.getAttribute('data-expanded')).toBe(
        String(isCardio),
      );
      const set = readActiveWorkoutDraft()!.movements[0].sets[0];
      expect(set).toMatchObject({ completed: false, fromPrevious: true });
      if (isCardio) {
        expect(
          container.querySelector<HTMLInputElement>('[aria-label="Duration minutes"]')!.value,
        ).toBe('52');
        expect(
          container.querySelector<HTMLInputElement>('[aria-label="Distance kilometres"]')!.value,
        ).toBe('4.06');
        expect(
          container.querySelector('[aria-label="Upload cardio set screenshot"]'),
        ).not.toBeNull();
        expect(set).toMatchObject({ duration_seconds: 3120, distance_km: 4.06 });
      }
      expect(container.querySelector('.workout-summary-metrics')?.textContent).toContain('Sets0');
      expect(api.createWorkout).not.toHaveBeenCalled();
    },
  );

  it('pastes a screenshot into the active cardio set and completes it without saving the workout', async () => {
    const draft = storedDraft({ category: 'cardio' });
    draft.movements = [
      {
        ...draft.movements[0],
        exerciseId: treadmill.id,
        machinePhotoIds: [],
        supersetKey: null,
        sets: [
          {
            ...createWorkoutSet('cardio'),
            key: 'cardio-set',
            completed: false,
            incline_percent: 15,
            notes: 'Keep this note',
          },
        ],
      },
    ];
    vi.mocked(api.listExercises).mockResolvedValue([treadmill]);
    vi.stubGlobal('navigator', {
      clipboard: {
        read: vi.fn().mockResolvedValue([
          {
            types: ['image/png'],
            getType: async () => new Blob(['screenshot'], { type: 'image/png' }),
          },
        ]),
      },
    });
    vi.spyOn(api, 'scanCardioScreenshot').mockResolvedValue({
      session_date: null,
      activity_type: 'Treadmill',
      duration_minutes: 40,
      calories_kcal: 448,
      average_heart_rate_bpm: 143,
      distance_km: 2.98,
      average_speed_kph: 4.5,
      fields_found: ['duration', 'distance'],
      warning: null,
    });
    writeActiveWorkoutDraft(draft);
    await mount();
    const paste = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => button.textContent === 'Paste screenshot',
    )!;
    await act(async () => paste.click());
    expect(readActiveWorkoutDraft()!.movements[0].sets[0]).toMatchObject({
      duration_seconds: 2400,
      distance_km: 2.98,
      calories_kcal: 448,
      average_heart_rate_bpm: 143,
      speed_kph: 4.5,
      completed: true,
      incline_percent: 15,
      notes: 'Keep this note',
    });
    expect(container.querySelector('.set-details')?.getAttribute('data-expanded')).toBe('false');
    expect(api.createWorkout).not.toHaveBeenCalled();
  });

  it('folds a completed cardio set and reopens it when unticked, including after recovery', async () => {
    const draft = storedDraft({ category: 'cardio' });
    draft.movements = [
      {
        ...draft.movements[0],
        exerciseId: treadmill.id,
        machinePhotoIds: [],
        supersetKey: null,
        sets: [
          {
            ...createWorkoutSet('cardio'),
            key: 'cardio-set',
            duration_seconds: 3120,
            distance_km: 4.06,
            completed: false,
            fromPrevious: true,
          },
        ],
      },
    ];
    vi.mocked(api.listExercises).mockResolvedValue([treadmill]);
    writeActiveWorkoutDraft(draft);
    await mount();
    const expanded = () => container.querySelector('.set-details')?.getAttribute('data-expanded');
    const tick = () => container.querySelector<HTMLButtonElement>('.row-complete-button')!;
    expect(expanded()).toBe('true');
    expect(tick().getAttribute('aria-pressed')).toBe('false');
    await act(async () => tick().click());
    expect(expanded()).toBe('false');
    expect(readActiveWorkoutDraft()!.movements[0].sets[0].completed).toBe(true);

    await act(async () => root.unmount());
    root = createToastRoot(container);
    await mount();
    expect(expanded()).toBe('false');
    await act(async () => tick().click());
    expect(expanded()).toBe('true');
    expect(readActiveWorkoutDraft()!.movements[0].sets[0].completed).toBe(false);
  });
});

describe('inactive workout suggestions', () => {
  function emptyDraft() {
    const startedAt = Date.now() - 72 * 60 * 60 * 1000;
    return storedDraft({
      startedAt,
      updatedAt: startedAt,
      lastActiveAt: startedAt,
      inactiveFinishAt: startedAt + 3 * 60 * 60 * 1000,
      movements: [],
      notes: '',
    });
  }

  it.each(['#dashboard', '#log'])(
    'clears a three-day-old empty draft from %s without changing saved workouts',
    async (location) => {
      window.history.replaceState(null, '', location);
      const deleteWorkout = vi.spyOn(api, 'deleteWorkout');
      vi.mocked(api.listWorkouts).mockResolvedValue([remoteWorkout()]);
      writeActiveWorkoutDraft(emptyDraft());
      await mount();
      expect(readActiveWorkoutDraft()).toBeNull();
      expect(window.location.hash).toBe('#dashboard');
      expect(container.querySelector('.app-tab-start.live')).toBeNull();
      expect(container.querySelector('.logger-screen')).toBeNull();
      expect(document.body.textContent).toContain('Your inactive empty workout was cleared.');
      expect(api.createWorkout).not.toHaveBeenCalled();
      expect(api.updateWorkout).not.toHaveBeenCalled();
      expect(deleteWorkout).not.toHaveBeenCalled();
      await act(async () => window.dispatchEvent(new Event('pagehide')));
      expect(readActiveWorkoutDraft()).toBeNull();
    },
  );

  it.each(['focus', 'visibilitychange', 'timer'])(
    'expires an empty draft on %s after its deadline while Home is open',
    async (trigger) => {
      vi.useFakeTimers();
      window.history.replaceState(null, '', '#dashboard');
      const draft = emptyDraft();
      draft.startedAt = Date.now() - 3 * 60 * 60 * 1000 + 60_000;
      draft.updatedAt = draft.lastActiveAt = draft.startedAt;
      draft.inactiveFinishAt = Date.now() + 60_000;
      writeActiveWorkoutDraft(draft);
      await mount();
      expect(container.querySelector('.app-tab-start.live')).not.toBeNull();
      expect(readActiveWorkoutDraft()).not.toBeNull();
      await act(async () => {
        if (trigger === 'timer') await vi.advanceTimersByTimeAsync(60_000);
        else {
          vi.setSystemTime(draft.inactiveFinishAt!);
          if (trigger === 'focus') window.dispatchEvent(new Event('focus'));
          else document.dispatchEvent(new Event('visibilitychange'));
        }
      });
      expect(readActiveWorkoutDraft()).toBeNull();
      expect(container.querySelector('.app-tab-start.live')).toBeNull();
      expect(api.createWorkout).not.toHaveBeenCalled();
    },
  );

  it('clears an expired empty draft even when the exercise catalogue cannot load', async () => {
    vi.mocked(api.listExercises).mockRejectedValue(new Error('offline'));
    writeActiveWorkoutDraft(emptyDraft());
    await mount();
    expect(readActiveWorkoutDraft()).toBeNull();
    expect(container.querySelector('.app-tab-start.live')).toBeNull();
    expect(api.createWorkout).not.toHaveBeenCalled();
  });

  it.each(['notes', 'paused', 'resumed'])(
    'preserves an overdue empty draft with %s',
    async (state) => {
      const draft = emptyDraft();
      if (state === 'notes') draft.notes = 'Keep these notes';
      if (state === 'paused') draft.pausedAt = draft.startedAt;
      if (state === 'resumed') draft.resumingWorkoutId = 'saved-workout';
      writeActiveWorkoutDraft(draft);
      await mount();
      expectPreserved(draft);
      expect(readActiveWorkoutDraft()?.pausedAt).toBe(draft.pausedAt ?? null);
      expect(readActiveWorkoutDraft()?.resumingWorkoutId).toBe(draft.resumingWorkoutId);
      expect(container.querySelector('.logger-screen')).not.toBeNull();
      expect(api.createWorkout).not.toHaveBeenCalled();
    },
  );

  function expiredSuggestions(completedFirst: boolean) {
    const draft = storedDraft();
    draft.startedAt = Date.now() - 3 * 60 * 60 * 1000 - 1000;
    draft.lastActiveAt = draft.startedAt;
    draft.updatedAt = draft.startedAt;
    draft.inactiveFinishAt = Date.now() - 1000;
    draft.movements = [
      {
        ...draft.movements[0],
        // On its own here: its superset partner is not part of this draft.
        supersetKey: null,
        sets: [0, 1, 2].map((index) => ({
          ...draft.movements[0].sets[0],
          key: `set-${index}`,
          weight_kg: index === 0 ? 80 : 160,
          completed: completedFirst && index === 0,
          fromPrevious: !(completedFirst && index === 0),
        })),
      },
    ];
    return draft;
  }

  it('does not create a timed-out workout from untouched suggestions', async () => {
    const draft = expiredSuggestions(false);
    writeActiveWorkoutDraft(draft);
    await mount();
    await act(async () => window.dispatchEvent(new Event('focus')));
    expect(api.createWorkout).not.toHaveBeenCalled();
    expect(readActiveWorkoutDraft()?.movements).toEqual(
      draft.movements.map((movement) => ({ ...movement, exercise: storedExercise(bench) })),
    );
    expect(container.querySelector('.workout-summary-metrics')?.textContent).toContain(
      'Sets0Reps0',
    );
    expect(container.querySelectorAll('.pr-badge')).toHaveLength(0);
  });

  it('does not turn planned sets into performed sets when rest is edited', async () => {
    const draft = expiredSuggestions(false);
    // A manually added set can still have suggested performance and a visible rest.
    draft.movements[0].sets[0].restRevealed = true;
    writeActiveWorkoutDraft(draft);
    await mount();
    const rest = container.querySelector<HTMLSelectElement>('[aria-label="Rest after set 1"]')!;
    await act(async () => {
      rest.value = '120';
      rest.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const set = readActiveWorkoutDraft()!.movements[0].sets[0];
    expect(set.rest_seconds).toBe(120);
    expect(set.fromPrevious).toBe(true);
    expect(set.completed).toBe(false);
    expect(api.createWorkout).not.toHaveBeenCalled();
  });

  it('asks before saving a workout found past its time limit, on any screen', async () => {
    window.history.replaceState(null, '', '#dashboard');
    const draft = expiredSuggestions(true);
    writeActiveWorkoutDraft(draft);
    await mount();
    await act(async () => window.dispatchEvent(new Event('focus')));
    expect(api.createWorkout).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('#dashboard');
    expect(inactivePrompt()?.textContent).toContain('Unfinished workout');
    expect(inactivePrompt()?.textContent).toContain('Recovery workout');
    expect(inactivePrompt()?.textContent?.replace(/\u00a0/g, ' ')).toContain('1 set logged');
    expectPreserved(draft);
  });

  it('says how many sets saving counts that were filled in but not ticked', async () => {
    window.history.replaceState(null, '', '#dashboard');
    const draft = expiredSuggestions(true);
    // Two typed in by hand; a third stays the untouched suggestion that is never saved.
    draft.movements[0].sets[1].fromPrevious = false;
    draft.movements[0].sets[2].fromPrevious = false;
    draft.movements[0].sets.push({
      ...draft.movements[0].sets[2],
      key: 'set-3',
      fromPrevious: true,
    });
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.createWorkout).mockResolvedValueOnce(remoteWorkout());
    await mount();
    await act(async () => window.dispatchEvent(new Event('focus')));
    const text = inactivePrompt()!.textContent!.replace(/\u00a0/g, ' ');
    expect(text).toContain('1 set logged');
    expect(text).toContain('Save also ticks 2 sets you filled in.');
    await act(async () =>
      [...inactivePrompt()!.querySelectorAll('button')]
        .find((button) => button.textContent === 'Save workout')!
        .click(),
    );
    const saved = vi.mocked(api.createWorkout).mock.calls[0][0].movements[0].sets;
    expect(saved.map((item) => item.completed)).toEqual([true, true, true, false]);
  });

  it('saves a workout left running as ending at its last activity, not the cutoff', async () => {
    // Mid-afternoon, so the start and the last activity fall on the same day and the prompt shows
    // the end as a time alone. Across midnight it adds the date, which this test doesn't expect.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-20T15:00:00'));
    window.history.replaceState(null, '', '#dashboard');
    const draft = expiredSuggestions(true);
    draft.lastActiveAt = draft.startedAt + 25 * 60_000;
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.createWorkout).mockResolvedValue(remoteWorkout());
    await mount();
    await act(async () => window.dispatchEvent(new Event('focus')));
    const ended = new Date(draft.lastActiveAt).toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
    expect(inactivePrompt()?.textContent?.replace(/\u00a0/g, ' ')).toContain(`ended ${ended}`);
    await chooseInactive('Save workout');
    expect(vi.mocked(api.createWorkout).mock.lastCall![0]).toMatchObject({ duration_minutes: 25 });
  });

  it('prepares for auto-save exactly what Save in the prompt saves, only while it is on', async () => {
    window.history.replaceState(null, '', '#dashboard');
    writeActiveWorkoutDraft(expiredSuggestions(true));
    await mount();
    expect(preparedWorkoutAutoSave(readActiveWorkoutDraft())).toBeNull();
    await act(async () => root.unmount());
    root = createToastRoot(container);
    autoSave.minutes = 120;
    try {
      await mount();
      const stored = readActiveWorkoutDraft()!;
      const prepared = preparedWorkoutAutoSave(stored);
      expect(prepared).toMatchObject({
        client_session_id: stored.clientSessionId,
        name: 'Recovery workout',
      });
      // A different draft revision never carries it.
      expect(preparedWorkoutAutoSave({ ...stored, notes: 'Edited elsewhere' })).toBeNull();
      vi.mocked(api.createWorkout).mockResolvedValue(remoteWorkout());
      await chooseInactive('Save workout');
      const saved = vi.mocked(api.createWorkout).mock.lastCall![0];
      expect(prepared).toEqual(saved);
    } finally {
      autoSave.minutes = null;
    }
  });

  it('resumes an inactive workout without saving it or asking again', async () => {
    window.history.replaceState(null, '', '#dashboard');
    const draft = expiredSuggestions(true);
    writeActiveWorkoutDraft(draft);
    await mount();
    await chooseInactive('Resume');
    expect(inactivePrompt()).toBeNull();
    expect(window.location.hash).toBe('#log');
    expect(api.createWorkout).not.toHaveBeenCalled();
    expectPreserved(draft);
    expect(readActiveWorkoutDraft()!.inactiveFinishAt).toBeGreaterThan(Date.now());
    await act(async () => window.dispatchEvent(new Event('focus')));
    expect(inactivePrompt()).toBeNull();
    // The extended deadline is stored, so reopening the app does not ask again either.
    await act(async () => root.unmount());
    root = createToastRoot(container);
    await mount();
    expect(inactivePrompt()).toBeNull();
    expect(api.createWorkout).not.toHaveBeenCalled();
  });

  it('keeps an inactive workout running when the prompt is closed', async () => {
    window.history.replaceState(null, '', '#dashboard');
    const draft = expiredSuggestions(true);
    writeActiveWorkoutDraft(draft);
    await mount();
    await act(async () =>
      inactivePrompt()!.querySelector<HTMLButtonElement>('.popup-dialog-close')!.click(),
    );
    expect(inactivePrompt()).toBeNull();
    expect(window.location.hash).toBe('#dashboard');
    expect(container.querySelector('.app-tab-start.live')).not.toBeNull();
    expect(api.createWorkout).not.toHaveBeenCalled();
    expectPreserved(draft);
  });

  it('discards an inactive workout only after confirming', async () => {
    window.history.replaceState(null, '', '#dashboard');
    const draft = expiredSuggestions(true);
    writeActiveWorkoutDraft(draft);
    await mount();
    await chooseInactive('Discard');
    expect(inactivePrompt()).toBeNull();
    const keep = [
      ...document.querySelectorAll<HTMLButtonElement>(
        '.workout-discard-dialog .popup-dialog-actions button',
      ),
    ];
    await act(async () => keep.find((button) => button.textContent === 'Keep workout')!.click());
    expectPreserved(draft);
    expect(inactivePrompt()).not.toBeNull();
    await chooseInactive('Discard');
    await act(async () =>
      document.querySelector<HTMLButtonElement>('.discard-workout-button')!.click(),
    );
    expect(readActiveWorkoutDraft()).toBeNull();
    expect(inactivePrompt()).toBeNull();
    expect(container.querySelector('.app-tab-start.live')).toBeNull();
    expect(api.createWorkout).not.toHaveBeenCalled();
  });

  it('discards untouched suggestions past the time limit instead of asking or saving', async () => {
    window.history.replaceState(null, '', '#dashboard');
    const draft = expiredSuggestions(false);
    draft.notes = '';
    draft.movements[0].notes = '';
    draft.movements[0].sets.forEach((set) => (set.notes = null));
    writeActiveWorkoutDraft(draft);
    await mount();
    expect(readActiveWorkoutDraft()).toBeNull();
    expect(inactivePrompt()).toBeNull();
    expect(container.querySelector('.app-tab-start.live')).toBeNull();
    expect(document.body.textContent).toContain('Your inactive empty workout was cleared.');
    expect(api.createWorkout).not.toHaveBeenCalled();
  });

  it('continues an overdue workout with nothing logged when it is used again', async () => {
    const draft = expiredSuggestions(false);
    writeActiveWorkoutDraft(draft);
    await mount();
    await act(async () => window.dispatchEvent(new Event('pointerdown')));
    expect(inactivePrompt()).toBeNull();
    expect(container.querySelector('.logger-screen .inline-error')).toBeNull();
    expect(readActiveWorkoutDraft()!.inactiveFinishAt).toBeGreaterThan(Date.now());
    expect(api.createWorkout).not.toHaveBeenCalled();
  });

  it('saves exactly one completed set alongside untouched suggestions at timeout', async () => {
    const draft = expiredSuggestions(true);
    writeActiveWorkoutDraft(draft);
    // Keep the response pending so the assertion observes the actual save payload.
    vi.mocked(api.createWorkout).mockReturnValueOnce(new Promise<TrackedWorkout>(() => {}));
    await mount();
    expect(api.createWorkout).not.toHaveBeenCalled();
    await chooseInactive('Save workout');
    expect(inactivePrompt()).toBeNull();
    expect(api.createWorkout).toHaveBeenCalledOnce();
    expect(document.body.textContent).not.toContain('auto-saved');
    expect(window.location.hash).toBe('#dashboard');
    // An update cannot reload while the server save is still awaiting its response.
    expect(window.dispatchEvent(new Event(BEFORE_APP_REFRESH_EVENT, { cancelable: true }))).toBe(
      true,
    );
    const payload = vi.mocked(api.createWorkout).mock.calls[0][0] as WorkoutInput;
    const sets = payload.movements.flatMap((movement) => movement.sets);
    expect(sets.map((set) => set.completed)).toEqual([true, false, false]);
    const completed = sets.filter((set) => set.completed);
    expect(completed).toHaveLength(1);
    expect(completed.reduce((volume, set) => volume + set.reps! * set.weight_kg!, 0)).toBe(640);
    expect(sets.filter((item) => isStrengthPrEligible(item, 'plain'))).toHaveLength(1);
    expect(sets[1].weight_kg).toBe(160);
    expect(sets[2].weight_kg).toBe(160);
  });

  it('does not auto-complete an untouched extra set copied with Add set', async () => {
    const draft = storedDraft();
    draft.movements = [draft.movements[0]];
    writeActiveWorkoutDraft(draft);
    await mount();
    const addSet = [...container.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Add set'),
    )!;
    await act(async () => addSet.click());
    expect(readActiveWorkoutDraft()!.movements[0].sets[1].fromPrevious).toBe(true);
    vi.mocked(api.createWorkout).mockReturnValueOnce(new Promise<TrackedWorkout>(() => {}));
    vi.spyOn(Date, 'now').mockReturnValue(draft.inactiveFinishAt! + 1000);
    await act(async () => window.dispatchEvent(new Event('focus')));
    await chooseInactive('Save workout');
    const payload = vi.mocked(api.createWorkout).mock.calls[0][0] as WorkoutInput;
    expect(payload.movements[0].sets.map((set) => set.completed)).toEqual([true, false]);
  });

  it('keeps saved incomplete suggestions unchecked after History resume and timeout', async () => {
    window.history.replaceState(null, '', '#history');
    // Resume is offered for today's workouts.
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 10);
    const saved: TrackedWorkout = {
      id: 'saved-workout',
      name: 'Workout with planned sets',
      workout_date: today,
      category: 'push',
      notes: 'Workout notes survive',
      duration_minutes: 45,
      start_time: null,
      end_time: null,
      is_sample: false,
      created_at: '2026-10-13T01:00:00Z',
      updated_at: '2026-10-13T01:00:00Z',
      movements: [
        {
          id: 'saved-movement',
          order_index: 0,
          exercise: bench,
          notes: 'Movement notes survive',
          machine_photos: [],
          superset_group_id: null,
          superset_name: null,
          sets: [0, 1, 2].map((index) => ({
            id: `saved-set-${index}`,
            order_index: index,
            reps: 8,
            weight_kg: index === 0 ? 80 : 160,
            rpe: 8,
            rest_seconds: 180,
            duration_seconds: null,
            distance_km: null,
            incline_percent: null,
            speed_kph: null,
            bodyweight_kg: null,
            percentile: null,
            warmup: false,
            set_type: 'normal',
            failed: false,
            target_reps: null,
            notes: `Saved set ${index}`,
            completed: index === 0,
          })),
        },
      ],
    };
    vi.mocked(api.listWorkouts).mockResolvedValue([saved]);
    vi.mocked(api.updateWorkout).mockReturnValueOnce(new Promise<TrackedWorkout>(() => {}));
    await mount();
    await act(async () =>
      container.querySelector<HTMLButtonElement>('.history-card-summary')!.click(),
    );
    const resume = container.querySelector<HTMLButtonElement>('.resume-workout-button')!;
    expect(resume.textContent).toBe('Resume');
    await act(async () => resume.click());
    const resumed = readActiveWorkoutDraft()!;
    expect(resumed.resumingWorkoutId).toBe(saved.id);
    expect(resumed.movements[0].sets.map((set) => set.completed)).toEqual([true, false, false]);
    expect(resumed.movements[0].sets.map((set) => set.fromPrevious)).toEqual([false, true, true]);
    vi.spyOn(Date, 'now').mockReturnValue(resumed.inactiveFinishAt! + 1000);
    await act(async () => window.dispatchEvent(new Event('focus')));
    expect(api.updateWorkout).not.toHaveBeenCalled();
    expect(inactivePrompt()?.textContent).toContain('Discard session');
    await chooseInactive('Save workout');
    expect(api.updateWorkout).toHaveBeenCalledOnce();
    expect(window.location.hash).toBe('#dashboard');
    expect(api.createWorkout).not.toHaveBeenCalled();
    const [id, payload] = vi.mocked(api.updateWorkout).mock.calls[0];
    expect(id).toBe(saved.id);
    const sets = payload.movements[0].sets;
    expect(sets.map((set) => set.completed)).toEqual([true, false, false]);
    expect(sets.filter((item) => isStrengthPrEligible(item, 'plain'))).toHaveLength(1);
    expect(
      sets
        .filter((set) => set.completed)
        .reduce((volume, set) => volume + set.reps! * set.weight_kg!, 0),
    ).toBe(640);
    expect(sets.map((set) => set.notes)).toEqual(saved.movements[0].sets.map((set) => set.notes));
  });
});

function remoteWorkout(name = 'Phone workout'): TrackedWorkout {
  return {
    id: 'remote-workout',
    name,
    workout_date: '2026-10-23',
    category: 'push',
    notes: null,
    duration_minutes: 30,
    start_time: null,
    end_time: null,
    is_sample: true,
    created_at: '2026-10-23T01:00:00Z',
    updated_at: '2026-10-23T01:00:00Z',
    movements: [
      {
        id: 'remote-movement',
        order_index: 0,
        exercise: bench,
        notes: null,
        machine_photos: [],
        superset_group_id: null,
        superset_name: null,
        sets: [
          {
            ...createWorkoutSet('strength'),
            id: 'remote-set',
            order_index: 0,
            reps: 8,
            weight_kg: 80,
            incline_percent: null,
            speed_kph: null,
            bodyweight_kg: null,
            percentile: null,
            warmup: false,
            set_type: 'normal',
            failed: false,
            target_reps: null,
            completed: true,
          },
        ],
      },
    ],
  };
}
async function navigateTo(label: string) {
  const button = [...container.querySelectorAll<HTMLButtonElement>('nav button')].find(
    (button) => button.textContent?.trim() === label,
  )!;
  expect(button).toBeDefined();
  await act(async () => button.click());
}
describe('live muscle totals while logging', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '#dashboard');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-20T12:00:00'));
    vi.mocked(api.listExercises).mockResolvedValue([
      {
        ...bench,
        muscle_set_credits: [
          { muscle_name: 'Chest', sets: 1 },
          { muscle_name: 'Triceps', sets: 0.5 },
        ],
      },
      row,
    ]);
    vi.mocked(api.dashboard).mockResolvedValue({
      recommendation: null,
      weekly_sets: {
        week_start: '2026-10-19',
        week_end: '2026-10-25',
        muscle_groups: [],
      },
    } as unknown as DashboardData);
    const draft = storedDraft({ workoutDate: '2026-10-20' });
    draft.movements = [
      {
        ...draft.movements[0],
        sets: [{ ...draft.movements[0].sets[0], completed: false, rest_seconds: 0 }],
      },
    ];
    writeActiveWorkoutDraft(draft);
  });
  const chestTotals = () =>
    [...container.querySelectorAll('.muscle-bars li')]
      .filter((item) => item.textContent?.includes('Chest'))
      .map((item) => item.querySelector('.muscle-set-count')?.firstChild?.textContent);

  it('shows the whole exercise once on completion, counting each set once and no warm-ups', async () => {
    const draft = readActiveWorkoutDraft()!;
    const base = draft.movements[0].sets[0];
    draft.movements[0].sets = [
      { ...base, key: 'warmup', set_type: 'warmup', warmup: true },
      { ...base, key: 'logged', completed: true },
      { ...base, key: 'working-1', fromPrevious: true },
      { ...base, key: 'working-2' },
      { ...base, key: 'drop', set_type: 'drop' },
      { ...base, key: 'failed', failed: true, reps: 0 },
      { ...createWorkoutSet('strength'), key: 'blank' },
    ];
    writeActiveWorkoutDraft(draft);
    await mount();
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Resume active workout"]')!.click(),
    );
    const complete = () => container.querySelector<HTMLButtonElement>('.exercise-complete-button')!;
    await act(async () => complete().click());
    const cells = [...container.querySelectorAll('.weekly-shelf-cell')];
    expect(cells.map((cell) => cell.querySelector('.weekly-shelf-name')?.textContent)).toEqual([
      'Chest',
      'Triceps',
    ]);
    // Four working sets in all: the one ticked earlier was never announced, so it counts here.
    expect(cells.map((cell) => cell.querySelector('.weekly-shelf-gain')?.textContent)).toEqual([
      '+4',
      '+2',
    ]);
    expect(cells.map((cell) => cell.querySelector('.weekly-shelf-roll')?.textContent)).toEqual([
      '04',
      '02',
    ]);
    expect(chestTotals()).toEqual(['4']);
    expect(readActiveWorkoutDraft()!.movements[0].sets.map((set) => set.completed)).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
      false,
    ]);
    const roll = cells[0].querySelector('.weekly-shelf-roll > span');
    // A blank set keeps the exercise open; tapping again must not announce the same gains.
    await act(async () => complete().click());
    expect(container.querySelector('.weekly-shelf-roll > span')).toBe(roll);
    expect(chestTotals()).toEqual(['4']);
    expect(api.createWorkout).not.toHaveBeenCalled();
  });

  it.each(['warmup', 'cardio', 'logged'] as const)(
    'does not show exercise-completion gains for %s sets',
    async (kind) => {
      const draft = readActiveWorkoutDraft()!;
      if (kind === 'warmup') {
        draft.movements[0].sets[0].set_type = 'warmup';
        draft.movements[0].sets[0].warmup = true;
      } else if (kind === 'logged') {
        draft.movements[0].sets[0].completed = true;
      } else {
        vi.mocked(api.listExercises).mockResolvedValue([{ ...bench, kind: 'cardio' }]);
        draft.movements[0].sets = [
          { ...createWorkoutSet('cardio'), key: 'cardio', duration_seconds: 600 },
        ];
      }
      writeActiveWorkoutDraft(draft);
      await mount();
      await act(async () =>
        container.querySelector<HTMLButtonElement>('[aria-label="Resume active workout"]')!.click(),
      );
      const complete = () =>
        container.querySelector<HTMLButtonElement>('.exercise-complete-button')!;
      await act(async () => complete().click());
      expect(readActiveWorkoutDraft()!.movements[0].isComplete).toBe(true);
      expect(container.querySelector('.weekly-sets-shelf')).toBeNull();
      await act(async () => complete().click());
      await act(async () => complete().click());
      expect(container.querySelector('.weekly-sets-shelf')).toBeNull();
    },
  );

  it('keeps the final credits through a slow completion and dashboard refresh', async () => {
    const draft = readActiveWorkoutDraft()!;
    draft.movements[0].sets[0].completed = true;
    writeActiveWorkoutDraft(draft);
    let finish!: (workout: TrackedWorkout) => void;
    vi.mocked(api.createWorkout).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await mount();
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Resume active workout"]')!.click(),
    );
    await confirmFinish();
    expect(chestTotals()).toEqual(['1']);
    expect(toasts()).toEqual([]);
    expect(container.querySelector('.background-activity-bar')).toBeNull();
    let refresh!: (data: DashboardData) => void;
    vi.mocked(api.dashboard).mockReturnValueOnce(
      new Promise((resolve) => {
        refresh = resolve;
      }),
    );
    const saved = {
      ...remoteWorkout(),
      client_session_id: readFinishedWorkouts()[0].clientSessionId,
    };
    await act(async () => finish(saved));
    expect(readFinishedWorkouts()).toEqual([]);
    expect(readActiveWorkoutDraft()).toBeNull();
    expect(chestTotals()).toEqual(['1']);
    expect(toasts()).toEqual([]);
    // Only the finished pop-up; nothing else interrupts.
    expect([...document.querySelectorAll('[aria-modal="true"]')]).toEqual([finishedPopup()]);
    await act(async () =>
      refresh({
        recommendation: null,
        weekly_sets: {
          week_start: '2026-10-19',
          week_end: '2026-10-25',
          muscle_groups: [{ muscle_group: 'Chest', raw_sets: 1, contributions: [] }],
        },
      } as unknown as DashboardData),
    );
    expect(chestTotals()).toEqual(['1']);
    expect(toasts().some((toast) => toast.querySelector('.toast-action'))).toBe(false);
  });

  it('updates Home immediately, opens the live source, and reverses unticking', async () => {
    await mount();
    await navigateTo('Home');
    await navigateTo('Training');
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Resume active workout"]')!.click(),
    );
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Complete set 1"]')!.click(),
    );
    expect(chestTotals()).toEqual(['1']);
    expect(api.dashboard).toHaveBeenCalledOnce();
    expect(api.createWorkout).not.toHaveBeenCalled();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('.workout-sheet-grab')!.click();
      await new Promise((resolve) => window.setTimeout(resolve, 30));
    });
    await navigateTo('Home');
    await act(async () =>
      [
        ...container.querySelectorAll<HTMLButtonElement>(
          '[aria-label="Exercises contributing to Chest"]',
        ),
      ]
        .find((button) => !button.closest('[hidden]'))!
        .click(),
    );
    await act(async () =>
      document.querySelector<HTMLButtonElement>('.muscle-contribution-list button')!.click(),
    );
    expect(window.location.hash).toBe('#log');
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[aria-label="Complete set 1"][aria-pressed="true"]')!
        .click(),
    );
    expect(chestTotals()).toEqual([]);
  });
});
async function focusApp() {
  await act(async () => window.dispatchEvent(new Event('focus')));
}
describe('cross-device training updates', () => {
  beforeEach(() => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    window.history.replaceState(null, '', '#training');
  });
  it('reconciles remote creates, edits and deletes without reloading or navigating', async () => {
    await mount();
    await focusApp();
    expect(api.listWorkouts).toHaveBeenCalledTimes(1);
    for (const [revision, remote] of [
      ['created', [remoteWorkout()]],
      ['edited', [remoteWorkout('Updated phone workout')]],
      ['deleted', []],
    ] as const) {
      vi.mocked(api.workoutRevision).mockResolvedValue({ revision });
      vi.mocked(api.listWorkouts).mockResolvedValue([...remote]);
      await focusApp();
      expect(window.location.hash).toBe('#training');
      expect(container.querySelectorAll('.history-card')).toHaveLength(remote.length);
      if (remote.length)
        expect(container.querySelector('.history-card')?.textContent).toContain(remote[0].name);
      expect(container.querySelector('.background-activity-bar')).toBeNull();
      expect(document.querySelector('[aria-modal="true"]')).toBeNull();
    }
    expect(api.listWorkouts).toHaveBeenCalledTimes(4);
    await focusApp();
    expect(api.listWorkouts).toHaveBeenCalledTimes(4);
  });
  it('preserves an active workout and its notes/sets while remote history changes', async () => {
    window.history.replaceState(null, '', '#log');
    const draft = storedDraft();
    writeActiveWorkoutDraft(draft);
    await mount();
    vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'remote' });
    vi.mocked(api.listWorkouts).mockResolvedValue([remoteWorkout()]);
    await focusApp();
    expect(window.location.hash).toBe('#log');
    expectPreserved(draft);
    expect(container.querySelector('.logger-screen')?.textContent).toContain(
      'Workout notes survive',
    );
  });
  it('retries an incomplete refresh rather than acknowledging missing data', async () => {
    await mount();
    vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'changed' });
    vi.mocked(api.listWorkouts).mockRejectedValueOnce(new Error('temporary outage'));
    await focusApp();
    expect(document.querySelector('[aria-modal="true"]')).toBeNull();
    vi.mocked(api.listWorkouts).mockResolvedValue([remoteWorkout()]);
    await focusApp();
    expect(container.querySelector('.history-card')?.textContent).toContain('Phone workout');
    expect(api.listWorkouts).toHaveBeenCalledTimes(3);
  });
  it('retries a refresh that a slow server answered from the saved copy', async () => {
    await mount();
    // Like the real request, a revision answer means the server is reachable again.
    vi.mocked(api.workoutRevision).mockImplementation(async () => {
      reportServerReached();
      return { revision: 'phone-workout' };
    });
    // Too slow to wait for: the read shows this device's older saved copy instead.
    vi.mocked(api.listWorkouts).mockImplementationOnce(async () => {
      const copy: TrackedWorkout[] = [];
      reportSavedDataUsed(copy);
      return copy;
    });
    await focusApp();
    expect(container.querySelectorAll('.history-card')).toHaveLength(0);
    vi.mocked(api.listWorkouts).mockResolvedValue([remoteWorkout()]);
    await focusApp();
    expect(container.querySelector('.history-card')?.textContent).toContain('Phone workout');
    expect(api.listWorkouts).toHaveBeenCalledTimes(3);
    await focusApp();
    expect(api.listWorkouts).toHaveBeenCalledTimes(3);
  });
  describe('when the server answers a read too slowly', () => {
    const reads = () =>
      [api.dashboard, api.listExercises, api.listBodyMeasurements, api.listPersonalRecords].map(
        (read) => vi.mocked(read).mock.calls.length,
      );
    /** Like the real read: after a few seconds it shows this device's saved copy instead. */
    const savedRecords = async () => {
      const copy: import('./types').PersonalRecord[] = [];
      reportSavedDataUsed(copy);
      return copy;
    };
    /** Another device changed something. Like the real request, an answer means the server is reachable. */
    const changedElsewhere = (revision = 'phone-workout') =>
      vi.mocked(api.workoutRevision).mockImplementation(async () => {
        reportServerReached();
        return { revision };
      });
    it('asks again only for that read, as the other answers are still current', async () => {
      await mount();
      changedElsewhere();
      vi.mocked(api.listWorkouts).mockResolvedValue([remoteWorkout()]);
      vi.mocked(api.listPersonalRecords).mockImplementationOnce(savedRecords);
      const [dashboard, exercises, checkIns, records] = reads();
      await focusApp();
      expect(reads()).toEqual([dashboard + 1, exercises + 1, checkIns + 1, records + 1]);
      const revisions = vi.mocked(api.workoutRevision).mock.calls.length;
      await focusApp();
      expect(reads()).toEqual([dashboard + 1, exercises + 1, checkIns + 1, records + 2]);
      // One revision request per check: the refresh reuses the one the check just read.
      expect(api.workoutRevision).toHaveBeenCalledTimes(revisions + 1);
      expect(container.querySelector('.history-card')?.textContent).toContain('Phone workout');
      // The server has answered every read for this revision now.
      await focusApp();
      expect(reads()).toEqual([dashboard + 1, exercises + 1, checkIns + 1, records + 2]);
    });
    it('reads everything again once the revision has moved on', async () => {
      await mount();
      changedElsewhere();
      vi.mocked(api.listPersonalRecords).mockImplementationOnce(savedRecords);
      const [dashboard, exercises, checkIns, records] = reads();
      await focusApp();
      changedElsewhere('another-change');
      await focusApp();
      expect(reads()).toEqual([dashboard + 2, exercises + 2, checkIns + 2, records + 2]);
    });
    it('pauses the timed checks for longer each time, and still checks on return', async () => {
      vi.useFakeTimers();
      await mount();
      changedElsewhere();
      vi.mocked(api.listPersonalRecords).mockImplementation(savedRecords);
      const asked = () => vi.mocked(api.listPersonalRecords).mock.calls.length;
      const start = asked();
      const tick = () => act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
      // The first retry comes with the next check; the second unanswered refresh starts a pause.
      await tick();
      await tick();
      expect(asked()).toBe(start + 2);
      await tick();
      await tick();
      expect(asked()).toBe(start + 2);
      await tick();
      expect(asked()).toBe(start + 3);
      // Thirty seconds now, but coming back to the app does not wait for it.
      await tick();
      expect(asked()).toBe(start + 3);
      await focusApp();
      expect(asked()).toBe(start + 4);
    });
  });
  it('rechecks a change made during a refresh on the next check', async () => {
    await mount();
    let deliver!: (workouts: TrackedWorkout[]) => void;
    vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'first-change' });
    vi.mocked(api.listWorkouts).mockReturnValueOnce(
      new Promise((resolve) => {
        deliver = resolve;
      }),
    );
    await focusApp();
    vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'second-change' });
    await act(async () => deliver([remoteWorkout()]));
    vi.mocked(api.listWorkouts).mockResolvedValue([remoteWorkout('Latest phone change')]);
    await focusApp();
    expect(container.querySelector('.history-card')?.textContent).toContain('Latest phone change');
    expect(api.listWorkouts).toHaveBeenCalledTimes(3);
  });
});
describe('navigation while saving an old workout', () => {
  async function editSavedWorkout() {
    window.history.replaceState(null, '', '#training');
    vi.mocked(api.listWorkouts).mockResolvedValue([remoteWorkout()]);
    await mount();
    await act(async () =>
      container.querySelector<HTMLButtonElement>('.history-card-summary')!.click(),
    );
    const edit = [...container.querySelectorAll<HTMLButtonElement>('.workout-actions button')].find(
      (button) => button.textContent === 'Edit',
    )!;
    await act(async () => edit.click());
  }
  /** Leaves the editor with the browser's Back while its save is still on its way. */
  async function leaveWhileSaving() {
    await act(async () =>
      container.querySelector<HTMLButtonElement>('.finish-workout-bottom')!.click(),
    );
    // The edit stays open, saving, until the server confirms it.
    expect(window.location.hash).toBe('#log');
    expect(container.querySelector('.overlay-header-save')?.textContent).toBe('Saving…');
    await browserBack();
    await vi.waitFor(() => expect(window.location.hash).toBe('#training'));
  }
  it('keeps later navigation when a slow edit succeeds', async () => {
    let finish!: (workout: TrackedWorkout) => void;
    vi.mocked(api.updateWorkout).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await editSavedWorkout();
    await leaveWhileSaving();
    expect(api.updateWorkout).toHaveBeenCalledOnce();
    await navigateTo('Body');
    await act(async () => finish(remoteWorkout('Saved changes')));
    expect(window.location.hash).toBe('#body');
    expect(document.querySelector('.toast-action')).toBeNull();
    expect(document.querySelector('.toast')?.textContent).toContain('Workout saved');
  });
  it('keeps the editor mounted for a failed edit while another screen stays usable', async () => {
    let fail!: (error: Error) => void;
    vi.mocked(api.updateWorkout).mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );
    await editSavedWorkout();
    await leaveWhileSaving();
    await navigateTo('Body');
    await act(async () => fail(new Error('Save failed; retry.')));
    expect(window.location.hash).toBe('#body');
    expect(container.querySelector('.logger-screen')?.textContent).toContain('Save failed; retry.');
    expect(document.querySelector('.toast')?.textContent).toContain('could not be saved');
    expect(document.querySelector('[aria-modal="true"]')).toBeNull();
    await navigateTo('Training');
    expect(window.location.hash).toBe('#training');
  });

  it('dismisses a save error from the X inside the error box', async () => {
    vi.mocked(api.updateWorkout).mockRejectedValueOnce(new Error('Save failed; retry.'));
    await editSavedWorkout();
    await act(async () =>
      container.querySelector<HTMLButtonElement>('.finish-workout-bottom')!.click(),
    );
    const errorBox = container.querySelector('.logger-screen .inline-error-dismissible');
    expect(errorBox?.textContent).toContain('Save failed; retry.');
    await act(async () =>
      errorBox!.querySelector<HTMLButtonElement>('button[aria-label="Dismiss error"]')!.click(),
    );
    expect(container.querySelector('.logger-screen .inline-error')).toBeNull();
    expect(container.querySelector('.logger-screen')).not.toBeNull();
  });
});

describe('no working sets warnings', () => {
  function warmupDraft() {
    const draft = storedDraft();
    const [first] = draft.movements[0].sets;
    const warmup = { ...first, set_type: 'warmup' as const, warmup: true };
    draft.movements[0].sets = [
      { ...warmup, key: 'warmup-1', weight_kg: 40 },
      { ...warmup, key: 'warmup-2', weight_kg: 80 },
    ];
    return draft;
  }

  it('lets a warm-up-only exercise be finished, flagging its icon and counting its warm-ups', async () => {
    writeActiveWorkoutDraft(warmupDraft());
    await mount();
    const card = () => container.querySelector('.movement-card')!;
    expect(card().querySelector('.exercise-icon-warning')).toBeNull();
    await act(async () =>
      card().querySelector<HTMLButtonElement>('[aria-label="Finish Bench press"]')!.click(),
    );
    expect(readActiveWorkoutDraft()?.movements[0].isComplete).toBe(true);
    expect(card().querySelector('.exercise-icon-warning')).not.toBeNull();
    await act(async () =>
      card().querySelector<HTMLButtonElement>('.movement-collapse-button')!.click(),
    );
    expect(card().querySelector('.movement-completed-summary')?.textContent).toBe('2 warm-up sets');
    // The working-set exercise keeps its usual count and no flag.
    const other = container.querySelectorAll('.movement-card')[1];
    expect(other.querySelector('.exercise-icon-warning')).toBeNull();
  });

  it('reminds about warm-up-only exercises when finishing, then can go back or finish as warm-ups', async () => {
    writeActiveWorkoutDraft(warmupDraft());
    vi.mocked(api.createWorkout).mockResolvedValueOnce(remoteWorkout());
    await mount();
    const finish = () =>
      [...container.querySelectorAll('button')].find(
        (button) => button.textContent === 'Finish workout',
      )!;
    const dialog = () => document.querySelector('.warmup-only-finish-dialog');
    const action = (label: string) =>
      [...dialog()!.querySelectorAll('button')].find((button) => button.textContent === label)!;
    await act(async () => finish().click());
    expect(document.querySelector('.workout-finish-dialog')).toBeNull();
    // The other exercise has working sets, so the title does not deny them.
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Only warm-\u2060ups in 1 exercise');
    // Only the warm-up-only exercise is listed, with its icon, name and logged warm-ups.
    const sections = [...dialog()!.querySelectorAll('section:not(.toast-viewport)')];
    expect(sections.map((section) => section.querySelector('h3')?.textContent)).toEqual([
      'Bench press',
    ]);
    expect(sections[0].querySelector('h3 img')).not.toBeNull();
    expect(dialog()?.textContent).not.toContain('ticked');
    expect(
      [...sections[0].querySelectorAll('.warmup-only-set')].map((chip) => chip.textContent),
    ).toEqual(['WWarm-up: 40 kg × 8', 'WWarm-up: 80 kg × 8']);
    expect(dialog()!.querySelector('[aria-pressed]')).toBeNull();
    await act(async () => action('Keep working out').click());
    expect(dialog()).toBeNull();
    expect(api.createWorkout).not.toHaveBeenCalled();
    await act(async () => finish().click());
    await act(async () => action('Finish as warm-ups').click());
    expect(api.createWorkout).toHaveBeenCalledOnce();
    const saved = vi.mocked(api.createWorkout).mock.calls[0][0];
    expect(saved.movements[0].sets.map((item) => item.set_type)).toEqual(['warmup', 'warmup']);
  });

  it('saves the named warm-ups as working sets, and keeps them so when the save is refused', async () => {
    const draft = warmupDraft();
    draft.movements[0].sets.push({ ...draft.movements[0].sets[0], key: 'later', completed: false });
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.createWorkout).mockRejectedValueOnce(
      new ApiError('Review this workout before saving.', 'invalid_workout', 422),
    );
    await mount();
    const press = async (label: string) =>
      act(async () =>
        [...document.querySelectorAll('button')]
          .find((button) => button.textContent === label)!
          .click(),
      );
    await press('Finish workout');
    // The reminder stands in for the usual question, so it names the entered set left unticked.
    expect(document.querySelector('.warmup-only-message')?.textContent).toContain(
      "1 set isn't ticked and won't count.",
    );
    await press('Finish as working sets');
    expect(document.querySelector('.warmup-only-finish-dialog')).toBeNull();
    const types = (sets: WorkoutSetInput[]) => sets.map((item) => [item.set_type, item.warmup]);
    // The set that isn't ticked stays a warm-up; the other exercise is untouched.
    const counted = [
      ['normal', false],
      ['normal', false],
      ['warmup', true],
    ];
    const sent = vi.mocked(api.createWorkout).mock.calls[0][0];
    expect(types(sent.movements[0].sets)).toEqual(counted);
    expect(types(sent.movements[1].sets)).toEqual([['normal', false]]);
    // The draft waiting for Review workout after the refusal holds the same sets.
    expect(types(readFinishedWorkouts()[0].movements[0].sets)).toEqual(counted);
  });
});
