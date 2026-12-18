// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ExerciseLibraryList } from './ExerciseLibraryList';
import * as filters from './exerciseLibraryFilter';
import type { Exercise } from './types';

vi.mock('./exerciseLibraryFilter', async (original) => {
  const actual = await original<typeof import('./exerciseLibraryFilter')>();
  return { ...actual, filterExerciseLibrary: vi.fn(actual.filterExerciseLibrary) };
});

const exercises: Exercise[] = Array.from({ length: 3 }, (_, index) => ({
  id: `exercise-${index}`,
  name: `Exercise ${index}`,
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest',
  equipment: 'Barbell',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
  partial_sets_enabled: true,
  muscle_set_credits: [{ muscle_name: 'Pectorals', sets: 1 }],
}));
const library = { summaries: [], loading: false, error: false, retry: () => {} };
let root: Root, host: HTMLDivElement;
const row = (id: string) =>
  host.querySelector<HTMLButtonElement>(`.exercise-list-open[data-exercise-id="${id}"]`)!;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  localStorage.clear();
  vi.mocked(filters.filterExerciseLibrary).mockClear();
  vi.unstubAllGlobals();
});

it('keeps its filtering and rows when only its callbacks change, and its rows call the latest ones', async () => {
  const firstOpen = vi.fn();
  const firstIntent = vi.fn();
  const render = (onOpen: (id: string) => void, onIntent?: (id: string) => void) =>
    act(async () =>
      root.render(
        <ExerciseLibraryList
          exercises={exercises}
          library={library}
          onOpen={onOpen}
          onIntent={onIntent}
          onCreate={() => {}}
        />,
      ),
    );
  await render(firstOpen, firstIntent);
  const filtered = vi.mocked(filters.filterExerciseLibrary).mock.calls.length;
  const button = row('exercise-1');
  expect(filtered).toBeGreaterThan(0);

  // Opening an exercise renders the hidden list again with new callbacks and no intent.
  const nextOpen = vi.fn();
  await render(nextOpen);
  expect(vi.mocked(filters.filterExerciseLibrary).mock.calls.length).toBe(filtered);
  expect(row('exercise-1')).toBe(button);
  await act(async () => row('exercise-1').focus());
  expect(firstIntent).not.toHaveBeenCalled();
  await act(async () => row('exercise-1').click());
  expect(nextOpen).toHaveBeenCalledWith('exercise-1');
  expect(firstOpen).not.toHaveBeenCalled();

  // Back on the list, intent comes back with the newest callback.
  const nextIntent = vi.fn();
  await render(nextOpen, nextIntent);
  await act(async () => row('exercise-2').focus());
  expect(nextIntent).toHaveBeenCalledWith('exercise-2');
  expect(firstIntent).not.toHaveBeenCalled();
});

it('filters again when what it shows changes', async () => {
  const onOpen = vi.fn();
  await act(async () =>
    root.render(<ExerciseLibraryList exercises={exercises} library={library} onOpen={onOpen} />),
  );
  const filtered = vi.mocked(filters.filterExerciseLibrary).mock.calls.length;
  const more = [...exercises, { ...exercises[0], id: 'exercise-new', name: 'New exercise' }];
  await act(async () =>
    root.render(<ExerciseLibraryList exercises={more} library={library} onOpen={onOpen} />),
  );
  expect(vi.mocked(filters.filterExerciseLibrary).mock.calls.length).toBeGreaterThan(filtered);
  expect(row('exercise-new')).not.toBeNull();
});
