// @vitest-environment jsdom
import { act } from 'react';
import { type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { api, ApiError } from './api';
import {
  addFinishedWorkout,
  readFinishedWorkouts,
  type FinishedWorkout,
} from './finishedWorkoutQueue';
import { storedExercise } from './missingExercises';
import { createToastRoot } from './toastTestUtils';
import type { DashboardData, Exercise, TrackedWorkout, WorkoutInput } from './types';
import {
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
  type ActiveWorkoutDraft,
} from './workoutDraft';
import { createWorkoutSet } from './workoutSets';

vi.mock('./api', async (importOriginal) => {
  const original = await importOriginal<typeof import('./api')>();
  return {
    ...original,
    api: {
      ...original.api,
      workoutRevision: vi.fn(),
      dashboard: vi.fn(),
      listExercises: vi.fn(),
      listServerExercises: vi.fn(),
      createExercise: vi.fn(),
      createWorkout: vi.fn(),
      listWorkouts: vi.fn(),
      listBodyMeasurements: vi.fn(),
      listPersonalRecords: vi.fn(),
      getWorkoutTypeColors: vi.fn(),
      listMachinePhotos: vi.fn().mockResolvedValue([]),
      lastUsedMachinePhotos: vi.fn().mockResolvedValue([]),
      listAllMachinePhotos: vi.fn().mockResolvedValue([]),
    },
  };
});
const retry = vi.hoisted(() => ({ after: 60_000 }));
vi.mock('./finishedWorkoutSend', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./finishedWorkoutSend')>()),
  finishedSaveRetryDelayMs: () => retry.after,
}));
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
const fly: Exercise = { ...bench, id: 'fly-old', name: 'Low Cable Fly', is_custom: true };
const press: Exercise = { ...bench, id: 'press', name: 'Machine Press' };
const run: Exercise = {
  ...bench,
  id: 'run',
  name: 'Treadmill',
  category: 'cardio',
  kind: 'cardio',
};

let root: Root;
let container: HTMLDivElement;
/** The account's exercises on the server, after the import that made the fly was undone. */
let serverExercises: Exercise[];

function stuckDraft(described = true): ActiveWorkoutDraft {
  const startedAt = Date.now() - 600_000;
  return {
    version: 1,
    clientSessionId: '3f0f4b56-1a2b-4c3d-8e4f-5a6b7c8d9e0f',
    startedAt,
    updatedAt: startedAt,
    lastActiveAt: startedAt,
    inactiveFinishAt: startedAt + 3 * 60 * 60 * 1000,
    name: 'Push day',
    workoutDate: '2026-12-25',
    category: 'push',
    notes: 'Workout note',
    movements: [fly, bench].map((exercise) => ({
      key: `movement-${exercise.id}`,
      exerciseId: exercise.id,
      ...(described && { exercise: storedExercise(exercise) }),
      notes: `${exercise.name} note`,
      machinePhotoIds: [],
      supersetKey: 'pair',
      isComplete: false,
      sets: [10, 9].map((reps, index) => ({
        ...createWorkoutSet('strength'),
        key: `set-${exercise.id}-${index}`,
        reps,
        weight_kg: 15,
        rest_seconds: 75,
        notes: 'Slow',
        completed: index === 0,
      })),
    })),
  };
}

/** What must be the same before and after: everything but which exercise a movement is. */
const logged = (draft: ActiveWorkoutDraft | null) =>
  draft?.movements.map(({ key, notes, supersetKey, sets }) => ({
    key,
    notes,
    supersetKey,
    sets: sets.map(({ key: id, reps, weight_kg, rest_seconds, notes: note, completed }) => ({
      id,
      reps,
      weight_kg,
      rest_seconds,
      note,
      completed,
    })),
  }));

const exerciseIds = () => readActiveWorkoutDraft()?.movements.map((item) => item.exerciseId);

function button(label: string, scope: ParentNode = document): HTMLButtonElement {
  const match = [...scope.querySelectorAll('button')].find(
    (item) => item.textContent?.trim() === label || item.getAttribute('aria-label') === label,
  );
  if (!match) throw new Error(`No button labelled ${label}`);
  return match;
}

const click = (label: string, scope?: ParentNode) => act(async () => button(label, scope).click());

