// @vitest-environment jsdom
// @ts-expect-error -- the app has no types for Node, which runs its tests
import { setFlagsFromString } from 'node:v8';
// @ts-expect-error -- as above
import { runInNewContext } from 'node:vm';
import { act } from 'react';
import { type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ProgressScreen } from './App';
import { api } from './api';
import type { ExerciseDetailHeader } from './ProgressScreen';
import { createToastRoot } from './toastTestUtils';
import type { Exercise } from './types';

const pec: Exercise = {
  id: 'pec',
  name: 'Pec Deck',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest',
  equipment: 'Machine',
  is_custom: true,
  is_favorite: false,
  muscle_contributions: [],
};
const row = { ...pec, id: 'row', name: 'Cable Row', muscle_group: 'Back' };
const run: Exercise = { ...pec, id: 'run', name: 'Running', category: 'cardio', kind: 'cardio' };
const library = { summaries: [], loading: false, error: false, retry: () => {} };
const nothing: [] = [];
let root: Root, host: HTMLDivElement, header: ExerciseDetailHeader | null;
const setHeader = (next: ExerciseDetailHeader | null) => {
  header = next;
};

/** As in the app: a new refresh function in every render, and new exercises when data changed. */
const show = (revision: number, exercises: Exercise[], refresh: () => Promise<void>) =>
  act(async () =>
    root.render(
      <ProgressScreen
        exerciseLibrary={library}
        dataRevision={`${revision}`}
        exercises={exercises}
        measurements={nothing}
        personalRecords={nothing}
        cardio={{ rows: exercises.slice(2), summaries: [], sessions: new Map() }}
        renderCardio={() => null}
        onOpenWorkout={() => {}}
        onExercisesMerged={refresh}
        onDetailChange={setHeader}
        embedded
        browseFirst
      />,
    ),
  );
const open = (id: string) =>
  act(async () => host.querySelector<HTMLElement>(`[data-exercise-id="${id}"]`)!.click());
const back = () => act(async () => header!.onBack());

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.spyOn(api, 'exerciseProgress').mockImplementation(async (id) => ({
    exercise: { ...pec, id },
    personal_best_weight_kg: 60,
    personal_best_estimated_1rm: 75,
    points: [],
  }));
  header = null;
  host = document.createElement('div');
  document.body.append(host);
  root = createToastRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('frees the data of earlier renders while workouts are saved and exercises are opened', async () => {
  setFlagsFromString('--expose-gc');
  const collectGarbage = runInNewContext('gc') as () => void;
  const loaded: WeakRef<Exercise[]>[] = [];
  const visits = [['pec'], ['row'], ['run', 'pec'], [], ['run'], ['row', 'run']];
  async function saveAndVisit(revision: number) {
    const exercises = [pec, row, run].map((exercise) => ({ ...exercise }));
    loaded.push(new WeakRef(exercises));
    // The app's refresh function knows the data of the render it was made in.
    const refresh = async () => void exercises.length;
    await show(revision, exercises, refresh);
    for (const id of visits[revision % visits.length]) {
      await open(id);
      await back();
    }
  }
  for (let revision = 1; revision <= 18; revision += 1) await saveAndVisit(revision);
  await new Promise((resolve) => setTimeout(resolve, 20));
  collectGarbage();
  const kept = loaded.flatMap((data, index) => (data.deref() ? [index + 1] : []));
  // The first render, whose functions stay in use, and the latest ones. Two functions that keep
  // each other's renders alive leave 12 or more of the 18.
  expect(kept.length, `kept: ${kept.join(', ')}`).toBeLessThanOrEqual(6);
});

it('hides the exercise that is open, and calls the newest refresh', async () => {
  const update = vi.spyOn(api, 'updateExercise').mockResolvedValue(pec);
  const [older, newest] = [vi.fn(async () => {}), vi.fn(async () => {})];
  const exercises = [pec, row, run];
  await show(1, exercises, older);
  await open('pec');
  await back();
  for (const id of ['row', 'run']) {
    await show(1, exercises, older);
    await open(id);
    const hide = header!.onToggleHidden!;
    await show(1, exercises, newest);
    // The app renders often: a function of its own for each render would keep that render.
    expect(header!.onToggleHidden).toBe(hide);
    await act(async () => hide());
    expect(update).toHaveBeenLastCalledWith(id, { hidden: true });
    await back();
  }
  expect(update).toHaveBeenCalledTimes(2);
  expect(newest).toHaveBeenCalledTimes(2);
  expect(older).not.toHaveBeenCalled();
});
