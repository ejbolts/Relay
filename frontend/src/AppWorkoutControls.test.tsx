// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { api } from './api';
import { readDashboardCache, writeDashboardCache } from './workoutCache';
import {
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
  type ActiveWorkoutDraft,
} from './workoutDraft';
import { createWorkoutSet } from './workoutSets';
import { overlayOpen } from './overlayBack';
import { createAppHistoryState } from './appNavigation';
import { browserBack } from './historyTestUtils';
import { SHEET_CLOSE_MS } from './PopupDialog';
import type { BodyMeasurement, DashboardData, Exercise } from './types';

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
      getWorkoutTypeColors: vi.fn().mockResolvedValue({}),
      listMachinePhotos: vi.fn().mockResolvedValue([]),
      lastUsedMachinePhotos: vi.fn().mockResolvedValue([]),
      createWorkout: vi.fn(),
      updateWorkout: vi.fn(),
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
  muscle_set_credits: [
    { muscle_name: 'Chest', sets: 1 },
    { muscle_name: 'Triceps', sets: 0.5 },
  ],
};
const TODAY = '2026-10-20';
let root: Root;
let container: HTMLDivElement;

/**
 * A live workout with one exercise and these planned weights, none ticked. Suggested sets follow
 * the weight just logged, so a test that needs different weights enters them as typed values.
 */
function liveDraft(weights: number[], exercise: Exercise = bench, suggested = true) {
  vi.mocked(api.listExercises).mockResolvedValue([exercise]);
  const startedAt = Date.now() - 60_000;
  const draft: ActiveWorkoutDraft = {
    version: 1,
    startedAt,
    updatedAt: startedAt,
    lastActiveAt: startedAt,
    inactiveFinishAt: startedAt + 3 * 60 * 60 * 1000,
    name: 'Push workout',
    workoutDate: TODAY,
    category: 'push',
    notes: '',
    movements: [
      {
        key: 'movement-0',
        exerciseId: exercise.id,
        notes: '',
        machinePhotoIds: [],
        supersetKey: null,
        isComplete: false,
        sets: weights.map((weight, index) => ({
          ...createWorkoutSet('strength'),
          key: `set-${index}`,
          reps: 8,
          weight_kg: weight,
          rest_seconds: 0,
          set_type: 'normal' as const,
          warmup: false,
          completed: false,
          fromPrevious: suggested,
        })),
      },
    ],
  };
  writeActiveWorkoutDraft(draft);
}

async function mount() {
  await act(async () => root.render(<App />));
}
const card = () => container.querySelector<HTMLElement>('.movement-card')!;
const labelled = (label: string) =>
  container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
async function click(target: HTMLElement) {
  await act(async () => target.click());
}
const collapseButton = () => card().querySelector<HTMLButtonElement>('.movement-collapse-button')!;
const tick = (set: number) => click(labelled(`Complete set ${set}`));
const shelfGains = () =>
  [...container.querySelectorAll('.weekly-shelf-cell')].map(
    (cell) =>
      `${cell.querySelector('.weekly-shelf-name')?.textContent} ${cell.querySelector('.weekly-shelf-gain')?.textContent}`,
  );
/** Each shelf total as before→after. */
const totals = () =>
  [...container.querySelectorAll('.weekly-shelf-roll > span')].map((roll) =>
    [...roll.children].map((value) => value.textContent).join('→'),
  );
