// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, OLDER_COPY_AFTER_MS, SAVED_COPY_AFTER_MS } from './api';
import { forgetAnswers } from './confirmedAnswers';
import {
  isSavedCopy,
  isUsingSavedData,
  resetConnectionStatus,
  setConnectionCheck,
} from './connectionStatus';
import { LAST_USER_KEY } from './deviceAccount';
import { clearOffline, readOffline, replaceOfflineBackend } from './offlineStore';
import { changeSavedExercise } from './savedCopyChange';
import { savedExerciseChange } from './savedExercise';
import type { Exercise, TrackedWorkout } from './types';
import { readWorkoutCache } from './workoutCache';

// After a save the server confirmed, a slow line never brings back the numbers from before it.

const ACCOUNT = 'sample-account';
const EXERCISES = 'response:/api/exercises';
const before = [{ id: 'bench', name: 'Bench' }] as Exercise[];
const after = [{ id: 'bench', name: 'Bench press' }] as Exercise[];
const session = { id: 'one', workout_date: '2026-10-18', movements: [] };
const START = Date.parse('2026-10-20T10:00:00Z');

let values: Map<string, unknown>;
let etag: string | null;
let server: { exercises: Exercise[]; revision: string; workouts: unknown[] };
/** Requests the server does not answer until `answerHeld()`. */
let held: { path: string; answer: () => void; lose: () => void }[];
let holding: boolean;

function respond(path: string, init?: RequestInit): Response {
  const json = (body: unknown, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { headers });
  if (init?.method === 'PATCH') return json(server.exercises[0]);
  if (init?.method) return json({});
  if (path.startsWith('/api/workouts/revision')) return json({ revision: server.revision });
  if (path.startsWith('/api/workouts/snapshot'))
    return json({ revision: null, workouts: server.workouts });
  if (etag && new Headers(init?.headers).get('If-None-Match') === etag)
    return new Response(null, { status: 304, headers: { ETag: etag } });
  return json(server.exercises, etag ? { ETag: etag } : {});
}

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = String(input);
  if (holding && !init?.method)
    await new Promise<void>((resolve, reject) =>
      held.push({
        path,
        answer: resolve,
        lose: () => reject(new TypeError('Failed to fetch')),
      }),
    );
  return respond(path, init);
});
const asked = (path: string) =>
  fetchMock.mock.calls.filter(([url]) => String(url).startsWith(path)).length;
/** Moves the clock on, and lets reads and writes of the copies on this device finish. */
const pass = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms);
  await realPause();
};
/** Each round takes as long as opening one copy does here, however busy the machine is. */
async function realPause() {
  for (let round = 0; round < 5; round++) {
    await readOffline(EXERCISES, ACCOUNT);
    await new Promise<void>((resolve) => realSetTimeout(resolve, 4));
  }
}
const realSetTimeout = globalThis.setTimeout;
/** What a read has answered so far. */
function watch<T>(read: Promise<T>) {
  const seen: { value?: T } = {};
  read.then((value) => (seen.value = value)).catch(() => undefined);
  return seen;
}
async function renameExercise() {
  server.exercises = after;
  if (etag) etag = 'W/"two"';
  await api.updateExercise('bench', { name: 'Bench press' } as never);
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: START });
  values = new Map();
  replaceOfflineBackend({
    get: async (key) => values.get(key),
    put: async (key, value) => void values.set(key, value),
    delete: async (keys) => keys.forEach((key) => values.delete(key)),
    clear: async () => values.clear(),
    update: async (key, change) => {
      const next = change(values.get(key));
      if (next) values.set(key, next);
    },
  });
  etag = null;
  server = { exercises: before, revision: 'rev-1', workouts: [session] };
  held = [];
  holding = false;
  forgetAnswers();
  localStorage.clear();
  localStorage.setItem(LAST_USER_KEY, JSON.stringify({ id: ACCOUNT, display_name: 'Sample' }));
  resetConnectionStatus();
  setConnectionCheck(async () => true);
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
  // The copy a member has from earlier.
  await api.listExercises();
  await vi.waitFor(async () => expect(await readOffline(EXERCISES, ACCOUNT)).toBeTruthy());
  await pass(60_000);
});

