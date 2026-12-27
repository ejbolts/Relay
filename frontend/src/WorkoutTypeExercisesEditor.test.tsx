// @vitest-environment jsdom
import { act } from 'react';
import type { Root } from 'react-dom/client';
import { createToastRoot, toastText } from './toastTestUtils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from './api';
import { WorkoutTypesProvider } from './WorkoutTypesProvider';
import { WorkoutTypesSettings } from './WorkoutTypesSettings';
import { WorkoutTypeExercisesEditor } from './WorkoutTypeExercisesEditor';
import { useWorkoutTypes } from './workoutTypesContext';
import type { Exercise, RoutineMovement, WorkoutType } from './types';

const upper: WorkoutType = {
  id: 'upper',
  name: 'Upper body',
  color: '#8b5cf6',
  is_custom: false,
  archived: false,
};
const arms: WorkoutType = {
  id: 'custom-arms',
  name: 'Arms',
  color: '#22c55e',
  is_custom: true,
  archived: false,
};
const bench: Exercise = {
  id: 'bench',
  name: 'Barbell Bench Press',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest',
  equipment: 'Barbell',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
};
const curl: Exercise = { ...bench, id: 'curl', name: 'Band Biceps Curl', muscle_group: 'Biceps' };
const set = {
  reps: 8,
  weight_kg: 60,
  duration_seconds: null,
  distance_km: null,
  rest_seconds: 120,
  set_type: 'normal' as const,
};

let root: Root;
let host: HTMLDivElement;

function Settings() {
  const workoutTypes = useWorkoutTypes();
  return (
    <WorkoutTypesSettings types={workoutTypes.types} onTypesChange={workoutTypes.applySaved} />
  );
}

const byLabel = <T extends Element>(label: string) =>
  document.querySelector<T>(`[aria-label="${label}"]`);

