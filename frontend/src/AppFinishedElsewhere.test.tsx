// @vitest-environment jsdom
import { act } from 'react';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { ACTIVE_WORKOUT_SYNC_KEY } from './activeWorkoutEvents';
import { ApiError, api } from './api';
import { addFinishedWorkout } from './finishedWorkoutQueue';
import { SharedWorkoutServer } from './sharedWorkoutTestServer';
import { createToastRoot } from './toastTestUtils';
import type { DashboardData, Exercise, TrackedWorkout, User, WorkoutInput } from './types';
import { UserContext, type UserSession } from './userContext';
import {
  ACTIVE_WORKOUT_DRAFT_KEY,
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
} from './workoutDraft';
import { readStoredRestTimer, writeStoredRestTimer } from './liveRestTimer';
import type { ActiveWorkoutDraft } from './workoutDraft';
import { localDate } from './utils';
import { createWorkoutSet } from './workoutSets';

// Another device finishes the workout while this one, offline, has logged more in it. The whole
// app runs here, against a stand-in server: what the app itself clears counts as well as the sync.

vi.mock('./workoutCache', () => ({
  readDashboardCache: vi.fn().mockResolvedValue(null),
  writeDashboardCache: vi.fn().mockResolvedValue(undefined),
  readWorkoutCache: vi.fn().mockResolvedValue(null),
  writeWorkoutCache: vi.fn().mockResolvedValue(undefined),
  clearWorkoutCache: vi.fn().mockResolvedValue(undefined),
}));

const SESSION = '6b0e4a8c-3f1d-4e2a-9c5b-7d8e9f0a1b2c';
const AGAIN = 'c1d2e3f4-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
const user = { id: 'me', username: 'me', display_name: 'Me', is_admin: false } as User;
const bench = {
  id: 'bench',
  name: 'Bench press',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest',
  equipment: 'Barbell',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
} as Exercise;

/** The workout with one ticked set per entry of `reps`. */
function workout(reps: number[]): ActiveWorkoutDraft {
  const startedAt = Date.now() - 600_000;
  return {
    version: 1,
    clientSessionId: SESSION,
    startedAt,
    updatedAt: startedAt + reps.length,
    lastActiveAt: startedAt,
    inactiveFinishAt: startedAt + 3 * 60 * 60 * 1000,
    name: 'Push day',
    workoutDate: '2026-12-24',
    category: 'push',
    notes: '',
    movements: [
      {
        key: 'bench',
        exerciseId: 'bench',
        notes: '',
        machinePhotoIds: [],
        supersetKey: null,
        sets: reps.map((count, index) => ({
          ...createWorkoutSet('strength'),
          ...{ set_type: 'normal' as const, warmup: false },
          key: `set-${index}`,
          reps: count,
          weight_kg: 80,
          completed: true,
        })),
      },
    ],
  };
}

const saved: TrackedWorkout[] = [];
let server: SharedWorkoutServer;
let root: Root;
let container: HTMLElement;

/** Saves what a device finished, as POST /api/workouts does. */
function save(payload: WorkoutInput): TrackedWorkout {
  const session = payload.client_session_id!;
  const known = saved.find((item) => item.client_session_id === session);
  if (!server.finish(session, payload, payload.movements.map((item) => item.sets) as never))
    throw new ApiError(
      'This workout was already saved on another device. Your different version is kept on this device for review.',
      'active_workout_changed',
      409,
    );
  if (known) return known;
  const item = {
    ...payload,
    id: `saved-${saved.length + 1}`,
    client_session_id: session,
    is_sample: false,
    revision: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    movements: payload.movements.map((movement, index) => ({
      id: `movement-${index}`,
      order_index: index,
      notes: movement.notes,
      exercise: bench,
      machine_photos: [],
      superset_group_id: null,
      superset_name: null,
      sets: movement.sets.map((set, at) => ({ ...set, id: `s${at}`, order_index: at })),
    })),
  } as unknown as TrackedWorkout;
  saved.unshift(item);
  return item;
}

const payloadOf = (draft: ActiveWorkoutDraft, fields: Partial<WorkoutInput>) =>
  ({
    client_session_id: draft.clientSessionId,
    active_workout_session_id: draft.clientSessionId,
    ...fields,
    name: draft.name,
    workout_date: draft.workoutDate,
    category: draft.category,
    notes: null,
    duration_minutes: 10,
    start_time: null,
    end_time: null,
    movements: draft.movements.map((movement) => ({
      exercise_id: movement.exerciseId,
      notes: null,
      machine_photo_ids: [],
      sets: movement.sets,
    })),
  }) as unknown as WorkoutInput;

