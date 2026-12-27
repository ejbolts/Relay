// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from './api';
import { ExerciseCreditsContext } from './exerciseCreditsContext';
import { closeTopOverlay } from './overlayBack';
import { RoutinePanel } from './RoutinePanel';
import { TOAST_MS } from './Toast';
import type { Exercise, Routine } from './types';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';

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
const original: Routine = {
  id: 'source',
  name: 'Upper / Rest',
  shared: true,
  days: [
    {
      workout_type_id: 'upper',
      workout_type: DEFAULT_WORKOUT_TYPES[0],
      movements: [
        {
          exercise_id: bench.id,
          exercise: bench,
          sets: [
            {
              reps: 8,
              weight_kg: 50,
              duration_seconds: null,
              distance_km: null,
              rest_seconds: 120,
              set_type: 'normal',
            },
          ],
        },
      ],
    },
    { workout_type_id: null, workout_type: null, movements: [] },
  ],
};
let root: Root;
let host: HTMLDivElement;
async function mount(own = false, onOpenSplits?: (id?: string) => void) {
  await act(async () =>
    root.render(<RoutinePanel ownerId="friend" own={own} onOpenSplits={onOpenSplits} />),
  );
}
async function click(text: string) {
  const button = [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (x) => x.textContent === text || x.getAttribute('aria-label') === text,
  );
  expect(button).toBeDefined();
  await act(async () => button!.click());
}
/** The split editor is a full screen, closed with its back button. */
async function closeEditor() {
  const back = document.querySelector<HTMLButtonElement>(
    'dialog.routine-editor-screen .popup-dialog-back',
  );
  expect(back?.getAttribute('aria-label')).toBe('Back');
  await act(async () => back!.click());
  expect(document.querySelector('dialog.routine-editor-screen')).toBeNull();
}
async function input(selector: string, value: string) {
  await act(async () => {
    const el = document.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
    Object.getOwnPropertyDescriptor(
      el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype,
      'value',
    )!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
async function addExercise(day: number, query: string, name: string) {
  await click(`Add exercise to day ${day}`);
  await input(`[aria-label="Search exercises to add to day ${day}"]`, query);
  const option = [...document.querySelectorAll<HTMLButtonElement>('[role="option"]')].find(
    (x) => x.querySelector('strong')?.textContent === name,
  );
  expect(option).toBeDefined();
  await act(async () => option!.click());
}
async function openDay(day: number) {
  await act(async () =>
    document.querySelectorAll<HTMLButtonElement>('.routine-day-toggle')[day - 1].click(),
  );
}
async function save() {
  await act(async () =>
    document
      .querySelector('.routine-editor')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  );
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.spyOn(api.routines, 'profile').mockResolvedValue([structuredClone(original)]);
  vi.spyOn(api.routines, 'list').mockResolvedValue([structuredClone(original)]);
  vi.spyOn(api.routines, 'copy').mockResolvedValue({
    ...structuredClone(original),
    id: 'copy',
    shared: false,
  });
  vi.spyOn(api.routines, 'save').mockImplementation(async (routine) => routine);
  vi.spyOn(api.routines, 'create').mockImplementation(async (routine) => ({
    ...routine,
    id: 'new',
  }));
  vi.spyOn(api.routines, 'use').mockResolvedValue({
    name: original.name,
    enabled: true,
    start_date: '2026-10-29',
    steps: [],
  });
  vi.spyOn(api, 'listExercises').mockResolvedValue([bench, row]);
  vi.spyOn(api, 'getCardioPreferences').mockResolvedValue({
    heart_rate_zones: [],
    goals: [{ zone: 2, minutes: 150 }],
  });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('copies into an independent routine and adapts exercise and weight independently', async () => {
  await mount();
  await click('Save split');
  expect(api.routines.copy).toHaveBeenCalledWith('friend', 'source');
  expect(document.querySelector('[role="switch"]')).toBeNull();
  expect(document.querySelector('.routine-editor')?.textContent).not.toContain(
    'Show on my profile',
  );
  await input('[aria-label="Day 1 exercise 1"]', 'row');
  await click('One more set of Cable row on day 1');
  await save();
  expect(api.routines.save).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'copy', shared: false }),
  );
  const saved = vi.mocked(api.routines.save).mock.calls[0][0];
  expect(saved.days[0].movements[0]).toMatchObject({
    exercise_id: 'row',
    sets: [{ weight_kg: 50 }, { weight_kg: 50, set_type: 'normal' }],
  });
  expect(original.days[0].movements[0].sets).toHaveLength(1);
  expect(api.routines.use).not.toHaveBeenCalled();
  expect(document.querySelector('[role="dialog"]')).toBeNull();
});

it('opens My splits at the imported copy after dismissing the editor', async () => {
  const open = vi.fn();
  await mount(false, open);
  expect(host.textContent).not.toContain('View my splits');
  await click('Save split');
  await closeEditor();
  await click('View my splits');
  expect(open).toHaveBeenCalledWith('copy');
  expect(api.routines.use).not.toHaveBeenCalled();
});

it("reorders a day's exercises from their menus, as the logger does", async () => {
  await mount(true);
  await click('Edit split');
  await addExercise(1, 'row', 'Cable row');
  // Let the exercise search restore focus before opening the next menu.
  await act(async () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
  const names = () =>
    [...document.querySelectorAll('.routine-exercise-card-name')].map((x) => x.textContent);
  expect(names()).toEqual(['Bench press', 'Cable row']);
  const menu = (name: string) =>
    document.querySelector<HTMLElement>(`summary[aria-label="Actions for ${name} on day 1"]`)!;
  await act(async () => menu('Cable row').click());
  expect(
    document.querySelector<HTMLButtonElement>('[aria-label="Move Cable row later on day 1"]')
      ?.disabled,
  ).toBe(true);
  await click('Move Cable row earlier on day 1');
  expect(names()).toEqual(['Cable row', 'Bench press']);
  // Choosing closes the menu; the numbers follow the new order.
  expect(document.querySelector('.routine-exercise-menu[open]')).toBeNull();
  expect(
    [...document.querySelectorAll('.routine-exercise-card .exercise-icon b')].map(
      (x) => x.textContent,
    ),
  ).toEqual(['1', '2']);
  await save();
  const saved = vi.mocked(api.routines.save).mock.calls[0][0];
  expect(saved.days[0].movements.map((m) => m.exercise_id)).toEqual(['row', 'bench']);
});

it('closes an open exercise menu on Back and stays in the editor', async () => {
  await mount(true);
  await click('Edit split');
  await click('One more set of Bench press on day 1');
  await act(async () =>
    document
      .querySelector<HTMLElement>('summary[aria-label="Actions for Bench press on day 1"]')!
      .click(),
  );
  await act(async () => closeTopOverlay());
  expect(document.querySelector('.routine-exercise-menu[open]')).toBeNull();
  expect(document.querySelector('.routine-stepper output')?.textContent).toBe('2');
});

it('removes an exercise from its menu', async () => {
  await mount(true);
  await click('Edit split');
  await act(async () =>
    document
      .querySelector<HTMLElement>('summary[aria-label="Actions for Bench press on day 1"]')!
      .click(),
  );
  await click('Remove exercise');
  expect(document.querySelector('.routine-exercise-card')).toBeNull();
});

it('keeps edits after a failed save and allows retry', async () => {
  await mount(true);
  await click('Edit split');
  await click('One more set of Bench press on day 1');
  vi.mocked(api.routines.save).mockRejectedValueOnce(new Error('Connection lost'));
  await save();
  expect(document.querySelector('[role="alert"]')?.textContent).toBe('Connection lost');
  expect(document.querySelector('.routine-stepper output')?.textContent).toBe('2');
  await save();
  expect(api.routines.save).toHaveBeenCalledTimes(2);
});

it('keeps a split whose exercise another device removed, to swap it and save', async () => {
  const scrolled = vi.fn();
  Element.prototype.scrollIntoView = scrolled;
  await mount(true);
  await click('Edit split');
  await addExercise(1, 'row', 'Cable row');
  const refusal =
    'No longer in your library: day 1, exercise 2. Choose another exercise there or remove it.';
  vi.mocked(api.routines.save).mockRejectedValueOnce(new Error(refusal));
  vi.mocked(api.listExercises).mockResolvedValue([bench]);
  scrolled.mockClear();
  await save();

  const alert = document.querySelector('.routine-editor [role="alert"]');
  expect(alert?.textContent).toBe(refusal);
  // At the edge, which 'nearest' stops at, the screen's header covers it.
  expect(scrolled.mock.contexts).toEqual([alert]);
  expect(scrolled).toHaveBeenCalledWith({ block: 'center' });
  const picker = (index: number) =>
    document.querySelector<HTMLSelectElement>(`[aria-label="Day 1 exercise ${index}"]`)!;
  const offered = (index: number) => [...picker(index).options].map((option) => option.value);
  expect(picker(2).value).toBe(row.id);
  expect(offered(1)).toEqual([bench.id]);

  await input('[aria-label="Day 1 exercise 2"]', bench.id);
  expect(offered(2)).toEqual([bench.id]);
  await save();
  const saved = vi.mocked(api.routines.save).mock.lastCall![0];
  expect(saved.days[0].movements.map((item) => item.exercise_id)).toEqual([bench.id, bench.id]);
  expect(document.querySelector('dialog.routine-editor-screen')).toBeNull();
});

it('keeps the numbers in a refusal right while the split is corrected', async () => {
  const scrolled = vi.fn();
  Element.prototype.scrollIntoView = scrolled;
  const [curl, press] = ['Curl', 'Press'].map((name) => ({ ...bench, id: name, name }));
  const split = structuredClone(original);
  const [{ sets }] = split.days[0].movements;
  split.days[0].movements = [bench, curl, row, press].map((exercise) => ({
    exercise_id: exercise.id,
    exercise,
    sets,
  }));
  vi.mocked(api.routines.list).mockResolvedValue([split]);
  await mount(true);
  await click('Edit split');
  const lost = (places: string) =>
    `No longer in your library: ${places}. Choose another exercise there or remove it.`;
  const refusal = lost('day 1, exercise 2; day 1, exercise 4');
  vi.mocked(api.routines.save).mockRejectedValue(new Error(refusal));
  vi.mocked(api.listExercises).mockResolvedValue([bench, row]);
  const alert = () => document.querySelector('.routine-editor [role="alert"]')?.textContent;
  await save();
  expect(alert()).toBe(refusal);
  scrolled.mockClear();

  await click('Remove Curl from day 1');
  expect(alert()).toBe(lost('day 1, exercise 3'));
  await input('[aria-label="Day 1 exercise 3"]', row.id);
  expect(alert()).toBeUndefined();
  // The screen stays at the exercise that is being corrected.
  expect(scrolled).not.toHaveBeenCalled();

  // Without a list to check against, a refusal goes with the split it was about.
  vi.mocked(api.routines.save).mockRejectedValue(new Error(lost('day 1, exercise 2')));
  vi.mocked(api.listExercises).mockRejectedValue(new Error('offline'));
  await save();
  expect(alert()).toBe(lost('day 1, exercise 2'));
  await click('Remove Bench press from day 1');
  expect(alert()).toBeUndefined();
});

it('shows save feedback in a dismissible popup that clears automatically after repeated saves', async () => {
  vi.useFakeTimers();
  try {
    await mount(true);
    await click('Edit split');
    await save();
    expect(document.querySelector('.toast')?.textContent).toContain('Split saved.');
    expect(host.textContent).not.toContain('Split saved.');
    await click('Dismiss notification');
    expect(document.querySelector('.toast')).toBeNull();

    await click('Edit split');
    await save();
    await act(async () => vi.advanceTimersByTime(TOAST_MS.standard - 1000));
    expect(document.querySelector('.toast')).not.toBeNull();
    await click('Edit split');
    await save();
    await act(async () => vi.advanceTimersByTime(1000));
    expect(document.querySelector('.toast')).not.toBeNull();
    await act(async () => vi.advanceTimersByTime(TOAST_MS.standard));
    expect(document.querySelector('.toast')).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it('requires an explicit date confirmation before replacing the active split', async () => {
  await mount(true);
  await click('Use split');
  expect(api.routines.use).not.toHaveBeenCalled();
  await input('input[type="date"]', '2026-11-02');
  await act(async () =>
    document
      .querySelector('.routine-use')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  );
  expect(api.routines.use).toHaveBeenCalledWith('source', '2026-11-02');
  expect(document.querySelector('.toast')).toBeNull();
  expect(host.textContent).not.toContain('is your active split');
});

it('asks only for a start date, without a schedule choice or note', async () => {
  await mount(true);
  await click('Use split');
  const dialog = document.querySelector('.routine-use')!;
  expect(dialog.querySelector('[role="radio"], [role="switch"]')).toBeNull();
  expect(dialog.textContent).not.toContain('Saved splits');
});

it('saves splits without visibility controls and confirms deletion', async () => {
  await mount(true);
  await click('New split');
  await addExercise(1, 'bnch', 'Bench press');
  await click('Add rest day');
  expect(document.querySelector('.routine-editor [role="switch"]')).toBeNull();
  await save();
  expect(api.routines.create).toHaveBeenCalledWith(
    expect.objectContaining({
      shared: false,
      days: [
        expect.objectContaining({ movements: [expect.objectContaining({ exercise_id: 'bench' })] }),
        expect.objectContaining({ workout_type_id: null }),
      ],
    }),
  );
  expect(host.querySelectorAll('.routine-card')).toHaveLength(2);
  await click('Dismiss notification');
  expect(host.textContent).not.toMatch(
    /Only you|On profile|Show on my profile|Hide from my profile/,
  );
  await click('Delete My split');
  expect(document.querySelector('dialog[open]')?.textContent).toContain('Delete split');
  await click('Cancel');
  expect(host.querySelectorAll('.routine-card')).toHaveLength(2);
});

it('retries failed profile loading and does not open an editor after failed copying', async () => {
  vi.mocked(api.routines.profile).mockRejectedValueOnce(new Error('Offline'));
  await mount();
  expect(host.textContent).toContain('Offline');
  await click('Try again');
  vi.mocked(api.routines.copy).mockRejectedValueOnce(new Error('Routine is no longer shared'));
  await click('Save split');
  expect(host.textContent).toContain('Routine is no longer shared');
  expect(document.querySelector('[role="dialog"]')).toBeNull();
});

it('lets a legacy hidden split save empty workout days without a visibility choice', async () => {
  const routine = structuredClone(original);
  routine.shared = false;
  routine.days[0].movements = [];
  vi.mocked(api.routines.list).mockResolvedValue([routine]);
  await mount(true);
  expect(host.textContent).not.toContain('Only you');
  await click('Edit split');
  await save();
  expect(api.routines.save).toHaveBeenCalledOnce();
});

it('preserves an existing shared split when editing without a publishing control', async () => {
  await mount(true);
  await click('Edit split');
  expect(document.querySelector('.routine-editor [role="switch"]')).toBeNull();
  await save();
  expect(api.routines.save).toHaveBeenCalledWith(expect.objectContaining({ shared: true }));
});

it('steps cardio minutes as a planned target', async () => {
  const cardio: Exercise = {
    ...bench,
    id: 'run',
    name: 'Running',
    category: 'cardio',
    kind: 'cardio',
  };
  const routine = structuredClone(original);
  routine.days[0].movements = [
    {
      exercise_id: cardio.id,
      exercise: cardio,
      sets: [
        {
          ...routine.days[0].movements[0].sets[0],
          reps: null,
          weight_kg: null,
          duration_seconds: 600,
          distance_km: 2,
        },
      ],
    },
  ];
  vi.mocked(api.routines.list).mockResolvedValue([routine]);
  vi.mocked(api.listExercises).mockResolvedValue([bench, row, cardio]);
  await mount(true);
  await click('Edit split');
  expect(document.querySelector('.routine-stepper output')?.textContent).toBe('10 min');
  await click('5 more minutes of Running on day 1');
  await save();
  expect(vi.mocked(api.routines.save).mock.calls[0][0].days[0].movements[0].sets[0]).toMatchObject({
    duration_seconds: 900,
    distance_km: 2,
    weight_kg: null,
  });
});

const chartRows = () =>
  [...document.querySelectorAll('.split-volume-row')].map(
    (row) => row.querySelector('.sr-only')?.textContent,
  );
const count = () => document.querySelector('.split-volume-count')?.textContent;

it('charts planned weekly sets per muscle and updates them as sets change', async () => {
  await mount(true);
  await click('Edit split');
  // A two-day cycle repeats 3.5 times a week, so one bench set is 3.5 sets of chest.
  expect(chartRows()).toEqual([
    'Chest: 3.5 of 10 sets a week, under target',
    'Cardio: 0 of 150 minutes a week, under target',
  ]);
  expect(count()).toBe('0 of 2 on target');
  await click('One more set of Bench press on day 1');
  await click('One more set of Bench press on day 1');
  expect(document.querySelector('.routine-stepper output')?.textContent).toBe('3');
  expect(chartRows()[0]).toBe('Chest: 10.5 of 10 sets a week, on target');
  expect(count()).toBe('1 of 2 on target');
  expect(document.querySelector('.routine-day-toggle small')?.textContent).toBe(
    '1 exercise · 3 sets',
  );
  await click('One fewer set of Bench press on day 1');
  await click('One fewer set of Bench press on day 1');
  expect(chartRows()[0]).toBe('Chest: 3.5 of 10 sets a week, under target');
  await click('Remove Bench press from day 1');
  expect(chartRows()).toEqual(['Cardio: 0 of 150 minutes a week, under target']);
  expect(document.querySelector('.routine-day-toggle small')?.textContent).toBe('No exercises');
});

it("opens a muscle's goal and exercises, and highlights them in the split", async () => {
  // Without motion the sheet closes at once and the reveal doesn't wait for the day to open.
  document.documentElement.setAttribute('data-reduce-motion', '');
  const scrolled = vi.fn();
  Element.prototype.scrollIntoView = scrolled;
  const routine = structuredClone(original);
  routine.days[1] = {
    workout_type_id: 'lower',
    workout_type: DEFAULT_WORKOUT_TYPES[1],
    movements: [
      {
        exercise_id: 'squat',
        exercise: {
          ...bench,
          id: 'squat',
          name: 'Squat',
          category: 'lower',
          muscle_group: 'Quads',
        },
        sets: [routine.days[0].movements[0].sets[0], routine.days[0].movements[0].sets[0]],
      },
    ],
  };
  vi.mocked(api.routines.list).mockResolvedValue([routine]);
  try {
    await mount(true);
    await click('Edit split');
    const quads = () =>
      [...document.querySelectorAll<HTMLButtonElement>('.split-volume-row')].find((item) =>
        item.textContent?.startsWith('Quads:'),
      )!;
    expect(quads().querySelector('.sr-only')?.textContent).toBe(
      'Quads: 7 of 10 sets a week, nearly there',
    );
    await act(async () => quads().click());
    const sheet = () => document.querySelector<HTMLDialogElement>('dialog.split-muscle-sheet');
    expect(sheet()?.querySelector('h2')?.textContent).toBe('Quads');
    expect(sheet()!.querySelector('.split-muscle-total')?.textContent).toBe(
      '7/ 10 sets a week3 short',
    );
    const items = () => [...sheet()!.querySelectorAll('.split-muscle-list li')];
    expect(items()).toHaveLength(1);
    expect(items()[0].querySelector('strong')?.textContent).toBe('Squat');
    expect(items()[0].querySelector('small')?.textContent).toBe('Day 2 · Lower body');
    expect(items()[0].querySelector('.split-muscle-share')?.textContent).toBe('+7, 7 sets a week');

    // Its stepper changes the split, and the sheet and chart follow.
    await act(async () =>
      sheet()!
        .querySelector<HTMLButtonElement>('[aria-label="One more set of Squat on day 2"]')!
        .click(),
    );
    expect(items()[0].querySelector('output')?.textContent).toBe('3');
    expect(sheet()!.querySelector('.split-muscle-gap')?.textContent).toBe('On target');
    expect(quads().querySelector('.sr-only')?.textContent).toBe(
      'Quads: 10.5 of 10 sets a week, on target',
    );

    // Show in split opens the day with the exercise highlighted and the other day faded.
    await click('Show in split');
    expect(sheet()).toBeNull();
    expect(quads().getAttribute('aria-current')).toBe('true');
    const days = [...document.querySelectorAll('.routine-day')];
    expect(days[1].className).toContain('is-open');
    expect(days[0].className).toContain('is-dim');
    expect(days[1].querySelector('.routine-day-hit')?.textContent).toBe('+3 sets');
    const squat = days[1].querySelector('.routine-exercise-row.is-contributor');
    expect(squat?.querySelector('.routine-exercise-lead')?.textContent).toBe('Quads');
    await act(async () => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(scrolled).toHaveBeenCalledOnce();
    expect(scrolled.mock.contexts[0]).toBe(squat);

    // Tapping the row again reopens it; closing it clears the highlight.
    await act(async () => quads().click());
    await click('Close Quads');
    expect(sheet()).toBeNull();
    expect(document.querySelector('.routine-day.is-dim')).toBeNull();
    expect(document.querySelector('.routine-exercise-row.is-contributor')).toBeNull();
    expect(quads().hasAttribute('aria-current')).toBe(false);
  } finally {
    document.documentElement.removeAttribute('data-reduce-motion');
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  }
});

it("explains each exercise's set credits and charts partial-set changes made there", async () => {
  const credited: Exercise = {
    ...bench,
    muscle_set_credits: [
      { muscle_name: 'Chest', sets: 1 },
      { muscle_name: 'Triceps', sets: 0.5 },
    ],
  };
  const routine = structuredClone(original);
  routine.days[0].movements[0].exercise = credited;
  vi.mocked(api.routines.list).mockResolvedValue([routine]);
  const withLibrary = (exercise: Exercise) => (
    <ExerciseCreditsContext.Provider
      value={{ exercises: [exercise], updatePartialSets: async () => exercise }}
    >
      <RoutinePanel ownerId="friend" own />
    </ExerciseCreditsContext.Provider>
  );
  await act(async () => root.render(withLibrary(credited)));
  await click('Edit split');
  expect(document.querySelector('.routine-exercise-main small')?.textContent).toBe(
    'Chest · Triceps ½',
  );
  // Each muscle is one piece, so a narrow card breaks the line between them.
  expect(
    [...document.querySelectorAll('.routine-exercise-main small > span')].map(
      (muscle) => muscle.textContent,
    ),
  ).toEqual(['Chest ·', 'Triceps ½']);
  await click('Muscle set credits for Bench press');
  const credits = document.querySelector('.exercise-muscle-dialog')!;
  expect(credits.textContent).toContain('Direct work');
  expect(credits.textContent).toContain('Partial credit · assistance');
  await click('Close Bench press');
  expect(chartRows()).toContain('Triceps: 1.8 of 10 sets a week, under target');
  // Turning partial sets off in the popup updates the library copy of the exercise.
  await act(async () =>
    root.render(
      withLibrary({ ...credited, muscle_set_credits: [{ muscle_name: 'Chest', sets: 1 }] }),
    ),
  );
  expect(chartRows().some((row) => row?.startsWith('Triceps'))).toBe(false);
  expect(document.querySelector('.routine-exercise-main small')?.textContent).toBe('Chest');
});

it('keeps closed days mounted for their closing animation but out of reach', async () => {
  await mount(true);
  await click('Edit split');
  const inert = () =>
    [...document.querySelectorAll('.routine-day-panel')].map((panel) =>
      panel.hasAttribute('inert'),
    );
  expect(inert()).toEqual([false, true]);
  await openDay(2);
  expect(inert()).toEqual([true, false]);
  expect(document.querySelectorAll('.routine-day.is-open')).toHaveLength(1);
  await openDay(2);
  expect(inert()).toEqual([true, true]);
});

it('shows each planned set as a block, with muscles on request', async () => {
  const routine = structuredClone(original);
  const set = routine.days[0].movements[0].sets[0];
  routine.days[0].movements[0].sets = [set, set, set];
  routine.days.push({
    workout_type_id: 'cardio',
    workout_type: DEFAULT_WORKOUT_TYPES.find((type) => type.id === 'cardio')!,
    movements: [
      {
        exercise_id: 'run',
        exercise: { ...bench, id: 'run', name: 'Running', category: 'cardio', kind: 'cardio' },
        sets: [{ ...set, reps: null, duration_seconds: 2700 }],
      },
    ],
  });
  vi.mocked(api.routines.list).mockResolvedValue([routine]);
  await mount(true);
  const days = [...host.querySelectorAll('.routine-cycle > li')];
  expect(days.map((day) => day.querySelector('.routine-cycle-day')?.textContent)).toEqual([
    '1Upper body3 sets',
    '2Rest',
    '3Cardio45 min',
  ]);
  const pips = days[0].querySelector('.routine-pips')!;
  expect(pips.getAttribute('aria-label')).toBe('3 sets');
  expect(pips.querySelectorAll('i')).toHaveLength(3);
  expect(host.querySelector('.routine-cycle')?.textContent).not.toContain('×');
  expect(days[1].querySelector('.routine-cycle-empty')?.textContent).toBe('Rest day');
  expect(days[2].querySelector('.routine-cardio-length')?.textContent).toBe('45 min');
  expect(host.querySelector('.routine-exercise-label small')).toBeNull();
  await click('Muscles');
  expect(host.querySelector('.routine-exercise-label small')?.textContent).toBe('Chest');
});

it('mixes workout types on a day and saves them with it', async () => {
  await mount(true);
  await click('Edit split');
  await click('Add a workout type to day 1');
  const extra = () =>
    document.querySelector<HTMLSelectElement>('[aria-label="Day 1 workout type 2"]');
  // The new type is the first one the day doesn't have; the main type isn't offered again.
  expect(extra()?.value).toBe('lower');
  expect([...extra()!.options].map((option) => option.value)).not.toContain('upper');
  await input('[aria-label="Day 1 workout type 2"]', 'cardio');
  expect(document.querySelector('.routine-day-toggle strong')?.textContent).toBe(
    'Day 1 · Upper body + Cardio',
  );
  await save();
  expect(vi.mocked(api.routines.save).mock.calls[0][0].days[0].extra_workout_type_ids).toEqual([
    'cardio',
  ]);
  // Saving closes the editor; the saved split reopens with its mixed day.
  await click('Edit split');
  expect(extra()?.value).toBe('cardio');
  await click('Remove Cardio from day 1');
  expect(extra()).toBeNull();
  await save();
  expect(vi.mocked(api.routines.save).mock.calls[1][0].days[0].extra_workout_type_ids).toEqual([]);
});
