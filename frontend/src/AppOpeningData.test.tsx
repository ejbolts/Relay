// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { publishTrainingRevision } from './presence';
import { reportSavedDataUsed } from './connectionStatus';
import { api, type OpeningRead, type OpeningReads, type SavedStartupData } from './api';
import { browserBack, browserForward } from './historyTestUtils';
import { defaultHomeLayout } from './homeLayout';
import { createWorkoutSet } from './workoutSets';
import { createToastRoot, toastButton, toastText } from './toastTestUtils';
import { openTipTarget } from './tipActions';
import { localDate } from './utils';
import { readActiveWorkoutDraft } from './workoutDraft';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';
import {
  readDashboardCache,
  readWorkoutCache,
  writeDashboardCache,
  writeWorkoutCache,
} from './workoutCache';
import type {
  BodyMeasurement,
  BodyWeightGoal,
  DashboardData,
  Exercise,
  PersonalRecord,
  TrackedWorkout,
  User,
  WorkoutRecommendation,
} from './types';
import { ToastProvider } from './Toast';
import { UserContext, type UserSession } from './userContext';
import { ApiError } from './api';

const socket = vi.hoisted(() => ({ open: false }));
vi.mock('./presence', async (original) => ({
  ...(await original<typeof import('./presence')>()),
  isPresenceConnected: () => socket.open,
}));
vi.mock('./workoutCache', () => ({
  readDashboardCache: vi.fn().mockResolvedValue(null),
  writeDashboardCache: vi.fn().mockResolvedValue(undefined),
  readWorkoutCache: vi.fn().mockResolvedValue(null),
  writeWorkoutCache: vi.fn().mockResolvedValue(undefined),
}));

const account: User = {
  id: 'member-1',
  username: 'member',
  display_name: 'Sample Member',
  is_admin: false,
  can_upload_videos: false,
  created_at: '2026-10-29T10:00:00Z',
};
const exercise = (name: string): Exercise => ({
  id: name.toLowerCase().replace(/\s+/g, '-'),
  name,
  category: 'push',
  kind: 'strength',
  muscle_group: 'Pectorals',
  equipment: 'Machine',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
  muscle_set_credits: [{ muscle_name: 'Pectorals', sets: 1 }],
});
const dashboard = { recommendation: null, heatmap: [] } as unknown as DashboardData;

/** A read the test answers by hand, to hold the server back. */
function held<T>() {
  let answer!: (value: T) => void;
  const promise = new Promise<T>((resolve) => (answer = resolve));
  return { promise, answer };
}

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  vi.mocked(readDashboardCache).mockResolvedValue(null);
  vi.mocked(readWorkoutCache).mockResolvedValue(null);
  vi.mocked(writeDashboardCache).mockResolvedValue(undefined);
  vi.mocked(writeWorkoutCache).mockResolvedValue(undefined);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  window.localStorage.clear();
  // A new account starts with these two hidden; their figures come from the opening reads.
  const layout = defaultHomeLayout();
  vi.spyOn(api, 'getHomeLayout').mockResolvedValue({
    ...layout,
    hidden: layout.hidden.filter((id) => id !== 'profile' && id !== 'records'),
  });
  window.sessionStorage.clear();
  vi.spyOn(api.trainingBlocks, 'get').mockResolvedValue({ blocks: [] });
  vi.spyOn(api, 'workoutRevision').mockResolvedValue({ revision: 'asked' });
  vi.spyOn(api, 'dashboard').mockResolvedValue(dashboard);
  vi.spyOn(api, 'listExercises').mockResolvedValue([exercise('Server press')]);
  vi.spyOn(api, 'listWorkouts').mockResolvedValue([]);
  vi.spyOn(api, 'listBodyMeasurements').mockResolvedValue([]);
  vi.spyOn(api, 'listPersonalRecords').mockResolvedValue([]);
  vi.spyOn(api, 'savedStartupData').mockResolvedValue(null);
  vi.spyOn(api, 'rememberStartupData').mockResolvedValue(undefined);
  vi.spyOn(api, 'exerciseLibrary').mockResolvedValue([]);
  vi.spyOn(api, 'createExercise').mockImplementation(async (input) => ({
    ...exercise('Custom press'),
    ...input,
    id: 'custom',
    is_custom: true,
  }));
  vi.spyOn(api, 'getWorkoutTypes').mockResolvedValue(DEFAULT_WORKOUT_TYPES);
  vi.spyOn(api, 'getTrainingPreferences').mockResolvedValue({
    preferred_weight_unit: 'kg',
    week_start: 'monday',
    zone2_goal_minutes: 150,
    weekly_muscle_set_goal: 10,
  });
  vi.spyOn(api.sharing, 'profile').mockRejectedValue(new Error('not needed'));
  vi.spyOn(api.sharing, 'workouts').mockResolvedValue({
    workouts: [],
    personal_records: [],
    total: 0,
  });
  vi.spyOn(api.sharing, 'workoutFilters').mockResolvedValue({ exercises: [], machines: [] });
  vi.spyOn(api.sharing, 'friends').mockResolvedValue({
    friends: [],
    requests: [],
    sent: [],
    blocked: [],
    locked: false,
  });
  vi.spyOn(api.sharing, 'timeline').mockResolvedValue({ items: [], has_more: false });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  socket.open = false;
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The account as the session check returns it, with the revision the server reported. */
async function signedIn(revision: string | null): Promise<User> {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify(account), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            ...(revision ? { 'X-Workout-Revision': revision } : {}),
          },
        }),
    ),
  );
  const user = await api.auth.me();
  // Reads the tests leave unmocked fail quietly instead of answering with the account.
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}', { status: 404 })),
  );
  return user;
}

async function open(user: User, section = 'dashboard') {
  window.history.replaceState(null, '', `#${section}`);
  const session: UserSession = {
    user,
    updateUser: vi.fn(),
    signOut: vi.fn(),
    accountDeleted: vi.fn(),
  };
  await act(async () =>
    root.render(
      <UserContext.Provider value={session}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </UserContext.Provider>,
    ),
  );
}

const saved = (
  name: string,
  dashboardDate: string | null = localDate(),
  revision = 'rev-1',
): SavedStartupData => ({
  exercises: [exercise(name)],
  workouts: [] as TrackedWorkout[],
  personalRecords: [] as PersonalRecord[],
  measurements: [],
  revision,
  dashboardDate,
});

async function click(element: Element) {
  await act(async () => (element as HTMLElement).click());
}

/** The library's + opens a menu; New exercise opens the creation dialog. */
async function openNewExercise() {
  await click(host.querySelector('.exercise-list-toolbar [aria-label="Add"]')!);
  await click(
    [...host.querySelectorAll('[role="menuitem"]')].find(
      (item) => item.textContent === 'New exercise',
    )!,
  );
}

async function setValue(element: HTMLInputElement | HTMLSelectElement, value: string) {
  await act(async () => {
    const prototype =
      element instanceof HTMLInputElement
        ? HTMLInputElement.prototype
        : HTMLSelectElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(
      new Event(element instanceof HTMLInputElement ? 'input' : 'change', { bubbles: true }),
    );
  });
}

/** Chooses an option from the tab bar's Start menu. */
async function chooseStart(label: string) {
  await click(host.querySelector('.app-tab-start')!);
  await click(
    [...host.querySelectorAll('.start-menu-option')].find((option) =>
      option.textContent?.includes(label),
    )!,
  );
}

const waitingNotice = () => host.querySelector('.background-activity-bar')?.textContent ?? '';

