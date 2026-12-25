// @vitest-environment jsdom
import { act, type ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { api } from './api';
import { readDashboardCache, readWorkoutCache, writeDashboardCache } from './workoutCache';
import {
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
  type ActiveWorkoutDraft,
} from './workoutDraft';
import { createWorkoutSet } from './workoutSets';
import type { BodyMeasurement, DashboardData, Exercise, TrackedWorkout } from './types';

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
      getWorkoutTypeColors: vi.fn().mockResolvedValue({}),
      listMachinePhotos: vi.fn().mockResolvedValue([]),
      lastUsedMachinePhotos: vi.fn().mockResolvedValue([]),
      createWorkout: vi.fn(),
      updateWorkout: vi.fn(),
    },
    revisionAfterSave: vi.fn(() => null),
  };
});
/** The exercise of every card that is drawn, in order. */
const drawn = vi.hoisted(() => [] as string[]);
vi.mock('./rememberedCard', async (importOriginal) => {
  const { remembered } = await importOriginal<typeof import('./rememberedCard')>();
  return {
    remembered: <P extends { movement: { exercise: Exercise } }>(Card: ComponentType<P>) =>
      remembered<P>((props) => {
        drawn.push(props.movement.exercise.name);
        return <Card {...props} />;
      }),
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
  muscle_set_credits: [
    { muscle_name: 'Chest', sets: 1 },
    { muscle_name: 'Triceps', sets: 0.5 },
  ],
};
const row: Exercise = { ...bench, id: 'row', name: 'Cable row', muscle_group: 'Back' };
const curl: Exercise = { ...bench, id: 'curl', name: 'Biceps curl', muscle_group: 'Biceps' };
const TODAY = '2026-10-20';
let root: Root;
let container: HTMLDivElement;

/** A live workout of three exercises with three suggested sets each; the last two are a superset. */
function liveDraft(): ActiveWorkoutDraft {
  vi.mocked(api.listExercises).mockResolvedValue([bench, row, curl]);
  const startedAt = Date.now() - 60_000;
  return {
    version: 1,
    startedAt,
    updatedAt: startedAt,
    lastActiveAt: startedAt,
    inactiveFinishAt: startedAt + 3 * 60 * 60 * 1000,
    name: 'Push workout',
    workoutDate: TODAY,
    category: 'push',
    notes: '',
    movements: [bench, row, curl].map((exercise, index) => ({
      key: `movement-${index}`,
      exerciseId: exercise.id,
      notes: '',
      machinePhotoIds: [],
      supersetKey: index ? 'pair' : null,
      isComplete: false,
      sets: [0, 1, 2].map((set) => ({
        ...createWorkoutSet('strength'),
        key: `set-${index}-${set}`,
        reps: 8,
        weight_kg: 60,
        rest_seconds: 0,
        set_type: 'normal' as const,
        warmup: false,
        completed: false,
        fromPrevious: true,
      })),
    })),
  };
}
const benchBefore = (reps: number, workoutDate: string) =>
  ({
    id: `bench-${workoutDate}`,
    name: 'Earlier push',
    workout_date: workoutDate,
    created_at: `${workoutDate}T10:00:00Z`,
    category: 'push',
    notes: null,
    movements: [
      {
        id: 'earlier-bench',
        exercise: bench,
        notes: null,
        order_index: 0,
        machine_photos: [],
        sets: [
          {
            ...createWorkoutSet('strength'),
            id: 's',
            order_index: 0,
            reps,
            weight_kg: 70,
            completed: true,
          },
        ],
      },
    ],
  }) as unknown as TrackedWorkout;

async function mount() {
  await act(async () => root.render(<App />));
}
const cards = () => [...container.querySelectorAll<HTMLElement>('.movement-card')];
const card = (name: string) =>
  cards().find((item) => item.querySelector('h2')?.textContent === name)!;
const button = (scope: ParentNode, label: string) =>
  [...scope.querySelectorAll('button')].find(
    (item) => item.getAttribute('aria-label') === label || item.textContent?.includes(label),
  )!;
const click = (target: HTMLElement) => act(async () => target.click());
/** The exercises drawn by an action. */
async function drawnBy(action: () => Promise<unknown>) {
  drawn.length = 0;
  await action();
  return [...new Set(drawn)];
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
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
  vi.mocked(api.dashboard).mockResolvedValue({
    recommendation: null,
    weekly_sets: { week_start: '2026-10-19', week_end: '2026-10-25', muscle_groups: [] },
  } as unknown as DashboardData);
  vi.mocked(api.listWorkouts).mockResolvedValue([]);
  vi.mocked(api.listBodyMeasurements).mockResolvedValue([
    {
      id: 'weigh-in',
      measurement_date: TODAY,
      weight_kg: 80,
      body_fat_pct: null,
      notes: null,
      is_sample: false,
      created_at: `${TODAY}T07:00:00Z`,
    } satisfies BodyMeasurement,
  ]);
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
  vi.mocked(api.listMachinePhotos).mockResolvedValue([]);
  vi.mocked(api.lastUsedMachinePhotos).mockResolvedValue([]);
  vi.mocked(readDashboardCache).mockResolvedValue(null);
  vi.mocked(writeDashboardCache).mockResolvedValue(undefined);
  vi.mocked(readWorkoutCache).mockResolvedValue(null);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('exercise cards in a live workout', () => {
  it('draws only the exercise whose set was ticked, changed or added', async () => {
    writeActiveWorkoutDraft(liveDraft());
    await mount();
    expect(cards()).toHaveLength(3);
    const own = card('Bench press');
    expect(await drawnBy(() => click(button(own, 'Complete set 1')))).toEqual(['Bench press']);
    expect(await drawnBy(() => click(button(own, 'Add set')))).toEqual(['Bench press']);

    await click(own.querySelector<HTMLElement>('.completed-set-weight')!);
    const reps = own.querySelector<HTMLInputElement>('input[aria-label*="eps"]')!;
    const typed = await drawnBy(() =>
      act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(reps, '11');
        reps.dispatchEvent(new Event('input', { bubbles: true }));
      }),
    );
    expect(typed).toEqual(['Bench press']);
    expect(readActiveWorkoutDraft()!.movements[0].sets.some((set) => set.reps === 11)).toBe(true);
  });

  it('acts on what every exercise holds now, also from cards that were not drawn again', async () => {
    writeActiveWorkoutDraft(liveDraft());
    await mount();
    for (const name of ['Bench press', 'Cable row', 'Biceps curl', 'Bench press']) {
      await click(
        [...card(name).querySelectorAll('button')].find(
          (item) =>
            /^Complete set/.test(item.getAttribute('aria-label') ?? '') &&
            item.getAttribute('aria-pressed') !== 'true',
        )!,
      );
    }
    await click(button(card('Cable row'), 'Add set'));
    expect(
      readActiveWorkoutDraft()!.movements.map((movement) =>
        movement.sets.map((set) => (set.completed ? 'x' : '-')).join(''),
      ),
    ).toEqual(['xx-', 'x---', 'x--']);
  });

  it('marks the partner of a superset as next when the other one is ticked', async () => {
    writeActiveWorkoutDraft(liveDraft());
    await mount();
    const next = () =>
      cards()
        .filter((item) => item.querySelector('.superset-up-next'))
        .map((item) => item.querySelector('h2')?.textContent);
    await click(button(card('Cable row'), 'Complete set 1'));
    expect(next()).toEqual(['Biceps curl']);
    await click(button(card('Biceps curl'), 'Complete set 1'));
    expect(next()).toEqual([]);
  });

  it('renumbers the others and drops their superset name when an exercise is removed', async () => {
    writeActiveWorkoutDraft(liveDraft());
    await mount();
    expect(card('Biceps curl').textContent).toContain('Superset · Cable row + Biceps curl');
    const numbered = () => cards().map((item) => item.querySelector('header b')?.textContent);
    const all = numbered();
    await click(button(card('Cable row'), 'Remove exercise'));
    expect(cards().map((item) => item.querySelector('h2')?.textContent)).toEqual([
      'Bench press',
      'Biceps curl',
    ]);
    expect(numbered()).toEqual(all.slice(0, 2));
    expect(card('Biceps curl').textContent).not.toContain('Superset ·');
  });

  it('shows what was lifted last time when the training arrives after the cards', async () => {
    let arrive: (workouts: TrackedWorkout[]) => void = () => undefined;
    // The device's own copy is on the screen; the server still has yesterday's workout to add.
    vi.mocked(readWorkoutCache).mockResolvedValue({
      workouts: [],
      measurements: [],
      personalRecords: [],
      revision: 'before',
    });
    vi.mocked(api.listWorkouts).mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    writeActiveWorkoutDraft(liveDraft());
    await mount();
    expect(card('Bench press').textContent).not.toContain('Yesterday');
    const late = await drawnBy(() => act(async () => arrive([benchBefore(5, '2026-10-19')])));
    expect(card('Bench press').textContent).toContain('Yesterday');
    expect(late).toEqual(['Bench press']);
    // Still open the next day: the same training is no longer yesterday's.
    vi.setSystemTime(new Date('2026-10-21T00:05:00'));
    await click(button(card('Cable row'), 'Complete set 1'));
    expect(card('Bench press').textContent).not.toContain('Yesterday');
  });

  it('carries a ticked weight down to the next set, in this exercise alone', async () => {
    writeActiveWorkoutDraft(liveDraft());
    await mount();
    const own = card('Bench press');
    const weights = (name: string) =>
      readActiveWorkoutDraft()!
        .movements.find((movement) => movement.exerciseId === name)!
        .sets.map((set) => set.weight_kg);
    await click(own.querySelector<HTMLElement>('.completed-set-weight')!);
    const input = own.querySelector<HTMLInputElement>('input[aria-label*="eight"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '65');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click(button(own, 'Complete set 1'));
    expect(weights('bench')).toEqual([65, 65, 60]);
    expect(own.textContent!.match(/65/g)!.length).toBeGreaterThanOrEqual(2);
    expect(weights('row')).toEqual([60, 60, 60]);
  });
});
