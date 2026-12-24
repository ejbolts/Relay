// @vitest-environment jsdom
import { act } from 'react';
import { type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { api } from './api';
import { createAppHistoryState } from './appNavigation';
import { browserBack, browserForward } from './historyTestUtils';
import { createToastRoot, toastButton } from './toastTestUtils';
import { localDate } from './utils';
import { readDashboardCache } from './workoutCache';
import type { DashboardData, Exercise, TrackedWorkout } from './types';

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
      searchWorkouts: vi.fn(),
      workoutBorderImpact: vi.fn().mockResolvedValue({ borders: [], badges: [] }),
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
const pushDay = {
  id: 'push-day',
  name: 'Push day',
  workout_date: localDate(),
  category: 'push',
  notes: null,
  duration_minutes: 30,
  start_time: null,
  end_time: null,
  is_sample: false,
  revision: 1,
  created_at: `${localDate()}T01:00:00Z`,
  updated_at: `${localDate()}T01:00:00Z`,
  movements: [
    {
      id: 'push-day-bench',
      order_index: 0,
      exercise: bench,
      notes: 'Elbow pain',
      machine_photos: [],
      superset_group_id: null,
      superset_name: null,
      sets: [],
    },
  ],
} as TrackedWorkout;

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
  // Home to go back to, as the tests press the browser's Back.
  window.history.replaceState(createAppHistoryState('dashboard', 0), '', '#dashboard');
  window.history.pushState(createAppHistoryState('training', 1), '', '#training');
  vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'initial' });
  vi.mocked(api.dashboard).mockResolvedValue({ recommendation: null } as unknown as DashboardData);
  vi.mocked(api.listExercises).mockResolvedValue([bench]);
  vi.mocked(api.listWorkouts).mockResolvedValue([pushDay]);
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
        id: 'push-day',
        name: 'Push day',
        workout_date: localDate(),
        category: 'push',
        workout_type_id: null,
        duration_minutes: 30,
        is_sample: false,
        exercise_ids: ['bench'],
        matches: [
          {
            movement_id: 'push-day-bench',
            exercise_id: 'bench',
            exercise_name: 'Bench press',
            other_name: null,
            note: 'Elbow pain',
          },
        ],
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

const dialog = () => document.querySelector<HTMLDialogElement>('dialog.session-search');
const field = () => dialog()?.querySelector<HTMLInputElement>('input[type="search"]');
const openCard = () => dialog()!.querySelector<HTMLElement>('.history-card.open')!;
const click = (element: Element | null | undefined) =>
  act(async () => (element as HTMLElement).click());
const named = (within: ParentNode, name: string) =>
  [...within.querySelectorAll('button')].find(
    (item) => (item.getAttribute('aria-label') ?? item.textContent)?.trim() === name,
  );

/** Searches for "elbow" and opens the session it finds. */
async function findSession() {
  await act(async () => root.render(<App />));
  await click(named(container, 'Search sessions'));
  await vi.waitFor(() => expect(field()).toBeTruthy());
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
      field(),
      'elbow',
    );
    field()!.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    field()!.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await click(dialog()!.querySelector('ul[aria-label="Sessions found"] button'));
  expect(openCard().textContent).toContain('Elbow pain');
}

it('steps back from the session to the results, then to the list', async () => {
  await findSession();
  await browserBack();
  expect(window.location.hash).toBe('#training');
  expect(field()!.value).toBe('elbow');
  expect(dialog()!.querySelectorAll('ul[aria-label="Sessions found"] li')).toHaveLength(1);
  await browserBack();
  expect(dialog()).toBeNull();
  // A new search starts empty.
  await click(named(container, 'Search sessions'));
  expect(field()!.value).toBe('');
});

it.each([
  ['the editor', 'Edit', '#log'],
  ['an exercise', 'Bench press', '#progress'],
])('is still there after %s', async (_screen, control, hash) => {
  await findSession();
  await click(named(openCard(), control));
  expect(window.location.hash).toBe(hash);
  expect(dialog()).toBeNull();

  await browserBack();
  expect(window.location.hash).toBe('#training');
  expect(openCard().textContent).toContain('Elbow pain');
  await click(named(dialog()!, 'Back'));
  expect(field()!.value).toBe('elbow');
  await click(named(dialog()!, 'Back'));
  expect(document.activeElement).toBe(named(container, 'Search sessions'));
});

it('is still there after Forward and Back', async () => {
  await findSession();
  // Back within the search gives the list a new history entry.
  await browserBack();
  await click(dialog()!.querySelector('ul[aria-label="Sessions found"] button'));
  await click(named(openCard(), 'Bench press'));
  await browserBack();
  expect(openCard().textContent).toContain('Elbow pain');
  await browserForward();
  expect(window.location.hash).toBe('#progress');
  expect(dialog()).toBeNull();
  await browserBack();
  expect(window.location.hash).toBe('#training');
  expect(openCard().textContent).toContain('Elbow pain');
});

it('stays closed when Sessions is opened from the tab bar', async () => {
  await findSession();
  await click(named(openCard(), 'Bench press'));
  // The tab bar's second tap leaves the exercise for the list, where Sessions is a tab again.
  await click(
    [...container.querySelectorAll('.app-tab')].find((tab) => tab.textContent === 'Training'),
  );
  await click(named(container, 'Sessions'));
  expect(window.location.hash).toBe('#history');
  expect(container.querySelector('.session-search-open')).toBeTruthy();
  expect(dialog()).toBeNull();
});

it('returns to the results when the session is deleted, and it is back with Undo', async () => {
  await findSession();
  await click(named(openCard(), 'Delete'));
  await click(named(openCard(), 'Confirm delete'));
  expect(field()!.value).toBe('elbow');
  expect(dialog()!.querySelectorAll('ul[aria-label="Sessions found"] li')).toHaveLength(0);
  await click(toastButton('Undo'));
  expect(dialog()!.querySelectorAll('ul[aria-label="Sessions found"] li')).toHaveLength(1);
});
