// @vitest-environment jsdom
import { act } from 'react';
import { type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { api } from './api';
import { readDashboardCache, writeDashboardCache } from './workoutCache';
import { createWorkoutSet } from './workoutSets';
import type { DashboardData, Exercise, TrackedWorkout } from './types';
import { createToastRoot } from './toastTestUtils';

vi.mock('./api', async (importOriginal) => {
  const original = await importOriginal<typeof import('./api')>();
  const updateWorkout = vi.fn();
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
      listMachinePhotos: vi.fn().mockResolvedValue([]),
      lastUsedMachinePhotos: vi.fn().mockResolvedValue([]),
      createWorkout: vi.fn(),
      updateWorkout,
      // The same save, for an edit that could cost a border or badge.
      updateWorkoutUnlessAwardsLost: updateWorkout,
      deleteWorkout: vi.fn(),
      getWorkout: vi.fn(),
      workoutBorderImpact: vi.fn(),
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
const cardio = (name: string, equipment: string): Exercise => ({
  ...bench,
  id: name.toLowerCase().replaceAll(' ', '-'),
  name,
  equipment,
  category: 'cardio',
  kind: 'cardio',
  muscle_group: 'Cardio',
});
const treadmill = cardio('Incline Treadmill Walking', 'Treadmill');
const rowing = cardio('Rowing', 'Machine');
let root: Root;
let container: HTMLDivElement;

type Movement = TrackedWorkout['movements'][number];
type TrackedSet = Movement['sets'][number];
const set = (id: string, values: Partial<TrackedSet> = {}): TrackedSet => ({
  ...createWorkoutSet('cardio'),
  id,
  order_index: 0,
  reps: null,
  weight_kg: null,
  incline_percent: null,
  speed_kph: null,
  bodyweight_kg: null,
  percentile: null,
  warmup: false,
  set_type: 'normal',
  failed: false,
  target_reps: null,
  completed: true,
  ...values,
});
const movement = (
  exercise: Exercise,
  sets: TrackedSet[],
  notes: string | null = null,
): Movement => ({
  id: `${exercise.id}-movement`,
  order_index: 0,
  exercise,
  notes,
  machine_photos: [],
  superset_group_id: null,
  superset_name: null,
  sets: sets.map((item, order_index) => ({ ...item, order_index })),
});
const everything = {
  duration_seconds: 2700,
  distance_km: 4.35,
  calories_kcal: 412,
  average_heart_rate_bpm: 131,
  speed_kph: 5.8,
  incline_percent: 12,
  rpe: 7,
};

function savedWorkout(movements: Movement[], overrides: Partial<TrackedWorkout> = {}) {
  return {
    id: 'saved-workout',
    name: 'Cardio',
    workout_date: '2026-10-23',
    category: 'cardio',
    notes: null,
    duration_minutes: 45,
    start_time: null,
    end_time: null,
    is_sample: false,
    revision: 3,
    created_at: '2026-10-23T01:00:00Z',
    updated_at: '2026-10-23T01:00:00Z',
    movements,
    ...overrides,
  } as TrackedWorkout;
}

async function mount() {
  await act(async () => root.render(<App />));
}

async function settle() {
  await act(async () => new Promise((resolve) => window.setTimeout(resolve, 30)));
}

function button(label: string, scope: ParentNode = document) {
  return [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    (item) => item.textContent?.trim() === label,
  )!;
}

const field = (name: string) =>
  container.querySelector<HTMLInputElement>(`.logger-screen [aria-label="${name}"]`);

async function type(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    const prototype =
      element instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function edit(workout: TrackedWorkout) {
  window.history.replaceState(null, '', '#training');
  vi.mocked(api.listWorkouts).mockResolvedValue([workout]);
  vi.mocked(api.updateWorkout).mockResolvedValue({ ...workout, revision: 4 });
  await mount();
  await act(async () =>
    container.querySelector<HTMLButtonElement>('.history-card-summary')!.click(),
  );
  await act(async () => button('Edit', container.querySelector('.workout-actions')!).click());
}

async function save() {
  await act(async () =>
    container.querySelector<HTMLButtonElement>('.finish-workout-bottom')!.click(),
  );
  await settle();
  expect(api.updateWorkout).toHaveBeenCalledOnce();
  return vi.mocked(api.updateWorkout).mock.lastCall![1];
}

const fieldNames = () =>
  [...container.querySelectorAll('.cardio-set-fields label')].map((label) =>
    label.firstChild!.textContent!.trim(),
  );
const card = () => container.querySelector('.movement-card')!;
const totals = () => container.querySelector('[aria-label="Workout totals"]');

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'initial' });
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
  vi.mocked(api.dashboard).mockResolvedValue({ recommendation: null } as unknown as DashboardData);
  vi.mocked(api.listExercises).mockResolvedValue([bench, treadmill, rowing]);
  vi.mocked(api.listWorkouts).mockResolvedValue([]);
  vi.mocked(api.listBodyMeasurements).mockResolvedValue([]);
  vi.mocked(api.listPersonalRecords).mockResolvedValue([]);
  vi.mocked(api.deleteWorkout).mockResolvedValue(undefined);
  vi.mocked(api.workoutBorderImpact).mockResolvedValue({ borders: [] });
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
});

