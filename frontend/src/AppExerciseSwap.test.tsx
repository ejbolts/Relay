// @vitest-environment jsdom
import { act } from 'react';
import { type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { REMOTE_WORKOUT_APPLIED } from './activeWorkoutEvents';
import { api } from './api';
import { localDate } from './utils';
import {
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
  type ActiveWorkoutDraft,
} from './workoutDraft';
import { createWorkoutSet } from './workoutSets';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';
import type { DashboardData, Exercise, Routine, RoutineMovement, TrackedWorkout } from './types';
import { POPUP_MS } from './popupTiming';
import { createToastRoot, toastButton, toastText } from './toastTestUtils';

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
      listBodyMeasurements: vi.fn(),
      listPersonalRecords: vi.fn(),
      getWorkoutTypeColors: vi.fn(),
      listMachinePhotos: vi.fn().mockResolvedValue([]),
      getMachineSettings: vi.fn().mockResolvedValue({ settings: [] }),
      lastUsedMachinePhotos: vi.fn().mockResolvedValue([]),
      listAllMachinePhotos: vi.fn().mockResolvedValue([]),
      exerciseLibrary: vi.fn().mockResolvedValue([]),
    },
  };
});
vi.mock('./workoutCache', () => ({
  readDashboardCache: vi.fn().mockResolvedValue(null),
  writeDashboardCache: vi.fn().mockResolvedValue(undefined),
  readWorkoutCache: vi.fn().mockResolvedValue(null),
  writeWorkoutCache: vi.fn().mockResolvedValue(undefined),
}));

function exercise(
  id: string,
  name: string,
  equipment: string,
  credits: Record<string, number>,
): Exercise {
  return {
    id,
    name,
    category: 'push',
    kind: 'strength',
    muscle_group: Object.keys(credits)[0],
    equipment,
    is_custom: false,
    is_favorite: false,
    muscle_contributions: [],
    default_muscle_set_credits: Object.entries(credits).map(([muscle_name, sets]) => ({
      muscle_name,
      sets,
    })),
  };
}

const press = { Chest: 1, 'Front delts': 0.5, Triceps: 0.5 };
const chestPress = exercise('chest-press', 'Chest press machine', 'Machine', press);
const dumbbellBench = exercise('db-bench', 'Dumbbell bench press', 'Dumbbell', press);
const pecDeck = exercise('pec-deck', 'Pec deck', 'Machine', { Chest: 1 });
const legPress = exercise('leg-press', 'Leg press', 'Machine', { Quads: 1 });

const lastBench: TrackedWorkout = {
  id: 'last-push',
  name: 'Push',
  workout_date: '2026-10-01',
  category: 'push',
  notes: null,
  duration_minutes: 45,
  start_time: null,
  end_time: null,
  is_sample: false,
  created_at: '2026-10-01T10:00:00Z',
  updated_at: '2026-10-01T10:00:00Z',
  movements: [
    {
      id: 'bench-movement',
      order_index: 0,
      notes: null,
      machine_photos: [],
      superset_group_id: null,
      superset_name: null,
      exercise: dumbbellBench,
      sets: [24, 26].map((weight, index) => ({
        id: `bench-${index}`,
        order_index: index,
        weight_kg: weight,
        reps: 10,
        rpe: null,
        rest_seconds: null,
        duration_seconds: null,
        distance_km: null,
        incline_percent: null,
        speed_kph: null,
        bodyweight_kg: null,
        percentile: null,
        warmup: false,
        set_type: 'normal' as const,
        failed: false,
        target_reps: null,
        notes: null,
        completed: true,
      })),
    },
  ],
};

let root: Root;
let container: HTMLDivElement;

function button(label: string, scope: ParentNode = document): HTMLButtonElement {
  const match = [...scope.querySelectorAll('button')].find(
    (item) =>
      item.textContent?.replace('⇄', '').trim() === label ||
      item.getAttribute('aria-label') === label,
  );
  if (!match) throw new Error(`No button labelled ${label}`);
  return match as HTMLButtonElement;
}

async function click(target: HTMLElement) {
  await act(async () => target.click());
}

async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function cardTitles() {
  return [...container.querySelectorAll('.movement-card .movement-history-link')].map(
    (item) => item.textContent,
  );
}