it('starts every opening read at once when the session check reported the revision', async () => {
  const exercises = held<Exercise[]>();
  vi.mocked(api.listExercises).mockReturnValue(exercises.promise);
  await open(await signedIn('rev-1'));

  expect(api.workoutRevision).not.toHaveBeenCalled();
  expect(api.dashboard).toHaveBeenCalledOnce();
  expect(api.listPersonalRecords).toHaveBeenCalledOnce();
  expect(api.listBodyMeasurements).toHaveBeenCalledOnce();
  expect(api.listWorkouts).toHaveBeenCalledExactlyOnceWith(
    expect.any(String),
    'rev-1',
    expect.any(String),
    expect.any(Function),
  );
  // The other tabs load beside Home's data rather than after it.
  expect(api.sharing.friends).toHaveBeenCalledOnce();
  expect(api.sharing.timeline).toHaveBeenCalledOnce();
  expect(api.exerciseLibrary).toHaveBeenCalledOnce();

  await act(async () => exercises.answer([exercise('Server press')]));
  // The catalogue arriving and the refresh finishing do not read the trends a second time.
  expect(api.exerciseLibrary).toHaveBeenCalledOnce();
  expect(api.rememberStartupData).toHaveBeenCalledExactlyOnceWith('rev-1', localDate());
  expect(api.workoutRevision).not.toHaveBeenCalled();
});

it('asks for the revision once when the server did not report it', async () => {
  await open(await signedIn(null));

  expect(api.workoutRevision).toHaveBeenCalledOnce();
  expect(api.savedStartupData).toHaveBeenCalledExactlyOnceWith(expect.any(String));
  // The workouts read reuses that answer instead of asking again.
  expect(api.listWorkouts).toHaveBeenCalledExactlyOnceWith(
    expect.any(String),
    'asked',
    expect.any(String),
    expect.any(Function),
  );
  expect(api.rememberStartupData).toHaveBeenCalledExactlyOnceWith('asked', localDate());
});

it('starts Home’s reads alongside the revision when it opened before the session check', async () => {
  const revision = held<{ revision: string }>();
  vi.mocked(api.workoutRevision).mockReturnValue(revision.promise);
  vi.mocked(api.savedStartupData).mockResolvedValue(saved('Saved press'));
  const take = vi.fn(
    async (
      read: OpeningRead,
      _revision: string | null,
      _window: string,
      load: () => Promise<unknown>,
    ) => (read === 'exercises' ? [exercise('Early press')] : load()),
  ) as OpeningReads['take'];
  const start = vi.spyOn(api, 'startOpeningReads').mockReturnValue({ take });
  await open(await signedIn(null), 'progress');

  // The early reads start with the opening, before the revision has answered.
  expect(start).toHaveBeenCalledOnce();
  expect(take).not.toHaveBeenCalled();

  await act(async () => revision.answer({ revision: 'rev-2' }));
  const windowStart = start.mock.calls[0][0];
  for (const read of ['dashboard', 'exercises', 'records'])
    expect(take).toHaveBeenCalledWith(read, 'rev-2', windowStart, expect.any(Function));
  // What the early read brought is the answer; the list is not read again.
  expect(host.textContent).toContain('Early press');
  expect(api.listExercises).not.toHaveBeenCalled();
  expect(api.rememberStartupData).toHaveBeenCalledExactlyOnceWith('rev-2', localDate());
});

it('starts nothing early when the session check already reported the revision', async () => {
  const start = vi.spyOn(api, 'startOpeningReads');
  await open(await signedIn('rev-1'));

  expect(start).not.toHaveBeenCalled();
  expect(api.dashboard).toHaveBeenCalledOnce();
});

it('reads the exercises again when one is added while the early read is under way', async () => {
  const revision = held<{ revision: string }>();
  vi.mocked(api.workoutRevision).mockReturnValue(revision.promise);
  vi.mocked(api.savedStartupData).mockResolvedValue(saved('Saved press'));
  const take = vi.fn(
    async (
      read: OpeningRead,
      _revision: string | null,
      _window: string,
      load: () => Promise<unknown>,
    ) => (read === 'exercises' ? [exercise('Saved press')] : load()),
  ) as OpeningReads['take'];
  vi.spyOn(api, 'startOpeningReads').mockReturnValue({ take });
  vi.mocked(api.listExercises).mockResolvedValue([
    exercise('Saved press'),
    { ...exercise('Custom press'), id: 'custom', is_custom: true },
  ]);
  await open(await signedIn(null), 'progress');

  await openNewExercise();
  const dialog = document.querySelector<HTMLDialogElement>('.create-exercise-dialog')!;
  await setValue(dialog.querySelector('input[placeholder="Exercise name"]')!, 'Custom press');
  await setValue(dialog.querySelector('select')!, 'push');
  await setValue(dialog.querySelector('[aria-label="Target muscle 1"]')!, 'Pectorals');
  await click(dialog.querySelector('button[type="submit"]')!);

  await act(async () => revision.answer({ revision: 'rev-1' }));
  // The early read began before the exercise existed, so the list is read as it is now.
  expect(take).not.toHaveBeenCalledWith(
    'exercises',
    expect.anything(),
    expect.anything(),
    expect.anything(),
  );
  expect(api.listExercises).toHaveBeenCalledOnce();
  expect(host.querySelector('[data-exercise-id="custom"]')?.textContent).toContain('Custom press');
});

it('opens with the copies saved on this device while the server is still answering', async () => {
  const exercises = held<Exercise[]>();
  vi.mocked(api.listExercises).mockReturnValue(exercises.promise);
  vi.mocked(api.savedStartupData).mockResolvedValue(saved('Saved press'));
  await open(await signedIn('rev-1'), 'progress');

  expect(api.savedStartupData).toHaveBeenCalledExactlyOnceWith(expect.any(String));
  expect(host.querySelector('.today-loading-skeleton')).toBeNull();
  expect(host.textContent).toContain('Saved press');
  // The server confirmed these copies are current, so nothing says otherwise.
  expect(waitingNotice()).toBe('');

  await act(async () => exercises.answer([exercise('Server press')]));
  expect(host.textContent).toContain('Server press');
  expect(host.textContent).not.toContain('Saved press');
});

it('waits for the server when this device has no copies for the revision', async () => {
  const exercises = held<Exercise[]>();
  vi.mocked(api.listExercises).mockReturnValue(exercises.promise);
  await open(await signedIn('rev-1'), 'progress');

  expect(host.querySelector('.today-loading-skeleton')).not.toBeNull();
  await act(async () => exercises.answer([exercise('Server press')]));
  expect(host.querySelector('.today-loading-skeleton')).toBeNull();
  expect(host.textContent).toContain('Server press');
});

it('keeps the server answer when the saved copies are read after it', async () => {
  const copies = held<SavedStartupData | null>();
  vi.mocked(api.savedStartupData).mockReturnValue(copies.promise);
  await open(await signedIn('rev-1'), 'progress');
  expect(host.textContent).toContain('Server press');

  await act(async () => copies.answer(saved('Saved press')));
  expect(host.textContent).toContain('Server press');
  expect(host.textContent).not.toContain('Saved press');
});

it('loads the hidden profile once, after the opening reads have finished', async () => {
  const records = held<PersonalRecord[]>();
  vi.mocked(api.listPersonalRecords).mockReturnValue(records.promise);
  vi.mocked(api.savedStartupData).mockResolvedValue(saved('Saved press'));
  await open(await signedIn('rev-1'));

  // Home is already usable from the saved copies, but the profile still waits its turn.
  expect(host.querySelector('.today-loading-skeleton')).toBeNull();
  expect(api.sharing.profile).not.toHaveBeenCalled();
  expect(api.sharing.workouts).not.toHaveBeenCalled();

  await act(async () => records.answer([]));
  expect(api.sharing.profile).toHaveBeenCalledExactlyOnceWith(account.id);
  expect(api.sharing.workouts).toHaveBeenCalledOnce();
});

it('holds a start that follows Home until yesterday\u2019s saved figures have been replaced', async () => {
  const records = held<PersonalRecord[]>();
  vi.mocked(api.listPersonalRecords).mockReturnValue(records.promise);
  // Nothing has changed, but the saved dashboard was read for another day.
  vi.mocked(api.savedStartupData).mockResolvedValue(saved('Saved press', '2026-01-01'));
  await open(await signedIn('rev-1'));
  expect(host.querySelector('.today-loading-skeleton')).toBeNull();

  await chooseStart('Cardio');
  expect(window.location.hash).toBe('#dashboard');
  expect(waitingNotice()).toContain('Getting your latest training');

  await act(async () => records.answer([]));
  expect(window.location.hash).toBe('#log');
  expect(waitingNotice()).not.toContain('Getting your latest training');
});