/** The logger is back, with a card for each exercise. */
const workoutOpens = () =>
  vi.waitFor(async () => {
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(container.querySelectorAll('.movement-card')).toHaveLength(2);
  });

async function mount() {
  await act(async () => root.render(<App />));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  Element.prototype.scrollTo = () => undefined;
  window.localStorage.clear();
  window.history.replaceState(null, '', '#log');
  serverExercises = [bench, press, run];
  retry.after = 60_000;
  vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'initial' });
  vi.mocked(api.dashboard).mockResolvedValue({ recommendation: null } as unknown as DashboardData);
  vi.mocked(api.listExercises).mockImplementation(async () => [...serverExercises]);
  vi.mocked(api.listServerExercises).mockImplementation(async () => [...serverExercises]);
  vi.mocked(api.createExercise).mockImplementation(async (input) => {
    if (serverExercises.some((item) => item.name === input.name))
      throw new ApiError('An exercise with that name already exists.', 'conflict', 409);
    const made = { ...fly, id: 'fly-new', name: input.name };
    serverExercises.push(made);
    return made;
  });
  vi.mocked(api.listWorkouts).mockResolvedValue([]);
  vi.mocked(api.listBodyMeasurements).mockResolvedValue([]);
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
  container = document.createElement('div');
  document.body.append(container);
  root = createToastRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('a live workout with an exercise that no longer exists', () => {
  it('opens again by itself with the exercise made again and every set kept', async () => {
    const draft = stuckDraft();
    writeActiveWorkoutDraft(draft);
    await mount();
    await workoutOpens();
    expect(container.textContent).toContain('Low Cable Fly');
    expect(container.textContent).not.toContain('Workout recovery');
    expect(exerciseIds()).toEqual(['fly-new', 'bench']);
    expect(logged(readActiveWorkoutDraft())).toEqual(logged(draft));
    expect(api.createExercise).toHaveBeenCalledOnce();
  });

  it('keeps with each exercise what it takes to make it again, also in an older draft', async () => {
    serverExercises.push(fly);
    writeActiveWorkoutDraft(stuckDraft(false));
    await mount();
    expect(readActiveWorkoutDraft()?.movements.map((item) => item.exercise)).toEqual([
      storedExercise(fly),
      storedExercise(bench),
    ]);
    expect(api.createExercise).not.toHaveBeenCalled();
  });

  it('says the workout is safe without a connection, and opens it once that is back', async () => {
    const draft = stuckDraft();
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.listServerExercises).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await mount();
    expect(container.textContent).toContain("There's no connection right now.");
    expect(container.textContent).toContain('Your workout is safe on this device.');
    expect(readActiveWorkoutDraft()).toEqual(draft);
    expect(api.createExercise).not.toHaveBeenCalled();
    await act(async () => window.dispatchEvent(new Event('online')));
    await workoutOpens();
    expect(logged(readActiveWorkoutDraft())).toEqual(logged(draft));
  });

  it('looks again by itself when the phone never noticed that it had no connection', async () => {
    retry.after = 30;
    const draft = stuckDraft();
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.listServerExercises)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await mount();
    expect(container.textContent).toContain("There's no connection right now.");
    await workoutOpens();
    expect(logged(readActiveWorkoutDraft())).toEqual(logged(draft));
  });

  it("lets the member choose another exercise when the draft doesn't know the name", async () => {
    const draft = stuckDraft(false);
    writeActiveWorkoutDraft(draft);
    await mount();
    expect(container.textContent).toContain('Exercise 1 of 2');
    expect(container.textContent).toContain('15 kg × 10 reps ✓, 15 kg × 9 reps');
    expect(api.createExercise).not.toHaveBeenCalled();
    await click('Choose an exercise');
    const picker = document.querySelector<HTMLElement>('.exercise-picker')!;
    // Its sets have reps, and a workout can't hold the same exercise twice.
    expect(picker.textContent).not.toContain('Treadmill');
    expect(picker.textContent).not.toContain('Bench press');
    await act(async () =>
      [...picker.querySelectorAll<HTMLElement>('button')]
        .find((item) => item.textContent?.includes('Machine Press'))!
        .click(),
    );
    const add = [...picker.querySelectorAll<HTMLButtonElement>('button')].at(-1)!;
    if (add.isConnected) await act(async () => add.click());
    await workoutOpens();
    expect(exerciseIds()).toEqual(['press', 'bench']);
    expect(logged(readActiveWorkoutDraft())).toEqual(logged(draft));
  });

  it('gives the reason and both ways on when the exercise cannot be made again', async () => {
    const draft = stuckDraft();
    writeActiveWorkoutDraft(draft);
    vi.mocked(api.createExercise).mockRejectedValue(
      new ApiError('You have reached the limit of 500 exercises.', 'limit', 403),
    );
    await mount();
    expect(container.textContent).toContain('You have reached the limit of 500 exercises.');
    expect(container.textContent).toContain('Low Cable Fly');
    button('Choose an exercise');
    expect(readActiveWorkoutDraft()).toEqual(draft);
    await click('Discard workout');
    const question = document.querySelector<HTMLElement>('.workout-discard-dialog')!;
    expect(question.textContent).toContain('Discard this workout?');
    await click('Keep workout', question);
    expect(document.querySelector('.workout-discard-dialog')).toBeNull();
    expect(readActiveWorkoutDraft()).toEqual(draft);
    await click('Discard workout');
    await click('Discard workout', document.querySelector('.workout-discard-dialog')!);
    expect(readActiveWorkoutDraft()).toBeNull();
    expect(window.location.hash).toBe('#dashboard');
  });
});

