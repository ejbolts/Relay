// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, ApiError } from './api';
import { clearFinishedWorkouts, readFinishedWorkouts } from './finishedWorkoutQueue';
import type { CardioSessionInput, TrackedWorkout, WorkoutInput } from './types';
import { useFinishedWorkoutQueue } from './useFinishedWorkoutQueue';
import {
  clearActiveWorkoutDraft,
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
  type ActiveWorkoutDraft,
} from './workoutDraft';

// The cardio form through the real queue, against a stand-in server that keeps one workout for
// each client session, as POST /api/workouts does.

const SESSION_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ride: CardioSessionInput = {
  session_date: '2026-12-24',
  exercise_id: 'bike',
  activity_type: 'Cycling',
  duration_minutes: 45,
  distance_km: 18.25,
  average_power_watts: 182,
  average_mets: 7.4,
  elevation_gain_m: 96,
  intensity: null,
  zone: null,
  qualifies_zone2: false,
  notes: null,
};
const METRICS = { average_power_watts: 182, average_mets: 7.4, elevation_gain_m: 96 };

let root: Root;
let queue: ReturnType<typeof useFinishedWorkoutQueue>;
let server: Map<string, WorkoutInput>;
let answers: Array<'lost' | 'unreached' | number>;
const onSaved = vi.fn();

function Host({ userId }: { userId: string | null }) {
  queue = useFinishedWorkoutQueue(userId, onSaved);
  return null;
}
const signIn = (userId: string | null) => act(async () => root.render(<Host userId={userId} />));
const save = (sessionId = SESSION_ID, session = ride) =>
  act(async () => void queue.queueCardio(session, sessionId));
const reconnect = () => act(async () => void window.dispatchEvent(new Event('online')));

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  server = new Map();
  answers = [];
  onSaved.mockClear();
  vi.spyOn(api, 'createWorkout').mockImplementation(async (payload) => {
    const answer = answers.shift();
    if (answer === 'unreached') throw new TypeError('Failed to fetch');
    if (typeof answer === 'number') throw new ApiError('Not today.', 'refused', answer);
    const id = payload.client_session_id!;
    if (!server.has(id)) server.set(id, payload);
    if (answer === 'lost') throw new TypeError('Failed to fetch');
    return { id: `saved-${id}`, client_session_id: id } as TrackedWorkout;
  });
  // The server has the exercise, so a refusal is about something else.
  vi.stubGlobal('fetch', async () => Response.json([{ id: 'bike', name: 'Stationary Bike' }]));
  root = createRoot(document.createElement('div'));
});
afterEach(async () => {
  await act(async () => root.unmount());
  clearFinishedWorkouts();
  clearActiveWorkoutDraft();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('sends a session saved without signal once Relay is back, also after a restart', async () => {
  answers = ['unreached', 'unreached'];
  await signIn('account-a');
  await save();
  expect(server.size).toBe(0);
  expect(queue.items).toHaveLength(1);
  // The app is closed and opened again, still without signal.
  await act(async () => root.unmount());
  root = createRoot(document.createElement('div'));
  await signIn('account-a');
  expect(queue.items).toHaveLength(1);
  await reconnect();
  expect([...server.keys()]).toEqual([SESSION_ID]);
  expect(server.get(SESSION_ID)!.movements[0].cardio_metrics).toEqual(METRICS);
  expect(queue.items).toEqual([]);
  expect(onSaved).toHaveBeenCalledOnce();
});

it('leaves one session after a lost answer and after the same form is saved twice', async () => {
  answers = ['lost'];
  await signIn('account-a');
  await save();
  await save();
  await reconnect();
  await reconnect();
  expect(server.size).toBe(1);
  expect(readFinishedWorkouts()).toEqual([]);
  expect(onSaved).toHaveBeenCalledOnce();
});

it('never sends a session from another account, and sends it when its own is back', async () => {
  answers = ['unreached'];
  await signIn('account-a');
  await save();
  await signIn('account-b');
  await reconnect();
  expect(queue.items).toEqual([]);
  expect(server.size).toBe(0);
  await signIn('account-a');
  expect(server.size).toBe(1);
});

it('leaves the live workout alone', async () => {
  const live: ActiveWorkoutDraft = {
    version: 1,
    clientSessionId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    startedAt: 1_000,
    updatedAt: 2_000,
    name: 'Push',
    workoutDate: '2026-12-24',
    category: 'push',
    notes: '',
    movements: [],
  };
  writeActiveWorkoutDraft(live);
  await signIn('account-a');
  await save();
  expect(server.size).toBe(1);
  expect(readActiveWorkoutDraft()).toEqual(live);
});

it('holds a refused session, sends the ones after it, and reopens it with its numbers', async () => {
  answers = [422];
  await signIn('account-a');
  await save();
  await save('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
  expect([...server.keys()]).toEqual(['cccccccc-cccc-4ccc-8ccc-cccccccccccc']);
  expect(queue.refusals).toEqual({ [SESSION_ID]: 'Not today.' });
  let draft: ActiveWorkoutDraft | null = null;
  await act(async () => void (draft = queue.review(SESSION_ID)));
  expect(draft).toMatchObject({
    clientSessionId: SESSION_ID,
    workoutDate: '2026-12-24',
    durationOverrideMinutes: 45,
    movements: [{ exerciseId: 'bike', cardioMetrics: METRICS, sets: [{ distance_km: 18.25 }] }],
  });
  expect(readActiveWorkoutDraft()).toEqual(draft);
  expect(queue.items).toEqual([]);
});
