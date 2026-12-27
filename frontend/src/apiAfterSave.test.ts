// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, SAVED_COPY_AFTER_MS } from './api';
import { forgetAnswers } from './confirmedAnswers';
import { isSavedCopy, resetConnectionStatus, setConnectionCheck } from './connectionStatus';
import { LAST_USER_KEY } from './deviceAccount';
import { clearOffline, readOffline, replaceOfflineBackend, writeOffline } from './offlineStore';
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
let holdingSaves: boolean;

function respond(path: string, init?: RequestInit): Response {
  const json = (body: unknown, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { headers });
  if (init?.method === 'PATCH' || path.endsWith('/merge')) return json(server.exercises[0]);
  if (path === '/api/body-weight-goals')
    return json(init?.method ? { id: 'new', active: true } : [{ id: 'old', active: true }]);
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
  if (init?.method ? holdingSaves : holding)
    await new Promise<void>((resolve, reject) =>
      held.push({
        path,
        answer: resolve,
        lose: () => reject(new TypeError('Failed to fetch')),
      }),
    );
  return respond(path, init);
});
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
  holdingSaves = false;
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

it('shows what was saved on a slow line, after no more than the usual wait', async () => {
  await renameExercise();
  await pass(1000);
  holding = true;
  const read = watch(api.listExercises());
  await pass(SAVED_COPY_AFTER_MS);
  expect(read.value).toEqual(after);
  // Still this device's copy, so the server's own answer is asked for again.
  expect(isSavedCopy(read.value)).toBe(true);
});

it('opens every other copy as fast as before the save when the server stops answering', async () => {
  await api.updateTrainingPreferences({} as never);
  await pass(1000);
  holding = true;
  const read = watch(api.listExercises());
  await pass(SAVED_COPY_AFTER_MS);
  expect(read.value).toEqual(before);
  // Later reads use their copy at once, until something answers.
  const next = watch(api.listExercises());
  await pass(0);
  expect(next.value).toEqual(before);
});

it('has the save in the copy that opens without a connection', async () => {
  await renameExercise();
  await pass(0);
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const offline = watch(api.listExercises());
  await pass(0);
  expect(offline.value).toEqual(after);
  vi.restoreAllMocks();
});

it('puts the save into an answer that was asked for before it', async () => {
  holding = true;
  const early = watch(api.listExercises());
  await pass(500);
  await renameExercise();
  server.exercises = before;
  await pass(500);
  held.shift()!.answer();
  await pass(0);
  expect(early.value).toEqual(after);
  expect((await readOffline(EXERCISES, ACCOUNT))?.value).toEqual(after);
});

it('keeps what else such an answer holds, also in the copy on this device', async () => {
  etag = 'W/"one"';
  holding = true;
  const early = watch(api.listExercises());
  await pass(500);
  await renameExercise();
  // Added on another device before the server got to the read.
  server.exercises = [...after, { id: 'squat', name: 'Squat' } as Exercise];
  held.shift()!.answer();
  await pass(0);
  holding = false;
  expect(early.value).toEqual(server.exercises);
  expect((await readOffline(EXERCISES, ACCOUNT))?.value).toEqual(server.exercises);
  // The next read asks for the server's own answer in full, so the copy has a label again.
  await pass(1000);
  await api.listExercises();
  await pass(0);
  expect((await readOffline(EXERCISES, ACCOUNT))?.tag).toBeTruthy();
});

it('ends with the last of two quick saves when their answers cross', async () => {
  const named = (name: string) => [{ id: 'bench', name }] as Exercise[];
  holdingSaves = true;
  const saves = ['First', 'Second'].map((name) => {
    const save = api.updateExercise('bench', { name } as never);
    vi.advanceTimersByTime(10);
    return save;
  });
  await pass(0);
  const [first, second] = held.splice(0);
  server.exercises = named('Second');
  second.answer();
  await saves[1];
  await pass(1000);
  holding = true;
  const read = watch(api.listExercises());
  await pass(100);
  server.exercises = named('First');
  first.answer();
  await saves[0];
  server.exercises = named('Second');
  held.shift()!.answer();
  await pass(0);
  expect(read.value).toEqual(named('Second'));
  expect((await readOffline(EXERCISES, ACCOUNT))?.value).toEqual(named('Second'));
});

it('puts the save into a copy that the server still called current before it', async () => {
  etag = 'W/"one"';
  await api.listExercises();
  await pass(1000);
  holding = true;
  const early = watch(api.listExercises());
  await pass(500);
  await renameExercise();
  etag = 'W/"one"';
  held.shift()!.answer();
  await pass(0);
  expect(early.value).toEqual(after);
});

