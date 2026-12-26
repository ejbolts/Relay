// @vitest-environment jsdom
import { act } from 'react';
import { type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { SHEET_CLOSE_MS } from './PopupDialog';
import { api } from './api';
import { refreshCollection, resetCollectionStore } from './collectionStore';
import { LAST_USER_KEY } from './deviceAccount';
import { readDashboardCache, writeDashboardCache } from './workoutCache';
import {
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
  type ActiveWorkoutDraft,
} from './workoutDraft';
import { createWorkoutSet } from './workoutSets';
import type {
  DashboardData,
  Exercise,
  PersonalRecord,
  ProfileCollection,
  TrackedWorkout,
  WorkoutInput,
} from './types';
import { createToastRoot } from './toastTestUtils';
import { UserContext, type UserSession } from './userContext';
import { localDate, localDateOf } from './utils';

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
      exerciseHistoryBaselines: vi.fn().mockResolvedValue([]),
      getWorkoutTypeColors: vi.fn().mockResolvedValue({}),
      listMachinePhotos: vi.fn().mockResolvedValue([]),
      lastUsedMachinePhotos: vi.fn().mockResolvedValue([]),
      // The save never lands in these tests: the pop-up must not wait for it.
      createWorkout: vi.fn(() => new Promise(() => undefined)),
      updateWorkout: vi.fn(),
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

function liveDraft(workoutDate = '2026-11-17') {
  const startedAt = Date.now() - 30 * 60_000;
  const draft: ActiveWorkoutDraft = {
    version: 1,
    startedAt,
    updatedAt: startedAt,
    lastActiveAt: startedAt,
    inactiveFinishAt: startedAt + 3 * 60 * 60 * 1000,
    name: 'Push workout',
    workoutDate,
    category: 'push',
    notes: '',
    movements: [
      {
        key: 'movement-0',
        exerciseId: bench.id,
        notes: '',
        machinePhotoIds: [],
        supersetKey: null,
        isComplete: false,
        sets: [80, 80].map((weight, index) => ({
          ...createWorkoutSet('strength', undefined, false),
          key: `set-${index}`,
          reps: 8,
          weight_kg: weight,
          rest_seconds: 0,
          completed: true,
        })),
      },
    ],
  };
  writeActiveWorkoutDraft(draft);
}

async function mount() {
  await act(async () => root.render(<App />));
}
async function click(target: HTMLElement) {
  await act(async () => target.click());
}
const popup = () => document.querySelector<HTMLDialogElement>('.finished-workout-popup');
const popupButton = (label: string) =>
  [...popup()!.querySelectorAll<HTMLButtonElement>('button')].find(
    (item) => item.textContent?.trim() === label,
  )!;
async function finish() {
  await click(container.querySelector<HTMLButtonElement>('[aria-label="Finish workout"]')!);
  // With every entered set ticked, Finish saves straight away without asking.
  const confirm = document.querySelector<HTMLButtonElement>(
    '.workout-finish-actions .popup-primary-action',
  );
  if (confirm) await click(confirm);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'initial' });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  window.localStorage.clear();
  window.history.replaceState(null, '', '#log');
  vi.mocked(api.dashboard).mockResolvedValue({ recommendation: null } as unknown as DashboardData);
  vi.mocked(api.listExercises).mockResolvedValue([bench]);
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

it('opens the finished workout over Home at once, before it has synced, and again after a reload', async () => {
  liveDraft(localDate());
  await mount();
  expect(popup()).toBeNull();
  await finish();

  expect(window.location.hash).toBe('#dashboard');
  expect(popup()?.querySelector('h2')?.textContent).toBe('Push workout');
  expect(
    [...popup()!.querySelectorAll('.weekly-review-stats > div')].map((item) =>
      item.textContent?.replace(/\s+/g, ' '),
    ),
  ).toEqual(['Time30 min', 'Sets2', 'Volume1,280 kg']);
  // One pop-up: Home behind it is unchanged, and no toast says the same thing.
  expect(document.querySelectorAll('dialog[open]')).toHaveLength(1);
  expect(container.querySelector('.today-screen')?.textContent).not.toContain('Push workout');
  expect(document.querySelector('.toast')).toBeNull();

  await act(async () => root.unmount());
  root = createToastRoot(container);
  await mount();
  expect(popup()?.querySelector('h2')?.textContent).toBe('Push workout');
});

it('takes the summary down once it is too old, without the app being reopened', async () => {
  liveDraft();
  await mount();
  await finish();
  expect(popup()).not.toBeNull();
  // The app stays open, or the phone sleeps, into the next day.
  const later = Date.now() + 19 * 60 * 60 * 1000;
  vi.spyOn(Date, 'now').mockReturnValue(later);
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(popup()).toBeNull();
  expect(
    Object.keys(window.localStorage).some((key) => key.startsWith('relay:finished-workout')),
  ).toBe(false);
});

