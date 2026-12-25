// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { publishTrainingRevision } from './presence';
import { reportSavedDataUsed } from './connectionStatus';
import { api, type OpeningRead, type OpeningReads, type SavedStartupData } from './api';
import { defaultHomeLayout } from './homeLayout';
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
  DashboardData,
  Exercise,
  PersonalRecord,
  TrackedWorkout,
  User,
  WorkoutRecommendation,
} from './types';
import { UserContext, type UserSession } from './userContext';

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
        <App />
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
  expect(api.listWorkouts).toHaveBeenCalledExactlyOnceWith(expect.any(String), 'rev-1');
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
  expect(api.listWorkouts).toHaveBeenCalledExactlyOnceWith(expect.any(String), 'asked');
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
  expect(api.listWorkouts).toHaveBeenCalledExactlyOnceWith(expect.any(String), 'rev-1');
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