describe('editing a session that is only cardio', () => {
  it('opens on time, distance and calories, without set controls or strength totals', async () => {
    await edit(savedWorkout([movement(treadmill, [set('one', everything)])]));

    expect(fieldNames()).toEqual([
      'Time (min)',
      'Distance (km)',
      'Calories (kcal)',
      'Avg HR (bpm)',
      'Speed (km/h)',
      'Incline (%)',
      'RPE',
    ]);
    expect(field('Duration minutes')!.value).toBe('45');
    expect(field('Distance kilometres')!.value).toBe('4.35');
    expect(field('Active calories')!.value).toBe('412');
    expect(field('Average heart rate')!.value).toBe('131');
    expect(field('Treadmill incline percentage')!.value).toBe('12');
    expect(totals()).toBeNull();
    expect(container.querySelector('.set-grid')).toBeNull();
    expect(container.querySelector('.add-set-button')).toBeNull();
    // The date, type, times and notes follow the exercise.
    expect(
      card().compareDocumentPosition(container.querySelector('.workout-details-disclosure')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('saves everything unchanged when nothing was edited', async () => {
    const values = {
      ...everything,
      duration_seconds: 2705,
      rest_seconds: 60,
      notes: 'Set note',
      bodyweight_kg: 81.5,
      target_reps: 4,
    };
    await edit(
      savedWorkout([movement(treadmill, [set('one', values)], 'Session note')], {
        duration_minutes: 46,
        notes: 'Workout note',
      }),
    );
    const payload = await save();
    expect(payload).toMatchObject({
      name: 'Cardio',
      workout_date: '2026-10-23',
      notes: 'Workout note',
      duration_minutes: 46,
      start_time: null,
      end_time: null,
    });
    expect(payload.movements).toHaveLength(1);
    expect(payload.movements[0].notes).toBe('Session note');
    expect(payload.movements[0].sets).toHaveLength(1);
    expect(payload.movements[0].sets[0]).toMatchObject({ ...values, completed: true });
  });

  it('changes only the edited field, and keeps a field that is emptied', async () => {
    await edit(savedWorkout([movement(treadmill, [set('one', everything)], 'Session note')]));
    await type(field('Treadmill incline percentage')!, '');
    expect(field('Treadmill incline percentage')).not.toBeNull();
    await type(field('Active calories')!, '430');
    const payload = await save();
    expect(payload.movements[0].notes).toBe('Session note');
    expect(payload.movements[0].sets[0]).toMatchObject({
      ...everything,
      calories_kcal: 430,
      incline_percent: null,
    });
    expect(payload.duration_minutes).toBe(45);
  });

  it("shows a value that this exercise doesn't usually have", async () => {
    await edit(savedWorkout([movement(rowing, [set('one', { ...everything, speed_kph: null })])]));
    expect(field('Treadmill incline percentage')!.value).toBe('12');
    expect(field('Average speed kilometres per hour')!.value).toBe('');
  });

  it.each([
    ['30', 1800, 30],
    ['7:30', 450, 8],
    ['60', 3600, 60],
  ])(
    "corrects the session's length with its time (%s)",
    async (typed, duration_seconds, duration_minutes) => {
      await edit(savedWorkout([movement(rowing, [set('one', everything)])]));
      await type(field('Duration minutes')!, typed);
      const payload = await save();
      expect(payload.movements[0].sets[0].duration_seconds).toBe(duration_seconds);
      expect(payload.duration_minutes).toBe(duration_minutes);
    },
  );

  it('keeps the length of a session that was longer than its cardio', async () => {
    await edit(
      savedWorkout([movement(rowing, [set('one', everything)])], { duration_minutes: 70 }),
    );
    await type(field('Duration minutes')!, '30');
    expect((await save()).duration_minutes).toBe(70);
  });

  it('writes the note of the exercise, where the history shows it', async () => {
    await edit(savedWorkout([movement(rowing, [set('one', everything)], 'Easy')]));
    expect(container.querySelector('.movement-note-line')).toBeNull();
    const note = card().querySelector<HTMLTextAreaElement>('[aria-label="Note for Rowing"]')!;
    expect(note.value).toBe('Easy');
    await type(note, 'Easy, with a headwind');
    const payload = await save();
    expect(payload.movements[0].notes).toBe('Easy, with a headwind');
    expect(payload.movements[0].sets[0].notes).toBeNull();
  });

  it('adds a set from the menu, which brings the set rows and the totals', async () => {
    await edit(savedWorkout([movement(rowing, [set('one', everything)])]));
    await act(async () => button('Add set', card()).click());
    expect(container.querySelectorAll('.set-grid .set-details')).toHaveLength(2);
    expect(button('＋ Add set', card())).toBeDefined();
  });

  it('shows several sets as rows with all their facts, under the totals', async () => {
    await edit(
      savedWorkout([
        movement(rowing, [
          set('one', { duration_seconds: 600, distance_km: 2.1, calories_kcal: 110 }),
          set('two', { duration_seconds: 450, distance_km: 1.8, average_heart_rate_bpm: 158 }),
        ]),
      ]),
    );
    expect(totals()!.textContent).toBe('Time17:30Distance3.9 kmCalories110 kcal');
    expect(
      [...container.querySelectorAll('.completed-set-cardio')].map((item) => item.textContent),
    ).toEqual(['10:00 2.1 km 110 kcal ', '7:30 1.8 km 158 bpm ']);
    await act(async () =>
      container.querySelectorAll<HTMLElement>('.completed-set-summary')[1].click(),
    );
    expect(field('Duration minutes')!.value).toBe('7:30');
    expect(field('Active calories')).not.toBeNull();
  });

  it('keeps the strength editor for a session with strength training in it', async () => {
    const press = movement(bench, [set('press', { reps: 8, weight_kg: 80 })]);
    await edit(savedWorkout([press, movement(rowing, [set('one', everything)])]));
    expect(totals()!.textContent).toContain('Reps8');
    expect(container.querySelector('.cardio-set-fields')).toBeNull();
    expect(container.querySelectorAll('.set-grid')).toHaveLength(2);
    expect(
      card().compareDocumentPosition(container.querySelector('.workout-details-disclosure')!) &
        Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
    const payload = await save();
    expect(payload.movements[1].sets[0]).toMatchObject(everything);
  });
});