const repsOf = (item: { movements: { sets: { reps: number | null }[] }[] } | null | undefined) =>
  item?.movements.flatMap((movement) => movement.sets.map((set) => set.reps));

async function open() {
  await act(async () =>
    root.render(
      <UserContext.Provider value={{ user } as unknown as UserSession}>
        <App />
      </UserContext.Provider>,
    ),
  );
  await settle();
}
/** Lets the requests and the app's own timers of the next seconds run. */
async function settle(ms = 5000) {
  await act(async () => vi.advanceTimersByTimeAsync(ms));
}
const button = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (item) => item.textContent === text,
  );
async function tap(text: string) {
  const target = button(text);
  expect(target, `button ${text}`).toBeDefined();
  await act(async () => target!.click());
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  localStorage.clear();
  document.documentElement.setAttribute('data-reduce-motion', '');
  window.history.replaceState(null, '', '#dashboard');
  saved.length = 0;
  server = new SharedWorkoutServer({ revision: 5, draft: workout([8]) });
  // The app also asks for things that have nothing to do with this.
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 404 }));
  vi.spyOn(api, 'workoutRevision').mockImplementation(async () => ({
    revision: `r${saved.length}`,
  }));
  vi.spyOn(api, 'dashboard').mockResolvedValue({
    recommendation: null,
  } as unknown as DashboardData);
  vi.spyOn(api, 'listExercises').mockResolvedValue([bench]);
  vi.spyOn(api, 'listWorkouts').mockImplementation(async () => [...saved]);
  vi.spyOn(api, 'listBodyMeasurements').mockResolvedValue([]);
  vi.spyOn(api, 'listPersonalRecords').mockResolvedValue([]);
  vi.spyOn(api, 'getWorkoutTypeColors').mockResolvedValue({} as never);
  vi.spyOn(api, 'activeWorkout').mockImplementation(async () => server.read());
  vi.spyOn(api, 'syncActiveWorkout').mockImplementation(async (change) => server.put(change));
  vi.spyOn(api, 'createWorkout').mockImplementation(async (payload) => save(payload));
  // This device last agreed the workout with one set, and logged two more without a connection.
  localStorage.setItem(
    ACTIVE_WORKOUT_SYNC_KEY,
    JSON.stringify({ userId: user.id, base: server.read() }),
  );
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
  document.documentElement.removeAttribute('data-reduce-motion');
});

/** The other device finishes the workout with `reps`. */
const finishedElsewhere = (reps: number[]) =>
  save(payloadOf(workout(reps), { active_workout_revision: server.read().revision }));

it('asks about sets logged offline when another device finished the workout, and keeps them', async () => {
  finishedElsewhere([8]);
  writeActiveWorkoutDraft(workout([8, 9, 10]));
  await open();
  expect(api.listWorkouts).toHaveBeenCalled();
  expect(repsOf(readActiveWorkoutDraft())).toEqual([8, 9, 10]);
  // The question names what the finished workout lacks, and only that.
  const question = document.querySelector('.workout-sync-dialog')!.textContent!;
  expect(question.replace(/\u00a0/g, ' ')).toMatch(
    /Bench pressOnly on this deviceSet 2: 80 kg × 9 reps ✓.*\nSet 3: 80 kg × 10 reps ✓/,
  );
  expect(question).not.toContain('8 reps');
  await tap('Keep this device');
  expect(repsOf(readActiveWorkoutDraft())).toEqual([8, 9, 10]);
  expect(repsOf(server.read().draft)).toEqual([8, 9, 10]);
  expect(readActiveWorkoutDraft()?.clientSessionId).not.toBe(SESSION);
  expect(saved.map(repsOf)).toEqual([[8]]);
});