it('asks before phone Back, or a start that was waiting, drops an unsaved split', async () => {
  const records = held<PersonalRecord[]>();
  vi.mocked(api.listPersonalRecords).mockReturnValue(records.promise);
  vi.mocked(api.savedStartupData).mockResolvedValue(saved('Saved press', '2026-01-01'));
  vi.spyOn(api, 'getTrainingSplit').mockResolvedValue(null);
  vi.spyOn(api.routines, 'list').mockResolvedValue([]);
  await open(await signedIn('rev-1'));
  await chooseStart('Cardio');
  await act(async () => openTipTarget({ target: 'split' }));
  await vi.waitFor(() => expect(host.querySelector('.split-library-heading')).not.toBeNull());
  await click(host.querySelector('.split-library-heading button')!);
  await setValue(document.querySelector<HTMLInputElement>('.routine-name-input')!, 'Mine');

  const question = () => document.querySelector('.discard-changes-dialog');
  await browserBack();
  expect(question()?.textContent).toContain('Your changes to this split will be lost.');
  expect(window.location.hash).toBe('#split');
  await click(question()!.querySelector('.workout-finish-actions button')!);
  expect(question()).toBeNull();

  // The held start is ready: the split stays until its changes are thrown away.
  await act(async () => records.answer([]));
  expect(question()).not.toBeNull();
  expect(window.location.hash).toBe('#split');
  await click(question()!.querySelector('.popup-primary-action')!);
  expect(window.location.hash).toBe('#log');
  expect(document.querySelector('.routine-editor-screen')).toBeNull();
});

it('keeps the screens in order when Forward finds an unsaved split', async () => {
  vi.mocked(api.savedStartupData).mockResolvedValue(saved('Saved press'));
  vi.spyOn(api, 'getTrainingSplit').mockResolvedValue(null);
  vi.spyOn(api.routines, 'list').mockResolvedValue([]);
  await open(await signedIn('rev-1'));
  await act(async () => openTipTarget({ target: 'split' }));
  await act(async () => openTipTarget({ target: 'appearance' }));
  // What's new may lie over Settings. Back then only closes it.
  if (document.querySelector('.release-announcement')) await browserBack();
  expect(window.location.hash).toBe('#settings');
  const entries = window.history.length;
  const question = () => document.querySelector('.discard-changes-dialog');
  /** From Settings back to the split, with a change made there and Forward pressed. */
  const forwardWithChanges = async () => {
    await browserBack();
    await vi.waitFor(() => expect(host.querySelector('.split-library-heading')).not.toBeNull());
    await click(host.querySelector('.split-library-heading button')!);
    await setValue(document.querySelector<HTMLInputElement>('.routine-name-input')!, 'Mine');
    await browserForward();
    expect(question()).not.toBeNull();
    await vi.waitFor(() => expect(window.location.hash).toBe('#split'));
    expect(window.history.length).toBe(entries);
  };

  // Discard goes on to where Forward led.
  await forwardWithChanges();
  await click(question()!.querySelector('.popup-primary-action')!);
  await vi.waitFor(() => expect(window.location.hash).toBe('#settings'));
  expect(document.querySelector('.routine-editor-screen')).toBeNull();

  // After Keep editing, Back leads to the screen before the split, not to Settings.
  await forwardWithChanges();
  await click(question()!.querySelector('.workout-finish-actions button')!);
  await browserBack();
  await click(question()!.querySelector('.popup-primary-action')!);
  expect(document.querySelector('.routine-editor-screen')).toBeNull();
  await browserBack();
  expect(window.location.hash).toBe('#dashboard');
});

const splitName = () => document.querySelector<HTMLInputElement>('.routine-name-input');
const dayTypes = () =>
  [...document.querySelectorAll<HTMLSelectElement>('select.routine-day-type')].map(
    ({ value }) => value,
  );
const splitStart = () =>
  document.querySelector<HTMLInputElement>('form.routine-editor input[type="date"]');

