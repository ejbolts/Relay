// @vitest-environment jsdom
import { act } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { api } from './api';
import { createAppHistoryState } from './appNavigation';
import { pendingFriendInvite } from './friendInvite';
import { browserBack, browserForward, historySettled } from './historyTestUtils';
import { pendingTrainInvite } from './trainTogetherInvite';
import { writeActiveWorkoutDraft } from './workoutDraft';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';
import { readDashboardCache, writeDashboardCache } from './workoutCache';
import { createWorkoutSet } from './workoutSets';
import type { DashboardData, Exercise, TrackedWorkout } from './types';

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
      exerciseProgress: vi.fn(),
      saveHomeLayout: vi.fn(),
    },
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
const workout: TrackedWorkout = {
  id: 'saved-workout',
  name: 'Upper A',
  workout_date: '2026-11-16',
  category: 'push',
  notes: null,
  duration_minutes: 30,
  start_time: null,
  end_time: null,
  is_sample: false,
  created_at: '2026-11-16T08:00:00Z',
  updated_at: '2026-11-16T08:00:00Z',
  movements: [
    {
      id: 'movement',
      order_index: 0,
      exercise: bench,
      notes: null,
      machine_photos: [],
      superset_group_id: null,
      superset_name: null,
      sets: [
        {
          ...createWorkoutSet('strength'),
          id: 'set',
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
};
let root: Root;
let container: HTMLDivElement;
let scrollY = 0;

async function mount() {
  await act(async () => root.render(<App />));
}

function tabButton(label: string) {
  return [...container.querySelectorAll<HTMLButtonElement>('nav button')].find(
    (item) => item.textContent?.trim() === label,
  )!;
}

async function tap(label: string) {
  await act(async () => tabButton(label).click());
}

/** Does something after which the app steps back through its own entries, and waits for that. */
async function stepping(press: () => void) {
  await act(async () => {
    const moved = new Promise((resolve) =>
      window.addEventListener('popstate', resolve, { once: true }),
    );
    press();
    await moved;
  });
}

/** What can be seen and pressed: screens the app keeps mounted are hidden. */
const seen = (selector: string) =>
  [...document.querySelectorAll<HTMLElement>(selector)].filter((item) => !item.closest('[hidden]'));
async function press(selector: string, text?: string) {
  const target = seen(selector).find(
    (item) => text === undefined || item.textContent?.trim() === text,
  );
  if (!target) throw new Error(`${selector} ${text ?? ''} is not on screen`);
  await act(async () => target.click());
}
const header = () => seen('.overlay-screen-header strong')[0]?.textContent ?? null;
const arrow = () => seen('.overlay-header-back')[0];
const section = () => seen('[role="tab"][aria-selected="true"]')[0]?.textContent?.trim();
const question = () =>
  seen('dialog[open]').find((item) => item.textContent?.includes('Discard changes?'));

const machineFilter = () =>
  [...document.querySelectorAll('dialog[open]')].find((item) =>
    item.textContent?.includes('Filter by machine'),
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  scrollY = 0;
  vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => scrollY);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  HTMLElement.prototype.scrollIntoView = vi.fn();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.mocked(api.exerciseProgress).mockReturnValue(new Promise(() => undefined));
  window.localStorage.clear();
  window.history.replaceState(null, '', '#dashboard');
  vi.mocked(api.dashboard).mockResolvedValue({ recommendation: null } as unknown as DashboardData);
  vi.mocked(api.listExercises).mockResolvedValue([bench]);
  vi.mocked(api.listWorkouts).mockResolvedValue([workout]);
  vi.mocked(api.listBodyMeasurements).mockResolvedValue([]);
  vi.mocked(api.listPersonalRecords).mockResolvedValue([]);
  vi.mocked(readDashboardCache).mockResolvedValue(null);
  vi.mocked(writeDashboardCache).mockResolvedValue(undefined);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the tab bar', () => {
  it('switches main screens in place, so Back does not replay each tab', async () => {
    await mount();
    for (const label of ['Training', 'Social', 'Body', 'Training']) await tap(label);
    await stepping(() => tabButton('Home').click());
    expect(window.location.hash).toBe('#dashboard');
    expect(window.history.state).toEqual(createAppHistoryState('dashboard', 0));
  });

  it('leaves Home one Back away from any tab', async () => {
    await mount();
    for (const label of ['Training', 'Social', 'Body']) await tap(label);
    await browserBack();
    expect(tabButton('Home').getAttribute('aria-current')).toBe('page');
    expect(window.history.state).toEqual(createAppHistoryState('dashboard', 0));
  });

  it('does not add an entry for a section of Training', async () => {
    await mount();
    await tap('Training');
    for (const label of ['Sessions', 'Exercises', 'Sessions', 'Exercises'])
      await press('[role="tab"]', label);
    expect(section()).toBe('Exercises');
    await browserBack();
    expect(window.history.state).toEqual(createAppHistoryState('dashboard', 0));
  });

  it('keeps the tab of a second tap that comes before the step back to Home has landed', async () => {
    await mount();
    await tap('Training');
    await stepping(() => {
      flushSync(() => tabButton('Home').click());
      flushSync(() => tabButton('Body').click());
    });
    expect(window.location.hash).toBe('#body');
    expect(tabButton('Body').getAttribute('aria-current')).toBe('page');
    await browserBack();
    expect(window.location.hash).toBe('#dashboard');
  });

  it('leaves a popup open that appears while the app steps back to Home', async () => {
    await mount();
    await tap('Training');
    const popup = document.createElement('dialog');
    await stepping(() => {
      tabButton('Home').click();
      document.body.append(popup);
      popup.showModal();
    });
    expect(popup.open).toBe(true);
    popup.remove();
  });

  it('brings each main screen back where it was left', async () => {
    await mount();
    scrollY = 1500;
    await tap('Training');
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 0);
    scrollY = 430;
    await tap('Home');
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 1500);
    scrollY = 1500;
    await tap('Training');
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 430);
  });

  it('commits the selected tab with the click, including on a return visit', async () => {
    await mount();
    for (const label of ['Training', 'Home', 'Training']) {
      await act(async () => {
        // Check the click update before act drains any lower-priority transitions.
        flushSync(() => tabButton(label).click());
        expect(tabButton(label).getAttribute('aria-current')).toBe('page');
        expect(window.location.hash).toBe(label === 'Home' ? '#dashboard' : '#training');
      });
    }
  });

  it('keeps the last tab selected when two taps arrive before a paint', async () => {
    await mount();
    await act(async () => {
      tabButton('Training').click();
      tabButton('Home').click();
    });
    expect(window.location.hash).toBe('#dashboard');
    expect(container.querySelector('nav [aria-current="page"]')?.textContent).toBe('Home');
  });

  it('returns to the top when the current tab is tapped again', async () => {
    await mount();
    scrollY = 900;
    vi.mocked(window.scrollTo).mockClear();
    await tap('Home');
    expect(window.scrollTo).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ top: 0 }));
    expect(window.location.hash).toBe('#dashboard');
  });
});