/** A leg press after the chest press, with nothing ticked. */
function addSecondExercise(supersetKey: string | null = null) {
  const draft = readActiveWorkoutDraft()!;
  const [first] = draft.movements;
  writeActiveWorkoutDraft({
    ...draft,
    movements: [
      { ...first, supersetKey },
      {
        ...first,
        key: 'legs',
        exerciseId: legPress.id,
        supersetKey,
        sets: ['legs-0', 'legs-1'].map((key) => ({
          ...createWorkoutSet('strength', undefined, false),
          key,
          weight_kg: 120,
          reps: 10,
        })),
      },
    ],
  });
}

/** From here on a toast stays until a test closes it, so a slow run can't lose its Undo. */
function keepToasts() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
}

function tickBox(exerciseIndex: number, setIndex: number) {
  const card = container.querySelectorAll('.movement-card')[exerciseIndex];
  return card.querySelectorAll<HTMLButtonElement>('.row-complete-button')[setIndex];
}
/**
 * Another phone logs a set on the exercise `key`, and the tap on `target` was already under way:
 * it lands after the edit is stored and before the screen shows it.
 */
async function tapAsAnotherPhoneLogs(key: string, target: HTMLElement) {
  const draft = readActiveWorkoutDraft()!;
  const remote: ActiveWorkoutDraft = {
    ...draft,
    movements: draft.movements.map((item) =>
      item.key === key
        ? {
            ...item,
            sets: item.sets.map((set, index) =>
              index === 0 ? { ...set, weight_kg: 77, completed: true } : set,
            ),
          }
        : item,
    ),
  };
  await act(async () => {
    writeActiveWorkoutDraft(remote);
    window.dispatchEvent(new CustomEvent(REMOTE_WORKOUT_APPLIED, { detail: remote }));
    target.click();
  });
}