async function submitSplit() {
  await act(async () => {
    document
      .querySelector('form.routine-editor')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

/** A cardio start waits for Home while a split is changed and its save is under way. */
async function saveSplitWithStartWaiting() {
  const records = held<PersonalRecord[]>();
  vi.mocked(api.listPersonalRecords).mockReturnValue(records.promise);
  vi.mocked(api.savedStartupData).mockResolvedValue(saved('Saved press', '2026-01-01'));
  vi.spyOn(api, 'getTrainingSplit').mockResolvedValue(null);
  vi.spyOn(api.routines, 'list').mockResolvedValue([]);
  // Its messages show too, as in the real app.
  await act(async () => root.unmount());
  root = createToastRoot(host);
  const answer = held<Error | null>();
  vi.spyOn(api.routines, 'create').mockImplementation(async (split) => {
    const failure = await answer.promise;
    if (failure) throw failure;
    return { ...split, id: 'new' };
  });
  await open(await signedIn('rev-1'));
  await chooseStart('Cardio');
  await act(async () => openTipTarget({ target: 'split' }));
  await vi.waitFor(() => expect(host.querySelector('.split-template')).not.toBeNull());
  await click(host.querySelector('.split-template')!);
  await setValue(splitName()!, 'My revised split');
  await setValue(document.querySelector<HTMLSelectElement>('select.routine-day-type')!, 'cardio');
  await setValue(splitStart()!, '2026-12-28');
  await submitSplit();
  expect(api.routines.create).toHaveBeenCalledOnce();
  return { homeAnswers: () => act(async () => records.answer([])), answer };
}

it('keeps a split if its save fails while a delayed workout start is released', async () => {
  const { homeAnswers, answer } = await saveSplitWithStartWaiting();
  const days = dayTypes();
  await homeAnswers();
  expect(window.location.hash).toBe('#split');
  await act(async () => answer.answer(new Error('Offline')));
  expect(splitName()?.value).toBe('My revised split');
  expect(days[0]).toBe('cardio');
  expect(dayTypes()).toEqual(days);
  expect(splitStart()?.value).toBe('2026-12-28');
  expect(document.querySelector('.routine-editor [role="alert"]')?.textContent).toContain(
    'Offline',
  );
  expect(document.querySelector('.discard-changes-dialog')).toBeNull();
  expect(window.location.hash).toBe('#split');

  // Once a second try works, the workout opens in one step.
  const entries = window.history.length;
  vi.mocked(api.routines.create).mockImplementation(async (split) => ({ ...split, id: 'new' }));
  await submitSplit();
  expect(document.querySelector('.routine-editor-screen')).toBeNull();
  await vi.waitFor(() => expect(window.location.hash).toBe('#log'));
  expect(window.history.length).toBe(entries + 1);
}, 35_000);

it('opens a delayed workout start once the split being saved is stored', async () => {
  const { homeAnswers, answer } = await saveSplitWithStartWaiting();
  const entries = window.history.length;
  await homeAnswers();
  expect(window.location.hash).toBe('#split');
  expect(document.querySelector('.discard-changes-dialog')).toBeNull();
  await act(async () => answer.answer(null));
  expect(window.location.hash).toBe('#log');
  expect(document.querySelector('.routine-editor-screen')).toBeNull();
  expect(window.history.length).toBe(entries + 1);
  // Nothing else follows: Back leads to the splits, and stays there.
  await browserBack();
  expect(window.location.hash).toBe('#split');
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(window.location.hash).toBe('#split');
}, 35_000);

/** The person's own tap on a button of the page's header. */
const tapSettings = () =>
  click(host.querySelector('.overlay-screen-header [aria-label="Settings"]')!);
const settled = () => act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
const liveWorkout = () => host.querySelector('.live-workout-header');

it('gives a split back as it was typed when its save fails after a tap elsewhere', async () => {
  const { answer } = await saveSplitWithStartWaiting();
  const days = dayTypes();
  await tapSettings();
  expect(window.location.hash).toBe('#settings');
  await act(async () => answer.answer(new Error('Offline')));
  expect(window.location.hash).toBe('#settings');
  expect(toastText()).toContain("Your split wasn't saved.");

  await click(toastButton('Edit split')!);
  await vi.waitFor(() => expect(splitName()).not.toBeNull());
  expect(window.location.hash).toBe('#split');
  expect(splitName()!.value).toBe('My revised split');
  expect(dayTypes()).toEqual(days);
  expect(splitStart()?.value).toBe('2026-12-28');
  // It still counts as unsaved.
  await browserBack();
  expect(document.querySelector('.discard-changes-dialog')).not.toBeNull();
  await click(document.querySelector('.discard-changes-dialog .workout-finish-actions button')!);

  vi.mocked(api.routines.create).mockImplementation(async (split) => ({ ...split, id: 'new' }));
  await submitSplit();
  expect(vi.mocked(api.routines.create).mock.calls[1]).toEqual(
    vi.mocked(api.routines.create).mock.calls[0],
  );
  expect(document.querySelector('.routine-editor-screen')).toBeNull();
  // What was saved is not offered again.
  await tapSettings();
  // What's new may lie over Settings. Back then only closes it.
  if (document.querySelector('.release-announcement')) await browserBack();
  await browserBack();
  await vi.waitFor(() => expect(host.querySelector('.split-manager')).not.toBeNull());
  await settled();
  expect(document.querySelector('.routine-editor-screen')).toBeNull();
}, 35_000);

it('keeps the way back to a split that was not saved until it is answered', async () => {
  const { answer } = await saveSplitWithStartWaiting();
  await tapSettings();
  await act(async () => answer.answer(new Error('Offline')));
  // Looking at another app does not end it, and a newer message only takes its place.
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  await act(async () => document.dispatchEvent(new Event('visibilitychange')));
  visibility.mockRestore();
  await act(async () => document.dispatchEvent(new Event('visibilitychange')));
  expect(toastText()).toContain("Your split wasn't saved.");
  const updates = [...host.querySelectorAll('button')].find(
    ({ textContent }) => textContent === 'Check for updates',
  );
  await click(updates!);
  await vi.waitFor(() => expect(toastText()).toContain('Could not check for updates.'));
  await click(toastButton('Dismiss notification')!);
  expect(toastText()).toContain("Your split wasn't saved.");
  await click(toastButton('Edit split')!);
  await vi.waitFor(() => expect(splitName()?.value).toBe('My revised split'));
  expect(toastText()).toBeNull();

  // Closing the message gives the draft up.
  vi.mocked(api.routines.create).mockImplementation(async (split) => ({ ...split, id: 'new' }));
  await submitSplit();
  await settled();
  expect(document.querySelector('.routine-editor-screen')).toBeNull();
}, 35_000);

it('does not claim that a split was not saved when the answer never arrived', async () => {
  const { answer } = await saveSplitWithStartWaiting();
  await tapSettings();
  await act(async () => answer.answer(new ApiError('Relay is not reachable.')));
  expect(toastText()).toContain('Your split may not have been saved.');
  await click(toastButton("Dismiss and discard the split's changes")!);
  expect(toastText()).toBeNull();
}, 35_000);

it.each([
  ['stored', null],
  ['refused', new Error('Offline')],
])('stays where a tap led while a split was being saved, once it is %s', async (_, result) => {
  const { answer } = await saveSplitWithStartWaiting();
  await tapSettings();
  const entries = window.history.length;
  await act(async () => answer.answer(result));
  await settled();
  expect(window.location.hash).toBe('#settings');
  expect(window.history.length).toBe(entries);
  expect(document.querySelector('.routine-editor-screen')).toBeNull();
});

it.each([
  ['before', true],
  ['after', false],
])(
  'lets a tap elsewhere win over a delayed start that is ready %s it, while a split is being saved',
  async (_, startFirst) => {
    const { homeAnswers, answer } = await saveSplitWithStartWaiting();
    if (startFirst) await homeAnswers();
    await tapSettings();
    if (!startFirst) await homeAnswers();
    expect(window.location.hash).toBe('#settings');
    await act(async () => answer.answer(null));
    await settled();
    expect(window.location.hash).toBe('#settings');
    expect(liveWorkout()).toBeNull();
    expect(waitingNotice()).not.toContain('Getting your latest training');
    // A start chosen now opens as always.
    await chooseStart('Cardio');
    expect(window.location.hash).toBe('#log');
  },
  35_000,
);

const correctable: TrackedWorkout = {
  id: 'earlier',
  name: 'Earlier push',
  workout_date: '2026-11-20',
  category: 'push',
  notes: null,
  duration_minutes: 45,
  start_time: null,
  end_time: null,
  is_sample: true,
  revision: 3,
  created_at: '2026-11-20T10:00:00Z',
  updated_at: '2026-11-20T10:00:00Z',
  movements: [
    {
      id: 'movement',
      order_index: 0,
      exercise: exercise('Saved press'),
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

const editorSave = () => host.querySelector<HTMLButtonElement>('.finish-workout-bottom');
const editorNotes = () => host.querySelector<HTMLTextAreaElement>('.workout-notes textarea');

/** A cardio start waits for Home while an earlier workout is open in its editor. */
async function editWithStartWaiting() {
  const records = held<PersonalRecord[]>();
  vi.mocked(api.listPersonalRecords).mockReturnValue(records.promise);
  vi.mocked(api.listWorkouts).mockResolvedValue([correctable]);
  vi.mocked(api.savedStartupData).mockResolvedValue({
    ...saved('Saved press', '2026-01-01'),
    workouts: [correctable],
  });
  await open(await signedIn('rev-1'));
  await chooseStart('Cardio');
  await click(
    [...host.querySelectorAll('.app-tab')].find((item) => item.textContent === 'Training')!,
  );
  await click(host.querySelector('.history-card-summary')!);
  await click(
    [...host.querySelectorAll('.workout-actions button')].find(
      (item) => item.textContent === 'Edit',
    )!,
  );
  expect(editorSave()).not.toBeNull();
  return () => act(async () => records.answer([]));
}

async function writeNotes(text: string) {
  await act(async () => {
    const field = editorNotes()!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

it('asks before a delayed workout start closes an earlier workout with changes', async () => {
  const homeAnswers = await editWithStartWaiting();
  await writeNotes('Corrected');
  await homeAnswers();
  const question = () => document.querySelector('.discard-changes-dialog');
  expect(question()).not.toBeNull();
  expect(editorNotes()?.value).toBe('Corrected');
  await click(question()!.querySelector('.popup-primary-action')!);
  expect(question()).toBeNull();
  expect(editorSave()).toBeNull();
  expect(window.location.hash).toBe('#log');
}, 35_000);

it('opens a delayed workout start once the earlier workout being saved is stored', async () => {
  const homeAnswers = await editWithStartWaiting();
  await writeNotes('Corrected');
  const save = held<TrackedWorkout>();
  vi.spyOn(api, 'updateWorkout').mockReturnValue(save.promise);
  await click(editorSave()!);
  await homeAnswers();
  expect(editorNotes()?.value).toBe('Corrected');
  await act(async () => save.answer({ ...correctable, notes: 'Corrected', revision: 4 }));
  expect(editorSave()).toBeNull();
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(window.location.hash).toBe('#log');
  expect(host.querySelector('.live-workout-header')).not.toBeNull();
}, 35_000);

it.each([
  ['before', true],
  ['after', false],
])(
  'lets a tap elsewhere win over a delayed start that is ready %s it, while an earlier workout is being saved',
  async (_, startFirst) => {
    const homeAnswers = await editWithStartWaiting();
    await writeNotes('Corrected');
    const save = held<TrackedWorkout>();
    vi.spyOn(api, 'updateWorkout').mockReturnValue(save.promise);
    await click(editorSave()!);
    if (startFirst) await homeAnswers();
    await act(async () => openTipTarget({ target: 'appearance' }));
    expect(window.location.hash).toBe('#settings');
    if (!startFirst) await homeAnswers();
    await act(async () => save.answer({ ...correctable, notes: 'Corrected', revision: 4 }));
    await settled();
    expect(window.location.hash).toBe('#settings');
    expect(liveWorkout()).toBeNull();
  },
  35_000,
);

it('keeps a name being typed for an earlier workout when a delayed start is ready', async () => {
  const homeAnswers = await editWithStartWaiting();
  await click(document.querySelector('[aria-label="Edit workout name"]')!);
  const name = () => document.querySelector<HTMLInputElement>('.workout-name-dialog input');
  await setValue(name()!, 'Corrected push');
  await homeAnswers();
  expect(name()?.value).toBe('Corrected push');
  await click(
    document.querySelector('.workout-name-dialog button[type="button"]:not([aria-label])')!,
  );
  await vi.waitFor(() => expect(host.querySelector('.live-workout-header')).not.toBeNull());
  expect(name()).toBeNull();
}, 35_000);

it('starts straight away from saved figures the server confirmed for today', async () => {
  const records = held<PersonalRecord[]>();
  vi.mocked(api.listPersonalRecords).mockReturnValue(records.promise);
  vi.mocked(api.savedStartupData).mockResolvedValue(saved('Saved press'));
  await open(await signedIn('rev-1'));

  await chooseStart('Cardio');
  expect(window.location.hash).toBe('#log');
  expect(waitingNotice()).not.toContain('Getting your latest training');
});

it('starts an empty workout without waiting, because it does not follow Home', async () => {
  const records = held<PersonalRecord[]>();
  vi.mocked(api.listPersonalRecords).mockReturnValue(records.promise);
  vi.mocked(api.savedStartupData).mockResolvedValue(saved('Saved press', '2026-01-01'));
  await open(await signedIn('rev-1'));

  await chooseStart('Empty');
  expect(window.location.hash).toBe('#log');
});

/** A split day of 8 to 12 reps on Server press, and a session of it logged on another device. */
function plannedPress(weight_kg = 80, workout_date = '2026-10-28') {
  const press = exercise('Server press');
  const push = DEFAULT_WORKOUT_TYPES.find((type) => type.id === 'push')!;
  const set = {
    set_type: 'normal' as const,
    reps: null,
    weight_kg: null,
    duration_seconds: null,
    distance_km: null,
    rest_seconds: null,
  };
  const recommendation: WorkoutRecommendation = {
    category: 'push',
    session_name: 'Push day',
    rotation_next: 'push',
    reason: '',
    muscle_frequency: [],
    split_name: 'Push only',
    workout_type: push,
    routine_day: {
      workout_type_id: 'push',
      workout_type: push,
      movements: [
        {
          exercise_id: press.id,
          exercise: press,
          sets: [set, set],
          rep_range: { min: 8, max: 12 },
        },
      ],
    },
  };
  const elsewhere = {
    id: `elsewhere-${workout_date}`,
    name: 'Push day',
    workout_date,
    category: 'push',
    movements: [
      {
        id: 'logged',
        order_index: 0,
        exercise: press,
        machine_photos: [],
        sets: [10, 9].map((reps, order_index) => ({
          id: `logged-${order_index}`,
          order_index,
          weight_kg,
          reps,
          set_type: 'normal',
          completed: true,
        })),
      },
    ],
  } as unknown as TrackedWorkout;
  vi.mocked(api.dashboard).mockResolvedValue({ ...dashboard, recommendation });
  return elsewhere;
}

const loggedSets = () =>
  readActiveWorkoutDraft()?.movements[0].sets.map((set) => `${set.weight_kg ?? '-'}x${set.reps}`);
const repTarget = () => host.querySelector('.movement-rep-target')?.textContent;

it('fills in a workout started before a slow server had sent the newest history', async () => {
  const elsewhere = plannedPress();
  // The server took too long, so this device's older copy, with no workout, answered the read.
  const older: TrackedWorkout[] = [];
  reportSavedDataUsed(older);
  vi.mocked(api.listWorkouts).mockResolvedValueOnce(older);
  await open(await signedIn('rev-1'));
  await chooseStart('Push day');
  expect(repTarget()).toBe('Target 8\u201312 reps');
  expect(loggedSets()).toEqual(['-xnull', '-xnull']);

  // The next check brings the workout that another device logged.
  vi.mocked(api.listWorkouts).mockResolvedValue([elsewhere]);
  vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'rev-1' });
  await act(async () => window.dispatchEvent(new Event('focus')));
  expect(repTarget()).toBe('Target 8\u201312 reps \u00b7 stay at 80 kg');
  expect(loggedSets()).toEqual(['80x10', '80x9']);
});

const setField = (name: 'weight' | 'reps') =>
  host.querySelector<HTMLInputElement>(`[data-set-field="${name}"]`)!;
/** Moves the focus, and waits as long as an exercise does before it is let go. */
const focusOn = (element: HTMLElement | null) =>
  act(async () => {
    if (element) element.focus();
    else (document.activeElement as HTMLElement).blur();
    await new Promise((resolve) => setTimeout(resolve, 5));
  });

/** Push day started from this device's older copy, with a field of its first set tapped. */
async function tapFieldBeforeTheAnswer(field: 'weight' | 'reps', older: TrackedWorkout[]) {
  const newest = [plannedPress(), ...older];
  reportSavedDataUsed(older);
  vi.mocked(api.listWorkouts).mockResolvedValueOnce(older);
  await open(await signedIn('rev-1'));
  await chooseStart('Push day');
  // A set's row is folded until one of its values is tapped.
  await click(host.querySelector(`.completed-set-${field}[aria-label$="for set 1"]`)!);
  await focusOn(setField(field));
  return async () => {
    vi.mocked(api.listWorkouts).mockResolvedValue(newest);
    vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'rev-1' });
    await act(async () => window.dispatchEvent(new Event('focus')));
  };
}
const olderPress = () => [plannedPress(60, '2026-10-21')];

it.each([
  ['weight', 'empty', () => []],
  ['weight', 'filled in', olderPress],
  ['reps', 'empty', () => []],
  ['reps', 'filled in', olderPress],
] as const)(
  'keeps a tapped %s field that is %s as it is until the exercise is left',
  async (field, _, older) => {
    const newestArrives = await tapFieldBeforeTheAnswer(field, older());
    const shown = () => [loggedSets(), repTarget(), setField(field).value];
    const before = shown();
    await newestArrives();
    expect(document.activeElement).toBe(setField(field));
    expect(shown()).toEqual(before);

    // On to the exercise's other field: still in hand.
    await focusOn(setField(field === 'weight' ? 'reps' : 'weight'));
    expect(shown()).toEqual(before);

    // Left without typing, the rows and the line above them follow together.
    await focusOn(null);
    expect(loggedSets()).toEqual(['80x10', '80x9']);
    expect(repTarget()).toBe('Target 8\u201312 reps \u00b7 stay at 80 kg');
  },
);

it.each([
  ['weight', '70', () => [], ['70xnull', '-xnull']],
  ['weight', '70', olderPress, ['70x10', '60x9']],
  ['reps', '12', () => [], ['-x12', '-xnull']],
  ['reps', '12', olderPress, ['60x12', '60x9']],
] as const)(
  'keeps %s %s typed around the arrival of the newest history',
  async (field, typed, older, rows) => {
    const newestArrives = await tapFieldBeforeTheAnswer(field, older());
    await newestArrives();
    await setValue(setField(field), typed);
    await focusOn(null);
    expect(loggedSets()).toEqual(rows);
  },
);

it('keeps an exercise added here when an older read of the list answers afterwards', async () => {
  const exercises = held<Exercise[]>();
  vi.mocked(api.listExercises).mockReturnValue(exercises.promise);
  vi.mocked(api.savedStartupData).mockResolvedValue(saved('Saved press'));
  await open(await signedIn('rev-1'), 'progress');

  await openNewExercise();
  const dialog = document.querySelector<HTMLDialogElement>('.create-exercise-dialog')!;
  await setValue(dialog.querySelector('input[placeholder="Exercise name"]')!, 'Custom press');
  await setValue(dialog.querySelector('select')!, 'push');
  await setValue(dialog.querySelector('[aria-label="Target muscle 1"]')!, 'Pectorals');
  await click(dialog.querySelector('button[type="submit"]')!);
  expect(host.querySelector('[data-exercise-id="custom"]')?.textContent).toContain('Custom press');

  // The read began before the exercise existed, so its answer does not include it.
  await act(async () => exercises.answer([exercise('Saved press')]));
  expect(host.querySelector('[data-exercise-id="custom"]')?.textContent).toContain('Custom press');
  // That refresh is not treated as complete, so the next check reads the list again.
  expect(api.rememberStartupData).not.toHaveBeenCalled();

  vi.mocked(api.listExercises).mockResolvedValue([
    exercise('Saved press'),
    { ...exercise('Custom press'), id: 'custom', is_custom: true },
  ]);
  vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'rev-1' });
  await act(async () => window.dispatchEvent(new Event('focus')));
  expect(api.listExercises).toHaveBeenCalledTimes(2);
  expect(api.rememberStartupData).toHaveBeenCalledExactlyOnceWith('rev-1', localDate());
  expect(host.querySelector('[data-exercise-id="custom"]')?.textContent).toContain('Custom press');
});

it('shows the saved copies before the revision is known, and starts nothing from them until it is', async () => {
  // Opened before the session check answered, so the app asks for the revision itself.
  const revision = held<{ revision: string }>();
  vi.mocked(api.workoutRevision).mockReturnValue(revision.promise);
  const exercises = held<Exercise[]>();
  vi.mocked(api.listExercises).mockReturnValue(exercises.promise);
  vi.mocked(api.savedStartupData).mockResolvedValue(saved('Saved press'));
  await open(await signedIn(null), 'progress');

  // Every screen has its figures at once, though nothing vouches for them yet.
  expect(host.querySelector('.today-loading-skeleton')).toBeNull();
  expect(host.textContent).toContain('Saved press');
  expect(api.dashboard).not.toHaveBeenCalled();
  expect(api.exerciseLibrary).not.toHaveBeenCalled();
  await chooseStart('Cardio');
  expect(window.location.hash).toBe('#progress');
  expect(waitingNotice()).toContain('Getting your latest training');

  // The server is at the revision the copies were read at today: they are current.
  await act(async () => revision.answer({ revision: 'rev-1' }));
  expect(window.location.hash).toBe('#log');
  expect(waitingNotice()).toBe('');
  expect(api.listWorkouts).toHaveBeenCalledExactlyOnceWith(
    expect.any(String),
    'rev-1',
    expect.any(String),
    expect.any(Function),
  );
  expect(api.exerciseLibrary).toHaveBeenCalledOnce();

  // The same exercise as the server has it now: the list did not change, so the trends stand.
  await act(async () => exercises.answer([{ ...exercise('Saved press'), name: 'Server press' }]));
  expect(api.exerciseLibrary).toHaveBeenCalledOnce();
});

it('says it is updating while saved copies that are behind the server are being replaced', async () => {
  const exercises = held<Exercise[]>();
  vi.mocked(api.listExercises).mockReturnValue(exercises.promise);
  // Something changed on another device since these copies were saved.
  vi.mocked(api.savedStartupData).mockResolvedValue(saved('Saved press', localDate(), 'older'));
  await open(await signedIn('rev-1'), 'progress');

  expect(host.querySelector('.today-loading-skeleton')).toBeNull();
  expect(host.textContent).toContain('Saved press');
  expect(waitingNotice()).toContain('Updating your training');
  // Nothing is started from figures known to be behind.
  await chooseStart('Cardio');
  expect(window.location.hash).toBe('#progress');

  await act(async () => exercises.answer([exercise('Server press')]));
  expect(host.textContent).toContain('Server press');
  expect(host.textContent).not.toContain('Saved press');
  expect(waitingNotice()).toBe('');
  expect(window.location.hash).toBe('#log');
});

const prCount = () =>
  [...host.querySelectorAll('.today-profile-stats > div')]
    .find((row) => row.textContent?.includes('PRs'))
    ?.querySelector('dd');

const record = (id: string): PersonalRecord =>
  ({
    id,
    exercise_id: 'server-press',
    exercise_name: 'Server press',
    workout_id: `workout-${id}`,
    set_id: `set-${id}`,
    record_type: 'weight',
    value: 100,
    weight_kg: 100,
    reps: 5,
    achieved_date: '2026-11-01',
  }) as unknown as PersonalRecord;

it('opens Home from the saved dashboard only together with the other saved copies', async () => {
  vi.mocked(api.dashboard).mockReturnValue(new Promise(() => {}));
  vi.mocked(api.listPersonalRecords).mockReturnValue(new Promise(() => {}));
  vi.mocked(readDashboardCache).mockResolvedValue(dashboard);
  const copies = held<SavedStartupData | null>();
  vi.mocked(api.savedStartupData).mockReturnValue(copies.promise);
  await open(await signedIn('rev-1'));

  // The saved dashboard alone would show counts from lists not read yet ("PRs 0").
  expect(host.querySelector('.today-loading-skeleton')).not.toBeNull();
  expect(prCount()).toBeUndefined();

  await act(async () =>
    copies.answer({ ...saved('Saved press'), personalRecords: [record('a'), record('b')] }),
  );
  expect(host.querySelector('.today-loading-skeleton')).toBeNull();
  expect(prCount()?.textContent).toBe('2');
});

it('shows a placeholder, never 0, for figures whose read is still on its way', async () => {
  const records = held<PersonalRecord[]>();
  vi.mocked(api.listPersonalRecords).mockReturnValue(records.promise);
  await open(await signedIn('rev-1'));

  // The dashboard has arrived, so Home shows, but the records have not.
  expect(host.querySelector('.today-loading-skeleton')).toBeNull();
  expect(prCount()?.querySelector('.pending-value')).not.toBeNull();
  expect(prCount()?.textContent).toBe('Loading');
  expect(host.querySelector('.record-list.is-pending')).not.toBeNull();
  expect(host.textContent).not.toContain('Your next strength milestone will appear here.');

  await act(async () => records.answer([record('a')]));
  expect(prCount()?.querySelector('.pending-value')).toBeNull();
  expect(prCount()?.textContent).toBe('1');
  expect(host.querySelector('.record-list.is-pending')).toBeNull();
});

it('sizes the records placeholder like rows that show body weight, for anyone who logs it', async () => {
  const bodyweightLines = () =>
    host.querySelectorAll('.record-list.is-pending .record-bodyweight').length;
  vi.mocked(api.listPersonalRecords).mockReturnValue(held<PersonalRecord[]>().promise);

  // Check-ins still on their way: records may well show "at 80.4 kg BW", so keep two lines.
  const checkIns = held<BodyMeasurement[]>();
  vi.mocked(api.listBodyMeasurements).mockReturnValue(checkIns.promise);
  await open(await signedIn('rev-1'));
  expect(bodyweightLines()).toBe(3);

  await act(async () =>
    checkIns.answer([
      {
        id: 'm1',
        measurement_date: '2026-12-01',
        weight_kg: 80.4,
        body_fat_pct: null,
        notes: null,
        is_sample: false,
        created_at: '2026-12-01T08:00:00Z',
      },
    ]),
  );
  expect(bodyweightLines()).toBe(3);
});

it('sizes the records placeholder as one line for an account with no body weight', async () => {
  vi.mocked(api.listPersonalRecords).mockReturnValue(held<PersonalRecord[]>().promise);
  await open(await signedIn('rev-1'));

  expect(host.querySelector('.record-list.is-pending')).not.toBeNull();
  expect(host.querySelector('.record-list.is-pending .record-bodyweight')).toBeNull();
});

it('stops waiting for a figure once its read has failed', async () => {
  vi.mocked(api.listPersonalRecords).mockRejectedValue(new Error('Could not load records.'));
  await open(await signedIn('rev-1'));

  expect(host.querySelector('.today-loading-skeleton')).toBeNull();
  expect(prCount()?.querySelector('.pending-value')).toBeNull();
  expect(host.querySelector('.record-list.is-pending')).toBeNull();
});

// With the socket open the timed check runs every ten minutes, and a push is never repeated.
it('reads again for a revision pushed while it was busy reading an earlier one', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  socket.open = true;
  await open(await signedIn('rev-1'), 'progress');
  expect(api.listExercises).toHaveBeenCalledTimes(1);

  // Another device saves twice; the second arrives while the first is still being read.
  const reading = held<Exercise[]>();
  vi.mocked(api.listExercises).mockReturnValueOnce(reading.promise);
  await act(async () => publishTrainingRevision('rev-2'));
  expect(api.listExercises).toHaveBeenCalledTimes(2);
  await act(async () => publishTrainingRevision('rev-3'));
  await act(async () => reading.answer([exercise('Server press')]));

  vi.mocked(api.listExercises).mockResolvedValue([exercise('Newest press')]);
  vi.mocked(api.workoutRevision).mockClear();
  vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'rev-3' });
  await act(async () => vi.advanceTimersByTime(5_000));
  expect(host.textContent).toContain('Newest press');
  expect(api.rememberStartupData).toHaveBeenLastCalledWith('rev-3', localDate());

  // Settled: no further checks until the next push.
  await act(async () => vi.advanceTimersByTime(60_000));
  expect(api.workoutRevision).toHaveBeenCalledTimes(1);
});