describe('a menu or popup on Home', () => {
  const start = () => seen('.app-tab-start')[0];
  const menuOpen = () => start().getAttribute('aria-expanded') === 'true';
  const atHome = () => expect(window.history.state).toEqual(createAppHistoryState('dashboard', 0));

  it('closes on the first Back, straight after the app was opened', async () => {
    await mount();
    await press('.app-tab-start');
    expect(menuOpen()).toBe(true);
    await browserBack();
    expect(menuOpen()).toBe(false);
    expect(tabButton('Home').getAttribute('aria-current')).toBe('page');
    await vi.waitFor(atHome);
  });

  it.each([
    ['a friend link', '#friend=sample-friend', () => pendingFriendInvite()],
    ['a Train together link', '#train=LinkOverAMenuToken0001', () => pendingTrainInvite()],
  ])('makes way for %s, which is not lost', async (_, link, invited) => {
    window.sessionStorage.clear();
    await mount();
    await press('.app-tab-start');
    // Taken before anything closes: what closes puts its own address over the link's, in a browser
    // even before `hashchange` tells of the link.
    let taken: string | null = null;
    window.addEventListener('popstate', () => (taken = invited()), { once: true });
    await stepping(() => {
      window.location.hash = link;
    });
    await act(async () => historySettled());
    expect(menuOpen()).toBe(false);
    expect(taken).toBe(link.split('=')[1]);
    expect(window.location.hash).toBe('#dashboard');
    window.sessionStorage.clear();
  });

  it('keeps an entry for the next one, opened while Back still closes the first', async () => {
    await mount();
    await press('.app-tab-start');
    // Only as far as the entry beneath, not up again.
    await stepping(() => window.history.back());
    expect(menuOpen()).toBe(false);
    await press('.app-tab-start');
    await historySettled();
    expect(menuOpen()).toBe(true);
    expect(window.history.state).toMatchObject({ tab: 'dashboard', view: 'popup', index: 1 });
    await browserBack();
    expect(menuOpen()).toBe(false);
    await vi.waitFor(atHome);
  });

  it('is gone after a reload, and the app hears its own step back', async () => {
    window.history.replaceState(createAppHistoryState('dashboard', 0), '', '#dashboard');
    const popup = { ...createAppHistoryState('dashboard', 1), view: 'popup', home: 0, leftFor: 0 };
    window.history.pushState(popup, '', '#dashboard');
    const listen = vi.spyOn(window, 'addEventListener');
    const go = vi.spyOn(window.history, 'go');
    await mount();
    expect(go).toHaveBeenCalledExactlyOnceWith(-1);
    // The browser may be back before React runs its other effects.
    const heard = listen.mock.calls.findIndex(([type]) => type === 'popstate');
    expect(listen.mock.invocationCallOrder[heard]).toBeLessThan(go.mock.invocationCallOrder[0]);
    await historySettled();
    atHome();
    // The entry of the next page is counted from there.
    await press('button[aria-label="Settings"]');
    expect(window.history.state).toMatchObject({ tab: 'settings', index: 1, home: 0 });
  });

  it('leaves no entry behind, closed by hand or for what was chosen from it', async () => {
    await mount();
    await press('.app-tab-start');
    await stepping(() => seen('.start-menu-scrim')[0].click());
    atHome();

    await press('.app-tab-start');
    await press('.start-menu-option[aria-label="Empty workout"]');
    expect(window.history.state).toMatchObject({ tab: 'log', index: 1, home: 0 });
    await browserBack();
    atHome();
  });
});

