// @vitest-environment jsdom
import { act } from 'react';
import { type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { api } from './api';
import { browserBack } from './historyTestUtils';
import { readDashboardCache, writeDashboardCache } from './workoutCache';
import { createWorkoutSet } from './workoutSets';
import type { DashboardData, Exercise, TrackedWorkout } from './types';
import { createToastRoot, toastButton, toastElement, toastText } from './toastTestUtils';
import { TOAST_MS } from './Toast';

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
let root: Root;
let container: HTMLDivElement;

const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

function savedWorkout(overrides: Partial<TrackedWorkout> = {}): TrackedWorkout {
  return {
    id: 'saved-workout',
    name: 'Upper A',
    workout_date: '2026-10-23',
    category: 'push',
    notes: null,
    duration_minutes: 30,
    start_time: null,
    end_time: null,
    is_sample: false,
    revision: 3,
    created_at: '2026-10-23T01:00:00Z',
    updated_at: '2026-10-23T01:00:00Z',
    movements: [
      {
        id: 'saved-movement',
        order_index: 0,
        exercise: bench,
        notes: null,
        machine_photos: [],
        superset_group_id: null,
        superset_name: null,
        sets: [
          {
            ...createWorkoutSet('strength'),
            id: 'saved-set',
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
    ...overrides,
  };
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

const discardDialog = () => document.querySelector<HTMLDialogElement>('.discard-changes-dialog');
const editorBack = () =>
  container.querySelector<HTMLButtonElement>('.logger-screen .overlay-header-back')!;
const notes = () => container.querySelector<HTMLTextAreaElement>('.workout-notes textarea')!;
const toast = () => document.querySelector('.toast');

function type(element: HTMLTextAreaElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
    element,
    value,
  );
  element.dispatchEvent(new Event('input', { bubbles: true }));
}

async function openCard(workouts: TrackedWorkout[] = [savedWorkout()]) {
  window.history.replaceState(null, '', '#training');
  vi.mocked(api.listWorkouts).mockResolvedValue(workouts);
  await mount();
  await act(async () =>
    container.querySelector<HTMLButtonElement>('.history-card-summary')!.click(),
  );
}

async function editSavedWorkout() {
  await openCard();
  await act(async () => button('Edit', container.querySelector('.workout-actions')!).click());
  expect(container.querySelector('.logger-screen')).not.toBeNull();
}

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
  vi.mocked(api.listExercises).mockResolvedValue([bench]);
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

describe('editing a past workout', () => {
  it('puts Save beside Delete in the header', async () => {
    await editSavedWorkout();
    const actions = container.querySelector('.logger-screen .overlay-header-actions')!;
    expect(
      [...actions.querySelectorAll('button')].map(
        (item) => item.getAttribute('aria-label') ?? item.textContent,
      ),
    ).toEqual(['Delete workout', 'Save']);
    // Adding an exercise stays after the last one.
    expect(button('＋ Add exercise', container)).toBeDefined();
  });

  it('leaves straight away when nothing changed', async () => {
    await editSavedWorkout();
    await act(async () => editorBack().click());
    await settle();
    expect(discardDialog()).toBeNull();
    await vi.waitFor(() => expect(window.location.hash).toBe('#training'));
  });

  it('asks before Back throws away a change, and keeps it until Discard', async () => {
    await editSavedWorkout();
    await act(async () => type(notes(), 'Felt strong'));
    await act(async () => editorBack().click());
    await settle();
    expect(discardDialog()?.textContent).toContain('Discard changes?');
    expect(discardDialog()?.textContent).toContain('Your changes to this workout will be lost.');
    expect(window.location.hash).toBe('#log');

    await act(async () => button('Keep editing', discardDialog()!).click());
    expect(discardDialog()).toBeNull();
    expect(notes().value).toBe('Felt strong');

    await act(async () => editorBack().click());
    await act(async () => button('Discard', discardDialog()!).click());
    await settle();
    await vi.waitFor(() => expect(window.location.hash).toBe('#training'));
    expect(container.querySelector('.logger-screen')).toBeNull();
    expect(api.updateWorkout).not.toHaveBeenCalled();
  });

  it("asks on the browser's Back too, staying on the editor", async () => {
    await editSavedWorkout();
    await act(async () => type(notes(), 'Felt strong'));
    await browserBack();
    expect(discardDialog()).not.toBeNull();
    expect(window.location.hash).toBe('#log');
    expect(notes().value).toBe('Felt strong');
  });

  it.each(['Edit', 'Resume'])(
    'still questions a weight typed by mistake that was left unticked, after %s',
    async (action) => {
      const workout = savedWorkout({
        workout_date: today(),
        created_at: new Date().toISOString(),
      });
      const [set] = workout.movements[0].sets;
      workout.movements[0].sets = [
        { ...set, weight_kg: 60 },
        { ...set, id: 'slip', order_index: 1, weight_kg: 600, completed: false },
        { ...set, id: 'last', order_index: 2, weight_kg: 60 },
      ];
      await openCard([workout]);
      await act(async () => button(action, container.querySelector('.workout-actions')!).click());
      const ticks = () => container.querySelectorAll<HTMLButtonElement>('.row-complete-button');
      await vi.waitFor(() => expect(ticks()).toHaveLength(3));
      expect(ticks()[1].getAttribute('aria-pressed')).toBe('false');
      await act(async () => ticks()[1].click());
      expect(document.querySelector('dialog[open]')?.textContent).toContain('Is 600 kg intended?');
      expect(ticks()[1].getAttribute('aria-pressed')).toBe('false');
    },
  );

  it('saves from the header, then returns to Training with a toast', async () => {
    vi.mocked(api.updateWorkout).mockResolvedValueOnce(
      savedWorkout({ revision: 4, notes: 'Felt strong' }),
    );
    await editSavedWorkout();
    await act(async () => type(notes(), 'Felt strong'));
    await act(async () => button('Save', container).click());
    await settle();
    expect(api.updateWorkout).toHaveBeenCalledOnce();
    expect(vi.mocked(api.updateWorkout).mock.calls[0][1].notes).toBe('Felt strong');
    expect(discardDialog()).toBeNull();
    await vi.waitFor(() => expect(window.location.hash).toBe('#training'));
    expect(container.querySelector('.logger-screen')).toBeNull();
    expect(toast()?.textContent).toContain('Workout saved');
  });

  it('shows the saved workout on its calendar day while the figures are still the older ones', async () => {
    const before = savedWorkout({ workout_date: today() });
    const older = {
      recommendation: null,
      heatmap: [
        {
          workout_date: before.workout_date,
          categories: [before.category],
          workout_count: 1,
          set_count: 1,
          workouts: [{ ...before, exercises: [] }],
        },
      ],
    } as unknown as DashboardData;
    vi.mocked(api.dashboard).mockResolvedValueOnce(older);
    await openCard([before]);
    await act(async () => button('Edit', container.querySelector('.workout-actions')!).click());
    vi.mocked(api.dashboard).mockImplementation(() => new Promise(() => undefined));
    const saved = { ...before, duration_minutes: 150, notes: 'Felt strong' };
    vi.mocked(api.updateWorkout).mockResolvedValue(saved);
    vi.mocked(api.listWorkouts).mockResolvedValue([saved]);
    await act(async () => type(notes(), 'Felt strong'));
    await act(async () => button('Save', container).click());
    await settle();
    const day = () => container.querySelector<HTMLElement>(`[data-date="${before.workout_date}"]`);
    await vi.waitFor(() => expect(day()).not.toBeNull());
    await act(async () => day()!.click());
    expect(document.querySelector('dialog[open]')!.textContent).toContain('2h 30min');
  });

  it('stays in the editor with the changes when the save fails', async () => {
    vi.mocked(api.updateWorkout).mockRejectedValueOnce(new Error('Could not reach the server.'));
    await editSavedWorkout();
    await act(async () => type(notes(), 'Felt strong'));
    await act(async () => button('Save', container).click());
    await settle();
    expect(window.location.hash).toBe('#log');
    expect(container.textContent).toContain('Could not reach the server.');
    expect(notes().value).toBe('Felt strong');
    expect(toast()).toBeNull();
  });
});

describe('past workout actions', () => {
  const actionLabels = () =>
    [...container.querySelectorAll('.history-card.open .workout-actions > button')].map(
      (item) => `${item.textContent}${item.classList.contains('primary') ? ' (primary)' : ''}`,
    );

  it('keeps Edit neutral on an older workout, without Resume', async () => {
    await openCard();
    expect(container.querySelector('.resume-workout-button')).toBeNull();
    expect(actionLabels()).toEqual(['Edit', 'Delete']);
    expect(container.querySelector('.edit-workout-button')?.className).toContain(
      'pulse-button secondary',
    );
  });

  it("keeps Resume first and primary for today's workout", async () => {
    await openCard([savedWorkout({ workout_date: today(), created_at: new Date().toISOString() })]);
    expect(actionLabels()).toEqual(['Resume (primary)', 'Edit', 'Delete']);
  });

  it('hides a deleted workout at once, with an Undo before it is removed', async () => {
    await openCard();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await act(async () => button('Delete', container).click());
    await act(async () => button('Confirm delete', container).click());
    expect(container.querySelector('.history-card')).toBeNull();
    expect(toast()?.textContent).toContain('Workout deleted');

    await act(async () => button('Undo', toast()!).click());
    expect(toast()).toBeNull();
    expect(container.querySelector('.history-card.open')).not.toBeNull();
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(api.deleteWorkout).not.toHaveBeenCalled();

    await act(async () => button('Delete', container).click());
    await act(async () => button('Confirm delete', container).click());
    await act(async () => vi.advanceTimersByTime(TOAST_MS.important - 1));
    expect(api.deleteWorkout).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTime(1));
    expect(api.deleteWorkout).toHaveBeenCalledExactlyOnceWith('saved-workout');
    expect(toast()).toBeNull();
  });

  it('keeps the Undo open while the toast is held, and reports a failed delete as an error', async () => {
    vi.mocked(api.deleteWorkout).mockRejectedValueOnce(new Error('Could not delete that workout.'));
    await openCard();
    // The toast keeps the time left with Date.now(), so the clock is faked too.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const press = (target: EventTarget, type: string) =>
      target.dispatchEvent(
        Object.assign(new MouseEvent(type, { bubbles: true }), { pointerType: 'touch' }),
      );
    await act(async () => button('Delete', container).click());
    await act(async () => button('Confirm delete', container).click());
    await act(async () => vi.advanceTimersByTime(TOAST_MS.important - 1000));
    await act(async () => press(toastElement()!, 'pointerdown'));
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(api.deleteWorkout).not.toHaveBeenCalled();
    expect(toastButton('Undo')).toBeDefined();
    await act(async () => press(document.body, 'pointerup'));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(api.deleteWorkout).toHaveBeenCalledExactlyOnceWith('saved-workout');
    await vi.waitFor(() => expect(toastText()).toBe('Could not delete that workout.'));
    expect(toastElement()?.dataset.variant).toBe('error');
    expect(toastElement()?.getAttribute('role')).toBe('alert');
    expect(container.querySelector('.history-card')).not.toBeNull();
  });
});

describe('borders a delete would cost', () => {
  const lost = (...names: string[]) => ({
    borders: names.map((name, index) => ({
      key: name,
      name,
      rarity: 'rare' as const,
      worn: index === 0,
    })),
  });
  const popup = () => document.querySelector<HTMLDialogElement>('dialog.border-loss-dialog');
  const shownBorders = () =>
    [...(popup()?.querySelectorAll('.border-loss-item') ?? [])].map((item) => ({
      name: item.querySelector('.border-loss-name')?.childNodes[0]?.textContent,
      rarity: item.querySelector('.border-rarity')?.textContent,
      worn: item.querySelector('.border-loss-worn') !== null,
    }));
  const inlineConfirm = () => container.querySelector('.workout-actions .inline-confirmation');
  const deleteButton = () => container.querySelector<HTMLButtonElement>('.delete-workout');

  it('shows them in a full-screen popup instead of the inline confirm, read when Delete is tapped', async () => {
    vi.mocked(api.workoutBorderImpact).mockResolvedValue(lost('Locked In', 'Bench Club V'));
    await openCard();
    expect(api.workoutBorderImpact).not.toHaveBeenCalled();

    await act(async () => button('Delete', container).click());

    await vi.waitFor(() => expect(popup()).not.toBeNull());
    expect(api.workoutBorderImpact).toHaveBeenCalledExactlyOnceWith('saved-workout');
    expect(popup()?.querySelector('h2')?.textContent).toBe('Delete this workout?');
    expect(popup()?.querySelector('.border-loss-message')?.textContent).toBe(
      "You'll lose these 2 borders.",
    );
    expect(shownBorders()).toEqual([
      { name: 'Locked In', rarity: 'Rare', worn: true },
      { name: 'Bench Club\u00a0V', rarity: 'Rare', worn: false },
    ]);
    expect(inlineConfirm()).toBeNull();
    expect(deleteButton()).not.toBeNull();
    expect(container.querySelector('.workout-delete-warning')).toBeNull();
  });

  it('shows the popup for badges alone too', async () => {
    vi.mocked(api.workoutBorderImpact).mockResolvedValue({
      borders: [],
      badges: [{ key: 'first-5k', name: 'First 5 km', kind: 'badge', pinned: false }],
    });
    await openCard();
    await act(async () => button('Delete', container).click());
    await vi.waitFor(() => expect(popup()).not.toBeNull());
    expect(popup()?.querySelector('.border-loss-message')?.textContent).toBe(
      "You'll lose this badge.",
    );
    expect(
      popup()?.querySelector('.border-loss-item.is-badge .border-loss-name')?.textContent,
    ).toBe('First 5 km');
    expect(inlineConfirm()).toBeNull();
  });

  it('swaps the inline confirm for the popup when the answer comes after it opened', async () => {
    let answer: (impact: ReturnType<typeof lost>) => void = () => undefined;
    vi.mocked(api.workoutBorderImpact).mockReturnValue(
      new Promise((resolve) => (answer = resolve)),
    );
    await openCard();
    await act(async () => button('Delete', container).click());
    expect(button('Checking awards…', container).disabled).toBe(true);
    expect(button('Cancel', container).disabled).toBe(false);
    expect(popup()).toBeNull();

    await act(async () => answer(lost('Locked In')));

    expect(popup()).not.toBeNull();
    expect(inlineConfirm()).toBeNull();
    expect(popup()?.querySelector('.border-loss-message')?.textContent).toBe(
      "You'll lose this border.",
    );
  });

  it('deletes from the popup the way the inline confirm does, with an Undo', async () => {
    vi.mocked(api.workoutBorderImpact).mockResolvedValue(lost('Locked In'));
    await openCard();
    await act(async () => button('Delete', container).click());
    await vi.waitFor(() => expect(popup()).not.toBeNull());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    await act(async () => button('Delete workout', popup()!).click());

    expect(popup()).toBeNull();
    expect(container.querySelector('.history-card')).toBeNull();
    expect(toast()?.textContent).toContain('Workout deleted');
    await act(async () => vi.advanceTimersByTime(TOAST_MS.important));
    expect(api.deleteWorkout).toHaveBeenCalledExactlyOnceWith('saved-workout');
  });

  it('keeps the workout with Keep workout or Escape, back on its Delete button', async () => {
    vi.mocked(api.workoutBorderImpact).mockResolvedValue(lost('Locked In'));
    await openCard();
    await act(async () => button('Delete', container).click());
    await vi.waitFor(() => expect(popup()).not.toBeNull());

    await act(async () => button('Keep workout', popup()!).click());
    expect(popup()).toBeNull();
    expect(inlineConfirm()).toBeNull();
    expect(document.activeElement).toBe(deleteButton());

    // Asking again shows the answer it already has while it is read again.
    await act(async () => deleteButton()!.click());
    expect(popup()).not.toBeNull();
    await act(async () => {
      popup()!.dispatchEvent(new Event('cancel', { cancelable: true }));
    });
    await settle();
    expect(popup()).toBeNull();
    expect(inlineConfirm()).toBeNull();
    expect(api.deleteWorkout).not.toHaveBeenCalled();
    expect(container.querySelector('.history-card.open')).not.toBeNull();
  });

  it('requires a successful retry after an award check fails', async () => {
    await openCard();
    await act(async () => button('Delete', container).click());
    await settle();
    expect(api.workoutBorderImpact).toHaveBeenCalledOnce();
    expect(popup()).toBeNull();
    expect(inlineConfirm()).not.toBeNull();
    expect(inlineConfirm()?.querySelector('.inline-confirmation-message')).toBeNull();
    await act(async () => button('Cancel', container).click());

    vi.mocked(api.workoutBorderImpact).mockRejectedValueOnce(
      new Error('Could not reach the server.'),
    );
    await act(async () => button('Delete', container).click());
    await settle();
    expect(api.workoutBorderImpact).toHaveBeenCalledTimes(2);
    expect(popup()).toBeNull();
    expect(api.deleteWorkout).not.toHaveBeenCalled();
    await act(async () => button('Retry check', container).click());
    await settle();
    expect(api.workoutBorderImpact).toHaveBeenCalledTimes(3);
    expect(button('Confirm delete', container).disabled).toBe(false);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await act(async () => button('Confirm delete', container).click());
    expect(container.querySelector('.history-card')).toBeNull();
    await act(async () => vi.advanceTimersByTime(TOAST_MS.important));
    expect(api.deleteWorkout).toHaveBeenCalledExactlyOnceWith('saved-workout');
  });

  it("shows them in the editor's delete popup too, in place of the short dialog", async () => {
    vi.mocked(api.workoutBorderImpact).mockResolvedValue(lost('Locked In'));
    await editSavedWorkout();
    const headerDelete = container.querySelector<HTMLButtonElement>(
      '.overlay-header-actions [aria-label="Delete workout"]',
    )!;
    await act(async () => headerDelete.click());

    await vi.waitFor(() => expect(popup()).not.toBeNull());
    expect(api.workoutBorderImpact).toHaveBeenCalledWith('saved-workout');
    expect(document.querySelector('.workout-discard-dialog')).toBeNull();
    expect(document.querySelector('.workout-delete-warning')).toBeNull();
    expect(shownBorders()).toEqual([{ name: 'Locked In', rarity: 'Rare', worn: true }]);

    await act(async () => button('Keep workout', popup()!).click());
    expect(popup()).toBeNull();
    expect(document.activeElement).toBe(headerDelete);
    expect(container.querySelector('.logger-screen')).not.toBeNull();

    await act(async () => headerDelete.click());
    expect(popup()).not.toBeNull();
    await act(async () => button('Delete workout', popup()!).click());
    await settle();
    expect(popup()).toBeNull();
    expect(container.querySelector('.logger-screen')).toBeNull();
    expect(toast()?.textContent).toContain('Workout deleted');
  });

  it("keeps the editor's short dialog when the check fails", async () => {
    vi.mocked(api.workoutBorderImpact).mockRejectedValue(new Error('Could not reach the server.'));
    await editSavedWorkout();
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('.overlay-header-actions [aria-label="Delete workout"]')!
        .click(),
    );
    await settle();
    expect(popup()).toBeNull();
    const dialog = document.querySelector('.workout-discard-dialog')!;
    expect(dialog.querySelector('h2')?.textContent).toBe('Delete this saved workout?');
    expect(button('Retry check', dialog).disabled).toBe(false);
    expect(dialog.textContent).toContain('Could not check');
  });
});
