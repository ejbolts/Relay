// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ApiError, api } from './api';
import {
  addFinishedWorkout,
  finishedWorkoutKey,
  readFinishedWorkouts,
  type FinishedWorkout,
} from './finishedWorkoutQueue';
import type { TrackedWorkout, WorkoutInput } from './types';
import { noteUnansweredDraftSave } from './unansweredDraftSaves';
import { useFinishedWorkoutQueue } from './useFinishedWorkoutQueue';
import type { ActiveWorkoutDraft } from './workoutDraft';

const SESSION = '6b0e4a8c-3f1d-4e2a-9c5b-7d8e9f0a1b2c';
const draft: ActiveWorkoutDraft = {
  version: 1,
  clientSessionId: SESSION,
  startedAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  name: 'Legs',
  workoutDate: '2026-12-24',
  category: 'lower',
  notes: '',
  movements: [],
};
const finished: FinishedWorkout = {
  ...draft,
  pendingSave: {
    userId: 'me',
    workoutId: null,
    finishedAt: 1_700_000_900_000,
    payload: {
      client_session_id: SESSION,
      active_workout_session_id: SESSION,
      active_workout_unanswered: true,
      name: 'Legs',
      workout_date: '2026-12-24',
      category: 'lower',
      notes: null,
      duration_minutes: 15,
      start_time: null,
      end_time: null,
      movements: [{ exercise_id: 'squat', notes: null, machine_photo_ids: [], sets: [] }],
    } as unknown as WorkoutInput,
  },
};

let root: Root;
let queue: ReturnType<typeof useFinishedWorkoutQueue>;

function Queue() {
  queue = useFinishedWorkoutQueue('me', () => undefined);
  return null;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  localStorage.clear();
  root = createRoot(document.createElement('div'));
  // The first save of the workout arrived, and its answer was lost.
  noteUnansweredDraftSave('me', { revision: 0, draft, save: { device: 'phone', number: 1 } });
  expect(addFinishedWorkout(finished)).toBe(true);
  vi.spyOn(api, 'createWorkout').mockImplementation(async (payload) => {
    if (!payload.active_workout_revision)
      throw new ApiError('Changed on another device.', 'active_workout_changed', 409);
    return { id: 'saved' } as TrackedWorkout;
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const open = () =>
  act(async () => {
    root.render(<Queue />);
    await vi.advanceTimersByTimeAsync(100);
  });

it('saves a workout whose look at the server failed at first, without a false question', async () => {
  vi.spyOn(api, 'activeWorkout')
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValue({ revision: 1, draft });
  await open();
  expect(queue.refusals).toEqual({});
  await act(async () => vi.advanceTimersByTimeAsync(10_000));
  expect(queue.refusals).toEqual({});
  expect(readFinishedWorkouts()).toEqual([]);
  expect(api.createWorkout).toHaveBeenCalledTimes(2);
});

it('lets it be thrown away while the server cannot be reached', async () => {
  vi.spyOn(api, 'activeWorkout').mockRejectedValue(new TypeError('Failed to fetch'));
  await open();
  act(() => void expect(queue.discard(finishedWorkoutKey(finished))).toBe(true));
  await act(async () => vi.advanceTimersByTimeAsync(10_000));
  expect(queue.items).toEqual([]);
  expect(readFinishedWorkouts()).toEqual([]);
});
