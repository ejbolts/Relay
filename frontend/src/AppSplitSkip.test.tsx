// @vitest-environment jsdom
import { act } from 'react';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { api } from './api';
import { publishTrainingRevision } from './presence';
import { createToastRoot, toastButton, toastText } from './toastTestUtils';
import { addDays } from './trainingSummary';
import type {
  DashboardData,
  Exercise,
  RoutineDay,
  SplitPosition,
  TrainingSplit,
  WorkoutType,
} from './types';
import { localDate } from './utils';

vi.mock('./api', async (importOriginal) => {
  const original = await importOriginal<typeof import('./api')>();
  return {
    ...original,
    api: {
      ...original.api,
      workoutRevision: vi.fn().mockResolvedValue({ revision: 'initial' }),
      dashboard: vi.fn(),
      listExercises: vi.fn().mockResolvedValue([]),
      listWorkouts: vi.fn().mockResolvedValue([]),
      listBodyMeasurements: vi.fn().mockResolvedValue([]),
      listPersonalRecords: vi.fn().mockResolvedValue([]),
      getWorkoutTypeColors: vi.fn().mockResolvedValue({}),
      getWorkoutTypes: vi.fn(),
      moveTrainingSplit: vi.fn(),
      routines: { ...original.api.routines, list: vi.fn().mockResolvedValue([]) },
    },
  };
});
vi.mock('./workoutCache', () => ({
  readDashboardCache: vi.fn().mockResolvedValue(null),
  writeDashboardCache: vi.fn().mockResolvedValue(undefined),
  readWorkoutCache: vi.fn().mockResolvedValue(null),
  writeWorkoutCache: vi.fn().mockResolvedValue(undefined),
}));

const today = localDate();
const type = (id: string, name: string): WorkoutType => ({
  id,
  name,
  color: '#3b82f6',
  is_custom: false,
  archived: false,
});
const types = [type('push', 'Push'), type('pull', 'Pull'), type('lower', 'Lower body')];

/** Push / Pull / Lower / Rest by date, with today on `step`. */
function datedSplit(step: number, extra: Partial<TrainingSplit> = {}): TrainingSplit {
  return {
    name: 'PPL',
    enabled: true,
    start_date: addDays(today, -step - 8),
    progression: 'calendar',
    steps: [
      { workout_type_id: 'push' },
      { workout_type_id: 'pull' },
      { workout_type_id: 'lower' },
      { workout_type_id: null },
    ],
    shift: null,
    ...extra,
  };
}

function dashboardFor(split: TrainingSplit, step: number): DashboardData {
  const typeId = split.steps[step].workout_type_id;
  const workoutType = types.find((item) => item.id === typeId) ?? null;
  return {
    recommendation: {
      category: typeId ?? 'other',
      session_name: workoutType ? `${workoutType.name} workout` : 'Rest day',
      rotation_next: typeId ?? 'other',
      reason: `Day ${step + 1}`,
      muscle_frequency: [],
      workout_type: workoutType,
      is_rest_day: typeId === null,
      split_name: split.name,
      scheduled_date: today,
    },
    training_split: split,
  } as unknown as DashboardData;
}

let root: Root;
let container: HTMLDivElement;

const heading = () => container.querySelector('#next-session-title')?.textContent;
const skipButton = () => container.querySelector<HTMLButtonElement>('.next-session-skip');
const mount = () => act(async () => root.render(<App />));