afterEach(async () => {
  held.forEach(({ lose }) => lose());
  await clearOffline();
  setConnectionCheck();
  resetConnectionStatus();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('waits for the server after a save, instead of answering from the copy from before it', async () => {
  await renameExercise();
  await pass(1000);
  holding = true;
  const read = watch(api.listExercises());
  await pass(SAVED_COPY_AFTER_MS + 6000);
  expect(read.value).toBeUndefined();
  held[0].answer();
  await pass(0);
  expect(read.value).toEqual(after);
  expect(isSavedCopy(read.value)).toBe(false);
  // Asked for once: waiting longer never downloads anything twice.
  expect(asked('/api/exercises')).toBe(3);
});

it('answers from the copy in the end, so a line that hangs never loads for ever', async () => {
  await renameExercise();
  await pass(1000);
  holding = true;
  const read = watch(api.listExercises());
  await pass(SAVED_COPY_AFTER_MS);
  expect(read.value).toBeUndefined();
  await pass(OLDER_COPY_AFTER_MS - SAVED_COPY_AFTER_MS);
  expect(read.value).toEqual(before);
  expect(isSavedCopy(read.value)).toBe(true);
});

it('opens the copy at once without a connection, or when the server cannot be reached', async () => {
  await renameExercise();
  await pass(1000);
  holding = true;
  const read = watch(api.listExercises());
  await pass(100);
  held[0].lose();
  await pass(0);
  expect(read.value).toEqual(before);

  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const offline = watch(api.listExercises());
  await pass(0);
  expect(offline.value).toEqual(before);
  vi.restoreAllMocks();
});

it('does not take the older copy at once while saved data is on screen', async () => {
  await renameExercise();
  await pass(1000);
  // Another read had to use its copy meanwhile.
  holding = true;
  const first = watch(api.listExercises());
  await pass(100);
  held.pop()!.lose();
  await pass(0);
  expect(first.value).toEqual(before);
  expect(isUsingSavedData()).toBe(true);
  const read = watch(api.listExercises());
  await pass(SAVED_COPY_AFTER_MS);
  expect(read.value).toBeUndefined();
  held.pop()!.answer();
  await pass(0);
  expect(read.value).toEqual(after);
});

it('uses the copy after a few seconds again once the server was asked since the save', async () => {
  await renameExercise();
  await pass(1000);
  await api.listExercises();
  await pass(1000);
  holding = true;
  const read = watch(api.listExercises());
  await pass(SAVED_COPY_AFTER_MS);
  expect(read.value).toEqual(after);
});

it('counts a "not modified" answer as asked, although nothing is downloaded or saved again', async () => {
  etag = 'W/"one"';
  await api.listExercises();
  await pass(1000);
  // A change that leaves the exercises as they are.
  await api.updateTrainingPreferences({} as never);
  await pass(1000);
  await api.listExercises();
  await pass(1000);
  holding = true;
  const read = watch(api.listExercises());
  await pass(SAVED_COPY_AFTER_MS);
  expect(read.value).toEqual(before);
});

it('does not trust an answer asked for before the save, although it came after it', async () => {
  holding = true;
  const early = watch(api.listExercises());
  await pass(500);
  await renameExercise();
  server.exercises = before;
  await pass(500);
  held.shift()!.answer();
  await pass(0);
  expect(early.value).toEqual(before);
  const read = watch(api.listExercises());
  await pass(SAVED_COPY_AFTER_MS);
  expect(read.value).toBeUndefined();
});

it('does not count a live workout’s draft as a save', async () => {
  await api.syncActiveWorkout({} as never);
  await pass(1000);
  holding = true;
  const read = watch(api.listExercises());
  await pass(SAVED_COPY_AFTER_MS);
  expect(read.value).toEqual(before);
});

it('keeps the workouts from before a save back too, also at a revision asked for before it', async () => {
  await api.listWorkouts('2026-10-01');
  await pass(1000);
  const { revision } = await api.workoutRevision();
  await pass(1000);
  await api.deleteWorkout('one');
  server = { ...server, revision: 'rev-2', workouts: [] };
  await pass(1000);
  // A read that still goes by the earlier revision does not make the copy any newer.
  await api.listWorkouts('2026-10-01', revision);
  await pass(1000);
  holding = true;
  const read = watch(api.listWorkouts('2026-10-01'));
  await pass(SAVED_COPY_AFTER_MS + 1000);
  expect(read.value).toBeUndefined();
  for (let i = 0; i < 2; i++) {
    held.pop()!.answer();
    await pass(0);
  }
  expect(read.value).toEqual([]);
});

it('uses the workouts again after a few seconds once the server confirmed their revision', async () => {
  await api.listWorkouts('2026-10-01');
  await pass(1000);
  await api.updateTrainingPreferences({} as never);
  await pass(1000);
  const { revision } = await api.workoutRevision();
  await api.listWorkouts('2026-10-01', revision);
  await pass(1000);
  holding = true;
  const read = watch(api.listWorkouts('2026-10-01'));
  await pass(SAVED_COPY_AFTER_MS);
  expect(read.value).toEqual([session]);
});

it('puts a merged exercise into the copies, which stay as old as they were', async () => {
  const old = { id: 'old', name: 'Old press' } as Exercise;
  server.exercises = [...before, old];
  server.workouts = [{ ...session, movements: [{ id: 'm', exercise: old, sets: [] }] }];
  await api.listExercises();
  await api.listWorkouts('2026-10-01');
  await pass(1000);
  await api.mergeExercise('old', 'bench');
  await changeSavedExercise(savedExerciseChange(after[0], 'old'));
  holding = true;
  const read = watch(api.listExercises());
  await pass(SAVED_COPY_AFTER_MS);
  // Not the server's answer, so the read still waits for that.
  expect(read.value).toBeUndefined();
  held.pop()!.lose();
  await pass(0);
  expect(read.value).toEqual(after);
  const saved = (await readWorkoutCache())?.workouts as TrackedWorkout[];
  expect(saved[0].movements[0].exercise).toEqual(after[0]);
});

it('keeps the answer that was asked for last, in whatever order the answers come', async () => {
  // Without a label, as from an older server, the copy on this device is all there is.
  holding = true;
  const first = watch(api.listExercises());
  await pass(1000);
  server.exercises = after;
  const second = watch(api.listExercises());
  await pass(100);
  held[1].answer();
  await pass(0);
  expect(second.value).toEqual(after);
  server.exercises = before;
  held[0].answer();
  await pass(0);
  expect(first.value).toEqual(before);
  expect((await readOffline(EXERCISES, ACCOUNT))?.value).toEqual(after);
  // A clock that was put back since does not keep the copy as it is for ever.
  holding = false;
  server.exercises = [...after, { id: 'squat', name: 'Squat' } as Exercise];
  vi.setSystemTime(START - 3_600_000);
  await api.listExercises();
  await pass(0);
  expect((await readOffline(EXERCISES, ACCOUNT))?.value).toHaveLength(2);
});

it('leaves a newer copy alone when a change here is put into an older one', async () => {
  const old = { id: 'old', name: 'Old press' } as Exercise;
  server.exercises = [...before, old];
  await api.listExercises();
  await pass(1000);
  // The server's own answer lands while the change is being put into the copy it replaces.
  const changing = changeSavedExercise(savedExerciseChange(before[0], 'old'));
  server.exercises = [...after, { id: 'squat', name: 'Squat' } as Exercise];
  await api.listExercises();
  await changing;
  await pass(0);
  expect((await readOffline<Exercise[]>(EXERCISES, ACCOUNT))?.value.map(({ id }) => id)).toEqual([
    'bench',
    'squat',
  ]);
});
