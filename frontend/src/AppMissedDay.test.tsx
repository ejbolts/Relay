// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { api } from './api';
import type { DashboardData, Exercise, TrackedWorkout, TrainingSplit } from './types';
import { readStoredRestTimer } from './liveRestTimer';
import { readActiveWorkoutDraft } from './workoutDraft';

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
      listBodyMeasurements: vi.fn().mockResolvedValue([]),
      listPersonalRecords: vi.fn().mockResolvedValue([]),
      getWorkoutTypeColors: vi.fn().mockResolvedValue({}),
      listMachinePhotos: vi.fn().mockResolvedValue([]),
      lastUsedMachinePhotos: vi.fn().mockResolvedValue([]),
      createWorkout: vi.fn(),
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
/** Last week's Push, the session a Push day without a plan of its own repeats. */
const lastPush = {
  id: 'last-push',
  name: 'Push workout',
  workout_date: '2026-10-05',
  category: 'push',
  workout_type_id: null,
  created_at: '2026-10-05T10:00:00Z',
  updated_at: '2026-10-05T10:00:00Z',
  is_sample: false,
  movements: [
    {
      id: 'movement',
      order_index: 0,
      exercise: bench,
      notes: null,
      machine_photos: [],
      sets: [
        {
          id: 'set',
          order_index: 0,
          reps: 8,
          weight_kg: 80,
          warmup: false,
          set_type: 'normal',
          failed: false,
          completed: true,
          rest_seconds: 120,
        },
      ],
    },
  ],
} as unknown as TrackedWorkout;
/** Push was missed on Monday the 12th; today is Wednesday. */
const split: TrainingSplit = {
  name: 'Push / Pull',
  enabled: true,
  start_date: '2026-10-05',
  progression: 'workouts',
  steps: [{ workout_type_id: 'push' }, { workout_type_id: 'pull' }],
  next_step: 0,
  next_date: '2026-10-14',
  missed_days: [
    { workout_date: '2026-10-12', workout_type_id: 'push', workout_type_ids: ['push'], step: 0 },
  ],
};

let root: Root;
let container: HTMLDivElement;

const labelled = (label: string | RegExp, scope: ParentNode = document) =>
  [...scope.querySelectorAll<HTMLButtonElement>('button')].find((item) => {
    const name = item.getAttribute('aria-label') ?? item.textContent?.trim() ?? '';
    return typeof label === 'string' ? name === label : label.test(name);
  });

async function press(label: string | RegExp) {
  await vi.waitFor(() => expect(labelled(label), String(label)).toBeDefined());
  await act(async () => labelled(label)!.click());
}

async function addTime(value: string) {
  await press('Add time');
  const minutes = document.querySelectorAll<HTMLInputElement>('.workout-time-editor input')[1];
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(minutes, value);
    minutes.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await press('Set time');
}

async function finish() {
  await act(async () =>
    document.querySelector<HTMLButtonElement>('[aria-label^="Complete set"]')?.click(),
  );
  await press('Finish workout');
  const confirm = document.querySelector<HTMLButtonElement>(
    '.workout-finish-dialog .popup-primary-action',
  );
  if (confirm) await act(async () => confirm.click());
}

beforeEach(async () => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-14T17:08:00'));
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
  window.history.replaceState(null, '', '#dashboard');
  vi.mocked(api.dashboard).mockResolvedValue({
    recommendation: null,
    heatmap: [],
    training_split: split,
  } as unknown as DashboardData);
  vi.mocked(api.listExercises).mockResolvedValue([bench]);
  vi.mocked(api.listWorkouts).mockResolvedValue([lastPush]);
  vi.mocked(api.createWorkout).mockReturnValue(new Promise<TrackedWorkout>(() => {}));
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<App />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('logging a missed day', { timeout: 30_000 }, () => {
  it('starts from the missed workout and saves it on its day, with no time', async () => {
    await press(/Oct 12, 2026\W+Push missed/);
    await press('Log workout');
    expect(readActiveWorkoutDraft()).toMatchObject({
      workoutDate: '2026-10-12',
      category: 'push',
      movements: [{ exerciseId: 'bench' }],
    });
    // The time spent typing it in is not shown as the workout's.
    expect(document.querySelector('.workout-header-time-button')?.textContent).toBe('Add time');
    await finish();
    expect(vi.mocked(api.createWorkout).mock.calls[0][0]).toMatchObject({
      workout_date: '2026-10-12',
      category: 'push',
      duration_minutes: null,
      start_time: null,
      end_time: null,
    });
  });

  it('saves and shows a time that was typed in, not the time spent typing', async () => {
    await press(/Oct 12, 2026\W+Push missed/);
    await press('Log workout');
    await addTime('45');
    expect(document.querySelector('.workout-header-time-button')?.textContent).toBe('45min');
    expect(readActiveWorkoutDraft()?.durationOverrideMinutes).toBe(45);
    // The tab bar reads the saved workout again every second.
    vi.setSystemTime(new Date('2026-10-14T17:20:00'));
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 1100)));
    expect(document.querySelector('.app-tab-navigation')?.textContent).toContain('45:00');
    await finish();
    expect(vi.mocked(api.createWorkout).mock.calls[0][0]).toMatchObject({
      workout_date: '2026-10-12',
      duration_minutes: 45,
      start_time: null,
      end_time: null,
    });
  });

  it('counts down no rest and offers no pause until a time is set', async () => {
    const menuItem = async (label: string) => {
      await press('Workout options');
      const found = labelled(label);
      await press('Workout options');
      return found;
    };
    await press(/Oct 12, 2026\W+Push missed/);
    await press('Log workout');
    await press(/Add set/);
    await press(/^Complete set 1/);
    expect(readActiveWorkoutDraft()?.movements[0].sets[0].completed).toBe(true);
    expect(document.querySelector('.rest-pill-time')).toBeNull();
    expect(readStoredRestTimer()).toBeNull();
    expect(await menuItem('Pause workout')).toBeUndefined();

    await addTime('45');
    await press(/^Complete set 2/);
    expect(document.querySelector('.rest-pill-time')).not.toBeNull();
    expect(await menuItem('Pause workout')).toBeDefined();
  });

  it('asks before the missed workout replaces a live one, then starts from its plan', async () => {
    await press('Start workout');
    await press(/Empty/);
    const live = readActiveWorkoutDraft()!;
    expect(live.workoutDate).toBe('2026-10-14');
    await press(/Minimise workout/);
    vi.setSystemTime(new Date('2026-10-14T17:20:00'));
    await press(/Oct 12, 2026\W+Push missed/);
    await press('Log workout');
    expect(readActiveWorkoutDraft()?.clientSessionId).toBe(live.clientSessionId);
    await press('Cancel & create new');
    expect(readActiveWorkoutDraft()).toMatchObject({
      workoutDate: '2026-10-12',
      category: 'push',
      movements: [{ exerciseId: 'bench' }],
    });
  });
});