it('keeps the running rest when the person keeps this device', async () => {
  finishedElsewhere([8]);
  const draft = { ...workout([8, 9, 10]), workoutDate: localDate() };
  writeActiveWorkoutDraft(draft);
  writeStoredRestTimer({
    sessionId: draft.clientSessionId!,
    startedAt: draft.startedAt,
    movementKey: 'bench',
    totalSeconds: 180,
    timer: { id: 'rest-1', endsAt: Date.now() + 180_000, pausedLeft: null },
    doneAt: null,
  });
  await open();
  await tap('Keep this device');
  await act(async () => {
    window.location.hash = '#log';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  await settle();
  expect(document.querySelector('.rest-pill [role="timer"]')?.textContent).toMatch(/^2:[345]\d$/);
  expect(readStoredRestTimer()).toMatchObject({
    sessionId: readActiveWorkoutDraft()!.clientSessionId,
    timer: { id: 'rest-1' },
  });
});

it('drops them when the person chooses the other device', async () => {
  finishedElsewhere([8]);
  writeActiveWorkoutDraft(workout([8, 9, 10]));
  await open();
  await tap('Use other device');
  expect(readActiveWorkoutDraft()).toBeNull();
  expect(button('Keep this device')).toBeUndefined();
});

it('compares a workout opened again with the saved one it replaces', async () => {
  const item = finishedElsewhere([8]);
  const again = { ...workout([8]), clientSessionId: AGAIN, resumingWorkoutId: item.id };
  const resumed = { ...again, resumingWorkoutRevision: 1 };
  // The other device opened it too, added a set and finished: the server's copy is gone.
  server = new SharedWorkoutServer({ revision: 9, draft: null });
  localStorage.setItem(
    ACTIVE_WORKOUT_SYNC_KEY,
    JSON.stringify({ userId: user.id, base: { revision: 7, draft: resumed } }),
  );
  const sets = workout([8, 12]).movements[0].sets;
  saved[0] = {
    ...item,
    revision: 2,
    movements: [{ ...item.movements[0], sets }],
  } as unknown as TrackedWorkout;
  writeActiveWorkoutDraft({ ...resumed, movements: workout([8, 9]).movements });
  await open();
  const question = document
    .querySelector('.workout-sync-dialog')!
    .textContent!.replace(/\u00a0/g, ' ');
  expect(question).toMatch(/This deviceSet 2: 80 kg × 9.*Saved workoutSet 2: 80 kg × 12/);
  expect(question).toContain('replaces the saved workout and deletes what only that one has');
  expect(question).not.toMatch(/separate|twice/);
  await tap('Keep this device');
  // It still belongs to the saved workout, so finishing it replaces that one.
  expect(readActiveWorkoutDraft()).toMatchObject({ resumingWorkoutId: item.id });
  expect(repsOf(readActiveWorkoutDraft())).toEqual([8, 9]);
});

it('ends the workout here without asking when the saved one holds everything', async () => {
  finishedElsewhere([8, 9]);
  writeActiveWorkoutDraft(workout([8, 9]));
  await open();
  await settle(60_000);
  expect(readActiveWorkoutDraft()).toBeNull();
  expect(button('Keep this device')).toBeUndefined();
});

/** The question comes up at any moment from now on, if only for one. */
function watchForQuestion() {
  const seen: string[] = [];
  const observer = new MutationObserver(() => {
    const text = document.querySelector('.workout-sync-dialog, .workout-sync-reopen')?.textContent;
    if (text) seen.push(text);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  return seen;
}

/** Holds back the list of workouts until `deliver`, as on a slow connection. */
function slowWorkouts() {
  let deliver = () => undefined as void;
  const ready = new Promise<void>((resolve) => (deliver = resolve));
  vi.mocked(api.listWorkouts).mockImplementation(async () => {
    await ready;
    return [...saved];
  });
  return () => deliver();
}

it('waits for the finished workout and never asks when it holds everything', async () => {
  const seen = watchForQuestion();
  writeActiveWorkoutDraft(workout([8, 9]));
  const deliver = slowWorkouts();
  finishedElsewhere([8, 9]);
  await act(async () =>
    root.render(
      <UserContext.Provider value={{ user } as unknown as UserSession}>
        <App />
      </UserContext.Provider>,
    ),
  );
  await settle(10_000);
  expect(repsOf(readActiveWorkoutDraft())).toEqual([8, 9]);
  deliver();
  await settle(60_000);
  expect(readActiveWorkoutDraft()).toBeNull();
  expect(seen).toEqual([]);
});

it('asks no sooner when the other device finishes while the app is open', async () => {
  const seen = watchForQuestion();
  writeActiveWorkoutDraft(workout([8]));
  await open();
  await settle();
  const offline = async () => Promise.reject(new TypeError('Failed to fetch'));
  vi.mocked(api.activeWorkout).mockImplementation(offline);
  vi.mocked(api.syncActiveWorkout).mockImplementation(offline);
  writeActiveWorkoutDraft(workout([8, 9]));
  await settle();
  const deliver = slowWorkouts();
  server.put({
    ...{ revision: server.read().revision, base: server.read().draft, draft: workout([8, 9]) },
    save: { device: 'other', number: 1 },
  });
  finishedElsewhere([8, 9]);
  vi.mocked(api.activeWorkout).mockImplementation(async () => server.read());
  vi.mocked(api.syncActiveWorkout).mockImplementation(async (change) => server.put(change));
  await act(async () => window.dispatchEvent(new Event('online')));
  await settle(3000);
  expect(repsOf(readActiveWorkoutDraft())).toEqual([8, 9]);
  deliver();
  await settle(60_000);
  expect(readActiveWorkoutDraft()).toBeNull();
  expect(seen).toEqual([]);
});

it('asks without the finished workout when that takes too long', async () => {
  writeActiveWorkoutDraft(workout([8, 9]));
  const deliver = slowWorkouts();
  finishedElsewhere([8]);
  await open();
  expect(document.querySelector('.workout-sync-dialog')).toBeNull();
  await settle(15_000);
  expect(document.querySelector('.workout-sync-dialog')?.textContent).toContain('ended elsewhere');
  deliver();
  await settle();
  expect(document.querySelector('.workout-sync-dialog')?.textContent).toContain(
    'finished elsewhere',
  );
});

it('opens a different finished version for review with its own sets', async () => {
  finishedElsewhere([8]);
  const draft = { ...workout([8, 9, 10]), workoutDate: localDate() };
  const payload = payloadOf(draft, { active_workout_revision: 5 });
  const pendingSave = { userId: user.id, workoutId: null, finishedAt: Date.now(), payload };
  expect(addFinishedWorkout({ ...draft, pendingSave })).toBe(true);
  await open();
  await tap('Review workout');
  expect(repsOf(readActiveWorkoutDraft())).toEqual([8, 9, 10]);
  await tap('Keep this device');
  expect(repsOf(readActiveWorkoutDraft())).toEqual([8, 9, 10]);
  expect(repsOf(server.read().draft)).toEqual([8, 9, 10]);
});

it('follows the answer given in a second tab', async () => {
  finishedElsewhere([8]);
  writeActiveWorkoutDraft(workout([8, 9, 10]));
  await open();
  expect(button('Keep this device')).toBeDefined();
  // The other tab keeps the workout as a new one, sends it and stores it for both.
  const kept = { ...workout([8, 9, 10]), clientSessionId: '0b54a1c6-5d0c-4d5e-8c5e-3f0d7b1f2a11' };
  const save = { device: 'other tab', number: 1 };
  const { revision } = server.read();
  expect(server.put({ revision, base: null, draft: kept, save }).conflict).toBe(false);
  localStorage.setItem(
    ACTIVE_WORKOUT_SYNC_KEY,
    JSON.stringify({ userId: user.id, base: server.read() }),
  );
  localStorage.setItem(ACTIVE_WORKOUT_DRAFT_KEY, JSON.stringify(kept));
  await act(async () =>
    window.dispatchEvent(new StorageEvent('storage', { key: ACTIVE_WORKOUT_DRAFT_KEY })),
  );
  await settle(60_000);
  expect(button('Keep this device')).toBeUndefined();
  expect(repsOf(readActiveWorkoutDraft())).toEqual([8, 9, 10]);
  expect(repsOf(server.read().draft)).toEqual([8, 9, 10]);
});

it('preserves a local machine assignment when another device finishes the same reps', async () => {
  finishedElsewhere([8]);
  const local = workout([8]);
  const machine = '0fb64377-7f44-40b9-a481-099dae63b973';
  const movement = local.movements[0];
  movement.machinePhotoIds = [machine];
  movement.machineSettings = [{ name: 'Seat', value: '4' }];
  movement.sets[0].machine_photo_id = machine;
  writeActiveWorkoutDraft(local);
  const recorded = () => readActiveWorkoutDraft()?.movements[0];
  expect(recorded()?.sets[0].machine_photo_id).toBe(machine);
  await open();
  await settle(60_000);
  expect(recorded()?.sets[0].machine_photo_id).toBe(machine);
  expect(recorded()?.machineSettings).toEqual(movement.machineSettings);
  expect(button('Keep this device')).toBeDefined();
});

it('ends the workout here without asking when the same machine was recorded another way there', async () => {
  const machine = '0fb64377-7f44-40b9-a481-099dae63b973';
  const there = workout([8]);
  there.movements[0].sets[0].machine_photo_id = machine;
  save(payloadOf(there, { active_workout_revision: server.read().revision }));
  const local = workout([8]);
  local.movements[0].machinePhotoIds = [machine];
  writeActiveWorkoutDraft(local);
  await open();
  await settle(60_000);
  expect(readActiveWorkoutDraft()).toBeNull();
  expect(button('Keep this device')).toBeUndefined();
});