describe('a finished workout with an exercise that no longer exists', () => {
  function finished(described = true): FinishedWorkout {
    const draft = stuckDraft(described);
    return {
      ...draft,
      pendingSave: {
        userId: null,
        finishedAt: Date.now(),
        workoutId: null,
        payload: {
          client_session_id: draft.clientSessionId,
          name: draft.name,
          workout_date: draft.workoutDate,
          category: draft.category,
          notes: draft.notes,
          duration_minutes: 10,
          start_time: null,
          end_time: null,
          movements: draft.movements.map((movement) => ({
            exercise_id: movement.exerciseId,
            notes: movement.notes,
            machine_photo_ids: [],
            superset_key: movement.supersetKey,
            sets: movement.sets.map((set) => ({ ...set, key: undefined })),
          })),
        },
      },
    };
  }

  beforeEach(() => {
    window.history.replaceState(null, '', '#dashboard');
    vi.mocked(api.createWorkout).mockImplementation(async (payload: WorkoutInput) => {
      const gone = payload.movements.find(
        (movement) => !serverExercises.some((item) => item.id === movement.exercise_id),
      );
      if (gone) throw new ApiError(`Exercise ${gone.exercise_id} was not found.`, 'invalid', 422);
      return { ...payload, id: 'saved', movements: [] } as unknown as TrackedWorkout;
    });
  });

  it('is sent with the exercise made again, and every set', async () => {
    const waiting = finished();
    addFinishedWorkout(waiting);
    await mount();
    await vi.waitFor(() => expect(readFinishedWorkouts()).toEqual([]));
    expect(api.createWorkout).toHaveBeenCalledTimes(2);
    const { payload } = waiting.pendingSave;
    expect(vi.mocked(api.createWorkout).mock.calls[1][0]).toEqual({
      ...payload,
      movements: [{ ...payload.movements[0], exercise_id: 'fly-new' }, payload.movements[1]],
    });
    expect(api.createExercise).toHaveBeenCalledOnce();
    expect(container.querySelector('.pending-workout-save')).toBeNull();
  });

  it('waits like any other when the connection is lost before its exercise is back', async () => {
    retry.after = 30;
    vi.mocked(api.listServerExercises).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    addFinishedWorkout(finished());
    await mount();
    await act(async () => {
      await vi.waitFor(() => expect(readFinishedWorkouts()).toEqual([]));
    });
    expect(api.createExercise).toHaveBeenCalledOnce();
    expect(container.querySelector('.pending-workout-save')).toBeNull();
  });

  it('says what is wrong when it does not know the name, and reviewing offers a way on', async () => {
    addFinishedWorkout(finished(false));
    await mount();
    await vi.waitFor(() =>
      expect(container.querySelector('.pending-workout-save')?.textContent).toContain(
        'An exercise in this workout no longer exists.',
      ),
    );
    expect(api.createWorkout).toHaveBeenCalledOnce();
    await click('Review workout');
    await vi.waitFor(() => button('Choose an exercise'));
    button('Discard workout');
  });
});