it('leaves later answers as they are when the clock is put back after a save', async () => {
  await renameExercise();
  vi.setSystemTime(START - 3_600_000);
  server.exercises = [{ id: 'bench', name: 'Flat bench' }] as Exercise[];
  expect(await api.listExercises()).toEqual(server.exercises);
});

it('leaves an answer that was asked for after the save as it is', async () => {
  await renameExercise();
  await pass(1000);
  // Another device renamed it again.
  server.exercises = [{ id: 'bench', name: 'Flat bench' }] as Exercise[];
  expect(await api.listExercises()).toEqual(server.exercises);
  await pass(0);
  expect((await readOffline(EXERCISES, ACCOUNT))?.value).toEqual(server.exercises);
});

it('puts a merged exercise into the saved exercises and workouts', async () => {
  const old = { id: 'old', name: 'Old press' } as Exercise;
  server.exercises = [...before, old];
  server.workouts = [{ ...session, movements: [{ id: 'm', exercise: old, sets: [] }] }];
  await api.listExercises();
  await api.listWorkouts('2026-10-01');
  await pass(1000);
  server.exercises = before;
  await api.mergeExercise('old', 'bench');
  await pass(0);
  expect((await readOffline(EXERCISES, ACCOUNT))?.value).toEqual(before);
  const saved = (await readWorkoutCache())?.workouts as TrackedWorkout[];
  expect(saved[0].movements[0].exercise).toEqual(before[0]);
});

it('keeps a merged exercise in the workouts when an earlier read answers after it', async () => {
  const old = { id: 'old', name: 'Old press' } as Exercise;
  server.workouts = [{ ...session, movements: [{ id: 'm', exercise: old, sets: [] }] }];
  await api.listWorkouts('2026-10-01');
  await pass(1000);
  holding = true;
  server.revision = 'rev-2';
  const early = watch(api.listWorkouts('2026-10-01', 'rev-2'));
  await pass(500);
  await api.mergeExercise('old', 'bench');
  await pass(500);
  held.shift()!.answer();
  await pass(0);
  expect(early.value).toHaveLength(1);
  const saved = (await readWorkoutCache())?.workouts as TrackedWorkout[];
  expect(saved[0].movements[0].exercise).toEqual(before[0]);
});

it('opens Body with the goal that was just set, not the one before it', async () => {
  await api.listBodyWeightGoals();
  await pass(1000);
  await api.createBodyWeightGoal({} as never);
  // At once, also before the copy on this device is written.
  expect(await api.saved.bodyWeightGoals()).toEqual([
    { id: 'new', active: true },
    { id: 'old', active: false },
  ]);
});

it('keeps two saves that follow each other at once', async () => {
  const squat = { id: 'squat', name: 'Squat' } as Exercise;
  server.exercises = [...before, squat];
  await api.listExercises();
  await pass(1000);
  server.exercises = [after[0], squat];
  await api.updateExercise('bench', {} as never);
  server.exercises = [{ ...squat, name: 'Back squat' }];
  await api.updateExercise('squat', {} as never);
  await pass(0);
  const saved = await readOffline<Exercise[]>(EXERCISES, ACCOUNT);
  expect(saved?.value.map(({ name }) => name)).toEqual(['Bench press', 'Back squat']);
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

it('puts later saves into their copies when one copy could not be changed', async () => {
  await writeOffline(EXERCISES, [null], ACCOUNT);
  await api.updateExercise('bench', {} as never);
  await pass(0);
  await writeOffline('response:/api/body-weight-goals', [{ id: 'old', active: true }], ACCOUNT);
  await pass(1000);
  await api.createBodyWeightGoal({} as never);
  await pass(0);
  const saved = await readOffline<unknown[]>('response:/api/body-weight-goals', ACCOUNT);
  expect(saved?.value).toHaveLength(2);
});

it('leaves a newer answer alone when a save is put into an older copy', async () => {
  // The server's own answer lands while the save is being put into the copy it replaces.
  await renameExercise();
  vi.setSystemTime(Date.now() + 1);
  server.exercises = [...after, { id: 'squat', name: 'Squat' } as Exercise];
  await api.listExercises();
  await pass(0);
  expect((await readOffline<Exercise[]>(EXERCISES, ACCOUNT))?.value.map(({ id }) => id)).toEqual([
    'bench',
    'squat',
  ]);
});