describe('a popup that stays open while the screen behind it changes', () => {
  it('still takes the next Back on Home, as the guide does', async () => {
    await mount();
    await tap('Training');
    const popup = document.createElement('dialog');
    document.body.append(popup);
    popup.showModal();
    await stepping(() => tabButton('Home').click());
    await vi.waitFor(() =>
      expect(window.history.state).toMatchObject({ tab: 'dashboard', view: 'popup', index: 1 }),
    );
    popup.remove();
  });
});

describe('the split editor opened from Home', () => {
  const editor = () => document.querySelector('dialog.routine-editor-screen');

  const openEditor = async () => {
    vi.mocked(api.dashboard).mockResolvedValue({
      recommendation: { category: 'push', title: 'Push', split_name: 'My split', reasons: [] },
    } as unknown as DashboardData);
    const type = DEFAULT_WORKOUT_TYPES[0];
    const day = { workout_type_id: type.id, workout_type: type, movements: [] };
    const plan = { id: 'plan', name: 'My split', shared: false, days: [day] };
    vi.spyOn(api.routines, 'list').mockResolvedValue([plan]);
    vi.spyOn(api, 'getWorkoutTypes').mockResolvedValue([type]);
    vi.spyOn(api, 'getTrainingSplit').mockResolvedValue({
      name: 'My split',
      enabled: true,
      start_date: '2026-11-16',
      routine_id: 'plan',
      steps: [],
    });
    await mount();
    await press('button', 'Edit split');
    await vi.waitFor(() => expect(editor()).not.toBeNull());
    return plan;
  };

  it('shows Home on Back, which closing the editor asks for too', async () => {
    await openEditor();
    await browserBack();
    // Nothing else is on its way, such as a second step out of the app.
    const home = createAppHistoryState('dashboard', 0);
    expect(window.history.state).toEqual(home);
    expect(tabButton('Home').getAttribute('aria-current')).toBe('page');
    expect(editor()).toBeNull();
  });

  it('shows Home after Save, although the step back lands before the editor is drawn away', async () => {
    const plan = await openEditor();
    vi.spyOn(api.routines, 'save').mockResolvedValue(plan);
    const home = createAppHistoryState('dashboard', 0);
    let editorOpen: boolean | null = null;
    // As on a slow phone: the browser is back at Home's entry before React has drawn anything.
    const go = vi.spyOn(window.history, 'go').mockImplementationOnce(() => {
      editorOpen = editor() !== null;
      window.history.replaceState(home, '', '#dashboard');
      window.dispatchEvent(new PopStateEvent('popstate', { state: home }));
    });
    await act(async () =>
      document
        .querySelector('.routine-editor')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
    );
    await vi.waitFor(() => expect(go).toHaveBeenCalledOnce());
    expect(editorOpen).toBe(true);
    await vi.waitFor(() => expect(editor()).toBeNull());
    expect(window.history.state).toEqual(home);
    expect(tabButton('Home').getAttribute('aria-current')).toBe('page');
  });
});

