// @vitest-environment jsdom
import { act } from 'react';
import { type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { api } from './api';
import { createToastRoot, toastText } from './toastTestUtils';
import { addDays } from './trainingSummary';
import { localDate } from './utils';
import { readDashboardCache } from './workoutCache';
import { readActiveWorkoutDraft } from './workoutDraft';
import { createWorkoutSet } from './workoutSets';
import type {
  DashboardData,
  Exercise,
  ExerciseHistoryBaseline,
  TrackedSet,
  TrackedWorkout,
} from './types';

// Search, open, repeat and log in one go: the steps have their own tests, their joins only this.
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
      listOlderHistory: vi.fn(),
      listBodyMeasurements: vi.fn(),
      listPersonalRecords: vi.fn(),
      savedStartupData: vi.fn(),
      getWorkoutTypeColors: vi.fn().mockResolvedValue({}),
      listMachinePhotos: vi.fn().mockResolvedValue([]),
      lastUsedMachinePhotos: vi.fn().mockResolvedValue([]),
      exerciseHistoryBaselines: vi.fn(),
      searchWorkouts: vi.fn(),
      createWorkout: vi.fn(),
    },
  };
});
vi.mock('./workoutCache', () => ({
  readDashboardCache: vi.fn(),
  writeDashboardCache: vi.fn().mockResolvedValue(undefined),
  readWorkoutCache: vi.fn().mockResolvedValue(null),
  writeWorkoutCache: vi.fn().mockResolvedValue(undefined),
}));

const press: Exercise = {
  id: 'press',
  name: 'Machine press',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest',
  equipment: 'Barbell',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
};
const row: Exercise = { ...press, id: 'row', name: 'Seal row' };

