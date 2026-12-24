// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi, type Mock } from 'vitest';
import { api } from './api';
import { useActiveWorkoutSync } from './activeWorkoutSync';
import { CachedTabPanel } from './CachedTabPanel';
import { usePanelShown } from './panelShown';
import { useAppGuideOpen } from './useAppGuideOpen';
import { useLiveMuscleSets } from './useLiveMuscleSets';
import {
  clearActiveWorkoutDraft,
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
  type ActiveWorkoutDraft,
} from './workoutDraft';

// Every tap in a workout saves its draft. These say when that draws the app again, and when not.

const DRAFT: ActiveWorkoutDraft = {
  version: 1,
  startedAt: Date.UTC(2026, 11, 24, 9),
  updatedAt: Date.UTC(2026, 11, 24, 9),
  name: 'Push day',
  workoutDate: '2026-12-24',
  category: 'push',
  notes: '',
  movements: [
    {
      key: 'movement',
      exerciseId: 'bench',
      notes: '',
      machinePhotoIds: [],
      supersetKey: null,
      isComplete: false,
      sets: ['one', 'two'].map((key) => ({
        key,
        reps: 8,
        weight_kg: 60,
        rpe: null,
        rest_seconds: 90,
        duration_seconds: null,
        distance_km: null,
        incline_percent: null,
        speed_kph: null,
        notes: null,
        completed: false,
      })),
    },
  ],
};
/** The draft with a change to its first set. */
const withSet = (draft: ActiveWorkoutDraft, change: object): ActiveWorkoutDraft => ({
  ...draft,
  movements: draft.movements.map((movement) => ({
    ...movement,
    sets: movement.sets.map((set, index) => (index ? set : { ...set, ...change })),
  })),
});

let host: HTMLElement;
let root: Root;
let drawn: Mock<(shown: unknown) => void>;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  localStorage.clear();
  drawn = vi.fn();
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const save = (draft: ActiveWorkoutDraft) => act(async () => void writeActiveWorkoutDraft(draft));

it('draws the app again only for what it shows of the live workout', async () => {
  function App() {
    drawn(useLiveMuscleSets(null, [], []).workoutId);
    return null;
  }
  await save(DRAFT);
  await act(async () => root.render(<App />));
  drawn.mockClear();

  const typed = { ...withSet(DRAFT, { weight_kg: 62.5, reps: 7, rpe: 8 }), notes: 'Slow' };
  await save(typed);
  await save({ ...typed, updatedAt: typed.updatedAt + 60_000 });
  expect(drawn).not.toHaveBeenCalled();

  let latest = typed;
  for (const change of [
    (draft) => withSet(draft, { completed: true }),
    (draft) => ({ ...draft, name: 'Heavy push' }),
    (draft) => ({ ...draft, workoutDate: '2026-12-23' }),
    // The type can change on another phone; the day on Home then takes the new colour.
    (draft) => ({ ...draft, category: 'pull' as const }),
    (draft) => ({ ...draft, workoutTypeId: 'arms' }),
    (draft) => ({ ...draft, movements: [] }),
  ] satisfies ((draft: ActiveWorkoutDraft) => ActiveWorkoutDraft)[]) {
    drawn.mockClear();
    latest = change(latest);
    await save(latest);
    expect(drawn).toHaveBeenCalled();
  }
  drawn.mockClear();
  await act(async () => clearActiveWorkoutDraft());
  expect(drawn).toHaveBeenLastCalledWith(null);
});

it('does not draw the app again for a save on its way to the server', async () => {
  vi.useFakeTimers();
  vi.spyOn(api, 'activeWorkout').mockResolvedValue({ revision: 0, draft: null });
  const put = vi
    .spyOn(api, 'syncActiveWorkout')
    .mockImplementation(async ({ draft }) => ({ revision: 1, draft, conflict: false }));
  function App() {
    drawn(useActiveWorkoutSync('me').conflict);
    return null;
  }
  await act(async () => root.render(<App />));
  await act(async () => vi.advanceTimersByTimeAsync(0));
  drawn.mockClear();
  await save(DRAFT);
  await act(async () => vi.advanceTimersByTimeAsync(1_000));
  expect(put).toHaveBeenCalled();
  expect(drawn).not.toHaveBeenCalled();
});

it('reads an unchanged draft from its text once, and nobody can change what the others read', async () => {
  await save({ ...DRAFT, name: 'Not read before' });
  const parse = vi.spyOn(JSON, 'parse');
  const first = readActiveWorkoutDraft()!;
  expect(readActiveWorkoutDraft()).toBe(first);
  expect(parse).toHaveBeenCalledTimes(1);
  expect(() => {
    first.movements[0].sets[0].reps = 1;
  }).toThrow(TypeError);

  await save(withSet(DRAFT, { reps: 9 }));
  expect(readActiveWorkoutDraft()?.movements[0].sets[0].reps).toBe(9);
  await act(async () => clearActiveWorkoutDraft());
  expect(readActiveWorkoutDraft()).toBeNull();
});

it('tells a screen behind the open workout that it cannot be seen', async () => {
  const Screen = () => <p>{usePanelShown() ? 'seen' : 'covered'}</p>;
  const show = (inert: boolean) =>
    act(async () =>
      root.render(
        <CachedTabPanel active inert={inert}>
          <Screen />
        </CachedTabPanel>,
      ),
    );
  await show(false);
  expect(host.textContent).toBe('seen');
  await show(true);
  expect(host.textContent).toBe('covered');
  await show(false);
  expect(host.textContent).toBe('seen');
});

it('marks the page while the tour or the step after it is open', async () => {
  const Guide = () => {
    useAppGuideOpen();
    return null;
  };
  const marked = () => document.documentElement.classList.contains('app-guide-open');
  await act(async () => root.render(<Guide key="tour" />));
  expect(marked()).toBe(true);
  // The next step opens as the tour closes.
  await act(async () => root.render(<Guide key="import" />));
  expect(marked()).toBe(true);
  await act(async () => root.render(null));
  expect(marked()).toBe(false);
});