const menuItems = () =>
  [...card().querySelectorAll('.movement-overflow-menu button')].map((item) =>
    item.textContent?.replace('⇄', '').trim(),
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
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
  window.history.replaceState(null, '', '#log');
  vi.mocked(api.dashboard).mockResolvedValue({
    recommendation: null,
    weekly_sets: { week_start: '2026-10-19', week_end: '2026-10-25', muscle_groups: [] },
  } as unknown as DashboardData);
  vi.mocked(api.listWorkouts).mockResolvedValue([]);
  vi.mocked(api.listBodyMeasurements).mockResolvedValue([
    {
      id: 'weigh-in',
      measurement_date: TODAY,
      weight_kg: 80,
      body_fat_pct: null,
      notes: null,
      is_sample: false,
      created_at: `${TODAY}T07:00:00Z`,
    } satisfies BodyMeasurement,
  ]);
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
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('finishing an exercise by ticking its last set', () => {
  it('updates weekly totals with each set and keeps the finished exercise open', async () => {
    liveDraft([60, 60, 60]);
    await mount();
    await tick(1);
    // Each set moves its muscles' weekly totals as it is logged.
    expect(shelfGains()).toEqual(['Chest +1', 'Triceps +0.5']);
    expect(totals()).toEqual(['0→1', '0→0.5']);
    await tick(2);
    expect(shelfGains()).toEqual(['Chest +1', 'Triceps +0.5']);
    expect(totals()).toEqual(['1→2', '0.5→1']);
    expect(card().classList.contains('is-collapsed')).toBe(false);
    expect(readActiveWorkoutDraft()!.movements[0].isComplete).toBe(false);
    expect(collapseButton().classList.contains('is-done')).toBe(false);

    await tick(3);
    expect(readActiveWorkoutDraft()!.movements[0].isComplete).toBe(true);
    expect(shelfGains()).toEqual(['Chest +3', 'Triceps +1.5']);
    // Ticking the last set never folds the card; the button beside Add set does, once asked.
    expect(card().classList.contains('is-collapsed')).toBe(false);
    expect(collapseButton().classList.contains('is-done')).toBe(true);
    expect(collapseButton().getAttribute('aria-label')).toBe('Collapse Bench press');
    await click(collapseButton());
    expect(card().classList.contains('is-collapsed')).toBe(true);
    expect(card().querySelector('.movement-completed-summary')?.textContent).toBe(
      '3 completed sets',
    );

    await click(labelled('Expand Bench press'));
    expect(card().classList.contains('is-collapsed')).toBe(false);
  });

  it('keeps the exercise open when it is finished from its header', async () => {
    liveDraft([60, 60]);
    await mount();
    await click(labelled('Finish Bench press'));
    expect(readActiveWorkoutDraft()!.movements[0].isComplete).toBe(true);
    expect(card().classList.contains('is-collapsed')).toBe(false);
  });

  it('keeps the exercise open after ticking a set that was added by hand', async () => {
    liveDraft([60, 60]);
    await mount();
    await tick(1);
    await tick(2);
    expect(readActiveWorkoutDraft()!.movements[0].isComplete).toBe(true);

    await click(container.querySelector<HTMLButtonElement>('.add-set-button')!);
    await tick(3);
    expect(readActiveWorkoutDraft()!.movements[0].sets.map((set) => set.completed)).toEqual([
      true,
      true,
      true,
    ]);
    // Adding sets as you go: the card stays open for the next one.
    expect(readActiveWorkoutDraft()!.movements[0].isComplete).toBe(false);
    expect(card().classList.contains('is-collapsed')).toBe(false);
    expect(shelfGains()).toEqual(['Chest +3', 'Triceps +1.5']);

    // The green collapse button under the sets finishes it then, as the header tick would.
    expect(collapseButton().classList.contains('is-done')).toBe(true);
    expect(collapseButton().getAttribute('aria-label')).toBe('Finish and collapse Bench press');
    await click(collapseButton());
    expect(readActiveWorkoutDraft()!.movements[0].isComplete).toBe(true);
    expect(card().classList.contains('is-collapsed')).toBe(true);
    expect(labelled('Mark Bench press as not finished')).not.toBeNull();
  });

  it('only folds an exercise whose working sets are not all ticked', async () => {
    liveDraft([60, 60]);
    await mount();
    await tick(1);
    expect(collapseButton().getAttribute('aria-label')).toBe('Collapse Bench press');
    await click(collapseButton());
    expect(card().classList.contains('is-collapsed')).toBe(true);
    expect(readActiveWorkoutDraft()!.movements[0].isComplete).toBe(false);
  });

  it('leaves an exercise with a single set open', async () => {
    liveDraft([60]);
    await mount();
    await tick(1);
    expect(readActiveWorkoutDraft()!.movements[0].isComplete).toBe(false);
    expect(card().classList.contains('is-collapsed')).toBe(false);
    expect(shelfGains()).toEqual(['Chest +1', 'Triceps +0.5']);
  });
});

describe('quieter set rows', () => {
  it('says the bodyweight ratio once, under the sets, naming the heaviest logged one', async () => {
    liveDraft([60, 80, 70, 70], bench, false);
    await mount();
    await tick(1);
    expect(
      [...container.querySelectorAll('.heaviest-set-line')].map((item) => item.textContent),
    ).toEqual(['Heaviest 60 kg · 0.75× BW (80 kg)']);
    await tick(2);
    await tick(3);
    const ratios = [...container.querySelectorAll('.heaviest-set-line')];
    expect(ratios.map((item) => item.textContent)).toEqual(['Heaviest 80 kg · 1.00× BW (80 kg)']);
    // Under the last set, so that no row moves as sets are ticked.
    expect(ratios[0].closest('[data-set-key]')).toBeNull();
    expect(ratios[0]).toBe(container.querySelector('.set-grid')!.lastElementChild);
  });

  it('names the least help on an assisted lift, and how much of the body it lifted', async () => {
    liveDraft([60, 40, 50], { ...bench, name: 'Assisted pull-up', equipment: null }, false);
    const line = () => container.querySelector('.heaviest-set-line')?.textContent;
    await mount();
    await tick(1);
    expect(line()).toBe('Least help 60 kg · 0.25× BW (80 kg)');
    await tick(2);
    await tick(3);
    expect(line()).toBe('Least help 40 kg · 0.50× BW (80 kg)');
  });

  /** A finger's tap, at a moment given in milliseconds; a key press or screen reader has none. */
  async function tapTick(at: number | null) {
    const tap = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      detail: at === null ? 0 : 1,
    });
    if (at !== null) Object.defineProperty(tap, 'timeStamp', { value: at });
    await act(async () => labelled('Complete set 1').dispatchEvent(tap));
    return readActiveWorkoutDraft()!.movements[0].sets[0].completed;
  }

  it('ignores the second half of a double tap on a tick, and unticks on a later one', async () => {
    liveDraft([60, 60]);
    await mount();
    expect(await tapTick(1000)).toBe(true);
    expect(await tapTick(1120)).toBe(true);
    expect(await tapTick(1499)).toBe(true);
    expect(labelled('Complete set 1').getAttribute('aria-pressed')).toBe('true');
    expect(await tapTick(1500)).toBe(false);
    // A bounce of that tap doesn't tick it again either.
    expect(await tapTick(1600)).toBe(false);
    expect(await tapTick(2000)).toBe(true);
  });

  it('ignores the second half when something else has moved under the thumb', async () => {
    liveDraft([60, 60, 60]);
    await mount();
    const tapAt = (target: HTMLElement, at: number, clientY: number) => {
      const tap = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientY });
      Object.defineProperty(tap, 'timeStamp', { value: at });
      return act(async () => target.dispatchEvent(tap));
    };
    const logged = () =>
      readActiveWorkoutDraft()!.movements[0].sets.map(({ completed }) => completed);
    await tapAt(labelled('Complete set 1'), 1000, 400);
    // As when a superset scrolls the partner's tick to the same place.
    await tapAt(labelled('Complete set 2'), 1250, 405);
    expect(logged()).toEqual([true, false, false]);
    // The next set's tick is a row further down, and counts at once.
    await tapAt(labelled('Complete set 3'), 1300, 492);
    expect(logged()).toEqual([true, false, true]);
  });

  it('ignores a second tap after an edit is closed with its tick', async () => {
    liveDraft([60, 60]);
    await mount();
    await tapTick(1000);
    await click(labelled('Edit weight for set 1'));
    const done = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
    Object.defineProperty(done, 'timeStamp', { value: 9000 });
    await act(async () => labelled('Done editing set 1').dispatchEvent(done));
    expect(await tapTick(9150)).toBe(true);
    expect(await tapTick(9600)).toBe(false);
  });

  it('never holds back a key press or a screen reader', async () => {
    liveDraft([60, 60]);
    await mount();
    expect(await tapTick(null)).toBe(true);
    expect(await tapTick(null)).toBe(false);
    expect(await tapTick(2000)).toBe(true);
    expect(await tapTick(null)).toBe(false);
  });

  it('names a warm-up by its kind and working sets by the number shown', async () => {
    liveDraft([40, 60, 60]);
    await mount();
    await click(labelled('Set 1 type: Working set'));
    await click(
      [...container.querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find((item) =>
        item.textContent?.endsWith('Warm-up'),
      )!,
    );
    expect(
      [...container.querySelectorAll('.row-complete-button')].map((item) =>
        item.getAttribute('aria-label'),
      ),
    ).toEqual(['Complete warm-up', 'Complete set 1', 'Complete set 2']);
    expect(container.querySelector('.set-grid')?.getAttribute('aria-label')).toBe(
      'Bench press sets',
    );
  });

  it('has no menu on a set row: Delete sits in the open set', async () => {
    liveDraft([60, 60]);
    await mount();
    expect(container.querySelector('.completed-set-menu')).toBeNull();
    expect(container.querySelector('[aria-label="Options for set 1"]')).toBeNull();
    await click(labelled('Edit weight for set 1'));
    await click(labelled('Delete set 1'));
    expect(readActiveWorkoutDraft()!.movements[0].sets.map((set) => set.key)).toEqual(['set-1']);
    const undo = document.querySelector<HTMLElement>('.toast');
    expect(undo?.textContent).toContain('Set deleted');
    expect(undo?.style.getPropertyValue('--toast-ms')).toBe('2500ms');
  });
});

