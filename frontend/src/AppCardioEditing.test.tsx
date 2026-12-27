// @vitest-environment jsdom
import { act } from 'react';
import { type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { api } from './api';
import { readDashboardCache, writeDashboardCache } from './workoutCache';
import { createWorkoutSet } from './workoutSets';
import type { DashboardData, Exercise, TrackedWorkout, WorkoutSetInput } from './types';
import { CardioTimeInput } from './CardioSetFields';
import { workoutSetForAutoSave } from './workoutAutoSave';
import { readActiveWorkoutDraft, writeActiveWorkoutDraft } from './workoutDraft';
import { createToastRoot } from './toastTestUtils';

vi.mock('./api', async (importOriginal) => {
  const original = await importOriginal<typeof import('./api')>();
  const updateWorkout = vi.fn();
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
      createWorkout: vi.fn(),
      updateWorkout,
      // The same save, for an edit that could cost a border or badge.
      updateWorkoutUnlessAwardsLost: updateWorkout,
      deleteWorkout: vi.fn(),
      getWorkout: vi.fn(),
      workoutBorderImpact: vi.fn(),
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
const cardio = (name: string, equipment: string): Exercise => ({
  ...bench,
  id: name.toLowerCase().replaceAll(' ', '-'),
  name,
  equipment,
  category: 'cardio',
  kind: 'cardio',
  muscle_group: 'Cardio',
});
const treadmill = cardio('Incline Treadmill Walking', 'Treadmill');
const rowing = cardio('Rowing', 'Machine');
let root: Root;
let container: HTMLDivElement;

type Movement = TrackedWorkout['movements'][number];
type TrackedSet = Movement['sets'][number];
const set = (id: string, values: Partial<TrackedSet> = {}): TrackedSet => ({
  ...createWorkoutSet('cardio'),
  id,
  order_index: 0,
  reps: null,
  weight_kg: null,
  incline_percent: null,
  speed_kph: null,
  bodyweight_kg: null,
  percentile: null,
  warmup: false,
  set_type: 'normal',
  failed: false,
  target_reps: null,
  completed: true,
  ...values,
});
const movement = (
  exercise: Exercise,
  sets: TrackedSet[],
  notes: string | null = null,
): Movement => ({
  id: `${exercise.id}-movement`,
  order_index: 0,
  exercise,
  notes,
  machine_photos: [],
  superset_group_id: null,
  superset_name: null,
  sets: sets.map((item, order_index) => ({ ...item, order_index })),
});
const everything = {
  duration_seconds: 2700,
  distance_km: 4.35,
  calories_kcal: 412,
  average_heart_rate_bpm: 131,
  speed_kph: 5.8,
  incline_percent: 12,
  rpe: 7,
};

function savedWorkout(movements: Movement[], overrides: Partial<TrackedWorkout> = {}) {
  return {
    id: 'saved-workout',
    name: 'Cardio',
    workout_date: '2026-10-23',
    category: 'cardio',
    notes: null,
    duration_minutes: 45,
    start_time: null,
    end_time: null,
    is_sample: false,
    revision: 3,
    created_at: '2026-10-23T01:00:00Z',
    updated_at: '2026-10-23T01:00:00Z',
    movements,
    ...overrides,
  } as TrackedWorkout;
}

async function mount() {
  await act(async () => root.render(<App />));
}

async function settle() {
  await act(async () => new Promise((resolve) => window.setTimeout(resolve, 30)));
}

function button(label: string, scope: ParentNode = document) {
  return [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    (item) => item.textContent?.trim() === label,
  )!;
}

const field = (name: string) =>
  container.querySelector<HTMLInputElement>(`.logger-screen [aria-label="${name}"]`);

async function type(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    const prototype =
      element instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function edit(workout: TrackedWorkout) {
  window.history.replaceState(null, '', '#training');
  vi.mocked(api.listWorkouts).mockResolvedValue([workout]);
  vi.mocked(api.updateWorkout).mockResolvedValue({ ...workout, revision: 4 });
  await mount();
  await act(async () =>
    container.querySelector<HTMLButtonElement>('.history-card-summary')!.click(),
  );
  await act(async () => button('Edit', container.querySelector('.workout-actions')!).click());
}

async function save() {
  await act(async () =>
    container.querySelector<HTMLButtonElement>('.finish-workout-bottom')!.click(),
  );
  await settle();
  expect(api.updateWorkout).toHaveBeenCalledOnce();
  return vi.mocked(api.updateWorkout).mock.lastCall![1];
}

const press = (selector: string, scope: ParentNode = container) =>
  act(async () => scope.querySelector<HTMLElement>(selector)!.click());

const nextFrame = () =>
  act(async () => new Promise<void>((done) => window.requestAnimationFrame(() => done())));

/** What stands beside a time that can't be read, found the way a screen reader finds it. */
const timeProblem = () => {
  const id = field('Duration minutes')!.getAttribute('aria-describedby');
  return id ? (document.getElementById(id)?.textContent ?? null) : null;
};
const UNREADABLE = 'Enter a time such as 7.5, 7:30 or 1:05:00.';

/** Opens a workout that is under way, with one cardio set still to be ticked. */
type LiveSet = Partial<WorkoutSetInput> & { fromPrevious?: boolean };
async function live(values: LiveSet, set2?: LiveSet) {
  const startedAt = Date.now() - 60_000;
  const draftSet = (key: string, more: LiveSet) => ({
    ...createWorkoutSet('cardio'),
    key,
    set_type: 'normal' as const,
    warmup: false,
    completed: false,
    ...more,
  });
  writeActiveWorkoutDraft({
    version: 1,
    startedAt,
    updatedAt: startedAt,
    lastActiveAt: startedAt,
    inactiveFinishAt: startedAt + 3 * 60 * 60 * 1000,
    name: 'Cardio',
    workoutDate: '2026-12-25',
    category: 'cardio',
    notes: '',
    movements: [
      {
        key: 'movement-0',
        exerciseId: rowing.id,
        notes: '',
        machinePhotoIds: [],
        supersetKey: null,
        isComplete: false,
        sets: [draftSet('set-0', values), ...(set2 ? [draftSet('set-1', set2)] : [])],
      },
    ],
  });
  window.history.replaceState(null, '', '#log');
  await mount();
  await settle();
}

const fieldNames = () =>
  [...container.querySelectorAll('.cardio-set-fields label')].map((label) =>
    label.firstChild!.textContent!.trim(),
  );
const card = () => container.querySelector('.movement-card')!;
const totals = () => container.querySelector('[aria-label="Workout totals"]');

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'initial' });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  HTMLElement.prototype.scrollIntoView = vi.fn();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  window.localStorage.clear();
  vi.mocked(api.dashboard).mockResolvedValue({ recommendation: null } as unknown as DashboardData);
  vi.mocked(api.listExercises).mockResolvedValue([bench, treadmill, rowing]);
  vi.mocked(api.listWorkouts).mockResolvedValue([]);
  vi.mocked(api.listBodyMeasurements).mockResolvedValue([]);
  vi.mocked(api.listPersonalRecords).mockResolvedValue([]);
  vi.mocked(api.deleteWorkout).mockResolvedValue(undefined);
  vi.mocked(api.workoutBorderImpact).mockResolvedValue({ borders: [] });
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

describe('editing a session that is only cardio', () => {
  it('opens on time, distance and calories, without set controls or strength totals', async () => {
    await edit(savedWorkout([movement(treadmill, [set('one', everything)])]));

    expect(fieldNames()).toEqual([
      'Time (min)',
      'Distance (km)',
      'Calories (kcal)',
      'Avg HR (bpm)',
      'Speed (km/h)',
      'Incline (%)',
      'RPE',
    ]);
    expect(field('Duration minutes')!.value).toBe('45');
    expect(field('Distance kilometres')!.value).toBe('4.35');
    expect(field('Active calories')!.value).toBe('412');
    expect(field('Average heart rate')!.value).toBe('131');
    expect(field('Treadmill incline percentage')!.value).toBe('12');
    expect(totals()).toBeNull();
    expect(container.querySelector('.set-grid')).toBeNull();
    expect(container.querySelector('.add-set-button')).toBeNull();
    // The date, type, times and notes follow the exercise.
    expect(
      card().compareDocumentPosition(container.querySelector('.workout-details-disclosure')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('saves everything unchanged when nothing was edited', async () => {
    const values = {
      ...everything,
      duration_seconds: 2705,
      rest_seconds: 60,
      notes: 'Set note',
      bodyweight_kg: 81.5,
      target_reps: 4,
    };
    await edit(
      savedWorkout([movement(treadmill, [set('one', values)], 'Session note')], {
        duration_minutes: 46,
        notes: 'Workout note',
      }),
    );
    const payload = await save();
    expect(payload).toMatchObject({
      name: 'Cardio',
      workout_date: '2026-10-23',
      notes: 'Workout note',
      duration_minutes: 46,
      start_time: null,
      end_time: null,
    });
    expect(payload.movements).toHaveLength(1);
    expect(payload.movements[0].notes).toBe('Session note');
    expect(payload.movements[0].sets).toHaveLength(1);
    expect(payload.movements[0].sets[0]).toMatchObject({ ...values, completed: true });
  });

  it('changes only the edited field, and keeps a field that is emptied', async () => {
    await edit(savedWorkout([movement(treadmill, [set('one', everything)], 'Session note')]));
    await type(field('Treadmill incline percentage')!, '');
    expect(field('Treadmill incline percentage')).not.toBeNull();
    await type(field('Active calories')!, '430');
    const payload = await save();
    expect(payload.movements[0].notes).toBe('Session note');
    expect(payload.movements[0].sets[0]).toMatchObject({
      ...everything,
      calories_kcal: 430,
      incline_percent: null,
    });
    expect(payload.duration_minutes).toBe(45);
  });

  it("shows a value that this exercise doesn't usually have", async () => {
    await edit(savedWorkout([movement(rowing, [set('one', { ...everything, speed_kph: null })])]));
    expect(field('Treadmill incline percentage')!.value).toBe('12');
    expect(field('Average speed kilometres per hour')!.value).toBe('');
  });

  it.each([
    ['30', 1800, 30],
    ['7:30', 450, 8],
    ['60', 3600, 60],
  ])(
    "corrects the session's length with its time (%s)",
    async (typed, duration_seconds, duration_minutes) => {
      await edit(savedWorkout([movement(rowing, [set('one', everything)])]));
      await type(field('Duration minutes')!, typed);
      const payload = await save();
      expect(payload.movements[0].sets[0].duration_seconds).toBe(duration_seconds);
      expect(payload.duration_minutes).toBe(duration_minutes);
    },
  );

  it('keeps the length of a session that was longer than its cardio', async () => {
    await edit(
      savedWorkout([movement(rowing, [set('one', everything)])], { duration_minutes: 70 }),
    );
    await type(field('Duration minutes')!, '30');
    expect((await save()).duration_minutes).toBe(70);
  });

  it('keeps a length that was typed by hand when the time is corrected after it', async () => {
    await edit(savedWorkout([movement(rowing, [set('one', everything)])]));
    await type(field('Workout duration minutes')!, '55');
    await type(field('Duration minutes')!, '30');
    const payload = await save();
    expect(payload.movements[0].sets[0].duration_seconds).toBe(1800);
    expect(payload.duration_minutes).toBe(55);
  });

  it.each(['1:60:00', '7:75', '1h 5'])('refuses "%s" beside the field', async (typed) => {
    await edit(savedWorkout([movement(rowing, [set('one', everything)])]));
    const time = field('Duration minutes')!;
    act(() => time.focus());
    // Typed one key at a time, the parts that can be read on the way are not kept either.
    for (let end = 1; end <= typed.length; end += 1) await type(time, typed.slice(0, end));
    expect(timeProblem()).toBeNull();
    await press('.finish-workout-bottom');
    await settle();
    expect(api.updateWorkout).not.toHaveBeenCalled();
    expect(time.value).toBe(typed);
    expect(time.getAttribute('aria-invalid')).toBe('true');
    expect(timeProblem()).toBe(UNREADABLE);
    expect(document.activeElement).toBe(time);

    await type(time, '1:05:30');
    expect(timeProblem()).toBeNull();
    const payload = await save();
    expect(payload.movements[0].sets[0].duration_seconds).toBe(3930);
    expect(payload.duration_minutes).toBe(66);
  });

  it('asks before Back throws away a time that cannot be read', async () => {
    const dialog = () => document.querySelector('.discard-changes-dialog');
    await edit(savedWorkout([movement(rowing, [set('one', everything)])]));
    await type(field('Duration minutes')!, '1:60:00');
    await press('.logger-screen .overlay-header-back');
    await settle();
    expect(dialog()?.textContent).toContain('Discard changes?');
    await act(async () => button('Keep editing', dialog()!).click());
    expect(field('Duration minutes')!.value).toBe('1:60:00');
    // Back at the saved time there is nothing to ask about.
    await type(field('Duration minutes')!, '45');
    await press('.logger-screen .overlay-header-back');
    await settle();
    expect(dialog()).toBeNull();
  });

  it('goes to a time that cannot be read before the form turns into sets', async () => {
    await edit(savedWorkout([movement(rowing, [set('one', everything)])]));
    await type(field('Duration minutes')!, '1:60:00');
    await act(async () => button('Add set', card()).click());
    expect(field('Duration minutes')!.value).toBe('1:60:00');
    expect(document.activeElement).toBe(field('Duration minutes'));
    expect(timeProblem()).toBe(UNREADABLE);
    await type(field('Duration minutes')!, '30');
    await act(async () => button('Add set', card()).click());
    expect(container.querySelector('.cardio-entry')).toBeNull();
    expect(container.querySelectorAll('[data-set-key]')).toHaveLength(2);
  });

  it('says what is wrong as soon as the field is left, and keeps the saved time', async () => {
    await edit(savedWorkout([movement(rowing, [set('one', everything), set('two')])]));
    await act(async () => container.querySelector<HTMLElement>('.completed-set-summary')!.click());
    const time = field('Duration minutes')!;
    act(() => time.focus());
    await type(time, '1:60');
    act(() => time.blur());
    expect(time.value).toBe('1:60');
    expect(timeProblem()).toBe(UNREADABLE);
    expect(totals()!.textContent).toContain('45:00');
    // Leaving it empty is an answer too.
    act(() => time.focus());
    await type(time, '');
    act(() => time.blur());
    expect(timeProblem()).toBeNull();
    expect((await save()).movements[0].sets[0].duration_seconds).toBeNull();
  });

  it('leaves the button being pressed where it is until the press is over', async () => {
    await edit(savedWorkout([movement(rowing, [set('one', everything)])]));
    const time = field('Duration minutes')!;
    act(() => time.focus());
    await type(time, '1:60:00');
    const save = container.querySelector('.finish-workout-bottom')!;
    // The message above the button would push it away from under the pointer.
    act(() => {
      save.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      time.blur();
    });
    expect(timeProblem()).toBeNull();
    await act(async () => save.dispatchEvent(new Event('pointerup', { bubbles: true })));
    await settle();
    expect(timeProblem()).toBe(UNREADABLE);
  });

  it('opens a folded exercise to show the time it cannot save', async () => {
    await edit(savedWorkout([movement(rowing, [set('one', everything)])]));
    await type(field('Duration minutes')!, '1:60:00');
    await press('[aria-label="Collapse Rowing"]');
    await press('.finish-workout-bottom');
    await nextFrame();
    expect(api.updateWorkout).not.toHaveBeenCalled();
    expect(container.querySelector('.movement-card.is-collapsed')).toBeNull();
    expect(document.activeElement).toBe(field('Duration minutes'));
    expect(timeProblem()).toBe(UNREADABLE);
  });

  it.each([
    [
      'a number the server would refuse',
      () => type(field('Average heart rate')!, '300'),
      '300 bpm',
    ],
    [
      'an answer from the server',
      async () => {
        vi.mocked(api.updateWorkout).mockRejectedValue(new Error('Relay could not save this.'));
      },
      'Relay could not save this.',
    ],
  ])('brings the message of a failed save into view: %s', async (_, prepare, message) => {
    // A frame can come before the message is drawn, so the scroll may not count on one.
    vi.stubGlobal('requestAnimationFrame', () => 0);
    await edit(savedWorkout([movement(rowing, [set('one', everything)])]));
    await prepare();
    await press('.finish-workout-bottom');
    await settle();
    const error = container.querySelector('.inline-error')!;
    expect(error.textContent).toContain(message);
    expect(error.getAttribute('role')).toBe('alert');
    expect(vi.mocked(HTMLElement.prototype.scrollIntoView).mock.contexts).toContain(error);
  });

  it('writes the note of the exercise, where the history shows it', async () => {
    await edit(savedWorkout([movement(rowing, [set('one', everything)], 'Easy')]));
    expect(container.querySelector('.movement-note-line')).toBeNull();
    const note = card().querySelector<HTMLTextAreaElement>('[aria-label="Note for Rowing"]')!;
    expect(note.value).toBe('Easy');
    await type(note, 'Easy, with a headwind');
    const payload = await save();
    expect(payload.movements[0].notes).toBe('Easy, with a headwind');
    expect(payload.movements[0].sets[0].notes).toBeNull();
  });

  it('adds a set from the menu, which brings the set rows and the totals', async () => {
    await edit(savedWorkout([movement(rowing, [set('one', everything)])]));
    await act(async () => button('Add set', card()).click());
    expect(container.querySelectorAll('.set-grid .set-details')).toHaveLength(2);
    expect(button('＋ Add set', card())).toBeDefined();
  });

  it('shows several sets as rows with all their facts, under the totals', async () => {
    await edit(
      savedWorkout([
        movement(rowing, [
          set('one', { duration_seconds: 600, distance_km: 2.1, calories_kcal: 110 }),
          set('two', { duration_seconds: 450, distance_km: 1.8, average_heart_rate_bpm: 158 }),
        ]),
      ]),
    );
    expect(totals()!.textContent).toBe('Time17:30Distance3.9 kmCalories110 kcal');
    expect(
      [...container.querySelectorAll('.completed-set-cardio')].map((item) => item.textContent),
    ).toEqual(['10:00 2.1 km 110 kcal ', '7:30 1.8 km 158 bpm ']);
    await act(async () =>
      container.querySelectorAll<HTMLElement>('.completed-set-summary')[1].click(),
    );
    expect(field('Duration minutes')!.value).toBe('7:30');
    expect(field('Active calories')).not.toBeNull();
  });

  it("lists a run's step rate in its row too", async () => {
    const run = { duration_seconds: 600, speed_kph: 10.1, steps_per_minute: 168 };
    await edit(savedWorkout([movement(rowing, [set('one', run), set('two', run)])]));
    expect(container.querySelector('.completed-set-cardio')!.textContent).toBe(
      '10:00 10.1 km/h 168 spm ',
    );
  });

  it('keeps the strength editor for a session with strength training in it', async () => {
    const press = movement(bench, [set('press', { reps: 8, weight_kg: 80 })]);
    await edit(savedWorkout([press, movement(rowing, [set('one', everything)])]));
    expect(totals()!.textContent).toContain('Reps8');
    expect(container.querySelector('.cardio-set-fields')).toBeNull();
    expect(container.querySelectorAll('.set-grid')).toHaveLength(2);
    expect(
      card().compareDocumentPosition(container.querySelector('.workout-details-disclosure')!) &
        Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
    const payload = await save();
    expect(payload.movements[1].sets[0]).toMatchObject(everything);
  });
});

describe('a cardio set in a workout that is under way', () => {
  it('is not ticked with a time that cannot be read, and can be corrected', async () => {
    await live({ duration_seconds: 600 });
    const time = field('Duration minutes')!;
    act(() => time.focus());
    await type(time, '1:60:00');
    await press('.row-complete-button');
    expect(container.querySelector('.set-details.completed')).toBeNull();
    expect(timeProblem()).toBe(UNREADABLE);
    await press('.exercise-complete-button');
    expect(container.querySelector('.set-details.completed')).toBeNull();

    await type(time, '0:90');
    await press('.row-complete-button');
    expect(container.querySelector('.completed-set-cardio')!.textContent).toBe('1:30 ');
  });

  it('does not log a suggested time because other text could not be read', async () => {
    await live(
      { duration_seconds: 600, completed: true },
      { duration_seconds: 2700, fromPrevious: true },
    );
    const saved = () =>
      readActiveWorkoutDraft()!.movements[0].sets.map((item) => [
        item.duration_seconds,
        workoutSetForAutoSave('cardio', item).completed,
      ]);
    const time = field('Duration minutes')!;
    act(() => time.focus());
    for (const text of ['1', '1:', '1:60', '1:60:00']) await type(time, text);
    act(() => time.blur());
    await settle();
    expect(timeProblem()).toBe(UNREADABLE);
    expect(saved()).toEqual([
      [600, true],
      [2700, false],
    ]);
    // Another measurement was entered: from here on the set is no suggestion any more.
    await type(field('Distance kilometres')!, '9');
    for (const text of ['1:6', '1:60']) await type(time, text);
    await settle();
    expect(saved()[1]).toEqual([2700, true]);
  });

  it.each(['corrected', 'emptied', 'deleted'])(
    'can be finished once the time is %s',
    async (how) => {
      await live({ duration_seconds: 600, completed: true }, { duration_seconds: 300 });
      await type(field('Duration minutes')!, '1:60:00');
      await press('.live-workout-finish-bottom');
      await settle();
      expect(container.querySelector('.logger-screen')).not.toBeNull();
      expect(document.querySelector('dialog[open]')).toBeNull();
      expect(timeProblem()).toBe(UNREADABLE);

      if (how === 'deleted') await press('.set-editor-delete');
      else await type(field('Duration minutes')!, how === 'corrected' ? '5' : '');
      await press('.live-workout-finish-bottom');
      await settle();
      expect(
        document.querySelector('dialog[open]') ?? !container.querySelector('.logger-screen'),
      ).toBeTruthy();
    },
  );
});

it('forgets text that cannot be read once a value from elsewhere replaces it', async () => {
  const onRefused = vi.fn();
  const show = (seconds: number) =>
    act(async () =>
      root.render(<CardioTimeInput seconds={seconds} onUpdate={vi.fn()} onRefused={onRefused} />),
    );
  await show(600);
  const time = container.querySelector('input')!;
  act(() => time.focus());
  await type(time, '1:60:00');
  act(() => time.blur());
  expect(onRefused).toHaveBeenLastCalledWith(true);
  await show(1500);
  expect(time.value).toBe('25');
  expect(onRefused).toHaveBeenLastCalledWith(false);
});
