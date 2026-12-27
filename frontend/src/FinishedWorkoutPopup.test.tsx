// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FinishedWorkoutPopup } from './FinishedWorkoutPopup';
import { api } from './api';
import type { FinishLift, FinishNews, FinishTip } from './finishLines';
import type { FinishSummary } from './finishSummary';
import { storedWorkoutShareReminder, workoutShareReminderKey } from './workoutShareReminder';
import { UserContext } from './userContext';
import type { Routine, User } from './types';

vi.mock('./api', async (importOriginal) => {
  const original = await importOriginal<typeof import('./api')>();
  return {
    ...original,
    api: {
      ...original.api,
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
  machineChanges: [],
  plateaus: [],
};
const withNews = (
  news: Partial<FinishNews>,
  records?: FinishSummary['records'],
): FinishSummary => ({
  ...summary,
  news: { greeting: null, lifts: [], tip: null, ...news },
  ...(records && { records }),
});
const machinesTip: FinishTip = {
  kind: 'machines',
  exerciseId: 'leg-press',
  exerciseName: 'Leg Press',
};
const rangeTip: FinishTip = {
  kind: 'range',
  exerciseId: 'extension',
  exerciseName: 'Leg Extension',
  weightKg: 72.5,
  reps: 12,
  routineId: 'routine',
};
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
const kicker = () => popup().querySelector('.section-kicker')?.textContent;
const steps = () =>
  [...popup().querySelectorAll('.finished-workout-step button')].map((item) =>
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

it('offers to compare machines', async () => {
  await render(withNews({ tip: machinesTip }));
  expect(steps()[0]).toBe('Leg PressDifferent machine from last timeCompare machines');
  await click(popup().querySelector<HTMLButtonElement>('.finished-workout-step button')!);
  expect(actions.onCompareMachines).toHaveBeenCalledWith('leg-press');
});

it('sets a rep range on the split from the pop-up, suggesting one with room above the reps', async () => {
  await render(withNews({ tip: rangeTip }));
  expect(steps()).toEqual(['Leg Extension72.5 kg × 12, three sessions runningSet rep range']);
  await click(popup().querySelector<HTMLButtonElement>('.finished-workout-step button')!);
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
  await render(withNews({ tip: rangeTip }));
  await click(popup().querySelector<HTMLButtonElement>('.finished-workout-step button')!);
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
  await render(withNews({ tip: rangeTip }));
  await click(popup().querySelector<HTMLButtonElement>('.finished-workout-step button')!);
  vi.mocked(api.routines.list).mockResolvedValue([{ ...routine, days: [] }]);
  const dialog = document.querySelector('.rep-range-dialog')!;
  await click(byText('Save', dialog));
  expect(api.routines.save).not.toHaveBeenCalled();
  expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('Your split has changed');
  expect(actions.onNotice).not.toHaveBeenCalled();
});

it('stays quiet about a workout without news: no comparison, lines or step', async () => {
  await render({ ...withNews({}), previous: null, volumeKg: 0 });
  expect(kicker()).toBe('WORKOUT FINISHED');
  expect(popup().querySelectorAll('.weekly-delta')).toHaveLength(0);
  expect(popup().querySelector('.finished-workout-compared')).toBeNull();
  expect(popup().querySelector('.weekly-review-stats')?.textContent).toContain('Volume–');
  expect(popup().querySelector('.finished-workout-lifts')).toBeNull();
  expect(popup().querySelector('.finished-workout-step')).toBeNull();
});

it.each([
  ['first', 'YOUR FIRST WORKOUT'],
  ['back', 'WELCOME BACK'],
] as const)('greets in the line over the title: %s', async (greeting, text) => {
  await render(withNews({ greeting }));
  expect(kicker()).toBe(text);
});

describe('the lifts that got better', () => {
  const lift = (name: string, fields: Partial<FinishLift> = {}): FinishLift => ({
    exerciseId: name,
    name,
    kind: 'record',
    scope: 'all_time',
    load: 'plain',
    set: { weightKg: 102.5, reps: 5 },
    beat: { weightKg: 100, reps: 5 },
    ...fields,
  });
  const five = ['Bench Press', 'Row', 'Squat', 'Curl', 'Dip'].map((name) => lift(name));
  const lines = () =>
    [...popup().querySelectorAll('.finished-workout-lifts li')].map((item) =>
      item.textContent?.replace(/\u00a0/g, ' '),
    );
  const icons = () =>
    [...popup().querySelectorAll('.finished-workout-lifts li')].map((item) =>
      item.classList.contains('is-record'),
    );

  it('names three and counts the rest', async () => {
    await render(withNews({ lifts: five }));
    expect(lines()).toEqual([
      'Bench PressRecord: 102.5 kg × 5 · beat 100 kg × 5',
      'RowRecord: 102.5 kg × 5 · beat 100 kg × 5',
      'SquatRecord: 102.5 kg × 5 · beat 100 kg × 5',
      'and 2 more',
    ]);
  });

  it('gives a trophy to a record alone', async () => {
    await render(withNews({ lifts: [lift('Row'), lift('Squat', { kind: 'heaviest' })] }));
    expect(lines()[1]).toBe('Squat102.5 kg × 5 · heaviest yet');
    expect(icons()).toEqual([true, false]);
  });

  it('keeps its rows when the server answers, and corrects what they say', async () => {
    const news = { lifts: five.slice(0, 2), tip: machinesTip };
    await render(withNews(news));
    const rows = [...popup().querySelectorAll('.finished-workout-body > *, li')];
    await render(
      withNews(news, [
        { id: 'pr-1', exercise_id: 'Bench Press', scope: 'all_time' },
        { id: 'pr-2', exercise_id: 'Deadlift', scope: 'all_time' },
      ]),
    );
    expect([...popup().querySelectorAll('.finished-workout-body > *, li')]).toEqual(rows);
    expect(lines()).toEqual([
      'Bench PressRecord: 102.5 kg × 5 · beat 100 kg × 5',
      'Row102.5 kg × 5 · best today',
    ]);
    expect(icons()).toEqual([true, false]);
    // Shorter words keep the room of the first ones, so large text does not move either.
    const opened = [...popup().querySelectorAll<HTMLElement>('small[data-opened]')].map((item) =>
      item.dataset.opened?.replace(/\s+/g, ' '),
    );
    expect(opened).toEqual(Array(2).fill('102.5 kg × 5 · beat 100 kg × 5'));
  });
});

it('counts working sets, and names warm-ups and cardio beside them', async () => {
  const note = () => popup().querySelector('.finished-workout-compared')?.textContent;
  const tile = () => popup().querySelectorAll('.weekly-review-stats > div')[1].textContent;
  await render({ ...summary, warmups: 2, cardio: 1 });
  expect(note()).toBe('Plus 2 warm-ups and 1 cardio · compared with Fri 13 Nov');
  // Cardio alone is no set, and no fewer sets than last time.
  await render({ ...summary, sets: 0, cardio: 1, volumeKg: 0 });
  expect(tile()).toBe('Cardio1');
  expect(note()).toBeUndefined();
});

it('opens a summary kept by an earlier release', async () => {
  await render({
    ...summary,
    machineChanges: [{ exerciseId: 'leg-press', exerciseName: 'Leg Press' }],
  });
  expect(popup().querySelector('h2')?.textContent).toBe('Lower body workout');
  expect(popup().querySelector('.finished-workout-lifts')).toBeNull();
  expect(steps()).toEqual([]);
});

describe('the next reward', () => {
  const user = { id: 'sample', username: 'sample', display_name: 'Sample Lifter' } as User;
  const reward = {
    key: 'regular',
    name: 'Regular',
    progress: { current: 44, target: 50, unit: 'workouts' },
  };
  const show = (value: FinishSummary) =>
    act(async () =>
      root.render(
        <UserContext.Provider value={{ user } as never}>
          <FinishedWorkoutPopup summary={value} {...actions} />
        </UserContext.Provider>,
      ),
    );
  const line = () => popup().querySelector('.next-reward');

  it('is there at once when the workout has no other news', async () => {
    await show(withNews({ reward }));
    expect(line()?.textContent).toContain('Next: Regular');
    expect(line()?.textContent).toContain('44 / 50 workouts');
    // Part of the summary, with nothing to press.
    expect(line()?.querySelector('button')).toBeNull();
  });

  it('gives way to a lift or a tip', async () => {
    const heaviest: FinishLift = {
      exerciseId: 'squat',
      name: 'Squat',
      kind: 'heaviest',
      scope: 'all_time',
      load: 'plain',
      set: { weightKg: 100, reps: 5 },
    };
    await show(withNews({ reward, lifts: [heaviest] }));
    expect(line()).toBeNull();
    await show(withNews({ reward, tip: machinesTip }));
    expect(steps()).not.toHaveLength(0);
    expect(line()).toBeNull();
  });

  it('is absent from a summary without one, such as an older one kept on the device', async () => {
    await show(summary);
    expect(line()).toBeNull();
  });
});
