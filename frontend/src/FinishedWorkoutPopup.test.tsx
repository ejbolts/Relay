// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FinishedWorkoutPopup } from './FinishedWorkoutPopup';
import { api } from './api';
import type { FinishSummary } from './finishSummary';
import { storedWorkoutShareReminder, workoutShareReminderKey } from './workoutShareReminder';
import { UserContext } from './userContext';
import type { Routine, TrainingSplit, User, WeightMapping } from './types';

vi.mock('./api', async (importOriginal) => {
  const original = await importOriginal<typeof import('./api')>();
  return {
    ...original,
    api: {
      ...original.api,
      getWeightMapping: vi.fn(),
      getTrainingSplit: vi.fn(),
      routines: { ...original.api.routines, list: vi.fn(), save: vi.fn() },
    },
  };
});

const connection = vi.hoisted(() => ({ phase: 'online' }));
vi.mock('./connectionStatus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./connectionStatus')>()),
  useConnectionState: () => connection,
}));

const summary: FinishSummary = {
  sessionId: 'session-1',
  finishedAt: 1000,
  name: 'Lower body workout',
  workoutDate: '2026-11-17',
  durationMinutes: 72,
  sets: 15,
  volumeKg: 9800,
  previous: { workoutDate: '2026-11-13', sets: 16, volumeKg: 9350 },
  machineChanges: [{ exerciseId: 'leg-press', exerciseName: 'Leg Press' }],
  plateaus: [{ exerciseId: 'extension', exerciseName: 'Leg Extension', weightKg: 72.5, reps: 12 }],
};
const mapping = (enabled: boolean, machines = 2) =>
  ({
    enabled,
    reference_machine_id: null,
    machines: Array.from({ length: machines }, (_, index) => ({ id: `machine-${index}` })),
  }) as unknown as WeightMapping;
const routine = {
  id: 'routine',
  name: 'Upper / Lower',
  shared: false,
  days: [
    {
      workout_type_id: 'lower',
      workout_type: null,
      movements: [{ exercise_id: 'extension', exercise: { id: 'extension' }, sets: [] }],
    },
  ],
} as unknown as Routine;
const actions = {
  onClose: vi.fn(),
  onOpenWorkout: vi.fn(),
  onCompareMachines: vi.fn(),
  onNotice: vi.fn(),
};
let root: Root;
let container: HTMLDivElement;

async function render(
  value: FinishSummary = summary,
  extra: Partial<Parameters<typeof FinishedWorkoutPopup>[0]> = {},
) {
  await act(async () =>
    root.render(<FinishedWorkoutPopup summary={value} {...actions} {...extra} />),
  );
}
const popup = () => document.querySelector<HTMLDialogElement>('.finished-workout-popup')!;
const steps = () =>
  [...popup().querySelectorAll('.finished-workout-steps button')].map((item) =>
    item.textContent?.replace(/\s+/g, ' ').trim(),
  );
const byText = (text: string, scope: ParentNode = document) =>
  [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    (item) => item.textContent?.trim() === text,
  )!;
async function click(target: HTMLElement) {
  await act(async () => target.click());
}