describe('Back and Escape with a menu open', () => {
  const opened = (selector: string) => () => container.querySelector(selector) !== null;
  const menus: Array<[string, () => HTMLElement, () => boolean]> = [
    [
      'the exercise menu',
      () => card().querySelector<HTMLElement>('.movement-overflow > summary')!,
      opened('.movement-overflow[open]'),
    ],
    ['a set type menu', () => labelled('Set 1 type: Working set'), opened('.set-type-menu')],
    ['the workout menu', () => labelled('Workout options'), opened('.live-workout-menu')],
    [
      'workout details',
      () => container.querySelector<HTMLElement>('.workout-details-toggle')!,
      opened('.workout-details-toggle[aria-expanded="true"]'),
    ],
  ];

  it.each(menus)(
    'closes %s and keeps the workout open until the next one',
    async (_, opener, isOpen) => {
      window.history.replaceState(createAppHistoryState('dashboard', 0), '', '#dashboard');
      window.history.pushState(createAppHistoryState('log', 1), '', '#log');
      liveDraft([60, 60]);
      await mount();
      const open = async () => {
        await click(opener());
        // A <details> says it opened on a later task.
        await act(async () => new Promise((resolve) => setTimeout(resolve)));
        expect(isOpen()).toBe(true);
      };

      await open();
      await browserBack();
      expect(isOpen()).toBe(false);
      expect(window.history.state).toEqual(createAppHistoryState('log', 1));
      expect(document.activeElement).toBe(opener());

      await open();
      await act(async () =>
        document.activeElement!.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        ),
      );
      expect(isOpen()).toBe(false);
      expect(window.location.hash).toBe('#log');

      await browserBack();
      expect(window.location.hash).toBe('#dashboard');
    },
  );

  it('does not count workout details left open in a minimised workout', async () => {
    window.history.replaceState(createAppHistoryState('dashboard', 0), '', '#dashboard');
    window.history.pushState(createAppHistoryState('log', 1), '', '#log');
    liveDraft([60, 60]);
    await mount();
    await click(container.querySelector<HTMLElement>('.workout-details-toggle')!);
    expect(overlayOpen()).toBe(true);
    await click(labelled('Minimise workout'));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(window.location.hash).toBe('#dashboard');
    expect(overlayOpen()).toBe(false);
  });
});