it('is gone for good once closed', async () => {
  liveDraft();
  await mount();
  await finish();
  await click(popupButton('Done'));
  // The sheet slides away first.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, SHEET_CLOSE_MS + 20));
  });
  expect(popup()).toBeNull();

  await act(async () => root.unmount());
  root = createToastRoot(container);
  await mount();
  expect(popup()).toBeNull();
});

describe('what the workout achieved', () => {
  const day = (ago: number) => {
    const date = new Date(`${localDate()}T12:00:00`);
    date.setDate(date.getDate() - ago);
    return localDateOf(date.toISOString());
  };
  /** A session of the press before this one, `kg` × 8. */
  const earlier = (kg: number, ago: number) =>
    ({
      id: `earlier-${ago}`,
      name: 'Push workout',
      workout_date: day(ago),
      category: 'push',
      notes: null,
      duration_minutes: 30,
      start_time: null,
      end_time: null,
      is_sample: false,
      created_at: `${day(ago)}T08:00:00Z`,
      updated_at: `${day(ago)}T08:00:00Z`,
      movements: [
        {
          id: `movement-${ago}`,
          order_index: 0,
          exercise: bench,
          notes: null,
          machine_photos: [],
          sets: [
            {
              ...createWorkoutSet('strength', undefined, false),
              id: `set-${ago}`,
              reps: 8,
              weight_kg: kg,
              completed: true,
            },
          ],
        },
      ],
    }) as unknown as TrackedWorkout;
  const totals = (total: number, first: number, last: number) =>
    ({
      recommendation: null,
      history: {
        total_workouts: total,
        first_workout_date: total ? day(first) : null,
        last_workout_date: total ? day(last) : null,
        has_sample_workouts: false,
      },
    }) as unknown as DashboardData;
  const lines = () =>
    [...popup()!.querySelectorAll('.finished-workout-lifts li')].map((item) =>
      item.textContent?.replace(/\u00a0/g, ' '),
    );
  const kicker = () => popup()!.querySelector('.section-kicker')?.textContent;
  const celebration = () => document.querySelector('.toast[data-variant="celebrate"]');
  const settle = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
  /** Saves the workout only once `answer` is called, with these records. */
  function slowServer(records: Partial<PersonalRecord>[]) {
    let answer = () => undefined as void;
    let created: TrackedWorkout | null = null;
    const before = [earlier(75, 7)];
    vi.mocked(api.listWorkouts).mockImplementation(async () =>
      created ? [created, ...before] : before,
    );
    vi.mocked(api.createWorkout).mockImplementation(
      (payload: WorkoutInput) =>
        new Promise((resolve) => {
          answer = () => {
            created = {
              ...earlier(80, 0),
              id: 'saved-workout',
              client_session_id: payload.client_session_id,
              workout_date: payload.workout_date,
            };
            resolve(created);
          };
        }),
    );
    vi.mocked(api.listPersonalRecords).mockImplementation(async (filter) =>
      filter?.workoutId === 'saved-workout'
        ? records.map(
            (record, index) =>
              ({
                id: `pr-${index}`,
                exercise_id: bench.id,
                exercise_name: 'Bench press',
                workout_id: 'saved-workout',
                record_type: 'relative_strength',
                scope: 'all_time',
                value: 1.27,
                unit: '× BW',
                weight_kg: 80,
                bodyweight_kg: 80,
                ...record,
              }) as PersonalRecord,
          )
        : [],
    );
    return () => act(async () => answer());
  }

  beforeEach(() => {
    vi.mocked(api.dashboard).mockResolvedValue(totals(1, 7, 7));
  });

  it('is there before the workout has synced, and stays as it was when the server agrees', async () => {
    const answer = slowServer([{}]);
    liveDraft(localDate());
    await mount();
    await settle();
    await finish();
    const said = ['Bench pressRecord: 80 kg × 8 · beat 75 kg × 8'];
    expect(lines()).toEqual(said);
    expect(kicker()).toBe('WORKOUT FINISHED');
    const sheet = popup()!.querySelector('.finished-workout-body')!;
    const shape = [...sheet.querySelectorAll('*')];

    await answer();
    await settle();
    expect(lines()).toEqual(said);
    expect([...sheet.querySelectorAll('*')]).toEqual(shape);
    expect(celebration()).toBeNull();
    // Share counts them, also after a reload.
    expect(
      JSON.parse(
        Object.entries(window.localStorage).find(([key]) =>
          key.startsWith('relay:finished-workout:'),
        )![1],
      ).records,
    ).toEqual([{ id: 'pr-0', exercise_id: 'bench', scope: 'all_time' }]);
  });

  it('is corrected in its place when the server knows of no record', async () => {
    const answer = slowServer([]);
    liveDraft(localDate());
    await mount();
    await settle();
    await finish();
    await answer();
    await settle();
    expect(lines()).toEqual(['Bench press80 kg × 8 · best today']);
  });

  it('leaves a record on a lift without a line to the celebration', async () => {
    const answer = slowServer([{}, { exercise_id: 'dip', exercise_name: 'Dip' }]);
    liveDraft(localDate());
    await mount();
    await settle();
    await finish();
    await answer();
    await settle();
    expect(lines()).toHaveLength(1);
    expect(celebration()?.textContent).toContain('Dip');
    expect(celebration()?.textContent).not.toContain('Bench press');
  });

  it('is not said again when the workout syncs after the pop-up was closed', async () => {
    const answer = slowServer([{}]);
    liveDraft(localDate());
    await mount();
    await settle();
    await finish();
    await click(popupButton('Done'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, SHEET_CLOSE_MS + 20));
    });
    expect(popup()).toBeNull();
    await answer();
    await settle();
    expect(api.listPersonalRecords).toHaveBeenCalledWith({ workoutId: 'saved-workout' });
    expect(celebration()).toBeNull();
  });

  /** Closes the app and opens it again: only what the device kept is still there. */
  function reopenApp() {
    act(() => root.unmount());
    container.remove();
    container = document.createElement('div');
    document.body.append(container);
    root = createToastRoot(container);
  }
  async function closePopup() {
    await click(popupButton('Done'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, SHEET_CLOSE_MS + 20));
    });
  }

  it('is not said again when the app was reopened before the workout synced', async () => {
    const answer = slowServer([{}, { exercise_id: 'dip', exercise_name: 'Dip' }]);
    liveDraft(localDate());
    await mount();
    await settle();
    await finish();
    expect(lines()).toHaveLength(1);
    await closePopup();
    reopenApp();
    await mount();
    await settle();
    expect(popup()).toBeNull();
    await answer();
    await settle();
    expect(api.listPersonalRecords).toHaveBeenCalledWith({ workoutId: 'saved-workout' });
    // The one nobody has named yet still is.
    expect(celebration()?.textContent).toContain('Dip');
    expect(celebration()?.textContent).not.toContain('Bench press');
  });

  it('is announced after all when the closed pop-up only knew it as a best since a day', async () => {
    const answer = slowServer([{}]);
    vi.mocked(api.dashboard).mockResolvedValue(totals(90, 700, 7));
    vi.mocked(api.exerciseHistoryBaselines).mockRejectedValue(new Error('offline'));
    liveDraft(localDate());
    await mount();
    await settle();
    await finish();
    expect(lines()).toEqual([expect.stringContaining('best since')]);
    await closePopup();
    await answer();
    await settle();
    expect(celebration()?.textContent).toContain('Bench press');
  });

  it.each([
    ['', false],
    [', also when the app is reopened before that has synced', true],
  ])('is said once when the workout is resumed and finished again%s', async (_, reopened) => {
    const dip: Exercise = { ...bench, id: 'dip', name: 'Dip' };
    vi.mocked(api.listExercises).mockResolvedValue([bench, dip]);
    const known = [bench, dip];
    const savedFrom = (payload: WorkoutInput) =>
      ({
        ...earlier(80, 0),
        id: 'saved-workout',
        client_session_id: session,
        movements: payload.movements.map((movement, index) => ({
          id: `saved-${index}`,
          order_index: index,
          exercise: known.find(({ id }) => id === movement.exercise_id),
          notes: null,
          superset_group_id: null,
          superset_name: null,
          machine_photos: [],
          sets: movement.sets.map((item, at) => ({ ...item, id: `saved-${index}-${at}` })),
        })),
      }) as unknown as TrackedWorkout;
    let session: string | null = null;
    let saved: TrackedWorkout[] = [];
    const before = earlier(75, 7);
    before.movements.push({ ...before.movements[0], id: 'movement-dip', exercise: dip });
    vi.mocked(api.listWorkouts).mockImplementation(async () => [...saved, before]);
    vi.mocked(api.createWorkout).mockImplementation(async (payload) => {
      session = payload.client_session_id ?? null;
      return (saved = [savedFrom(payload)])[0];
    });
    vi.mocked(api.updateWorkout).mockImplementation(
      async (_, payload) => (saved = [savedFrom(payload as WorkoutInput)])[0],
    );
    const record = (exercise: Exercise) =>
      ({
        id: `pr-${exercise.id}`,
        exercise_id: exercise.id,
        exercise_name: exercise.name,
        workout_id: 'saved-workout',
        record_type: 'relative_strength',
        scope: 'all_time',
        value: 1.27,
        unit: '× BW',
        weight_kg: 80,
        achieved_date: localDate(),
        bodyweight_kg: 80,
      }) as PersonalRecord;
    let records = [record(bench)];
    let opening = false;
    vi.mocked(api.listPersonalRecords).mockImplementation(async (filter) => {
      if (filter?.workoutId === 'saved-workout') return records;
      // The waiting workout is sent before the list of records has loaded.
      if (opening) return new Promise(() => undefined);
      return saved.length ? records : [];
    });
    liveDraft(localDate());
    const draft = readActiveWorkoutDraft()!;
    const dips = draft.movements[0].sets.map((item, index) => ({
      ...item,
      key: `dip-${index}`,
      weight_kg: 60,
    }));
    writeActiveWorkoutDraft({
      ...draft,
      movements: [
        draft.movements[0],
        { ...draft.movements[0], key: 'movement-1', exerciseId: dip.id, sets: dips },
      ],
    });
    await mount();
    await settle();
    await finish();
    await settle();
    expect(lines()).toEqual(['Bench pressRecord: 80 kg × 8 · beat 75 kg × 8']);

    // Back in it, a heavier set of dips is added.
    records = [record(bench), record(dip)];
    await click(popupButton('Resume workout'));
    await settle();
    const button = (label: string) =>
      container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
    await click(
      [...container.querySelectorAll<HTMLButtonElement>('button')]
        .filter((item) => item.textContent?.includes('Add set'))
        .at(-1)!,
    );
    await click(button('Edit weight for set 3'));
    const input = document.activeElement as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '85');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click(button('Complete set 3'));
    // A tap in the same place right after a tick is ignored (setTickGuard.ts).
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
    if (reopened)
      vi.mocked(api.updateWorkout).mockImplementationOnce(() => new Promise(() => undefined));
    await finish();
    expect(lines()).toEqual(['DipRecord: 85 kg × 8 · beat 75 kg × 8']);
    if (reopened) {
      await closePopup();
      reopenApp();
      opening = true;
      vi.mocked(api.listPersonalRecords).mockClear();
      await mount();
      await settle();
      await settle();
      expect(api.updateWorkout).toHaveBeenCalledTimes(2);
      expect(api.listPersonalRecords).toHaveBeenCalledWith({ workoutId: 'saved-workout' });
      expect(celebration()?.textContent ?? '').not.toContain('Relative strength');
      return;
    }
    await settle();
    await settle();
    // The server's answer went to this pop-up, and what either one named is not said again.
    expect(api.updateWorkout).toHaveBeenCalledOnce();
    expect(celebration()?.textContent ?? '').not.toContain('Relative strength');
    const kept = Object.entries(window.localStorage).find(([key]) =>
      key.startsWith('relay:finished-workout:'),
    )!;
    expect(JSON.parse(kept[1]).records).toContainEqual({
      id: 'pr-dip',
      exercise_id: 'dip',
      scope: 'all_time',
    });
  });

  it('claims no record while older training is not on this device', async () => {
    slowServer([]);
    vi.mocked(api.dashboard).mockResolvedValue(totals(90, 700, 7));
    vi.mocked(api.exerciseHistoryBaselines).mockRejectedValue(new Error('offline'));
    liveDraft(localDate());
    await mount();
    await settle();
    await finish();
    expect(lines()).toEqual([expect.stringMatching(/^Bench press80 kg × 8 · best since \d+ \w+$/)]);
  });

  it('compares with the best the server condensed from older training', async () => {
    slowServer([]);
    vi.mocked(api.dashboard).mockResolvedValue(totals(90, 700, 7));
    vi.mocked(api.exerciseHistoryBaselines).mockResolvedValue([
      {
        exercise_id: bench.id,
        best_weight_kg: 100,
        reps_by_weight: [],
        latest: null,
        estimate_best: { value: 133.3333, weight_kg: 100, reps: 10, workout_date: day(300) },
      },
    ]);
    liveDraft(localDate());
    await mount();
    await settle();
    await finish();
    expect(lines()).toEqual([]);
  });

  describe('with the next reward near', () => {
    /** Three easy sessions behind it, so 80 kg says nothing and the border is near. */
    beforeEach(async () => {
      const before = [2, 5, 7].map((ago) => earlier(100, ago));
      vi.mocked(api.dashboard).mockResolvedValue(totals(3, 7, 2));
      vi.mocked(api.listWorkouts).mockResolvedValue(before);
      const user = { id: 'sample-account', username: 'sample', display_name: 'Sample' };
      window.localStorage.setItem(LAST_USER_KEY, JSON.stringify(user));
      const regular = {
        key: 'regular',
        name: 'Regular',
        group: 'Consistency',
        unlocked: false,
        progress: { current: 47, target: 50, unit: 'workouts' },
        family: 'workouts',
        tier: 2,
      };
      vi.spyOn(api, 'profileCollection').mockResolvedValue({
        borders: { borders: [regular] },
        badges: { badges: [] },
      } as unknown as ProfileCollection);
      await refreshCollection();
      signedIn = { user, updateUser: vi.fn(), signOut: vi.fn(), accountDeleted: vi.fn() } as never;
    });
    afterEach(() => {
      signedIn = null;
      resetCollectionStore();
    });
    let signedIn: UserSession | null = null;
    const mount = () =>
      act(async () =>
        root.render(
          <UserContext.Provider value={signedIn!}>
            <App />
          </UserContext.Provider>,
        ),
      );
    const next = () => popup()!.querySelector('.next-reward')?.textContent;

    it('names it when there is nothing else to say', async () => {
      liveDraft(localDate());
      await mount();
      await settle();
      await finish();
      expect(lines()).toEqual([]);
      expect(next()).toContain('Next: Regular');
      expect(next()).toContain('48');
    });

    it('says nothing of it while another finished workout waits to be sent', async () => {
      liveDraft(localDate());
      await mount();
      await settle();
      await finish();
      await click(popupButton('Done'));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, SHEET_CLOSE_MS + 20));
      });
      // The first one never reaches the server here, so the kept count is one behind.
      act(() => root.unmount());
      container.remove();
      container = document.createElement('div');
      document.body.append(container);
      root = createToastRoot(container);
      liveDraft(localDate());
      await mount();
      await settle();
      await finish();
      expect(popup()).not.toBeNull();
      expect(next()).toBeUndefined();
    });
  });

  it('greets the first workout, and only from a log that has loaded', async () => {
    vi.mocked(api.dashboard).mockResolvedValue(totals(0, 0, 0));
    liveDraft(localDate());
    await mount();
    await settle();
    await finish();
    expect(kicker()).toBe('YOUR FIRST WORKOUT');
  });

  it('does not greet when the log could not be read', async () => {
    vi.mocked(api.dashboard).mockRejectedValue(new Error('offline'));
    liveDraft(localDate());
    await mount();
    await settle();
    await finish();
    expect(kicker()).toBe('WORKOUT FINISHED');
  });

  it('welcomes back after two weeks away', async () => {
    vi.mocked(api.dashboard).mockResolvedValue(totals(12, 60, 15));
    liveDraft(localDate());
    await mount();
    await settle();
    await finish();
    expect(kicker()).toBe('WELCOME BACK');
  });
});