it('soon asks again for what the server did not answer, though the socket is open', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  socket.open = true;
  await open(await signedIn('rev-1'), 'progress');
  vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'rev-2' });
  vi.mocked(api.listExercises).mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await act(async () => publishTrainingRevision('rev-2'));
  expect(host.textContent).toContain('Server press');

  vi.mocked(api.listExercises).mockResolvedValue([exercise('Newest press')]);
  await act(async () => vi.advanceTimersByTime(30_000));
  expect(host.textContent).toContain('Newest press');
});

/** An account that trains to a split, so any sentence for a new account is false for it. */
const trained = {
  ...dashboard,
  history: { total_workouts: 43, first_workout_date: '2026-10-05' },
  recommendation: {
    category: 'upper',
    session_name: 'Upper body',
    reason: 'Next in your split',
    split_name: 'Upper and lower',
    workout_type: DEFAULT_WORKOUT_TYPES.find((type) => type.id === 'upper'),
  },
  weekly_sets: {
    week_start: '2026-12-21',
    week_end: '2026-12-27',
    muscle_groups: [
      {
        muscle_group: 'Pectorals',
        raw_sets: 4,
        contributions: [{ workout_date: localDate(), set_credits: 4 }],
      },
    ],
  },
  cardio_goals: [
    { zone: 2, goal_minutes: 150, completed_minutes: 60, remaining_minutes: 90, complete: false },
  ],
} as unknown as DashboardData;
const checkIn: BodyMeasurement = {
  id: 'm1',
  measurement_date: '2026-12-01',
  weight_kg: 80.4,
  body_fat_pct: null,
  notes: null,
  is_sample: false,
  created_at: '2026-12-01T08:00:00Z',
};
/** Everything the app says only of an account with nothing in it yet. */
const EMPTY_ACCOUNT =
  /Log your first session|Set up split|Training days0|0 workouts logged|Your log is empty|0 check-ins|Your first check-in will appear here|No working sets logged yet|Not logged today|No check-ins|No exercises yet|Your next strength milestone|Set a weekly goal|Set a goal|to see which muscles are fresh/;