/** The saved-exercise count badge on a type's Exercises button. */
const count = (name: string) =>
  byLabel(`${name} exercises`)!.querySelector('.workout-types-count')?.textContent ?? null;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
  vi.spyOn(api, 'getWorkoutTypes').mockResolvedValue([upper, arms]);
  vi.spyOn(api, 'getWorkoutTypeExercises').mockResolvedValue([
    {
      workout_type_id: 'upper',
      movements: [{ exercise_id: 'bench', exercise: bench, sets: [set] }],
    },
  ]);
  vi.spyOn(api, 'listExercises').mockResolvedValue([bench, curl]);
  vi.spyOn(api, 'saveWorkoutTypeExercises').mockImplementation(
    async (typeId: string, movements: RoutineMovement[]) => ({
      workout_type_id: typeId,
      movements,
    }),
  );
  host = document.createElement('div');
  document.body.append(host);
  root = createToastRoot(host);
  await act(async () =>
    root.render(
      <WorkoutTypesProvider>
        <Settings />
      </WorkoutTypesProvider>,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('saves exercises to a workout type without a split', async () => {
  expect(count('Upper body')).toBe('1');
  expect(count('Arms')).toBeNull();

  await act(async () => byLabel<HTMLButtonElement>('Arms exercises')!.click());
  expect(document.querySelector('dialog h2')!.textContent).toBe('Arms exercises');
  // A full screen: back on the left and the shared header Save, with no close button.
  const screen = document.querySelector('dialog')!;
  expect(screen.classList).toContain('popup-dialog--screen');
  expect(screen.querySelector('.popup-dialog-back')?.getAttribute('aria-label')).toBe('Back');
  expect(screen.querySelector('.popup-dialog-close')).toBeNull();
  expect(screen.querySelector('header button[type="submit"]')?.className).toBe(
    'overlay-header-save routine-editor-save',
  );
  await act(async () => byLabel<HTMLButtonElement>('Add exercise to Arms')!.click());
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) =>
    item.textContent?.includes('Band Biceps Curl'),
  )!;
  await act(async () => {
    option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    option.click();
  });
  await act(async () =>
    byLabel<HTMLButtonElement>('One more set of Band Biceps Curl on Arms')!.click(),
  );
  expect(byLabel('Arms exercise 1')).not.toBeNull();

  await act(async () =>
    document
      .querySelector('dialog form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  );
  expect(api.saveWorkoutTypeExercises).toHaveBeenCalledTimes(1);
  const [typeId, movements] = vi.mocked(api.saveWorkoutTypeExercises).mock.calls[0];
  expect(typeId).toBe('custom-arms');
  expect(movements.map((item) => [item.exercise_id, item.sets.length])).toEqual([['curl', 4]]);
  // A new planned set leaves its rest to last time or the default rest in Settings.
  expect(movements[0].sets.map((item) => item.rest_seconds)).toEqual([null, null, null, null]);
  expect(document.querySelector('dialog')).toBeNull();
  expect(toastText()).toBe('Arms exercises saved');
  expect(count('Arms')).toBe('1');
});

it('keeps the edits open when saving fails', async () => {
  vi.mocked(api.saveWorkoutTypeExercises).mockRejectedValueOnce(new Error('Server unavailable.'));
  await act(async () => byLabel<HTMLButtonElement>('Upper body exercises')!.click());
  await act(async () =>
    byLabel<HTMLButtonElement>('Remove Barbell Bench Press from Upper body')!.click(),
  );
  await act(async () =>
    document
      .querySelector('dialog form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  );
  expect(document.querySelector('dialog [role="alert"]')!.textContent).toBe('Server unavailable.');
  expect(byLabel('Upper body exercise 1')).toBeNull();
  expect(count('Upper body')).toBe('1');
});

it('edits sets directly on a card and preserves saved set details', async () => {
  await act(async () => byLabel<HTMLButtonElement>('Upper body exercises')!.click());
  expect(document.querySelector('.routine-exercise-count')).toBeNull();
  const plus = byLabel<HTMLButtonElement>('One more set of Barbell Bench Press on Upper body')!;
  const output = () => document.querySelector('.routine-exercise-card output')!.textContent;
  expect(output()).toBe('1');
  await act(async () => plus.click());
  await act(async () => plus.click());
  expect(output()).toBe('3');
  await act(async () =>
    byLabel<HTMLButtonElement>('One fewer set of Barbell Bench Press on Upper body')!.click(),
  );
  expect(output()).toBe('2');
  expect(document.querySelector('.type-exercises-summary')!.textContent).toContain(
    '1 exercise · 2 sets',
  );
  await act(async () =>
    document
      .querySelector('dialog form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  );
  const saved = vi.mocked(api.saveWorkoutTypeExercises).mock.calls[0][1];
  expect(saved[0].sets).toEqual([set, set]);
});

it('sets, shows and clears a rep range on a planned strength exercise', async () => {
  await act(async () => byLabel<HTMLButtonElement>('Upper body exercises')!.click());
  const select = byLabel<HTMLSelectElement>('Rep range for Barbell Bench Press on Upper body')!;
  expect(select.value).toBe('');
  expect([...select.options].map((option) => option.textContent)).toEqual([
    'Any',
    '3–5',
    '5–8',
    '6–10',
    '8–12',
    '10–15',
    '12–15',
    '15–20',
  ]);
  const choose = async (value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(
        select,
        value,
      );
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  const save = async () =>
    act(async () =>
      document
        .querySelector('dialog form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
    );
  await choose('8-12');
  expect(select.value).toBe('8-12');
  await save();
  expect(vi.mocked(api.saveWorkoutTypeExercises).mock.calls[0][1][0].rep_range).toEqual({
    min: 8,
    max: 12,
  });

  await act(async () => byLabel<HTMLButtonElement>('Upper body exercises')!.click());
  const reopened = byLabel<HTMLSelectElement>('Rep range for Barbell Bench Press on Upper body')!;
  expect(reopened.value).toBe('8-12');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(reopened, '');
    reopened.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await save();
  expect(vi.mocked(api.saveWorkoutTypeExercises).mock.calls[1][1][0].rep_range).toBeNull();
});

it('adjusts cardio minutes directly without a dropdown', async () => {
  const bike: Exercise = {
    ...bench,
    id: 'bike',
    name: 'Stationary Bike',
    category: 'cardio',
    kind: 'cardio',
  };
  const saved = vi.fn();
  await act(async () =>
    root.render(
      <WorkoutTypeExercisesEditor
        type={arms}
        movements={[
          { exercise_id: bike.id, exercise: bike, sets: [{ ...set, duration_seconds: 1800 }] },
        ]}
        onSaved={saved}
        onClose={vi.fn()}
      />,
    ),
  );
  const output = () => document.querySelector('.routine-exercise-card output')!.textContent;
  expect(output()).toBe('30 min');
  await act(async () =>
    byLabel<HTMLButtonElement>('5 more minutes of Stationary Bike on Arms')!.click(),
  );
  expect(output()).toBe('35 min');
  await act(async () =>
    byLabel<HTMLButtonElement>('5 fewer minutes of Stationary Bike on Arms')!.click(),
  );
  expect(output()).toBe('30 min');
  await act(async () =>
    document
      .querySelector('dialog form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  );
  expect(saved.mock.calls[0][0][0].sets[0].duration_seconds).toBe(1800);
});

it('caps strength counts at 50 sets and enables plus after decrementing', async () => {
  await act(async () =>
    root.render(
      <WorkoutTypeExercisesEditor
        type={arms}
        movements={[
          { exercise_id: bench.id, exercise: bench, sets: Array.from({ length: 50 }, () => set) },
        ]}
        onSaved={vi.fn()}
        onClose={vi.fn()}
      />,
    ),
  );
  const plus = byLabel<HTMLButtonElement>('One more set of Barbell Bench Press on Arms')!;
  expect(plus.disabled).toBe(true);
  await act(async () =>
    byLabel<HTMLButtonElement>('One fewer set of Barbell Bench Press on Arms')!.click(),
  );
  expect(document.querySelector('.routine-exercise-card output')!.textContent).toBe('49');
  expect(plus.disabled).toBe(false);
});

it('keeps a refused list and offers the exercises there are now', async () => {
  const refusal =
    'No longer in your library: exercise 1. Choose another exercise there or remove it.';
  await act(async () => byLabel<HTMLButtonElement>('Upper body exercises')!.click());
  const picker = byLabel<HTMLSelectElement>('Upper body exercise 1')!;
  const offered = () => [...picker.options].map((option) => option.value);
  expect(offered()).toEqual(['bench', 'curl']);
  vi.mocked(api.saveWorkoutTypeExercises).mockRejectedValueOnce(new Error(refusal));
  vi.mocked(api.listExercises).mockResolvedValue([curl, { ...curl, id: 'row', name: 'Row' }]);
  await act(async () =>
    document
      .querySelector('dialog form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  );
  expect(document.querySelector('dialog [role="alert"]')?.textContent).toBe(refusal);
  expect(picker.value).toBe('bench');
  expect(offered()).toEqual(['bench', 'curl', 'row']);
});

it('keeps the numbers in a refusal right while the list is corrected', async () => {
  const row = { ...curl, id: 'row', name: 'Row' };
  await act(async () =>
    root.render(
      <WorkoutTypeExercisesEditor
        type={arms}
        movements={[bench, curl, row].map((exercise) => ({
          exercise_id: exercise.id,
          exercise,
          sets: [set],
        }))}
        onSaved={vi.fn()}
        onClose={vi.fn()}
      />,
    ),
  );
  const lost = (places: string) =>
    `No longer in your library: ${places}. Choose another exercise there or remove it.`;
  const refusal = lost('exercise 1; exercise 3');
  vi.mocked(api.saveWorkoutTypeExercises).mockRejectedValueOnce(new Error(refusal));
  vi.mocked(api.listExercises).mockResolvedValue([curl]);
  await act(async () =>
    document
      .querySelector('dialog form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  );
  const alert = () => document.querySelector('dialog [role="alert"]')?.textContent;
  expect(alert()).toBe(refusal);
  await act(async () =>
    byLabel<HTMLButtonElement>('Remove Barbell Bench Press from Arms')!.click(),
  );
  expect(alert()).toBe(lost('exercise 2'));
  await act(async () => byLabel<HTMLButtonElement>('Remove Row from Arms')!.click());
  expect(alert()).toBeUndefined();
});