beforeEach(() => {
  vi.clearAllMocks();
  connection.phase = 'online';
  window.localStorage.clear();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // Reduced motion closes a sheet at once instead of after its slide.
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.mocked(api.getWeightMapping).mockResolvedValue(mapping(false));
  vi.mocked(api.getTrainingSplit).mockResolvedValue({ routine_id: 'routine' } as TrainingSplit);
  vi.mocked(api.routines.list).mockResolvedValue([routine]);
  vi.mocked(api.routines.save).mockImplementation(async (saved) => saved);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it('shows the workout with its time, sets and volume, and the change from last time', async () => {
  await render();
  expect(popup().open).toBe(true);
  expect(popup().querySelector('h2')?.textContent).toBe('Lower body workout');
  expect(
    [...popup().querySelectorAll('.weekly-review-stats > div')].map((item) =>
      item.textContent?.replace(/\s+/g, ' '),
    ),
  ).toEqual(['Time1 h 12 min', 'Sets15−1', 'Volume9,800 kg+450 kg']);
  expect(popup().querySelector('.finished-workout-compared')?.textContent).toBe(
    'Compared with Fri 13 Nov',
  );
  await click(byText('View workout', popup()));
  expect(actions.onOpenWorkout).toHaveBeenCalledOnce();
});

it.each([
  ['Done', () => byText('Done', popup())],
  ['×', () => popup().querySelector<HTMLButtonElement>('.popup-dialog-close')!],
])('closes with %s', async (_name, button) => {
  await render();
  await click(button());
  expect(actions.onClose).toHaveBeenCalledOnce();
});

it('says why Share and Resume are off while the workout waits without a connection', async () => {
  const reason = () => popup().textContent?.match(/You can .* once it has synced\./)?.[0];
  await render(summary, { waiting: true });
  // Online it syncs within a moment.
  expect(reason()).toBeUndefined();

  connection.phase = 'offline';
  await render(summary, { waiting: true });
  expect(byText('Share', popup()).disabled).toBe(true);
  expect(byText('Resume workout', popup()).disabled).toBe(true);
  expect(reason()).toBe('You can share or resume it once it has synced.');

  await render(summary, { onShare: vi.fn(), onResume: vi.fn() });
  expect(reason()).toBeUndefined();
});

it('names only Resume when the share reminder is off', async () => {
  window.localStorage.setItem(workoutShareReminderKey(null), storedWorkoutShareReminder(false));
  connection.phase = 'offline';
  await render(summary, { waiting: true });
  expect(popup().textContent).toContain('You can resume it once it has synced.');
});

it('offers Share and Resume workout once the workout has saved', async () => {
  await render();
  expect(byText('Share', popup()).disabled).toBe(true);
  expect(byText('Resume workout', popup()).disabled).toBe(true);

  const onShare = vi.fn();
  const onResume = vi.fn();
  await render(summary, { onShare, onResume });
  await click(byText('Share', popup()));
  expect(onShare).toHaveBeenCalledOnce();
  await click(byText('Resume workout', popup()));
  expect(onResume).toHaveBeenCalledOnce();
});

it('leaves Share out while the share reminder is off', async () => {
  window.localStorage.setItem(workoutShareReminderKey(null), storedWorkoutShareReminder(false));
  await render(summary, { onShare: vi.fn() });
  expect(byText('Share', popup())).toBeUndefined();
  expect(byText('Done', popup())).toBeDefined();
});

it('offers to compare machines only while their weights are not yet compared', async () => {
  await render();
  expect(steps()[0]).toBe('Leg PressDifferent machine from last timeCompare machines');
  await click(popup().querySelector<HTMLButtonElement>('.finished-workout-steps button')!);
  expect(actions.onCompareMachines).toHaveBeenCalledWith('leg-press');
});

it.each([
  ['weights are already compared', mapping(true)],
  ['only one machine is saved', mapping(false, 1)],
])('leaves machines out when %s', async (_reason, value) => {
  vi.mocked(api.getWeightMapping).mockResolvedValue(value);
  await render({ ...summary, plateaus: [] });
  expect(steps()).toEqual([]);
  expect(popup().querySelector('.finished-workout-steps')).toBeNull();
});

it('sets a rep range on the split from the pop-up, suggesting one with room above the reps', async () => {
  await render({ ...summary, machineChanges: [] });
  expect(steps()).toEqual(['Leg Extension72.5 kg × 12, three sessions runningSet rep range']);
  await click(popup().querySelector<HTMLButtonElement>('.finished-workout-steps button')!);
  const dialog = document.querySelector('.rep-range-dialog')!;
  expect(dialog.querySelector('[aria-checked="true"]')?.textContent).toBe('10–15');
  await click(byText('12–15', dialog));
  await click(byText('Save', dialog));
  expect(vi.mocked(api.routines.save).mock.calls[0][0].days[0].movements[0].rep_range).toEqual({
    min: 12,
    max: 15,
  });
  expect(actions.onNotice).toHaveBeenCalledWith('Rep range saved.');
  // Done: the dialog closes and the step is gone.
  expect(document.querySelector('.rep-range-dialog')).toBeNull();
  expect(steps()).toEqual([]);
});

it('saves the range onto the split as it is now, not the copy the pop-up loaded', async () => {
  await render({ ...summary, machineChanges: [] });
  await click(popup().querySelector<HTMLButtonElement>('.finished-workout-steps button')!);
  // The split is edited elsewhere while the pop-up is open.
  const edited = {
    ...routine,
    name: 'Upper / Lower, edited',
    days: [
      {
        ...routine.days[0],
        movements: [
          ...routine.days[0].movements,
          { exercise_id: 'curl', exercise: { id: 'curl' }, sets: [] },
        ],
      },
    ],
  } as unknown as Routine;
  vi.mocked(api.routines.list).mockResolvedValue([edited]);
  await click(byText('Save', document.querySelector('.rep-range-dialog')!));
  const sent = vi.mocked(api.routines.save).mock.calls[0][0];
  expect(sent.name).toBe('Upper / Lower, edited');
  expect(sent.days[0].movements.map((item) => [item.exercise_id, item.rep_range])).toEqual([
    ['extension', { min: 10, max: 15 }],
    ['curl', undefined],
  ]);
});

it('saves nothing when the split no longer needs the range, and says so', async () => {
  await render({ ...summary, machineChanges: [] });
  await click(popup().querySelector<HTMLButtonElement>('.finished-workout-steps button')!);
  vi.mocked(api.routines.list).mockResolvedValue([{ ...routine, days: [] }]);
  const dialog = document.querySelector('.rep-range-dialog')!;
  await click(byText('Save', dialog));
  expect(api.routines.save).not.toHaveBeenCalled();
  expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('Your split has changed');
  expect(actions.onNotice).not.toHaveBeenCalled();
});

it('offers no rep range when the split does not plan the exercise, or already has a range', async () => {
  vi.mocked(api.routines.list).mockResolvedValue([
    {
      ...routine,
      days: [
        {
          ...routine.days[0],
          movements: [{ ...routine.days[0].movements[0], rep_range: { min: 8, max: 12 } }],
        },
      ],
    },
  ]);
  await render({ ...summary, machineChanges: [] });
  expect(steps()).toEqual([]);
  expect(api.getWeightMapping).not.toHaveBeenCalled();
});

it('stays quiet about a first workout: no comparison and no steps', async () => {
  await render({ ...summary, previous: null, machineChanges: [], plateaus: [], volumeKg: 0 });
  expect(popup().querySelectorAll('.weekly-delta')).toHaveLength(0);
  expect(popup().querySelector('.finished-workout-compared')).toBeNull();
  expect(popup().querySelector('.weekly-review-stats')?.textContent).toContain('Volume–');
  expect(api.getTrainingSplit).not.toHaveBeenCalled();
});

it('lists the records the workout set once they are known', async () => {
  await render(
    { ...summary, machineChanges: [], plateaus: [] },
    { records: [{ id: 'pr-1', exercise: 'Leg Press', detail: 'All-time Weight PR · 200 kg' }] },
  );
  expect(
    [...popup().querySelectorAll('.finished-workout-records li')].map((item) =>
      [item.querySelector('strong')?.textContent, item.querySelector('small')?.textContent].join(
        ' | ',
      ),
    ),
  ).toEqual(['Leg Press | All-time Weight PR · 200 kg']);
});

describe('the next reward', () => {
  const user = { id: 'sample', username: 'sample', display_name: 'Sample Lifter' } as User;
  const quiet: FinishSummary = {
    ...summary,
    machineChanges: [],
    plateaus: [],
    nextReward: {
      key: 'regular',
      name: 'Regular',
      progress: { current: 44, target: 50, unit: 'workouts' },
    },
  };
  const show = (
    value: FinishSummary,
    records?: { id: string; exercise: string; detail: string }[],
  ) =>
    act(async () =>
      root.render(
        <UserContext.Provider value={{ user } as never}>
          <FinishedWorkoutPopup summary={value} records={records} {...actions} />
        </UserContext.Provider>,
      ),
    );
  const line = () => popup().querySelector('.next-reward');

  it('is there at once when the workout has no other news', async () => {
    await show(quiet);
    expect(line()?.textContent).toContain('Next: Regular');
    expect(line()?.textContent).toContain('44 / 50 workouts');
    // Part of the summary, with nothing to press.
    expect(line()?.querySelector('button')).toBeNull();
  });

  it('gives way to a record or a tip', async () => {
    await show(quiet, [{ id: 'pr', exercise: 'Squat', detail: 'All time Weight PR' }]);
    expect(line()).toBeNull();
    await show({ ...summary, nextReward: quiet.nextReward });
    expect(steps()).not.toHaveLength(0);
    expect(line()).toBeNull();
  });

  it('is absent from a summary without one, such as an older one kept on the device', async () => {
    await show({ ...quiet, nextReward: undefined });
    expect(line()).toBeNull();
  });
});