const readMocks = {
  dashboard: () => vi.mocked(api.dashboard),
  workouts: () => vi.mocked(api.listWorkouts),
  records: () => vi.mocked(api.listPersonalRecords),
  checkIns: () => vi.mocked(api.listBodyMeasurements),
  exercises: () => vi.mocked(api.listExercises),
};
/** The card for missing reads, on the screen open now. */
const problem = () =>
  [...host.querySelectorAll('.cached-tab-panel:not([hidden]) .pulse-card')].find(
    (card) => card.querySelector('button')?.textContent === 'Try again',
  );
const tryAgain = () => problem()!.querySelector('button')!;
const openTab = (label: string) =>
  click([...host.querySelectorAll('.app-tab')].find((tab) => tab.textContent === label)!);

function trainedAccount() {
  vi.mocked(api.dashboard).mockResolvedValue(trained);
  vi.mocked(api.listBodyMeasurements).mockResolvedValue([checkIn]);
  vi.mocked(api.listPersonalRecords).mockResolvedValue([record('a')]);
}

it.each([
  ['dashboard', 'dashboard', 'Could not load your training.'],
  ['dashboard', 'history', 'Could not load your training.'],
  ['workouts', 'dashboard', 'Could not load your workouts.'],
  ['workouts', 'history', 'Could not load your workouts.'],
  ['records', 'dashboard', 'Could not load your records.'],
  ['checkIns', 'dashboard', 'Could not load your check-ins.'],
  ['checkIns', 'body', 'Could not load your check-ins.'],
  ['exercises', 'progress', 'Could not load your exercises.'],
] as const)('says the %s could not be loaded on #%s, not that there is nothing', async (...row) => {
  const [read, section, message] = row;
  trainedAccount();
  // Every card Home has, also those a new account starts without.
  vi.mocked(api.getHomeLayout).mockResolvedValue({ ...defaultHomeLayout(), hidden: [] });
  readMocks[read]().mockRejectedValue(new Error('Request failed (500)'));
  await open(await signedIn('rev-1'), section);

  expect(problem()?.querySelector('[role="alert"]')?.textContent).toBe(message);
  expect(host.querySelector('.cached-tab-panel:not([hidden])')!.textContent).not.toMatch(
    EMPTY_ACCOUNT,
  );
  // The card says it, so no toast repeats the server's own words.
  expect(document.body.textContent).not.toContain('Request failed (500)');
});