const ticks = () =>
  readActiveWorkoutDraft()!.movements.map((item) => item.sets.map((set) => set.completed));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.scrollTo = vi.fn();
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
  window.localStorage.clear();
  vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'initial' });
  vi.mocked(api.dashboard).mockResolvedValue({
    recommendation: null,
    heatmap: [],
  } as unknown as DashboardData);
  vi.mocked(api.listExercises).mockResolvedValue([chestPress, dumbbellBench, pecDeck, legPress]);
  vi.mocked(api.listWorkouts).mockResolvedValue([lastBench]);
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
  const startedAt = Date.now() - 600_000;
  window.history.replaceState(null, '', '#log');
  writeActiveWorkoutDraft({
    version: 1,
    startedAt,
    updatedAt: startedAt,
    lastActiveAt: startedAt,
    inactiveFinishAt: startedAt + 3 * 60 * 60 * 1000,
    name: 'Push day',
    workoutDate: localDate(),
    category: 'push',
    notes: '',
    movements: [
      {
        key: 'press',
        exerciseId: chestPress.id,
        notes: '',
        machinePhotoIds: [],
        supersetKey: null,
        isComplete: false,
        sets: [
          { reps: 10, completed: true },
          { reps: 10, completed: false },
          { reps: 8, completed: false },
        ].map((values, index) => ({
          ...createWorkoutSet('strength', undefined, false),
          key: `set-${index}`,
          weight_kg: 60,
          ...values,
        })),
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
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('swapping an exercise mid-workout', () => {
  it('offers same-muscle alternatives, replaces the exercise with its sets and can be undone', async () => {
    await act(async () => root.render(<App />));
    expect(cardTitles()).toEqual([chestPress.name]);

    await click(button('Swap exercise'));
    const sheet = document.querySelector<HTMLDialogElement>('.exercise-swap-sheet')!;
    expect(sheet.open).toBe(true);
    expect(sheet.classList).toContain('popup-dialog--sheet');
    expect(sheet.querySelector('header > .sheet-grabber')).not.toBeNull();
    expect(sheet.querySelector('h2')?.textContent).toBe(`Swap ${chestPress.name}`);
    const options = () =>
      [...sheet.querySelectorAll('.exercise-swap-option strong')].map((item) => item.textContent);
    // Leg press trains none of the same muscles, so it is not offered.
    expect(options()).toEqual([dumbbellBench.name, pecDeck.name]);
    expect(
      [...sheet.querySelectorAll('.exercise-swap-group')].map((item) => item.textContent),
    ).toEqual(['Same muscles', 'Close match']);

    await click(button('Dumbbell', sheet));
    expect(options()).toEqual([dumbbellBench.name]);

    const benchOption = [
      ...sheet.querySelectorAll<HTMLButtonElement>('.exercise-swap-option'),
    ].find((item) => item.querySelector('strong')?.textContent === dumbbellBench.name)!;
    expect(benchOption.querySelector('.exercise-swap-match')?.textContent).toBe(
      '100% muscle match',
    );
    keepToasts();
    await click(benchOption);
    expect(document.querySelector('.exercise-swap-sheet')).toBeNull();
    // The logged set moves with the swap, so the chest press is gone rather than kept beside it.
    expect(cardTitles()).toEqual([dumbbellBench.name]);
    // The card shows only the new exercise, with no note of the one it replaced.
    expect(container.textContent).not.toContain('Swapped from');
    expect(toastText()).toBe(`Swapped to ${dumbbellBench.name}`);
    expect(toastButton('Undo')).toBeDefined();

    const [replacement, ...others] = readActiveWorkoutDraft()!.movements;
    expect(others).toEqual([]);
    expect(replacement).toMatchObject({
      key: 'press',
      exerciseId: dumbbellBench.id,
      isComplete: false,
    });
    expect(replacement).not.toHaveProperty('swappedFrom');
    // The logged set keeps what was done; the planned ones follow on from last time's second set.
    expect(replacement.sets.map((set) => [set.weight_kg, set.reps, set.completed])).toEqual([
      [60, 10, true],
      [26, 10, false],
      [26, 8, false],
    ]);

    await click(button('Undo'));
    expect(cardTitles()).toEqual([chestPress.name]);
    expect(readActiveWorkoutDraft()!.movements[0].sets).toHaveLength(3);
  });

  it('keeps sets ticked on other exercises when the swap is undone', async () => {
    addSecondExercise();
    await act(async () => root.render(<App />));
    await click(button('Swap exercise'));
    keepToasts();
    await click(document.querySelector<HTMLButtonElement>('.exercise-swap-option')!);
    expect(cardTitles()).toEqual([dumbbellBench.name, legPress.name]);
    await click(tickBox(1, 0));
    await click(toastButton('Undo')!);
    expect(cardTitles()).toEqual([chestPress.name, legPress.name]);
    expect(ticks()).toEqual([
      [true, false, false],
      [true, false],
    ]);
  });

  it('searches the whole library from the sheet', async () => {
    await act(async () => root.render(<App />));
    await click(button('Swap exercise'));
    const sheet = document.querySelector<HTMLDialogElement>('.exercise-swap-sheet')!;
    const search = sheet.querySelector<HTMLInputElement>('input[aria-label="Search exercises"]')!;
    const options = () =>
      [...sheet.querySelectorAll('.exercise-swap-option strong')].map((item) => item.textContent);
    const groups = () =>
      [...sheet.querySelectorAll('.exercise-swap-group')].map((item) => item.textContent);

    // Leg press is no alternative to a chest press, but a search still finds it, typo and all.
    await type(search, 'leg pres');
    expect(options()).toEqual([legPress.name]);
    expect(groups()).toEqual(['Search results']);
    expect(sheet.querySelector('.exercise-swap-option .exercise-search-match')).not.toBeNull();
    // The equipment chips narrow the alternatives, so they step aside for a search.
    expect(sheet.querySelector('.exercise-swap-filters')).toBeNull();

    await type(search, 'zzz');
    expect(options()).toEqual([]);
    expect(sheet.querySelector('.exercise-swap-empty')?.textContent).toBe(
      'No exercises match that search.',
    );

    await type(search, '');
    expect(options()).toEqual([dumbbellBench.name, pecDeck.name]);
    expect(groups()).toEqual(['Same muscles', 'Close match']);

    await type(search, 'legpress');
    await click(sheet.querySelector<HTMLButtonElement>('.exercise-swap-option')!);
    expect(document.querySelector('.exercise-swap-sheet')).toBeNull();
    expect(cardTitles()).toEqual([legPress.name]);
  });

  it('falls back to the full exercise picker', async () => {
    await act(async () => root.render(<App />));
    await click(button('Swap exercise'));
    await click(button('Browse all exercises'));
    expect(document.querySelector('.exercise-swap-sheet')).toBeNull();
    expect(document.querySelector('.exercise-option[data-exercise-id="leg-press"]')).not.toBeNull();
  });
});

describe('removing an exercise mid-workout', () => {
  const removeButton = (index: number) =>
    button('Remove exercise', container.querySelectorAll('.movement-card')[index]);
  const question = () =>
    [...document.querySelectorAll('dialog')].find((dialog) =>
      dialog.querySelector('h2')?.textContent?.startsWith('Remove '),
    );
  const supersets = () => readActiveWorkoutDraft()!.movements.map((item) => item.supersetKey);

  it('asks first when sets are ticked, and Undo keeps what was ticked since', async () => {
    addSecondExercise('pair');
    await act(async () => root.render(<App />));
    keepToasts();
    await click(removeButton(0));
    expect(question()!.querySelector('h2')!.textContent).toBe(`Remove ${chestPress.name}?`);
    expect(question()!.textContent).toContain('Its logged sets will be removed too.');
    expect(document.activeElement?.textContent).toBe('Keep');
    await click(button('Keep', question()));
    expect(question()).toBeUndefined();
    expect(cardTitles()).toEqual([chestPress.name, legPress.name]);
    expect(toastText()).toBeNull();

    await click(removeButton(0));
    await click(button('Remove', question()));
    expect(question()).toBeUndefined();
    expect(cardTitles()).toEqual([legPress.name]);
    expect(supersets()).toEqual([null]);
    expect(toastText()).toBe(`${chestPress.name} removed`);

    await click(tickBox(0, 0));
    await click(toastButton('Undo')!);
    expect(cardTitles()).toEqual([chestPress.name, legPress.name]);
    expect(supersets()).toEqual(['pair', 'pair']);
    expect(ticks()).toEqual([
      [true, false, false],
      [true, false],
    ]);
    expect(toastText()).toBeNull();
  });

  it('keeps Undo for its full time after the workout is minimised', async () => {
    addSecondExercise();
    await act(async () => root.render(<App />));
    keepToasts();
    await click(removeButton(1));
    await act(async () => vi.advanceTimersByTime(3000));
    await click(button('Minimise workout'));
    expect(toastText()).toBe(`${legPress.name} removed`);
    await click(toastButton('Undo')!);
    expect(readActiveWorkoutDraft()!.movements.map((item) => item.exerciseId)).toEqual([
      chestPress.id,
      legPress.id,
    ]);

    // It ends when it would have, not later because the screen changed.
    await click(button('Resume'));
    await click(removeButton(1));
    await act(async () => vi.advanceTimersByTime(3000));
    await click(button('Minimise workout'));
    await act(async () => vi.advanceTimersByTime(POPUP_MS.important - 3001));
    expect(toastText()).toBe(`${legPress.name} removed`);
    await act(async () => vi.advanceTimersByTime(1));
    expect(toastText()).toBeNull();
  });

  it('gives focus to the Resume button after Undo over another screen', async () => {
    addSecondExercise();
    await act(async () => root.render(<App />));
    keepToasts();
    await click(removeButton(1));
    await click(button('Minimise workout'));
    await vi.waitFor(() => expect(window.location.hash).not.toBe('#log'));
    toastButton('Undo')!.focus();
    await click(toastButton('Undo')!);
    await act(async () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Resume active workout');
  });

  it('gives focus to the exercise that Undo brought back', async () => {
    addSecondExercise();
    await act(async () => root.render(<App />));
    keepToasts();
    await click(removeButton(1));
    toastButton('Undo')!.focus();
    await click(toastButton('Undo')!);
    await act(async () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    expect(document.activeElement?.closest('.movement-card')).toBe(
      container.querySelectorAll('.movement-card')[1],
    );
    expect(document.activeElement?.tagName).toBe('SUMMARY');
  });

  it('gives focus back to the exercise’s menu button when it stays', async () => {
    await act(async () => root.render(<App />));
    const menu = container.querySelector<HTMLElement>('.movement-overflow summary')!;
    const openMenu = async () => {
      menu.focus();
      await click(menu);
      removeButton(0).focus();
      await click(removeButton(0));
      expect(document.activeElement?.textContent).toBe('Keep');
    };
    await openMenu();
    await click(button('Keep', question()));
    expect(document.activeElement).toBe(menu);
    await openMenu();
    // Escape, and phone Back.
    await act(async () => question()!.dispatchEvent(new Event('cancel', { cancelable: true })));
    expect(question()).toBeUndefined();
    expect(document.activeElement).toBe(menu);
  });

  it('keeps a set another phone logged at the moment of the tap', async () => {
    addSecondExercise();
    await act(async () => root.render(<App />));
    keepToasts();
    await click(removeButton(0));
    await tapAsAnotherPhoneLogs('legs', button('Remove', question()));
    expect(cardTitles()).toEqual([legPress.name]);
    expect(ticks()).toEqual([[true, false]]);
    expect(readActiveWorkoutDraft()!.movements[0].sets[0].weight_kg).toBe(77);
    await click(toastButton('Undo')!);
    expect(ticks()).toEqual([
      [true, false, false],
      [true, false],
    ]);
  });

  it('brings back a set logged elsewhere on the removed exercise itself', async () => {
    addSecondExercise();
    await act(async () => root.render(<App />));
    keepToasts();
    // Nothing was ticked on it here yet, so it goes without a question.
    await tapAsAnotherPhoneLogs('legs', removeButton(1));
    expect(cardTitles()).toEqual([chestPress.name]);
    await click(toastButton('Undo')!);
    expect(ticks()[1]).toEqual([true, false]);
    expect(readActiveWorkoutDraft()!.movements[1].sets[0].weight_kg).toBe(77);
  });

  it('still brings the exercise back when Remove was tapped twice', async () => {
    addSecondExercise();
    await act(async () => root.render(<App />));
    keepToasts();
    await click(removeButton(0));
    const remove = button('Remove', question());
    await act(async () => {
      remove.click();
      remove.click();
    });
    expect(cardTitles()).toEqual([legPress.name]);
    await click(toastButton('Undo')!);
    expect(cardTitles()).toEqual([chestPress.name, legPress.name]);
  });

  it('removes an exercise with nothing ticked at once, and saves the one left of a pair', async () => {
    vi.spyOn(api, 'createWorkout').mockReturnValue(new Promise<TrackedWorkout>(() => {}));
    addSecondExercise('pair');
    await act(async () => root.render(<App />));
    keepToasts();
    await click(removeButton(1));
    expect(question()).toBeUndefined();
    expect(cardTitles()).toEqual([chestPress.name]);
    expect(toastText()).toBe(`${legPress.name} removed`);
    expect(toastButton('Undo')).toBeDefined();

    await click(button('Finish workout'));
    const dialog = document.querySelector('.workout-finish-dialog');
    if (dialog) await click(button('Finish workout', dialog));
    const [payload] = vi.mocked(api.createWorkout).mock.calls.at(-1)!;
    expect(payload.movements.map((item) => [item.exercise_id, item.superset_key])).toEqual([
      [chestPress.id, null],
    ]);
  });
});

describe('changing the workout type mid-workout', () => {
  const planned = (item: Exercise): RoutineMovement => ({
    exercise_id: item.id,
    exercise: item,
    sets: [{ set_type: 'normal', target_reps: 10 }] as unknown as RoutineMovement['sets'],
  });
  const picker = () => container.querySelector<HTMLSelectElement>('.workout-type-chip select')!;
  async function choose(id: string) {
    await act(async () => {
      picker().value = id;
      picker().dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
  const question = () => document.querySelector('.workout-type-swap')?.closest('dialog');

  beforeEach(() => {
    vi.spyOn(api, 'getWorkoutTypes').mockResolvedValue(DEFAULT_WORKOUT_TYPES);
    vi.spyOn(api, 'getWorkoutTypeExercises').mockResolvedValue([
      { workout_type_id: 'lower', movements: [planned(legPress)] },
    ]);
    const draft = readActiveWorkoutDraft()!;
    writeActiveWorkoutDraft({
      ...draft,
      movements: [
        ...draft.movements,
        {
          ...draft.movements[0],
          key: 'deck',
          exerciseId: pecDeck.id,
          sets: [{ ...createWorkoutSet('strength', undefined, false), key: 'deck-set' }],
        },
      ],
    });
  });

  it('offers the new type’s exercises, keeps logged work and can be undone', async () => {
    await act(async () => root.render(<App />));
    await choose('lower');
    expect(readActiveWorkoutDraft()!.category).toBe('lower');
    expect(question()!.querySelector('h2')!.textContent).toMatch(
      /^Switch to your Lower.* exercises/,
    );
    expect([...question()!.querySelectorAll('dd')].map((item) => item.textContent)).toEqual([
      legPress.name,
      chestPress.name,
      pecDeck.name,
    ]);
    // Nothing moves until it is answered.
    expect(cardTitles()).toEqual([chestPress.name, pecDeck.name]);

    keepToasts();
    await click(button('Switch exercises'));
    expect(question()).toBeUndefined();
    expect(cardTitles()).toEqual([chestPress.name, legPress.name]);
    expect(readActiveWorkoutDraft()!.movements[0].sets).toHaveLength(3);
    await click(toastButton('Undo')!);
    expect(cardTitles()).toEqual([chestPress.name, pecDeck.name]);
  });

  it('switches once when tapped twice, and can still be undone', async () => {
    await act(async () => root.render(<App />));
    await choose('lower');
    keepToasts();
    const confirm = button('Switch exercises');
    await act(async () => {
      confirm.click();
      confirm.click();
    });
    expect(cardTitles()).toEqual([chestPress.name, legPress.name]);
    await click(toastButton('Undo')!);
    expect(cardTitles()).toEqual([chestPress.name, pecDeck.name]);
  });

  it('keeps a set another phone logged at the moment of the switch', async () => {
    await act(async () => root.render(<App />));
    await choose('lower');
    // Logged now, so the pec deck stays although the question said it would go.
    await tapAsAnotherPhoneLogs('deck', button('Switch exercises'));
    expect(cardTitles()).toEqual([chestPress.name, pecDeck.name, legPress.name]);
    expect(readActiveWorkoutDraft()!.movements[1].sets[0]).toMatchObject({
      weight_kg: 77,
      completed: true,
    });
  });

  it('uses the active split’s day for the type, and keeps the exercises when told to', async () => {
    vi.mocked(api.dashboard).mockResolvedValue({
      recommendation: null,
      heatmap: [],
      training_split: {
        enabled: true,
        routine_id: 'r1',
        start_date: '2026-10-01',
        steps: [{ workout_type_id: 'lower' }],
      },
    } as unknown as DashboardData);
    vi.spyOn(api.routines, 'list').mockResolvedValue([
      {
        id: 'r1',
        name: 'Split',
        days: [
          { workout_type_id: 'lower', workout_type: null, movements: [planned(dumbbellBench)] },
        ],
      } as unknown as Routine,
    ]);
    await act(async () => root.render(<App />));
    await choose('lower');
    expect(question()!.querySelector('dd')!.textContent).toBe(dumbbellBench.name);
    await click(button('Keep current'));
    expect(question()).toBeUndefined();
    expect(cardTitles()).toEqual([chestPress.name, pecDeck.name]);
    expect(readActiveWorkoutDraft()!.category).toBe('lower');
  });

  const custom = (id: string, name: string) => ({
    id,
    name,
    color: '#a855f7',
    is_custom: true,
    archived: false,
  });
  /** The account's own types come after the built-in ones, as the server lists them. */
  const allTypes = [...DEFAULT_WORKOUT_TYPES, custom('arms', 'Arms'), custom('core', 'Core')];

  it('asks every time, from every type to every other', async () => {
    vi.mocked(api.getWorkoutTypes).mockResolvedValue(allTypes);
    await act(async () => root.render(<App />));
    const listed = [...picker().options].map((option) => option.textContent);
    expect(listed.slice(-3)).toEqual(['Arms', 'Core', 'Other']);
    let current = picker().value;
    let asked = 0;
    // Each ordered pair once: stand on `from`, go to `to`, and come back.
    for (const from of allTypes)
      for (const to of allTypes) {
        if (from.id === to.id) continue;
        for (const next of [from.id, to.id]) {
          if (next === current) continue;
          await choose(next);
          current = next;
          const name = allTypes.find((type) => type.id === next)!.name;
          expect(question(), `no question for ${name}`).toBeDefined();
          expect(question()!.querySelector('h2')!.textContent).toContain(name);
          await click(button('Keep current'));
          expect(question()).toBeUndefined();
          asked += 1;
        }
      }
    expect(asked).toBeGreaterThanOrEqual(allTypes.length * (allTypes.length - 1));
    expect(cardTitles()).toEqual([chestPress.name, pecDeck.name]);
  }, 30_000);

  it('asks again after switching, and after switching back', async () => {
    await act(async () => root.render(<App />));
    await choose('lower');
    await click(button('Switch exercises'));
    expect(cardTitles()).toEqual([chestPress.name, legPress.name]);
    await choose('push');
    expect(question()!.querySelector('h2')!.textContent).toBe('Switch to your Push exercises?');
    await click(button('Switch exercises'));
    expect(cardTitles()).toEqual([chestPress.name, dumbbellBench.name]);
    await choose('lower');
    expect(question()!.querySelector('dd')!.textContent).toBe(legPress.name);
  });

  it('asks from the options menu too', async () => {
    await act(async () => root.render(<App />));
    await click(button('Workout options'));
    await click(document.querySelector<HTMLElement>('.live-workout-menu-type')!);
    await click(button('Lower body'));
    expect(question()!.querySelector('h2')!.textContent).toBe(
      'Switch to your Lower body exercises?',
    );
  });

  it('offers a fresh start for a type with no exercises, which can be undone', async () => {
    await act(async () => root.render(<App />));
    await choose('other');
    expect(question()!.querySelector('h2')!.textContent).toBe('Clear exercises for Other?');
    expect(question()!.textContent).toContain('no Other exercises to bring in yet');
    keepToasts();
    await click(button('Clear exercises'));
    expect(cardTitles()).toEqual([chestPress.name]);
    await click(toastButton('Undo')!);
    expect(cardTitles()).toEqual([chestPress.name, pecDeck.name]);
  });

  it('says so instead when the workout already has the type’s exercises', async () => {
    await act(async () => root.render(<App />));
    await choose('lower');
    await click(button('Switch exercises'));
    await choose('other');
    await click(button('Keep current'));
    await choose('lower');
    expect(question()).toBeUndefined();
    expect(toastText()).toContain('This workout already has your Lower body exercises');
    expect(toastButton('Undo')).toBeFalsy();
  });

  it('still asks when the split’s plan never loads', async () => {
    vi.mocked(api.dashboard).mockResolvedValue({
      recommendation: null,
      heatmap: [],
      training_split: {
        enabled: true,
        routine_id: 'r1',
        start_date: '2026-10-01',
        steps: [{ workout_type_id: 'lower' }],
      },
    } as unknown as DashboardData);
    vi.spyOn(api.routines, 'list').mockReturnValue(new Promise(() => {}));
    await act(async () => root.render(<App />));
    await choose('lower');
    expect(question()).toBeUndefined();
    await act(async () => new Promise((resolve) => setTimeout(resolve, 2_100)));
    expect(question()!.querySelector('dd')!.textContent).toBe(legPress.name);
  });

  it('offers the last session’s exercises to a workout still empty', async () => {
    const draft = readActiveWorkoutDraft()!;
    writeActiveWorkoutDraft({ ...draft, category: 'other', movements: [] });
    await act(async () => root.render(<App />));
    await choose('push');
    expect(question()!.querySelector('h2')!.textContent).toBe('Add your Push exercises?');
    keepToasts();
    await click(button('Add exercises'));
    expect(cardTitles()).toEqual([dumbbellBench.name]);
    await click(toastButton('Undo')!);
    expect(cardTitles()).toEqual([]);
  });
});

it('says earlier entries could not be loaded, not that there are none', async () => {
  vi.mocked(api.listWorkouts).mockRejectedValue(new Error('Failed'));
  await act(async () => root.render(<App />));
  await click(button('Recent history'));
  expect(container.querySelector('.movement-history')!.textContent).toContain(
    'Your previous entries could not be loaded.',
  );
});