describe('a finished workout that is deleted', () => {
  const today = () =>
    new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  const refresh = () =>
    act(async () => {
      window.dispatchEvent(new Event('training-blocks-updated'));
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

  it('leaves Home once a refresh no longer finds its synced workout', async () => {
    liveDraft(today());
    let listed: TrackedWorkout[] = [];
    vi.mocked(api.listWorkouts).mockImplementation(async () => listed);
    vi.mocked(api.createWorkout).mockImplementation(async (payload: WorkoutInput) => {
      listed = [
        {
          id: 'saved-workout',
          name: payload.name,
          workout_date: payload.workout_date,
          category: payload.category,
          client_session_id: payload.client_session_id,
          notes: null,
          duration_minutes: payload.duration_minutes,
          start_time: null,
          end_time: null,
          is_sample: false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          movements: [],
        } as unknown as TrackedWorkout,
      ];
      return listed[0];
    });
    await mount();
    await finish();
    await refresh();
    expect(popup()).not.toBeNull();

    // Deleted on another device: the next refresh no longer lists it.
    listed = [];
    await refresh();
    expect(popup()).toBeNull();
    expect(
      Object.keys(window.localStorage).some((key) => key.startsWith('relay:finished-workout')),
    ).toBe(false);
  });

  it('stays while its workout is still waiting to sync', async () => {
    liveDraft(today());
    vi.mocked(api.createWorkout).mockImplementation(() => new Promise(() => undefined));
    await mount();
    await finish();
    await refresh();
    expect(popup()?.querySelector('h2')?.textContent).toBe('Push workout');
  });
});