it('says one thing on each tab when every read fails, and starts a workout all the same', async () => {
  for (const mock of Object.values(readMocks)) mock().mockRejectedValue(new Error('Failed'));
  vi.mocked(api.getHomeLayout).mockRejectedValue(new Error('Failed'));
  await open(await signedIn('rev-1'));

  for (const [tab, message] of [
    ['Home', 'Could not load your training data.'],
    ['Training', 'Could not load your training data.'],
    ['Body', 'Could not load your check-ins.'],
  ]) {
    await openTab(tab);
    const screen = host.querySelector('.cached-tab-panel:not([hidden])')!;
    expect(problem()?.querySelector('p')?.textContent).toBe(message);
    expect(screen.textContent!.match(/Try again/g)).toHaveLength(1);
    expect(screen.textContent).not.toContain('Could not load your saved layout');
    expect(screen.textContent).not.toMatch(EMPTY_ACCOUNT);
  }
  await openTab('Home');
  await click(host.querySelector('.next-session-actions button')!);
  expect(window.location.hash).toBe('#log');
});

it('tells an account that never trained what to do before its empty lists arrive', async () => {
  vi.mocked(api.dashboard).mockResolvedValue({
    ...trained,
    history: { total_workouts: 0, first_workout_date: null },
    recommendation: { ...trained.recommendation, split_name: null },
  } as unknown as DashboardData);
  vi.mocked(api.listWorkouts).mockReturnValue(held<TrackedWorkout[]>().promise);
  await open(await signedIn('rev-1'));
  expect(host.textContent).toContain('No previous session of this type yet.');
});

