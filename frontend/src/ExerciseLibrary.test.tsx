// @vitest-environment jsdom
import { act, useState } from 'react';
import { type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ProgressScreen } from './App';
import { api } from './api';
import { LAST_USER_KEY } from './deviceAccount';
import { invalidateRevisionCache } from './revisionReadCache';
import { ExerciseOptionsMenu } from './ExerciseOptionsMenu';
import { useExerciseLibrary } from './useExerciseLibrary';
import type { Exercise, ExerciseLibrarySummary, ExerciseProgress, TrackedWorkout } from './types';
import { createToastRoot, toastButton, toastText } from './toastTestUtils';

const pec: Exercise = {
  id: 'pec',
  name: 'Pec Deck',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest',
  equipment: 'Machine',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
};
const row = { ...pec, id: 'row', name: 'Cable Row', muscle_group: 'Back', equipment: 'Cable' };
const empty = { ...pec, id: 'empty', name: 'Untrained Press' };
const catalogue = [pec, row, empty];
function progress(exercise: Exercise, value = 100): ExerciseProgress {
  return {
    exercise,
    personal_best_weight_kg: value,
    personal_best_estimated_1rm: value,
    points: Array.from({ length: 10 }, (_, index) => ({
      workout_id: `session-${index}`,
      workout_date: `2026-10-${String(index + 1).padStart(2, '0')}`,
      estimated_1rm: value - 10 + index,
      best_weight_kg: 60 + index,
      best_reps: 8,
      volume_kg: 1000 + index * 10,
      best_rpe: 8,
    })),
  };
}
const summaries: ExerciseLibrarySummary[] = [
  {
    exercise_id: 'pec',
    session_count: 10,
    last_date: '2026-10-24',
    latest_estimated_1rm: 100,
    change_kg: 20,
    change_percent: 25,
    trend: [
      { date: '2026-10-01', estimated_1rm: 80 },
      { date: '2026-10-24', estimated_1rm: 100 },
    ],
  },
  {
    exercise_id: 'row',
    session_count: 5,
    last_date: '2026-10-23',
    latest_estimated_1rm: 90,
    change_kg: 30,
    change_percent: 50,
    trend: [
      { date: '2026-10-01', estimated_1rm: 60 },
      { date: '2026-10-23', estimated_1rm: 90 },
    ],
  },
];
let root: Root, host: HTMLDivElement;
const onOpenWorkout = vi.fn();
const named = (name: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === name)!;
const click = async (element: Element) => act(async () => (element as HTMLElement).click());
function LibraryScreen({
  revision,
  exercises,
}: {
  revision: string | null;
  exercises: Exercise[];
}) {
  const exerciseLibrary = useExerciseLibrary(exercises, revision);
  return (
    <ProgressScreen
      exerciseLibrary={exerciseLibrary}
      exercises={exercises}
      measurements={[]}
      personalRecords={[]}
      onOpenWorkout={onOpenWorkout}
      embedded
      browseFirst
      dataRevision={revision}
    />
  );
}
async function render(revision: string | null = null, exercises: Exercise[] = catalogue) {
  await act(async () => root.render(<LibraryScreen revision={revision} exercises={exercises} />));
}
const listOptions = () => click(host.querySelector('.exercise-list-options')!);
const closeListOptions = () => click(document.querySelector('[aria-label="Close Exercise list"]')!);
async function chooseEquipment(value: string) {
  await listOptions();
  const equipment = document.querySelector<HTMLSelectElement>('[aria-label="Equipment"]')!;
  await act(async () => {
    equipment.value = value;
    equipment.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await closeListOptions();
}
async function equipmentValue() {
  await listOptions();
  const value = document.querySelector<HTMLSelectElement>('[aria-label="Equipment"]')!.value;
  await closeListOptions();
  return value;
}
async function search(value: string) {
  const input = host.querySelector<HTMLInputElement>('[aria-label="Search exercises"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  return input;
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.spyOn(api, 'exerciseLibrary').mockResolvedValue(summaries);
  vi.spyOn(api, 'exerciseProgress').mockImplementation(async (id) =>
    progress(catalogue.find((e) => e.id === id)!),
  );
  onOpenWorkout.mockReset();
  host = document.createElement('div');
  document.body.append(host);
  root = createToastRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  localStorage.removeItem('relay-exercise-list-page-size');
  localStorage.removeItem(LAST_USER_KEY);
  invalidateRevisionCache();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('opens on a full list, with one summary request and no automatically selected detail', async () => {
  await render();
  expect(host.querySelectorAll('.exercise-list-rows li')).toHaveLength(3);
  expect(api.exerciseLibrary).toHaveBeenCalledTimes(1);
  expect(api.exerciseProgress).not.toHaveBeenCalled();
  expect(host.querySelector('[aria-label="Full exercise progress"]')?.hasAttribute('hidden')).toBe(
    true,
  );
  expect(host.querySelector('.exercise-list-rows button')?.textContent).toContain('Pec Deck');
});
it('warms trained rows and reuses progress on focus and open for the same revision', async () => {
  localStorage.setItem(LAST_USER_KEY, JSON.stringify({ id: 'viewer', display_name: 'Sample' }));
  await render('r1');
  await vi.waitFor(() => expect(api.exerciseProgress).toHaveBeenCalledTimes(2));
  expect(vi.mocked(api.exerciseProgress).mock.calls.map(([id]) => id)).toEqual(['pec', 'row']);
  await act(async () => named('Pec Deck').focus());
  await click(named('Pec Deck'));
  expect(api.exerciseProgress).toHaveBeenCalledTimes(2);
  expect(host.querySelector('.progress-hero-value')?.textContent).toContain('99');
  await render('r2');
  expect(api.exerciseProgress).toHaveBeenCalledTimes(3);
});

it('opens merging from a custom exercise detail with that exercise selected', async () => {
  const custom = { ...row, id: 'custom-row', name: 'My cable row', is_custom: true };
  const refreshed = vi.fn().mockResolvedValue(undefined);
  const merge = vi.spyOn(api, 'mergeExercise').mockResolvedValue(row);
  vi.mocked(api.exerciseProgress).mockImplementation(async (id) =>
    progress(id === custom.id ? custom : row),
  );
  function Screen() {
    const [header, setHeader] = useState<{
      exercise: Exercise;
      onMerge?: (trigger: HTMLButtonElement) => void;
    } | null>(null);
    return (
      <>
        {header?.onMerge && (
          <ExerciseOptionsMenu exerciseName={header.exercise.name} onMerge={header.onMerge} />
        )}
        <ProgressScreen
          exerciseLibrary={{ summaries: [], loading: false, error: false, retry: () => {} }}
          exercises={[custom, row]}
          measurements={[]}
          personalRecords={[]}
          onOpenWorkout={onOpenWorkout}
          onExercisesMerged={refreshed}
          onDetailChange={setHeader}
          embedded
          browseFirst
        />
      </>
    );
  }
  await act(async () => root.render(<Screen />));
  await click(host.querySelector('[data-exercise-id="custom-row"]')!);
  expect(host.querySelector('[role="menuitem"]')).toBeNull();
  await click(host.querySelector('[aria-label="Options for My cable row"]')!);
  await click(named('Merge with another exercise'));
  const select = document.querySelector<HTMLSelectElement>('dialog select')!;
  expect(select.value).toBe(custom.id);
  expect(document.querySelector('[aria-label="Merge destination"]')?.textContent).toContain(
    row.name,
  );
  expect(merge).not.toHaveBeenCalled();
  await click(document.querySelector('dialog [type="radio"]')!);
  await click(document.querySelector('dialog [type="submit"]')!);
  expect(merge).toHaveBeenCalledExactlyOnceWith(custom.id, row.id);
  expect(refreshed).toHaveBeenCalledOnce();
  expect(document.querySelector('dialog')).toBeNull();
  expect(document.body.textContent).toContain('Exercises merged');
  expect(host.querySelector('.exercise-options')).toBeNull();
});
function EditableScreen({
  exercises,
  refreshed,
}: {
  exercises: Exercise[];
  refreshed: () => Promise<void>;
}) {
  return (
    <ProgressScreen
      exerciseLibrary={{ summaries: [], loading: false, error: false, retry: () => {} }}
      exercises={exercises}
      measurements={[]}
      personalRecords={[]}
      onOpenWorkout={onOpenWorkout}
      onExercisesMerged={refreshed}
      embedded
      browseFirst
    />
  );
}
const menuItems = () =>
  [...host.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent?.trim());
it('keeps merge and edit unavailable for official exercises, which can only be hidden', async () => {
  await act(async () =>
    root.render(
      <EditableScreen exercises={catalogue} refreshed={vi.fn().mockResolvedValue(undefined)} />,
    ),
  );
  await click(host.querySelector('[data-exercise-id="pec"]')!);
  await click(host.querySelector('[aria-label="Options for Pec Deck"]')!);
  expect(menuItems()).toEqual(['Machine', 'Hide from exercise lists']);
});
const typeInto = async (input: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
const editField = (name: string) =>
  document.querySelector<HTMLInputElement>(`.exercise-edit-dialog input[name="${name}"]`)!;
it('renames a custom exercise from its options menu', async () => {
  const custom = { ...row, id: 'custom-row', name: 'My cable row', is_custom: true };
  const refreshed = vi.fn().mockResolvedValue(undefined);
  const update = vi
    .spyOn(api, 'updateExercise')
    .mockResolvedValue({ ...custom, name: 'Seated cable row' });
  vi.mocked(api.exerciseProgress).mockImplementation(async () => progress(custom));
  await act(async () =>
    root.render(<EditableScreen exercises={[custom, row]} refreshed={refreshed} />),
  );
  await click(host.querySelector('[data-exercise-id="custom-row"]')!);
  await click(host.querySelector('[aria-label="Options for My cable row"]')!);
  expect(menuItems()).toEqual([
    'Machine',
    'Edit',
    'Merge with another exercise',
    'Hide from exercise lists',
  ]);
  await click(named('Edit'));
  expect(editField('name').value).toBe('My cable row');
  expect(editField('equipment').value).toBe('Cable');
  await typeInto(editField('name'), '  Seated cable row ');
  await click(document.querySelector('.exercise-edit-dialog [type="submit"]')!);
  expect(update).toHaveBeenCalledExactlyOnceWith('custom-row', { name: 'Seated cable row' });
  expect(refreshed).toHaveBeenCalledOnce();
  expect(document.querySelector('.exercise-edit-dialog')).toBeNull();
  expect(toastText()).toBe('Exercise updated');
});
it("changes a custom exercise's equipment, suggesting the standard kinds", async () => {
  const custom = {
    ...row,
    id: 'custom-preacher',
    name: 'Preacher Curl',
    muscle_group: 'Biceps',
    equipment: null,
    is_custom: true,
  };
  const refreshed = vi.fn().mockResolvedValue(undefined);
  const update = vi
    .spyOn(api, 'updateExercise')
    .mockResolvedValue({ ...custom, equipment: 'EZ bar' });
  vi.mocked(api.exerciseProgress).mockImplementation(async () => progress(custom));
  await act(async () =>
    root.render(<EditableScreen exercises={[custom, row]} refreshed={refreshed} />),
  );
  await click(host.querySelector('[data-exercise-id="custom-preacher"]')!);
  await click(host.querySelector('[aria-label="Options for Preacher Curl"]')!);
  await click(named('Edit'));
  const equipment = editField('equipment');
  expect(equipment.value).toBe('');
  const suggestions = [
    ...document.getElementById(equipment.getAttribute('list')!)!.querySelectorAll('option'),
  ].map((option) => option.value);
  expect(suggestions).toEqual(expect.arrayContaining(['Cable', 'EZ bar', 'Machine', 'Dumbbell']));
  await typeInto(equipment, 'EZ bar');
  await click(document.querySelector('.exercise-edit-dialog [type="submit"]')!);
  expect(update).toHaveBeenCalledExactlyOnceWith('custom-preacher', { equipment: 'EZ bar' });
  expect(refreshed).toHaveBeenCalledOnce();
  expect(toastText()).toBe('Exercise updated');
});
it("clears a custom exercise's equipment, and closes without saving when nothing changed", async () => {
  const custom = { ...row, id: 'custom-row', name: 'My cable row', is_custom: true };
  const update = vi.spyOn(api, 'updateExercise').mockResolvedValue({ ...custom, equipment: null });
  vi.mocked(api.exerciseProgress).mockImplementation(async () => progress(custom));
  await act(async () =>
    root.render(
      <EditableScreen exercises={[custom, row]} refreshed={vi.fn().mockResolvedValue(undefined)} />,
    ),
  );
  await click(host.querySelector('[data-exercise-id="custom-row"]')!);
  await click(host.querySelector('[aria-label="Options for My cable row"]')!);
  await click(named('Edit'));
  await click(document.querySelector('.exercise-edit-dialog [type="submit"]')!);
  expect(update).not.toHaveBeenCalled();
  expect(document.querySelector('.exercise-edit-dialog')).toBeNull();
  await click(host.querySelector('[aria-label="Options for My cable row"]')!);
  await click(named('Edit'));
  await typeInto(editField('equipment'), '  ');
  await click(document.querySelector('.exercise-edit-dialog [type="submit"]')!);
  expect(update).toHaveBeenCalledExactlyOnceWith('custom-row', { equipment: null });
});
it('keeps the edit dialog open with the reason when the name is taken', async () => {
  const custom = { ...row, id: 'custom-row', name: 'My cable row', is_custom: true };
  vi.spyOn(api, 'updateExercise').mockRejectedValue(
    new Error('An exercise with that name already exists.'),
  );
  vi.mocked(api.exerciseProgress).mockImplementation(async () => progress(custom));
  await act(async () =>
    root.render(
      <EditableScreen exercises={[custom, row]} refreshed={vi.fn().mockResolvedValue(undefined)} />,
    ),
  );
  await click(host.querySelector('[data-exercise-id="custom-row"]')!);
  await click(host.querySelector('[aria-label="Options for My cable row"]')!);
  await click(named('Edit'));
  await typeInto(editField('name'), 'Cable Row');
  await click(document.querySelector('.exercise-edit-dialog [type="submit"]')!);
  expect(document.querySelector('.exercise-edit-dialog [role="alert"]')?.textContent).toBe(
    'An exercise with that name already exists.',
  );
});
it('hides an exercise with Undo, and lists hidden exercises under their own pill', async () => {
  const refreshed = vi.fn().mockResolvedValue(undefined);
  const update = vi.spyOn(api, 'updateExercise').mockResolvedValue({ ...pec, hidden: true });
  await act(async () =>
    root.render(<EditableScreen exercises={catalogue} refreshed={refreshed} />),
  );
  expect(host.querySelector('[aria-label^="Hidden exercises"]')).toBeNull();
  await click(host.querySelector('[data-exercise-id="pec"]')!);
  await click(host.querySelector('[aria-label="Options for Pec Deck"]')!);
  await click(named('Hide from exercise lists'));
  expect(update).toHaveBeenCalledExactlyOnceWith('pec', { hidden: true });
  expect(refreshed).toHaveBeenCalledOnce();
  expect(toastText()).toBe('Hidden from exercise lists');
  await click(toastButton('Undo')!);
  expect(update).toHaveBeenLastCalledWith('pec', { hidden: false });
  expect(toastText()).toBe('Shown in exercise lists');
  expect(toastButton('Undo')).toBeUndefined();

  // With the refreshed catalogue, the hidden lift leaves the list until the Hidden pill is on.
  await act(async () =>
    root.render(
      <EditableScreen exercises={[{ ...pec, hidden: true }, row, empty]} refreshed={refreshed} />,
    ),
  );
  await click(named('Exercises'));
  const ids = () =>
    [...host.querySelectorAll<HTMLElement>('[data-exercise-id]')].map(
      (item) => item.dataset.exerciseId,
    );
  expect(ids()).not.toContain('pec');
  const pill = host.querySelector<HTMLButtonElement>('[aria-label="Hidden exercises, 1"]')!;
  await click(pill);
  expect(pill.getAttribute('aria-pressed')).toBe('true');
  expect(ids()).toEqual(['pec']);
});
it('keeps one Hide function while the app renders again, and it calls the newest refresh', async () => {
  const update = vi.spyOn(api, 'updateExercise').mockResolvedValue({ ...pec, hidden: true });
  const [before, after] = [vi.fn(), vi.fn()].map((mock) => mock.mockResolvedValue(undefined));
  const onDetailChange = vi.fn();
  const library = { summaries: [], loading: false, error: false, retry: () => {} };
  const measurements: [] = [];
  // As in the app: the same data, and a new function each time it renders.
  const screen = (refreshed: () => Promise<void>) =>
    act(async () =>
      root.render(
        <ProgressScreen
          exerciseLibrary={library}
          exercises={catalogue}
          measurements={measurements}
          personalRecords={measurements}
          onOpenWorkout={onOpenWorkout}
          onExercisesMerged={() => refreshed()}
          onDetailChange={onDetailChange}
          embedded
          browseFirst
        />,
      ),
    );
  await screen(before);
  await click(host.querySelector('[data-exercise-id="pec"]')!);
  const hide = onDetailChange.mock.lastCall![0].onToggleHidden;
  await screen(after);
  // One made again with each render keeps that render in memory, and through it all earlier ones.
  expect(onDetailChange.mock.lastCall![0].onToggleHidden).toBe(hide);

  await act(async () => hide());
  expect(update).toHaveBeenCalledExactlyOnceWith('pec', { hidden: true });
  expect(after).toHaveBeenCalledOnce();
  expect(before).not.toHaveBeenCalled();
});
it('combines equipment, muscle and reordered search, retaining equipment after detail', async () => {
  await render();
  await chooseEquipment('Cable');
  await click(named('Back'));
  await search('back cable row');
  expect(host.querySelectorAll('.exercise-list-rows li')).toHaveLength(1);
  await click(host.querySelector('[data-exercise-id="row"]')!);
  await click(host.querySelector('.training-back')!);
  expect(await equipmentValue()).toBe('Cable');
  await search('machine');
  expect(host.querySelectorAll('.exercise-list-rows li')).toHaveLength(0);
  expect(host.querySelector('[role="status"]')?.textContent).toContain('No exercises match');
});
it('combines the Custom pill with equipment and muscle filters and preserves it after detail', async () => {
  await render(
    null,
    catalogue.map((exercise) => ({ ...exercise, is_custom: exercise.id === 'row' })),
  );
  const custom = host.querySelector('[aria-label="Custom exercises"]')!;
  expect(custom.getAttribute('aria-pressed')).toBe('false');
  await click(custom);
  expect(host.querySelectorAll('.exercise-list-rows li')).toHaveLength(1);
  await click(named('Back'));
  await chooseEquipment('Cable');
  await search('row');
  await click(host.querySelector('[data-exercise-id="row"]')!);
  await click(host.querySelector('.training-back')!);
  expect(custom.getAttribute('aria-pressed')).toBe('true');
  await click(host.querySelector('[aria-label="Clear search"]')!);
  await chooseEquipment('Machine');
  expect(host.querySelectorAll('.exercise-list-rows li')).toHaveLength(0);
  await click(custom);
  await click(named('All'));
  expect(host.querySelectorAll('.exercise-list-rows li')).toHaveLength(2);
});
it('searches, filters, clears and sorts by recent, alphabetical and improvement order from list options', async () => {
  await render();
  const input = await search('Press');
  expect(host.querySelectorAll('.exercise-list-rows li')).toHaveLength(1);
  await click(host.querySelector('[aria-label="Clear search"]')!);
  expect(document.activeElement).toBe(input);
  await click(named('Back'));
  expect(host.querySelectorAll('.exercise-list-rows li')).toHaveLength(1);
  await click(named('All'));
  expect(host.querySelector('[aria-label^="Sort exercises"]')).toBeNull();
  await click(host.querySelector('[aria-label="Exercise list options"]')!);
  const sort = document.querySelector<HTMLSelectElement>('[aria-label="Sort exercises"]')!;
  expect([...sort.options].map((option) => option.textContent)).toEqual([
    'Recent first',
    'A–Z',
    'Most improved',
  ]);
  const sortBy = async (name: string) => {
    await act(async () => {
      sort.value = [...sort.options].find((option) => option.textContent === name)!.value;
      sort.dispatchEvent(new Event('change', { bubbles: true }));
    });
    return host.querySelector('.exercise-list-rows button')?.textContent;
  };
  expect(await sortBy('A–Z')).toContain('Cable Row');
  expect(await sortBy('Most improved')).toContain('Cable Row');
  expect(await sortBy('Recent first')).toContain('Pec Deck');
  await click(document.querySelector('[aria-label="Close Exercise list"]')!);
  await search('<nothing>');
  expect(host.querySelector('[role="status"]')?.textContent).toContain('No exercises match');
});
it('opens detail immediately and preserves search, range and scroll on returning', async () => {
  await render();
  await search('Pec');
  vi.spyOn(window, 'scrollY', 'get').mockReturnValue(240);
  await click(host.querySelector('[data-exercise-id="pec"]')!);
  expect(host.querySelector('[aria-label="Full exercise progress"]')?.hasAttribute('hidden')).toBe(
    false,
  );
  expect(host.querySelector('[aria-label="Personal bests"]')).not.toBeNull();
  await click(host.querySelector('[aria-label="1 year"]')!);
  await click(host.querySelector('.training-back')!);
  await act(async () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
  expect(window.scrollTo).toHaveBeenCalledWith({ top: 240, behavior: 'instant' });
  expect(host.querySelector<HTMLInputElement>('[aria-label="Search exercises"]')?.value).toBe(
    'Pec',
  );
  await click(host.querySelector('[data-exercise-id="pec"]')!);
  expect(host.querySelector('[aria-label="1 year"]')?.getAttribute('aria-selected')).toBe('true');
});
it('loads the selected session sets in a sheet before opening the actual workout', async () => {
  const workout = {
    id: 'session-9',
    name: 'Upper body',
    workout_date: '2026-10-10',
    movements: [
      {
        id: 'movement',
        exercise: pec,
        notes: null,
        sets: [{ id: 'set', weight_kg: 69, reps: 8, rpe: 8, completed: true }],
      },
    ],
  } as TrackedWorkout;
  vi.spyOn(api, 'getWorkout').mockResolvedValue(workout);
  await render();
  await click(host.querySelector('[data-exercise-id="pec"]')!);
  // Ten sessions, eight to a page.
  expect(host.querySelectorAll('.progress-sessions li')).toHaveLength(8);
  await click(host.querySelector('[aria-label="Next session page"]')!);
  expect(host.querySelectorAll('.progress-sessions li')).toHaveLength(2);
  await click(host.querySelector('[aria-label="Page 1 of 2"]')!);
  expect(host.querySelectorAll('.progress-sessions li')).toHaveLength(8);
  await click(host.querySelector('.progress-sessions li button')!);
  expect(document.querySelector('dialog')?.textContent).toContain('69 kg');
  expect(onOpenWorkout).not.toHaveBeenCalled();
  await click(document.querySelector('dialog .popup-primary-action')!);
  expect(onOpenWorkout).toHaveBeenCalledWith('session-9', 'pec');
  expect(document.querySelector('dialog')).toBeNull();
});
it('retries summary and detail failures and keeps the list usable for untrained exercises', async () => {
  vi.mocked(api.exerciseLibrary).mockRejectedValueOnce(new Error('Offline'));
  await render();
  expect(host.querySelector('[role="alert"]')?.textContent).toContain(
    'Could not load exercise trends',
  );
  await click(named('Retry'));
  expect(host.querySelector('[role="alert"]')).toBeNull();
  vi.mocked(api.exerciseProgress).mockRejectedValueOnce(new Error('Offline'));
  await click(host.querySelector('[data-exercise-id="pec"]')!);
  expect(host.querySelector('[role="alert"]')?.textContent).toContain(
    'Could not load exercise progress',
  );
  await click(named('Retry'));
  expect(host.querySelector('.progress-hero-value')?.textContent).toContain('99');
  await click(host.querySelector('.training-back')!);
  vi.mocked(api.exerciseProgress).mockResolvedValue({ ...progress(empty), points: [] });
  await click(host.querySelector('[data-exercise-id="empty"]')!);
  expect(host.querySelector('[aria-label="Full exercise progress"]')?.textContent).toContain(
    'No data yet',
  );
});
it('refreshes list trends and open details after remote changes without losing the filter', async () => {
  await render();
  await search('Pec');
  await click(host.querySelector('[data-exercise-id="pec"]')!);
  vi.mocked(api.exerciseProgress).mockResolvedValue(progress(pec, 130));
  await render('changed');
  expect(host.querySelector('.progress-hero-value')?.textContent).toContain('129');
  await click(host.querySelector('.training-back')!);
  expect(host.querySelector<HTMLInputElement>('[aria-label="Search exercises"]')?.value).toBe(
    'Pec',
  );
  expect(api.exerciseLibrary).toHaveBeenCalledTimes(2);
});

it('ignores stale detail responses after returning to the list and choosing another lift', async () => {
  let finishPec!: (value: ExerciseProgress) => void;
  let finishRow!: (value: ExerciseProgress) => void;
  vi.mocked(api.exerciseProgress).mockImplementation(
    (id) =>
      new Promise((resolve) => {
        if (id === 'pec') finishPec = resolve;
        else finishRow = resolve;
      }),
  );
  await render();
  await click(host.querySelector('[data-exercise-id="pec"]')!);
  await click(host.querySelector('.training-back')!);
  await click(host.querySelector('[data-exercise-id="row"]')!);
  await act(async () => finishPec(progress(pec, 200)));
  expect(host.querySelector('.progress-hero-value')).toBeNull();
  await act(async () => finishRow(progress(row, 90)));
  expect(host.querySelector('.progress-hero-value')?.textContent).toContain('89');
});

it('keeps loaded graphs and ordering visible during a refresh and ignores an older response', async () => {
  await render('initial');
  const points = host.querySelector('.exercise-list-spark polyline')!.getAttribute('points');
  let finishOld!: (value: ExerciseLibrarySummary[]) => void;
  let finishNew!: (value: ExerciseLibrarySummary[]) => void;
  vi.mocked(api.exerciseLibrary)
    .mockImplementationOnce(() => new Promise((resolve) => (finishOld = resolve)))
    .mockImplementationOnce(() => new Promise((resolve) => (finishNew = resolve)));
  await search('Pec');
  await render('older');
  expect(host.querySelector('.exercise-list-spark polyline')?.getAttribute('points')).toBe(points);
  expect(host.textContent).not.toContain('Loading trends');
  await render('newer');
  await act(async () => finishNew([{ ...summaries[0], latest_estimated_1rm: 130 }]));
  await act(async () => finishOld(summaries));
  expect(host.querySelector('.exercise-list-value b')?.textContent).toContain('130');
  expect(host.querySelector<HTMLInputElement>('[aria-label="Search exercises"]')?.value).toBe(
    'Pec',
  );
});

it('refreshes trends after adding an exercise and keeps the previous graphs if the refresh fails', async () => {
  await render();
  vi.mocked(api.exerciseLibrary).mockRejectedValueOnce(new Error('Offline'));
  await render(null, [...catalogue, { ...pec, id: 'new', name: 'New press' }]);
  expect(api.exerciseLibrary).toHaveBeenCalledTimes(2);
  expect(host.querySelector('.exercise-list-spark polyline')).not.toBeNull();
  expect(host.querySelector('[role="alert"]')?.textContent).toContain(
    'Could not load exercise trends',
  );
  await click(named('Retry'));
  expect(api.exerciseLibrary).toHaveBeenCalledTimes(3);
  expect(host.querySelector('[role="alert"]')).toBeNull();
});

it('retries a failed session read and keeps the workout action unavailable until it loads', async () => {
  const workout: TrackedWorkout = {
    id: 'session-9',
    name: 'Upper body',
    workout_date: '2026-10-10',
    category: 'upper',
    notes: null,
    duration_minutes: 60,
    start_time: null,
    end_time: null,
    is_sample: false,
    created_at: '',
    updated_at: '',
    movements: [
      {
        id: 'movement',
        order_index: 0,
        exercise: pec,
        notes: null,
        sets: [],
        machine_photos: [],
        superset_group_id: null,
        superset_name: null,
      },
    ],
  };
  vi.spyOn(api, 'getWorkout')
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValue(workout);
  await render();
  await click(host.querySelector('[data-exercise-id="pec"]')!);
  await click(host.querySelector('.progress-sessions li button')!);
  expect(document.querySelector('dialog [role="alert"]')?.textContent).toContain(
    'Could not load this session',
  );
  expect(document.querySelector('dialog .popup-primary-action')).toBeNull();
  await click(document.querySelector('dialog [role="alert"] .pulse-button.link')!);
  expect(document.querySelector('dialog .popup-primary-action')).not.toBeNull();
  vi.mocked(api.getWorkout).mockResolvedValue({ ...workout, name: 'Updated upper body' });
  await render('remote-sheet-change');
  expect(document.querySelector('dialog')?.textContent).toContain('Updated upper body');
  await click(document.querySelector('dialog .popup-dialog-close')!);
  expect(document.querySelector('dialog')).toBeNull();
});

it('preserves the library page when returning from a lift and resets it for a new search', async () => {
  localStorage.setItem('relay-exercise-list-page-size', '5');
  const many = Array.from({ length: 23 }, (_, index) => ({
    ...pec,
    id: `lift-${index}`,
    name: `Lift ${String(index).padStart(2, '0')}`,
  }));
  vi.mocked(api.exerciseProgress).mockResolvedValue(progress(many[5]));
  await act(async () =>
    root.render(
      <ProgressScreen
        exerciseLibrary={{ summaries: [], loading: false, error: false, retry: () => {} }}
        exercises={many}
        measurements={[]}
        personalRecords={[]}
        onOpenWorkout={onOpenWorkout}
        embedded
        browseFirst
      />,
    ),
  );
  await click(host.querySelector('[aria-label="Next exercises page"]')!);
  await click(host.querySelector('[data-exercise-id="lift-5"]')!);
  await click(host.querySelector('.training-back')!);
  expect(host.textContent).toContain('Page 2 of 5');
  expect(host.querySelector('[data-exercise-id]')?.getAttribute('data-exercise-id')).toBe('lift-5');
  await search('Lift 02');
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(1);
  expect(host.querySelector('[data-exercise-id]')?.getAttribute('data-exercise-id')).toBe('lift-2');
});