describe('an exercise and a settings page', () => {
  const openBench = async () => {
    await tap('Training');
    await press('[role="tab"]', 'Exercises');
    scrollY = 640;
    await press('[data-exercise-id="bench"]');
    expect(header()).toBe('Bench press');
  };

  it('returns from an exercise to the list, at its place, and Forward opens it again', async () => {
    await mount();
    await openBench();
    await browserBack();
    expect(header()).toBeNull();
    expect(section()).toBe('Exercises');
    await vi.waitFor(() =>
      expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 640, behavior: 'instant' }),
    );
    await browserForward();
    expect(header()).toBe('Bench press');
    expect(arrow().getAttribute('aria-label')).toBe('Back to exercises');
    await stepping(() => arrow().click());
    expect(section()).toBe('Exercises');
    await browserBack();
    expect(window.location.hash).toBe('#dashboard');
  });

  it('shows the same exercise when Training is chosen again, and its arrow leads to the list', async () => {
    await mount();
    await openBench();
    await stepping(() => tabButton('Home').click());
    await tap('Training');
    expect(header()).toBe('Bench press');
    await act(async () => arrow().click());
    expect(section()).toBe('Exercises');
    expect(window.history.state).toMatchObject({ tab: 'progress', index: 1 });
    expect(window.history.state.view).toBeUndefined();
  });

  it('opens the exercise again after a reload, once the exercises are there', async () => {
    let answer: (exercises: Exercise[]) => void = () => undefined;
    vi.mocked(api.listExercises).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    window.history.replaceState(createAppHistoryState('dashboard', 0), '', '#dashboard');
    window.history.pushState(
      { ...createAppHistoryState('progress', 1), home: 0, view: 'bench', from: 'dashboard' },
      '',
      '#progress',
    );
    await mount();
    await act(async () => answer([bench]));
    expect(header()).toBe('Bench press');
    expect(arrow().getAttribute('aria-label')).toBe('Go back');
    await stepping(() => arrow().click());
    expect(window.location.hash).toBe('#dashboard');
  });

  it('returns from a settings page to Settings, under the name of each', async () => {
    await mount();
    await press('button[aria-label="Settings"]');
    await vi.waitFor(() => expect(seen('.settings-category-card').length).toBeGreaterThan(0));
    expect(header()).toBe('Settings');
    await press('.settings-category-card strong', 'Appearance');
    expect(header()).toBe('Appearance');
    await browserBack();
    expect(header()).toBe('Settings');
    await press('.settings-category-card strong', 'Appearance');
    await stepping(() => arrow().click());
    expect(header()).toBe('Settings');
    await browserBack();
    expect(window.location.hash).toBe('#dashboard');
  });
});