it('holds the place of "No previous session" on Home while the workouts are on their way', async () => {
  vi.mocked(api.dashboard).mockResolvedValue({
    ...trained,
    recommendation: { ...trained.recommendation, split_name: null },
  } as unknown as DashboardData);
  const workouts = held<TrackedWorkout[]>();
  vi.mocked(api.listWorkouts).mockReturnValue(workouts.promise);
  await open(await signedIn('rev-1'));
  const line = () => host.querySelector('.next-session-meta');
  expect(line()?.textContent).toContain('No previous session of this type yet.');
  expect(line()?.classList.contains('is-pending')).toBe(true);
  expect(line()?.getAttribute('aria-hidden')).toBe('true');
  await act(async () => workouts.answer([]));
  expect(line()?.classList.contains('is-pending')).toBe(false);
  expect(line()?.hasAttribute('aria-hidden')).toBe(false);
});

it.each([
  ['history', 'Training'],
  ['progress', 'Training'],
  ['body', 'Body'],
])('opens #%s behind an outline of %s, not of Home', async (section, title) => {
  vi.mocked(api.listExercises).mockReturnValue(held<Exercise[]>().promise);
  await open(await signedIn('rev-1'), section);
  const outline = host.querySelector('.today-loading-skeleton')!;
  expect(outline.querySelector('h1')?.textContent).toBe(title);
  expect(outline.classList.contains('today-screen')).toBe(false);
});

it('does not call the log empty under cardio saved without a workout', async () => {
  vi.mocked(api.dashboard).mockResolvedValue({
    ...dashboard,
    total_cardio_sessions: 1,
    cardio_dates_without_workout: [localDate()],
  } as unknown as DashboardData);
  await open(await signedIn('rev-1'));
  await openTab('Training');
  expect(host.textContent).toContain('1 cardio logged');
  expect(host.textContent).toContain('No workouts yet');
  expect(host.textContent).not.toContain('Your log is empty');
});

it('keeps an account with nothing in it as it was', async () => {
  await open(await signedIn('rev-1'));
  expect(problem()).toBeUndefined();
  expect(host.textContent).toContain('Set up split');
  expect(host.textContent).toContain('Log your first session');
  await openTab('Training');
  expect(host.textContent).toContain('0 workouts logged');
  expect(host.textContent).toContain('Your log is empty');
  await openTab('Body');
  expect(host.textContent).toContain('Your first check-in will appear here.');
});

it('shows this device\u2019s copies, not a problem, however early every read fails', async () => {
  for (const mock of Object.values(readMocks))
    mock().mockRejectedValue(new Error('Request failed (500)'));
  const copies = held<SavedStartupData | null>();
  vi.mocked(api.savedStartupData).mockReturnValue(copies.promise);
  vi.mocked(readDashboardCache).mockResolvedValue(trained);
  await open(await signedIn('rev-1'));
  // The copies are still being read, so whether anything is missing is not known yet.
  expect(problem()).toBeUndefined();

  await act(async () =>
    copies.answer({
      ...saved('Saved press'),
      personalRecords: [record('a')],
      measurements: [checkIn],
    }),
  );
  expect(problem()).toBeUndefined();
  expect(prCount()?.textContent).toBe('1');
  expect(host.textContent).toContain('Edit split');
  // Nothing on the screen says the reads failed, so the message still does.
  expect(document.body.textContent).toContain('Request failed (500)');
});

it('says a load is still going after ten seconds, and asks again', async () => {
  trainedAccount();
  vi.mocked(api.listWorkouts).mockReturnValue(held<TrackedWorkout[]>().promise);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  await open(await signedIn('rev-1'), 'history');
  expect(host.querySelector('.today-loading-skeleton')).not.toBeNull();

  await act(async () => vi.advanceTimersByTime(10_000));
  expect(host.querySelector('.today-loading-skeleton')).toBeNull();
  expect(problem()?.querySelector('[role="status"]')?.textContent).toBe(
    'Still loading your workouts\u2026',
  );
  expect(host.textContent).not.toMatch(EMPTY_ACCOUNT);

  const again = held<TrackedWorkout[]>();
  vi.mocked(api.listWorkouts).mockReturnValue(again.promise);
  tryAgain().focus();
  await click(tryAgain());
  await click(tryAgain());
  // Pressed twice, asked once more.
  expect(api.listWorkouts).toHaveBeenCalledTimes(2);
  expect(problem()?.textContent).toContain('Loading your workouts again\u2026');
  // Pressing it with the keyboard leaves the focus where it was.
  expect(document.activeElement).toBe(tryAgain());
  // The calendar is there, so the card goes above it, where it is seen without scrolling.
  expect(
    problem()!.compareDocumentPosition(host.querySelector('.history-calendar-panel')!) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();

  await act(async () => again.answer([]));
  expect(problem()).toBeUndefined();
  expect(host.textContent).toContain('43 workouts logged');
});

it.each(['dashboard', 'workouts'] as const)(
  'keeps a planned start waiting for the %s, however slow, but not an empty one',
  async (read) => {
    const slow = held<never>();
    readMocks[read]().mockReturnValue(slow.promise);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await open(await signedIn('rev-1'));
    await chooseStart('Cardio');
    await act(async () => vi.advanceTimersByTime(60_000));
    expect(window.location.hash).toBe('#dashboard');
    expect(waitingNotice()).toContain('Getting your latest training');

    await act(async () => slow.answer((read === 'dashboard' ? trained : []) as never));
    expect(window.location.hash).toBe('#log');
    expect(waitingNotice()).not.toContain('Getting your latest training');
  },
);

it('starts an empty workout at once from a Home that is still loading', async () => {
  vi.mocked(api.listWorkouts).mockReturnValue(held<TrackedWorkout[]>().promise);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  await open(await signedIn('rev-1'));
  await act(async () => vi.advanceTimersByTime(10_000));
  await chooseStart('Empty');
  expect(window.location.hash).toBe('#log');
});

it('lets a planned start go ahead of a slow read it does not use', async () => {
  vi.mocked(api.listPersonalRecords).mockReturnValue(held<PersonalRecord[]>().promise);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  await open(await signedIn('rev-1'));
  await chooseStart('Cardio');
  expect(window.location.hash).toBe('#dashboard');
  await act(async () => vi.advanceTimersByTime(10_000));
  expect(window.location.hash).toBe('#log');
});

it('plans nothing from saved copies the server has yet to answer for, however slow it is', async () => {
  vi.mocked(api.savedStartupData).mockResolvedValue(saved('Saved press'));
  vi.mocked(readDashboardCache).mockResolvedValue(trained);
  vi.mocked(api.workoutRevision).mockReturnValue(held<{ revision: string }>().promise);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  await open(await signedIn(null));
  await chooseStart('Cardio');
  await act(async () => vi.advanceTimersByTime(60_000));
  expect(window.location.hash).toBe('#dashboard');
});

it('starts from what there is when the workouts fail, and waits while they are tried again', async () => {
  trainedAccount();
  vi.mocked(api.listWorkouts).mockRejectedValueOnce(new Error('Failed'));
  await open(await signedIn('rev-1'));
  const again = held<TrackedWorkout[]>();
  vi.mocked(api.listWorkouts).mockReturnValue(again.promise);
  await click(tryAgain());
  await chooseStart('Cardio');
  expect(window.location.hash).toBe('#dashboard');

  await act(async () => again.answer([]));
  expect(window.location.hash).toBe('#log');
});

it('does not ask for a weight goal on Body before it knows there is none', async () => {
  const goals = held<BodyWeightGoal[]>();
  vi.spyOn(api, 'listBodyWeightGoals').mockReturnValue(goals.promise);
  await open(await signedIn('rev-1'), 'body');
  const actions = () => host.querySelector('.body-reference-actions')!.textContent;
  expect(actions()).toContain('New goal');
  await act(async () => goals.answer([]));
  expect(actions()).toContain('Set a goal');
});

it('clears the problem when a try again answers', async () => {
  trainedAccount();
  vi.mocked(api.listPersonalRecords).mockRejectedValueOnce(new Error('Failed'));
  await open(await signedIn('rev-1'));
  expect(problem()?.textContent).toContain('Could not load your records.');
  expect(prCount()?.textContent).toBe('\u2013');

  await click(tryAgain());
  expect(problem()).toBeUndefined();
  expect(prCount()?.textContent).toBe('1');
});