beforeEach(() => {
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
  vi.mocked(api.getWorkoutTypes).mockResolvedValue(types);
  container = document.createElement('div');
  document.body.append(container);
  root = createToastRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  window.localStorage.clear();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Skip on Up next', () => {
  it('moves the split to the next workout day, with Undo', async () => {
    const split = datedSplit(0);
    vi.mocked(api.dashboard).mockResolvedValue(dashboardFor(split, 0));
    await mount();
    expect(heading()).toBe('Push day');
    expect(skipButton()?.getAttribute('aria-label')).toBe('Skip push day');

    const shifted = datedSplit(0, { shift: { from_date: today, step: 1 } });
    vi.mocked(api.moveTrainingSplit).mockResolvedValue(shifted);
    vi.mocked(api.dashboard).mockResolvedValue(dashboardFor(shifted, 1));
    await act(async () => skipButton()!.click());
    expect(api.moveTrainingSplit).toHaveBeenCalledWith(1, { rest_saved: false });
    expect(heading()).toBe('Pull day');
    expect(toastText()).toBe('Skipped Push · Pull is up next');

    vi.mocked(api.dashboard).mockResolvedValue(dashboardFor(split, 0));
    await act(async () => toastButton('Undo')!.click());
    expect(api.moveTrainingSplit).toHaveBeenLastCalledWith(0, { rest_saved: false });
    expect(heading()).toBe('Push day');
    expect(toastText()).toBeNull();
  });

  it('passes over rest days and is hidden when the split has no other workout day', async () => {
    vi.mocked(api.dashboard).mockResolvedValue(dashboardFor(datedSplit(2), 2));
    vi.mocked(api.moveTrainingSplit).mockResolvedValue(datedSplit(2));
    await mount();
    await act(async () => skipButton()!.click());
    // Lower body skips straight to Push, not the planned rest.
    expect(api.moveTrainingSplit).toHaveBeenCalledWith(0, { rest_saved: false });
    await act(async () => root.unmount());

    const everyOtherDay = {
      ...datedSplit(0),
      steps: [{ workout_type_id: 'push' }, { workout_type_id: null }],
    };
    root = createToastRoot(container);
    vi.mocked(api.dashboard).mockResolvedValue(dashboardFor(everyOtherDay, 0));
    await mount();
    expect(heading()).toBe('Push day');
    expect(skipButton()).toBeNull();
  });

  it("keeps a followed split's saved rest when skipping", async () => {
    const followed = datedSplit(0, {
      progression: 'workouts',
      next_step: 1,
      rest_saved: true,
      next_date: today,
    });
    vi.mocked(api.dashboard).mockResolvedValue(dashboardFor(followed, 1));
    vi.mocked(api.moveTrainingSplit).mockResolvedValue(followed);
    await mount();
    await act(async () => skipButton()!.click());
    expect(api.moveTrainingSplit).toHaveBeenCalledWith(2, { rest_saved: true });
  });

  it('shows why a skip failed', async () => {
    vi.mocked(api.dashboard).mockResolvedValue(dashboardFor(datedSplit(0), 0));
    vi.mocked(api.moveTrainingSplit).mockRejectedValue(new Error('Turn on a split first.'));
    await mount();
    await act(async () => skipButton()!.click());
    expect(toastText()).toBe("Your skip wasn't saved. Turn on a split first.");
    expect(heading()).toBe('Push day');
  });

  it('shows the next day, its exercises and more skips while the save is on its way', async () => {
    const day = (typeId: string | null, exercise?: string): RoutineDay => ({
      workout_type_id: typeId,
      workout_type: types.find((item) => item.id === typeId) ?? null,
      movements: exercise
        ? [
            {
              exercise_id: exercise,
              exercise: { id: exercise, name: exercise, kind: 'strength' } as Exercise,
              sets: [],
            },
          ]
        : [],
    });
    const split = datedSplit(0, { routine_id: 'ppl' });
    vi.mocked(api.dashboard).mockResolvedValue({
      ...dashboardFor(split, 0),
      split_routine_days: [
        day('push', 'Bench Press'),
        day('pull', 'Barbell Row'),
        day('lower', 'Back Squat'),
        day(null),
      ],
    });
    const answers: ((split: SplitPosition) => void)[] = [];
    vi.mocked(api.moveTrainingSplit).mockImplementation(
      () => new Promise((resolve) => answers.push(resolve)),
    );
    await mount();
    const now = vi.spyOn(Date, 'now');
    const start = Date.now();
    const exercises = () => container.querySelector('.next-session-exercises')?.textContent;
    const reads = vi.mocked(api.dashboard).mock.calls.length;

    act(() => skipButton()!.click());
    expect(heading()).toBe('Pull day');
    expect(exercises()).toContain('Barbell Row');
    expect(toastText()).toBe('Skipped Push · Pull is up next');
    // The second tap of a double tap skips nothing.
    act(() => skipButton()!.click());
    expect(heading()).toBe('Pull day');
    now.mockReturnValue(start + 60_000);
    act(() => skipButton()!.click());
    expect(heading()).toBe('Lower body day');
    expect(exercises()).toContain('Back Squat');
    expect(api.moveTrainingSplit).toHaveBeenCalledTimes(1);

    // Neither its answer nor a refresh for another device brings the day before back.
    const onPull = dashboardFor(datedSplit(0, { shift: { from_date: today, step: 1 } }), 1);
    vi.mocked(api.dashboard).mockResolvedValue(onPull);
    await act(async () => {
      answers[0]({ ...onPull.training_split!, recommendation: onPull.recommendation });
      publishTrainingRevision('elsewhere');
    });
    expect(heading()).toBe('Lower body day');
    expect(vi.mocked(api.dashboard).mock.calls).toHaveLength(reads);

    const onLower = dashboardFor(datedSplit(0, { shift: { from_date: today, step: 2 } }), 2);
    vi.mocked(api.dashboard).mockResolvedValue(onLower);
    await act(async () =>
      answers[1]({ ...onLower.training_split!, recommendation: onLower.recommendation }),
    );
    expect(vi.mocked(api.moveTrainingSplit).mock.calls.map(([step]) => step)).toEqual([1, 2]);
    expect(heading()).toBe('Lower body day');
    // Everything saved: the rest of the data is read once, quietly.
    expect(vi.mocked(api.dashboard).mock.calls).toHaveLength(reads + 1);
  });

  it('skips nothing without a connection', async () => {
    vi.mocked(api.dashboard).mockResolvedValue(dashboardFor(datedSplit(0), 0));
    await mount();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await act(async () => skipButton()!.click());
    expect(heading()).toBe('Push day');
    expect(toastText()).toMatch(/^Your skip wasn't saved\. Cannot reach the server/);
    expect(api.moveTrainingSplit).not.toHaveBeenCalled();
  });
});