const OLD_DAY = '2025-03-10';
/** One entry of the old workout, its ticked sets given as [weight, reps]. */
const movement = (index: number, exercise: Exercise, ...sets: [number, number][]) => ({
  id: `old-${index}`,
  order_index: index,
  exercise,
  notes: null,
  machine_photos: [],
  superset_group_id: null,
  superset_name: null,
  sets: sets.map(
    ([weight_kg, reps], place) =>
      ({
        ...createWorkoutSet('strength'),
        id: `old-${index}-${place}`,
        order_index: place,
        weight_kg,
        reps,
        set_type: 'normal',
        warmup: false,
        completed: true,
      }) as TrackedSet,
  ),
});
/** Two of its exercises were merged later; both kinds of row have lighter back-off sets. */
const garageDay = {
  id: 'garage-day',
  name: 'Garage day',
  workout_date: OLD_DAY,
  category: 'push',
  notes: null,
  duration_minutes: 40,
  start_time: null,
  end_time: null,
  is_sample: false,
  revision: 1,
  created_at: `${OLD_DAY}T01:00:00Z`,
  updated_at: `${OLD_DAY}T01:00:00Z`,
  movements: [
    movement(0, press, [100, 6], [100, 6], [80, 10]),
    movement(1, row, [120, 5], [95, 12]),
    movement(2, press, [90, 8], [70, 14]),
  ],
} as TrackedWorkout;
const yesterday = {
  ...garageDay,
  id: 'yesterday',
  name: 'Yesterday',
  workout_date: addDays(localDate(), -1),
  movements: [movement(3, { ...press, id: 'curl', name: 'Curl' }, [20, 10])],
} as TrackedWorkout;
const EVERY_SET = [
  ['press', '100x6', '100x6', '80x10', '90x8', '70x14'],
  ['row', '120x5', '95x12'],
];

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
  vi.mocked(api.dashboard).mockResolvedValue({
    recommendation: null,
    heatmap: [],
    history: {
      total_workouts: 2,
      first_workout_date: OLD_DAY,
      last_workout_date: yesterday.workout_date,
      has_sample: false,
    },
  } as unknown as DashboardData);
  vi.mocked(api.listExercises).mockResolvedValue([press, row]);
  // Only the search result's own week holds it: the list never loads that far back.
  vi.mocked(api.listWorkouts).mockResolvedValue([yesterday]);
  vi.mocked(api.listOlderHistory).mockImplementation(async (start, end) => ({
    workouts: start <= OLD_DAY && OLD_DAY <= end ? [garageDay] : [],
    heatmap: [],
  }));
  vi.mocked(api.listBodyMeasurements).mockResolvedValue([]);
  vi.mocked(api.listPersonalRecords).mockResolvedValue([]);
  vi.mocked(api.savedStartupData).mockResolvedValue(null);
  vi.mocked(readDashboardCache).mockResolvedValue(null);
  vi.mocked(api.searchWorkouts).mockResolvedValue({
    total: 1,
    page: 1,
    page_size: 10,
    results: [
      {
        id: garageDay.id,
        name: garageDay.name,
        workout_date: OLD_DAY,
        category: 'push',
        workout_type_id: null,
        duration_minutes: 40,
        is_sample: false,
        exercise_ids: ['press', 'row', 'press'],
        matches: [],
      },
    ],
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

const click = (element: Element | null | undefined) =>
  act(async () => (element as HTMLElement).click());
const labelled = (label: string) => document.querySelector(`button[aria-label="${label}"]`);

async function searchFor(words: string) {
  await act(async () => root.render(<App />));
  await click(labelled('Search sessions'));
  const field = await vi.waitFor(() => {
    const input = document.querySelector<HTMLInputElement>('.session-search input[type="search"]');
    expect(input).toBeTruthy();
    return input!;
  });
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, words);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    field.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

const planned = () =>
  readActiveWorkoutDraft()?.movements.map(({ exerciseId, sets }) => [
    exerciseId,
    ...sets.map((item) => `${item.weight_kg}x${item.reps}`),
  ]);

/** The server's summary of everything before the loaded months. */
const olderHistory = () =>
  [press, row].map((exercise) => ({
    exercise_id: exercise.id,
    best_weight_kg: null,
    reps_by_weight: [],
    latest: {
      workout_id: garageDay.id,
      workout_date: OLD_DAY,
      workout_name: garageDay.name,
      movement_notes: null,
      sets: garageDay.movements
        .filter((item) => item.exercise.id === exercise.id)
        .flatMap((item) => item.sets),
    },
  })) as unknown as ExerciseHistoryBaseline[];
const repeatButton = () =>
  document.querySelector('.session-search .history-card.open .repeat-workout button');

async function openResult() {
  await searchFor('garage');
  await click(document.querySelector('ul[aria-label="Sessions found"] button'));
  await vi.waitFor(() => expect(repeatButton()).toBeTruthy());
  // The search's answer has no sets to repeat: they come from the workout itself.
  expect(api.listOlderHistory).toHaveBeenCalled();
}

it.each([
  [
    'the server’s older history',
    () => vi.mocked(api.exerciseHistoryBaselines).mockResolvedValue(olderHistory()),
    null,
  ],
  [
    'no older history to be had',
    () => vi.mocked(api.exerciseHistoryBaselines).mockRejectedValue(new Error('No answer')),
    expect.stringContaining('Newer ones could not be checked'),
  ],
])('logs a repeated search result as it was, with %s', async (_, answer, notice) => {
  answer();
  await openResult();
  await click(repeatButton());
  await vi.waitFor(() => expect(window.location.hash).toBe('#log'));
  expect(document.querySelector('dialog.session-search')).toBeNull();
  expect(planned()).toEqual(EVERY_SET);
  expect(toastText()).toEqual(notice);

  // Each set is ticked as it is suggested, one after another.
  for (let next; (next = document.querySelector('.row-complete-button[aria-pressed="false"]'));)
    await click(next);
  expect(planned()).toEqual(EVERY_SET);

  vi.mocked(api.createWorkout).mockReturnValue(new Promise(() => undefined));
  await click(labelled('Finish workout'));
  await vi.waitFor(() => expect(api.createWorkout).toHaveBeenCalledTimes(1));
  const [saved] = vi.mocked(api.createWorkout).mock.calls[0];
  expect(saved.workout_date).toBe(localDate());
  expect(
    saved.movements.map(({ exercise_id, sets }) => [
      exercise_id,
      ...sets.filter((item) => item.completed).map((item) => `${item.weight_kg}x${item.reps}`),
    ]),
  ).toEqual(EVERY_SET);
});

it('says on the button that a repeat waits for older history', async () => {
  let answer!: (value: ExerciseHistoryBaseline[]) => void;
  vi.mocked(api.exerciseHistoryBaselines).mockReturnValue(
    new Promise((resolve) => (answer = resolve)),
  );
  await openResult();
  await click(repeatButton());
  expect(repeatButton()?.textContent).toBe('Starting…');
  expect(window.location.hash).not.toBe('#log');

  await act(async () => answer(olderHistory()));
  await vi.waitFor(() => expect(window.location.hash).toBe('#log'));
  expect(planned()).toEqual(EVERY_SET);
});