describe('exercise menu', () => {
  it('opens muscle credits from the menu instead of a button beside the name', async () => {
    liveDraft([60, 60]);
    await mount();
    expect(card().querySelector('.exercise-muscle-help-button')).toBeNull();
    expect(menuItems()).toContain('Muscle credits');
    await click(
      [...card().querySelectorAll<HTMLButtonElement>('.movement-overflow-menu button')].find(
        (item) => item.textContent?.includes('Muscle credits'),
      )!,
    );
    const dialog = document.querySelector<HTMLDialogElement>('.exercise-muscle-dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('h2')?.textContent).toBe('Bench press');
  });

  it('keeps the machine row off free-weight exercises, with Machine always in the menu', async () => {
    liveDraft([60, 60]);
    await mount();
    expect(card().querySelector('.machine-photo-summary')).toBeNull();
    // Saved machines are still looked up, so one used before would show itself.
    expect(api.listMachinePhotos).toHaveBeenCalledWith('bench');
    const machine = () =>
      [...card().querySelectorAll<HTMLButtonElement>('.movement-overflow-menu button')].find(
        (item) => item.textContent?.trim() === 'Machine',
      )!;
    await click(machine());
    const sheet = () => document.querySelector<HTMLDialogElement>('.machine-sheet');
    expect(sheet()?.open).toBe(true);
    expect(sheet()?.textContent).toContain('Take photo');
    expect(card().querySelector('.machine-photo-summary')).toBeNull();
    // It opens every time it is asked for.
    await click(sheet()!.querySelector<HTMLButtonElement>('.popup-dialog-close')!);
    await act(async () => new Promise((resolve) => setTimeout(resolve, SHEET_CLOSE_MS + 20)));
    expect(sheet()).toBeNull();
    await click(machine());
    expect(sheet()?.open).toBe(true);
  });

  it('shows the machine row straight away on a machine exercise', async () => {
    liveDraft([60, 60], { ...bench, id: 'chest-press', name: 'Chest press', equipment: 'Machine' });
    await mount();
    expect(card().querySelector('.machine-photo-summary strong')?.textContent).toBe('Add machine');
    expect(menuItems()).toContain('Machine');
  });
});