describe('a workout under way', () => {
  beforeEach(() => {
    // Without its slide, which ends on a timer: the step back would wait until `act` has ended.
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const startedAt = Date.now() - 60_000;
    writeActiveWorkoutDraft({
      version: 1,
      startedAt,
      updatedAt: startedAt,
      lastActiveAt: startedAt,
      inactiveFinishAt: startedAt + 3 * 60 * 60 * 1000,
      name: 'Push workout',
      workoutDate: '2026-11-16',
      category: 'push',
      notes: '',
      movements: [
        {
          key: 'movement-0',
          exerciseId: 'bench',
          notes: '',
          machinePhotoIds: [],
          supersetKey: null,
          isComplete: false,
          sets: [{ ...createWorkoutSet('strength'), key: 'set-0', reps: 8, weight_kg: 80 }],
        },
      ],
    });
  });
  const inWorkout = () => seen('.live-workout-sheet').length > 0;
  const minimise = () => stepping(() => seen('.workout-sheet-grab')[0].click());

  it('does not come back on Back after it was put away', async () => {
    await mount();
    for (let round = 0; round < 2; round += 1) {
      await press('.app-tab-start');
      expect(inWorkout()).toBe(true);
      await minimise();
      expect(inWorkout()).toBe(false);
      expect(window.history.state).toEqual(createAppHistoryState('dashboard', 0));
    }
  });

  it('leaves no exercise open in Training after Back from one opened in it', async () => {
    await mount();
    await press('.app-tab-start');
    await press('.movement-history-link');
    expect(header()).toBe('Bench press');
    await browserBack();
    expect(inWorkout()).toBe(true);
    await minimise();
    await tap('Training');
    expect(header()).toBeNull();
  });

  it('is where the arrow of an exercise opened from it leads', async () => {
    await mount();
    await press('.app-tab-start');
    await press('.movement-history-link');
    expect(header()).toBe('Bench press');
    expect(arrow().getAttribute('aria-label')).toBe('Back to workout');
    await stepping(() => arrow().click());
    expect(inWorkout()).toBe(true);
  });
});

describe('editing Home', () => {
  const editing = () => seen('[aria-label="Save Home layout"]').length > 0;
  const escape = () =>
    stepping(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));

  it('ends on Back, and Cancel leaves no entry behind', async () => {
    await mount();
    await press('[aria-label="Edit Home layout"]');
    expect(editing()).toBe(true);
    await browserBack();
    expect(editing()).toBe(false);
    expect(question()).toBeUndefined();

    await press('[aria-label="Edit Home layout"]');
    await stepping(() =>
      seen('button')
        .find((item) => item.textContent === 'Cancel')!
        .click(),
    );
    expect(editing()).toBe(false);
    expect(window.history.state).toEqual(createAppHistoryState('dashboard', 0));
  });

  it('asks before Back or Escape drops a change', async () => {
    await mount();
    await press('[aria-label="Edit Home layout"]');
    await press('button[aria-label^="Hide "]');
    await browserBack();
    expect(question()?.textContent).toContain('Your changes to Home will be lost.');
    // Back closes the question too, and asks again.
    await browserBack();
    expect(question()).toBeUndefined();
    expect(editing()).toBe(true);
    await browserBack();
    expect(question()).toBeDefined();
    await press('dialog[open] button', 'Keep editing');
    expect(editing()).toBe(true);
    await escape();
    expect(question()).toBeDefined();
    await historySettled();
    await stepping(() =>
      seen('dialog[open] button')
        .find((item) => item.textContent === 'Discard')!
        .click(),
    );
    expect(editing()).toBe(false);
    expect(window.history.state).toEqual(createAppHistoryState('dashboard', 0));
  });
});

describe('Back with a sheet open', () => {
  it('closes the sheet and keeps the screen; the next Back changes screen', async () => {
    window.history.replaceState(createAppHistoryState('dashboard', 0), '', '#dashboard');
    window.history.pushState(createAppHistoryState('training', 1), '', '#training');
    await mount();
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Filter by machine"]')!.click(),
    );
    expect(machineFilter()).toBeDefined();

    await browserBack();
    expect(machineFilter()).toBeUndefined();
    expect(window.location.hash).toBe('#training');
    expect(window.history.state).toEqual(createAppHistoryState('training', 1));

    await browserBack();
    expect(window.location.hash).toBe('#dashboard');
  });
});
