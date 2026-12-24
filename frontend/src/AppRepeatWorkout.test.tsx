// @vitest-environment jsdom
import { act } from 'react';
import { type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { api } from './api';
import { browserBack } from './historyTestUtils';
import { createToastRoot } from './toastTestUtils';
import { addDays } from './trainingSummary';
import { localDate } from './utils';
import { readDashboardCache } from './workoutCache';
import {
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
  type ActiveWorkoutDraft,
} from './workoutDraft';
import { createWorkoutSet } from './workoutSets';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';
import type { DashboardData, Exercise, TrackedWorkout, WorkoutType } from './types';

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
      savedStartupData: vi.fn(),
      getWorkoutTypeColors: vi.fn().mockResolvedValue({}),
      listMachinePhotos: vi.fn().mockResolvedValue([]),
      lastUsedMachinePhotos: vi.fn().mockResolvedValue([]),
      createWorkout: vi.fn(),
      updateWorkout: vi.fn(),
    },
  };
});
vi.mock('./workoutCache', () => ({
  readDashboardCache: vi.fn(),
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
const press: Exercise = { ...bench, id: 'press', name: 'Overhead press' };

const daysAgo = (days: number) => addDays(localDate(), -days);

function session(
  id: string,
  days: number,
  movements: [Exercise, number][],
  changes: Partial<TrackedWorkout> = {},
): TrackedWorkout {
  return {
    id,
    name: id,
    workout_date: daysAgo(days),
    category: 'push',
    notes: null,
    duration_minutes: 30,
    start_time: null,
    end_time: null,
    is_sample: false,
    revision: 1,
    created_at: `${daysAgo(days)}T01:00:00Z`,
    updated_at: `${daysAgo(days)}T01:00:00Z`,
    movements: movements.map(([exercise, weight], index) => ({
      id: `${id}-${index}`,
      order_index: index,
      exercise,
      notes: null,
      machine_photos: [],
      superset_group_id: null,
      superset_name: null,
      sets: [
        {
          ...createWorkoutSet('strength'),
          id: `${id}-${index}-set`,
          order_index: 0,
          reps: 8,
          weight_kg: weight,
          incline_percent: null,
          speed_kph: null,
          bodyweight_kg: null,
          percentile: null,
          warmup: false,
          set_type: 'normal' as const,
          failed: false,
          target_reps: null,
          completed: true,
        },
      ],
    })),
    ...changes,
  };
}
// The older session has both exercises; bench has been heavier since.
const older = session('Press day', 2, [
  [press, 40],
  [bench, 80],
]);
const newer = session('Bench only', 1, [[bench, 90]]);

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  HTMLElement.prototype.scrollIntoView = vi.fn();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  window.localStorage.clear();
  window.history.replaceState(null, '', '#training');
  vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'initial' });
  vi.mocked(api.dashboard).mockResolvedValue({ recommendation: null } as unknown as DashboardData);
  vi.mocked(api.listExercises).mockResolvedValue([bench, press]);
  vi.mocked(api.listWorkouts).mockResolvedValue([newer, older]);
  vi.mocked(api.listBodyMeasurements).mockResolvedValue([]);
  vi.mocked(api.listPersonalRecords).mockResolvedValue([]);
  vi.mocked(api.savedStartupData).mockResolvedValue(null);
  vi.mocked(readDashboardCache).mockResolvedValue(null);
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

async function openCard(name: string) {
  await act(async () => root.render(<App />));
  const card = [...container.querySelectorAll<HTMLButtonElement>('.history-card-summary')].find(
    (item) => item.textContent?.includes(name),
  )!;
  await act(async () => card.click());
}

const repeatButton = () =>
  container.querySelector<HTMLButtonElement>('.history-card.open .repeat-workout button')!;
const plan = () =>
  readActiveWorkoutDraft()?.movements.map(({ exerciseId, sets }) => [
    exerciseId,
    ...sets.map((item) => [item.weight_kg, item.reps, item.completed]),
  ]);

const RUNNING = '00000000-0000-4000-8000-000000000001';

function liveDraft(changes: Partial<ActiveWorkoutDraft> = {}): ActiveWorkoutDraft {
  const startedAt = Date.now() - 600_000;
  return {
    version: 1,
    startedAt,
    updatedAt: startedAt,
    lastActiveAt: startedAt,
    inactiveFinishAt: startedAt + 3 * 60 * 60 * 1000,
    clientSessionId: RUNNING,
    name: 'Already running',
    workoutDate: localDate(),
    category: 'push',
    notes: 'Keep me',
    movements: [
      {
        key: 'movement',
        exerciseId: 'bench',
        notes: '',
        machinePhotoIds: [],
        supersetKey: null,
        isComplete: false,
        sets: [
          {
            ...createWorkoutSet('strength'),
            key: 'set',
            reps: 8,
            weight_kg: 60,
            set_type: 'normal',
            warmup: false,
            completed: true,
          },
        ],
      },
    ],
    ...changes,
  };
}

it('starts today with the same exercises in order, their latest sets and nothing ticked', async () => {
  await openCard('Press day');
  expect(repeatButton().textContent).toBe('Repeat workout');
  expect(repeatButton().getAttribute('aria-label')).toBe('Repeat workout: Press day');
  const hint = document.getElementById(repeatButton().getAttribute('aria-describedby')!);
  expect(hint?.textContent).toBe('Same exercises, with your latest sets');

  await act(async () => repeatButton().click());
  expect(window.location.hash).toBe('#log');
  expect(plan()).toEqual([
    ['press', [40, 8, false]],
    ['bench', [90, 8, false]],
  ]);
  // A new workout, not a change to the one it came from.
  expect(readActiveWorkoutDraft()).toMatchObject({ workoutDate: localDate(), notes: '' });
  expect(readActiveWorkoutDraft()?.resumingWorkoutId ?? null).toBeNull();
  expect(api.updateWorkout).not.toHaveBeenCalled();
});

it('starts one workout for a double tap, and Back leaves it running', async () => {
  await openCard('Press day');
  await act(async () => {
    const button = repeatButton();
    button.click();
    button.click();
  });
  const started = readActiveWorkoutDraft()!;
  expect(plan()).toHaveLength(2);

  await browserBack();
  expect(window.location.hash).toBe('#training');
  expect(readActiveWorkoutDraft()?.clientSessionId).toBe(started.clientSessionId);
  // The same button now leads back to it instead of starting another.
  expect(repeatButton().textContent).toBe('Open current workout');
  expect(container.querySelector('.history-card.open .repeat-workout small')).toBeNull();
  await act(async () => repeatButton().click());
  expect(window.location.hash).toBe('#log');
  expect(readActiveWorkoutDraft()?.clientSessionId).toBe(started.clientSessionId);
});

it('opens the workout in progress instead of replacing it', async () => {
  const draft = liveDraft();
  writeActiveWorkoutDraft(draft);
  await openCard('Press day');
  expect(repeatButton().textContent).toBe('Open current workout');
  await act(async () => repeatButton().click());
  expect(window.location.hash).toBe('#log');
  expect(readActiveWorkoutDraft()).toMatchObject({ clientSessionId: RUNNING });
  expect(plan()).toEqual([['bench', [60, 8, true]]]);
});

it('asks about a workout left running, and starts nothing', async () => {
  const startedAt = Date.now() - 4 * 60 * 60 * 1000;
  const draft = liveDraft({ startedAt, lastActiveAt: startedAt, inactiveFinishAt: Date.now() - 1 });
  writeActiveWorkoutDraft(draft);
  await openCard('Press day');
  await act(async () => repeatButton().click());
  await act(async () => window.dispatchEvent(new Event('focus')));
  expect(document.querySelector('.inactive-workout-dialog')?.textContent).toContain(
    'Unfinished workout',
  );
  expect(plan()).toEqual([['bench', [60, 8, true]]]);
});

it('opens a workout another device started since the card was drawn', async () => {
  await openCard('Press day');
  expect(repeatButton().textContent).toBe('Repeat workout');
  writeActiveWorkoutDraft(liveDraft());
  await act(async () => repeatButton().click());
  expect(window.location.hash).toBe('#log');
  expect(readActiveWorkoutDraft()).toMatchObject({ clientSessionId: RUNNING });
  expect(plan()).toEqual([['bench', [60, 8, true]]]);
});

it("waits for the latest training, then fills in what this device's copy lacked", async () => {
  // The app opens on saved copies from before the heavier bench day.
  vi.mocked(readDashboardCache).mockResolvedValue({
    recommendation: null,
  } as unknown as DashboardData);
  vi.mocked(api.savedStartupData).mockResolvedValue({
    exercises: [bench, press],
    workouts: [older],
    personalRecords: [],
    measurements: [],
    revision: 'behind',
    dashboardDate: daysAgo(1),
  });
  let answer!: (workouts: TrackedWorkout[]) => void;
  vi.mocked(api.listWorkouts).mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await openCard('Press day');
  await act(async () => repeatButton().click());
  expect(window.location.hash).toBe('#training');
  expect(readActiveWorkoutDraft()).toBeNull();
  expect(container.querySelector('.background-activity-bar')?.textContent).toContain(
    'Getting your latest training',
  );

  await act(async () => answer([newer, older]));
  await vi.waitFor(() => expect(window.location.hash).toBe('#log'));
  expect(plan()).toEqual([
    ['press', [40, 8, false]],
    ['bench', [90, 8, false]],
  ]);
});

describe('the workout type', () => {
  const arms = {
    id: 'arms',
    name: 'Arms',
    color: '#ef4444',
    is_custom: true,
    archived: false,
  } as const;
  /** Repeats a session of push exercises saved like this, with these types in the account. */
  async function start(changes: Partial<TrackedWorkout>, types: WorkoutType[]) {
    vi.spyOn(api, 'getWorkoutTypes').mockResolvedValue(types);
    vi.mocked(api.listWorkouts).mockResolvedValue([newer, { ...older, ...changes }]);
    await openCard('Press day');
    await act(async () => repeatButton().click());
    const { category, workoutTypeId } = readActiveWorkoutDraft()!;
    return [
      container.querySelector('.live-workout-header strong')?.textContent,
      category,
      workoutTypeId ?? null,
    ];
  }
  const archive = (id: string) =>
    [...DEFAULT_WORKOUT_TYPES, arms].map((type) =>
      type.id === id ? { ...type, archived: true } : type,
    );
  const custom = { category: 'other', workout_type_id: 'arms', workout_type: arms } as const;

  it('stays the one it was saved as', async () => {
    expect(await start({ category: 'upper' }, DEFAULT_WORKOUT_TYPES)).toEqual([
      'Upper body workout',
      'upper',
      null,
    ]);
  });

  it('stays a type of your own', async () => {
    expect(await start(custom, [...DEFAULT_WORKOUT_TYPES, arms])).toEqual([
      'Arms workout',
      'other',
      'arms',
    ]);
  });

  it.each([
    ['archived', { category: 'upper' }, archive('upper')],
    ['your own and archived', custom, archive('arms')],
    ['your own and removed', custom, DEFAULT_WORKOUT_TYPES],
  ] as const)('comes from the exercises when it is %s', async (_, changes, types) => {
    const [title, , typeId] = await start(changes, [...types]);
    expect([title, typeId]).toEqual(['Push workout', null]);
  });
});

describe('supersets', () => {
  const grouped = (workout: TrackedWorkout, ...groups: (string | null)[]) => ({
    ...workout,
    movements: workout.movements.map((movement, index) => ({
      ...movement,
      superset_group_id: groups[index],
      superset_name: groups[index] && 'Superset 1',
    })),
  });
  const pair = grouped(older, 'saved-group', 'saved-group');
  const groups = () => readActiveWorkoutDraft()?.movements.map((item) => item.supersetKey);
  const ribbons = () =>
    [...container.querySelectorAll('.superset-ribbon span')].map((item) => item.textContent);

  it('start again as they were, under a group of their own', async () => {
    vi.mocked(api.listWorkouts).mockResolvedValue([newer, pair]);
    await openCard('Press day');
    await act(async () => repeatButton().click());
    const [first, second] = groups()!;
    expect(first).toEqual(expect.any(String));
    expect(second).toBe(first);
    expect(first).not.toBe('saved-group');
    const label = 'Superset · Overhead press + Bench press';
    expect(ribbons()).toEqual([label, label]);
  });

  it('end when an exercise of the pair has been archived', async () => {
    // Only the exercise list says so: the workout's own copy is from before.
    vi.mocked(api.listExercises).mockResolvedValue([{ ...bench, hidden: true }, press]);
    vi.mocked(api.listWorkouts).mockResolvedValue([pair]);
    await openCard('Press day');
    await act(async () => repeatButton().click());
    expect(readActiveWorkoutDraft()?.movements.map((item) => item.exerciseId)).toEqual([
      'press',
      'bench',
    ]);
    expect(groups()).toEqual([null, null]);
    expect(ribbons()).toEqual([]);
  });

  /** Starts Up next from Home, with this plan for the day. */
  async function startUpNext(routineDay: object | null) {
    const push = {
      id: 'push',
      name: 'Push',
      color: '#ef4444',
      is_custom: false,
      archived: false,
    } as const;
    window.history.replaceState(null, '', '#dashboard');
    vi.spyOn(api.routines, 'list').mockResolvedValue([]);
    vi.spyOn(api, 'getWorkoutTypes').mockResolvedValue([push]);
    vi.mocked(api.listWorkouts).mockResolvedValue([pair]);
    vi.mocked(api.dashboard).mockResolvedValue({
      recommendation: {
        category: 'push',
        session_name: 'Push workout',
        rotation_next: 'push',
        reason: 'Day 1',
        muscle_frequency: [],
        workout_type: push,
        split_name: 'My split',
        scheduled_date: localDate(),
        routine_day: routineDay && { ...routineDay, workout_type: push },
      },
    } as unknown as DashboardData);
    await act(async () => root.render(<App />));
    await act(async () =>
      container.querySelector<HTMLButtonElement>('.next-session-actions button')!.click(),
    );
    expect(window.location.hash).toBe('#log');
  }

  it('are kept when Up next starts from the last workout', async () => {
    await startUpNext(null);
    const [first, second] = groups()!;
    expect(first).toEqual(expect.any(String));
    expect(second).toBe(first);
  });

  it("leave a planned split day's exercises as the plan has them", async () => {
    const planned = (exercise: Exercise) => ({
      exercise_id: exercise.id,
      exercise,
      sets: [{ target_reps: 8, reps: null, weight_kg: null, set_type: 'normal' }],
    });
    await startUpNext({ workout_type_id: 'push', movements: [planned(press), planned(bench)] });
    expect(plan()).toHaveLength(2);
    expect(groups()).toEqual([null, null]);
  });
});
