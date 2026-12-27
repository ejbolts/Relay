// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from './api';
import { ExerciseLibraryList } from './ExerciseLibraryList';
import { ExerciseMuscleHelp } from './ExerciseMuscleHelp';
import { ExerciseCreditsContext } from './exerciseCreditsContext';
import { formatLastDoneDay } from './exerciseLastDone';
import { TrainingBlocksContext } from './trainingBlocksContext';
import type { Exercise, ExerciseLibrarySummary, TrainingBlock } from './types';
import { localDate } from './utils';

const bench: Exercise = {
  id: 'bench',
  name: 'Bench Press',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest / Triceps',
  equipment: 'Barbell',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
  partial_sets_enabled: true,
  muscle_set_credits: [
    { muscle_name: 'Pectorals', sets: 1 },
    { muscle_name: 'Triceps', sets: 0.5 },
  ],
};
const exercises = Array.from({ length: 23 }, (_, index) => ({
  ...bench,
  id: `exercise-${index}`,
  name: `Exercise ${String(index).padStart(2, '0')}`,
}));
let root: Root, host: HTMLDivElement;
const open = vi.fn();
const click = async (element: Element) => act(async () => (element as HTMLElement).click());
const button = (label: string) => host.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
const PAGE_SIZE_KEY = 'relay-exercise-list-page-size';
beforeEach(() => {
  // Five a page keeps the paging tests short; the default has its own test.
  localStorage.setItem(PAGE_SIZE_KEY, '5');
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(api, 'exerciseLibrary').mockResolvedValue([]);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  open.mockReset();
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const emptyLibrary = { summaries: [], loading: false, error: false, retry: () => {} };
it('opens exercise merging from list options when available', async () => {
  const onMerge = vi.fn();
  await act(async () =>
    root.render(
      <ExerciseLibraryList
        exercises={exercises}
        library={emptyLibrary}
        onOpen={open}
        onMerge={onMerge}
      />,
    ),
  );
  await click(button('Exercise list options'));
  await click(
    [...document.querySelectorAll('dialog button')].find(
      (item) => item.textContent === 'Merge exercises',
    )!,
  );
  expect(onMerge).toHaveBeenCalledOnce();
  expect(document.querySelector('dialog')).toBeNull();
});
async function render(items = exercises) {
  await act(async () =>
    root.render(<ExerciseLibraryList exercises={items} library={emptyLibrary} onOpen={open} />),
  );
}
it('shows ten a page until another size is chosen, and remembers the choice', async () => {
  localStorage.clear();
  await render();
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(10);
  expect(host.textContent).toContain('Page 1 of 3');
  await click(button('Exercise list options'));
  const select = document.querySelector<HTMLSelectElement>('[aria-label="Exercises per page"]')!;
  expect(select.value).toBe('10');
  await act(async () => {
    select.value = '20';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(20);
  expect(localStorage.getItem(PAGE_SIZE_KEY)).toBe('20');
  // Opening the list again starts from the remembered size.
  await act(async () => root.render(<div />));
  await render();
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(20);
  // A stored value that is not one of the sizes falls back to the default.
  localStorage.setItem(PAGE_SIZE_KEY, '7');
  await act(async () => root.render(<div />));
  await render();
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(10);
});
it('paginates without duplicates, and resets when page size or filters change', async () => {
  await render();
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(5);
  expect(host.textContent).toContain('Page 1 of 5');
  await click(button('Next exercises page'));
  expect(host.querySelector('[data-exercise-id]')?.getAttribute('data-exercise-id')).toBe(
    'exercise-5',
  );
  for (let page = 3; page <= 5; page += 1) await click(button('Next exercises page'));
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(3);
  expect(button('Next exercises page').disabled).toBe(true);
  await click(host.querySelector('[aria-label="Muscle group"] button:nth-child(2)')!);
  expect(host.textContent).toContain('Page 1 of 5');
  await click(button('Exercise list options'));
  const select = document.querySelector<HTMLSelectElement>('[aria-label="Exercises per page"]')!;
  expect(select.value).toBe('5');
  await act(async () => {
    select.value = '20';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(20);
  expect(host.textContent).toContain('Page 1 of 2');
  await click(document.querySelector('[aria-label="Close Exercise list"]')!);
  await click(button('Next exercises page'));
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(3);
});
it('filters by actual direct and half-set credits instead of compound labels, and opens help separately', async () => {
  const curl = {
    ...bench,
    id: 'curl',
    name: 'Curl',
    muscle_group: 'Arms',
    muscle_set_credits: [{ muscle_name: 'Biceps', sets: 1 }],
  };
  await render([bench, curl]);
  const filters = [
    ...host.querySelectorAll<HTMLButtonElement>('[aria-label="Muscle group"] button'),
  ];
  expect(filters.map((item) => item.textContent)).toEqual([
    'All',
    'Biceps',
    'Pectorals',
    'Triceps',
  ]);
  await click(filters.find((item) => item.textContent === 'Triceps')!);
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(1);
  await click(button('Muscle set credits for Bench Press'));
  expect(open).not.toHaveBeenCalled();
  expect(document.querySelector('dialog')?.textContent).toContain('0.5 sets');
  await click(document.querySelector('[aria-label="Close Bench Press"]')!);
  await click(host.querySelector('[data-exercise-id="bench"]')!);
  expect(open).toHaveBeenCalledExactlyOnceWith('bench');
});
it('filters equipment from list options and marks the filter button', async () => {
  await render([
    ...exercises.slice(0, 6),
    { ...bench, id: 'cable-fly', name: 'Cable Fly', equipment: 'Cable' },
  ]);
  expect(host.querySelector('[aria-label="Equipment"]')).toBeNull();
  expect(button('Exercise list options').hasAttribute('data-active')).toBe(false);
  await click(button('Exercise list options'));
  expect(document.querySelector('[aria-label="Training block"]')).toBeNull();
  const equipment = document.querySelector<HTMLSelectElement>('dialog [aria-label="Equipment"]')!;
  // Under its own Equipment label, the unfiltered choice reads "All equipment".
  expect(equipment.options[0].textContent).toBe('All equipment');
  await act(async () => {
    equipment.value = 'Cable';
    equipment.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect([...host.querySelectorAll('[data-exercise-id]')].map((item) => item.textContent)).toEqual([
    'Cable Fly',
  ]);
  const filter = host.querySelector('.exercise-list-options')!;
  expect(filter.hasAttribute('data-active')).toBe(true);
  expect(filter.getAttribute('aria-label')).toBe('Exercise list options, equipment filtered');
});
it('clamps the last page when a catalogue shrinks', async () => {
  await render();
  for (let page = 2; page <= 5; page += 1) await click(button('Next exercises page'));
  await render(exercises.slice(0, 12));
  expect(host.textContent).toContain('Page 3 of 3');
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(2);
});
it('toggles a selected muscle back to All and resets pagination', async () => {
  await render();
  const filters = [
    ...host.querySelectorAll<HTMLButtonElement>('[aria-label="Muscle group"] button'),
  ];
  const all = filters.find((item) => item.textContent === 'All')!;
  const pectorals = filters.find((item) => item.textContent === 'Pectorals')!;
  await click(pectorals);
  expect(pectorals.getAttribute('aria-pressed')).toBe('true');
  expect(all.getAttribute('aria-pressed')).toBe('false');
  await click(button('Next exercises page'));
  expect(host.textContent).toContain('Page 2 of 5');
  await click(pectorals);
  expect(pectorals.getAttribute('aria-pressed')).toBe('false');
  expect(all.getAttribute('aria-pressed')).toBe('true');
  expect(host.textContent).toContain('Page 1 of 5');
  await click(all);
  expect(all.getAttribute('aria-pressed')).toBe('true');
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(5);
});
it('restores all muscles without clearing Custom, and toggles Custom off independently', async () => {
  const curl = {
    ...bench,
    id: 'curl',
    name: 'Custom Curl',
    is_custom: true,
    muscle_set_credits: [{ muscle_name: 'Biceps', sets: 1 }],
  };
  const customPress = { ...bench, id: 'custom-press', name: 'Custom Press', is_custom: true };
  await render([bench, curl, customPress]);
  const biceps = [
    ...host.querySelectorAll<HTMLButtonElement>('[aria-label="Muscle group"] button'),
  ].find((item) => item.textContent === 'Biceps')!;
  const custom = button('Custom exercises');
  await click(custom);
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(2);
  await click(biceps);
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(1);
  await click(biceps);
  expect(custom.getAttribute('aria-pressed')).toBe('true');
  expect(
    host.querySelector('[aria-label="Muscle group"] button[aria-pressed="true"]')?.textContent,
  ).toBe('All');
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(2);
  await click(custom);
  expect(custom.getAttribute('aria-pressed')).toBe('false');
  expect(host.querySelectorAll('[data-exercise-id]')).toHaveLength(3);
});
it('saves partial credits, shows failure without changing the switch, and retries with direct credits intact', async () => {
  const save = vi
    .fn()
    .mockRejectedValueOnce(new Error('Offline'))
    .mockImplementation(async (_id, enabled) => ({
      ...bench,
      partial_sets_enabled: enabled,
      default_muscle_set_credits: bench.muscle_set_credits,
      muscle_set_credits: enabled
        ? bench.muscle_set_credits
        : bench.muscle_set_credits!.slice(0, 1),
    }));
  function Harness() {
    const [items, setItems] = useState([bench]);
    return (
      <ExerciseCreditsContext.Provider
        value={{
          exercises: items,
          updatePartialSets: async (id, enabled) => {
            const result = await save(id, enabled);
            setItems([result]);
            return result;
          },
        }}
      >
        <ExerciseMuscleHelp exercise={items[0]} />
      </ExerciseCreditsContext.Provider>
    );
  }
  await act(async () => root.render(<Harness />));
  await click(button('Muscle set credits for Bench Press'));
  const toggle = () => document.querySelector<HTMLInputElement>('[role="switch"]')!;
  await click(toggle());
  expect(toggle().checked).toBe(true);
  expect(document.querySelector('[role="alert"]')?.textContent).toContain('Could not save');
  await click(toggle());
  expect(toggle().checked).toBe(false);
  expect(document.querySelector('dialog')?.textContent).toContain('Off');
  expect(document.querySelector('dialog')?.textContent).toContain('1 set');
  await click(toggle());
  expect(toggle().checked).toBe(true);
  expect(document.querySelector('dialog')?.textContent).toContain('0.5 sets');
});

it('keeps another account’s shared exercise credits read-only', async () => {
  const save = vi.fn();
  await act(async () =>
    root.render(
      <ExerciseCreditsContext.Provider value={{ exercises: [bench], updatePartialSets: save }}>
        <ExerciseMuscleHelp exercise={{ ...bench, id: 'shared-bench' }} />
      </ExerciseCreditsContext.Provider>,
    ),
  );
  await click(button('Muscle set credits for Bench Press'));
  expect(document.querySelector('dialog')?.textContent).toContain('0.5 sets');
  expect(document.querySelector('[role="switch"]')).toBeNull();
  expect(save).not.toHaveBeenCalled();
});

it('marks estimates converted to a reference machine', async () => {
  const library = {
    ...emptyLibrary,
    summaries: [
      {
        exercise_id: 'exercise-0',
        session_count: 2,
        last_date: '2026-11-10',
        latest_estimated_1rm: 160,
        change_kg: 4,
        change_percent: 2.6,
        trend: [],
        normalised: true,
      },
      {
        exercise_id: 'exercise-1',
        session_count: 2,
        last_date: '2026-11-09',
        latest_estimated_1rm: 100,
        change_kg: null,
        change_percent: null,
        trend: [],
      },
    ],
  };
  await act(async () =>
    root.render(
      <ExerciseLibraryList exercises={exercises.slice(0, 2)} library={library} onOpen={open} />,
    ),
  );
  const values = [...host.querySelectorAll('.exercise-list-value b')];
  expect(values.map((item) => item.textContent)).toEqual(['≈ 160 kg', '100 kg']);
  expect(values[0].getAttribute('title')).toBe('In your reference machine’s weights');
  expect(values[1].hasAttribute('title')).toBe(false);
});

it('keeps each part of the line under the name whole, with the date on a line of its own', async () => {
  const typed = 'Homemade plate-loaded lever machine';
  const rows: Exercise[] = [
    { ...bench, id: 'row', muscle_group: 'Mid / Upper Back', equipment: 'Smith machine' },
    { ...bench, id: 'typed', muscle_group: 'Chest', equipment: typed },
    { ...bench, id: 'untrained', muscle_group: 'Chest', equipment: null },
  ];
  const trained = (exercise_id: string, day: string) => ({
    exercise_id,
    session_count: 1,
    last_date: day,
    latest_estimated_1rm: 100,
    change_kg: null,
    change_percent: null,
    trend: [{ date: day, estimated_1rm: 100 }],
  });
  const library = {
    ...emptyLibrary,
    summaries: [trained('row', '2026-11-12'), trained('typed', '2019-11-10')],
  };
  await act(async () =>
    root.render(<ExerciseLibraryList exercises={rows} library={library} onOpen={open} />),
  );
  const line = (id: string) =>
    host.querySelector(`[data-exercise-id="${id}"]`)!.closest('li')!.querySelector('small')!;
  // Non-breaking spaces everywhere but after the dot, so a narrow line breaks between the parts.
  expect(line('row').firstChild!.textContent).toBe(
    'Mid\u00a0/\u00a0Upper\u00a0Back\u00a0· Smith\u00a0machine',
  );
  expect(line('row').querySelector('span')!.textContent).toBe(
    formatLastDoneDay('2026-11-12', localDate()),
  );
  expect(line('typed').querySelector('span')!.textContent).toContain('2019');
  // A part that may be longer than a narrow line can still break at its spaces.
  expect(line('typed').firstChild!.textContent).toBe(`Chest\u00a0· ${typed}`);
  expect(line('untrained').textContent).toBe('Chest\u00a0· Not\u00a0trained');
  // One session makes no chart, and leaves no empty column for it either.
  expect(host.querySelector('.exercise-list-spark')).toBeNull();
});

it('lists cardio by its minutes under a Cardio chip', async () => {
  const bike: Exercise = {
    ...bench,
    id: 'bike',
    name: 'Stationary Bike',
    kind: 'cardio',
    category: 'cardio',
    muscle_group: 'Cardio',
    equipment: 'Bike',
    muscle_set_credits: [],
  };
  const library = {
    ...emptyLibrary,
    summaries: [
      {
        exercise_id: 'bike',
        session_count: 3,
        last_date: '2026-11-12',
        latest_estimated_1rm: null,
        change_kg: null,
        change_percent: null,
        trend: [],
        last_minutes: 30,
        minutes_change: -10,
        minutes_trend: [25, 40, 30],
      },
    ],
  };
  await act(async () =>
    root.render(<ExerciseLibraryList exercises={[bench, bike]} library={library} onOpen={open} />),
  );
  const chips = [
    ...host.querySelectorAll<HTMLButtonElement>('[aria-label="Muscle group"] button'),
  ].map((item) => item.textContent);
  expect(chips).toEqual(['All', 'Cardio', 'Pectorals', 'Triceps']);
  const row = host.querySelector('[data-exercise-id="bike"]')!.closest('li')!;
  const date = formatLastDoneDay('2026-11-12', localDate());
  expect(row.querySelector('.exercise-list-meta span')!.textContent).toBe(date);
  expect(row.querySelector('.exercise-list-meta')!.textContent).toBe(`Cardio\u00a0· Bike${date}`);
  expect(row.querySelector('.exercise-list-value b')!.textContent).toBe('30 min');
  expect(row.querySelector('.exercise-list-value small.down')!.textContent).toBe('−10 min');
  expect(row.querySelector('svg.exercise-list-spark.down')).not.toBeNull();
  // Cardio counts no muscle sets, so it has no set-credit help.
  expect(row.querySelector('[aria-label^="Muscle set credits"]')).toBeNull();
  expect(host.querySelector('[aria-label="Muscle set credits for Bench Press"]')).not.toBeNull();
  await click(
    [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Muscle group"] button')].find(
      (item) => item.textContent === 'Cardio',
    )!,
  );
  expect(
    [...host.querySelectorAll('[data-exercise-id]')].map((item) =>
      item.getAttribute('data-exercise-id'),
    ),
  ).toEqual(['bike']);
});

it('turns + into a menu of add actions', async () => {
  const log = vi.fn();
  const create = vi.fn();
  await act(async () =>
    root.render(
      <ExerciseLibraryList
        exercises={[bench]}
        library={emptyLibrary}
        onOpen={open}
        onCreate={create}
        addActions={[
          { label: 'Log cardio session', icon: 'pulse', run: log },
          { label: 'Import cardio screenshot', icon: 'camera', run: vi.fn() },
          { label: 'New exercise', icon: 'plus', run: create },
        ]}
      />,
    ),
  );
  expect(host.querySelector('[aria-label="Add exercise"]')).toBeNull();
  const add = button('Add');
  expect(add.getAttribute('aria-haspopup')).toBe('menu');
  await click(add);
  const items = [...host.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
  expect(items.map((item) => item.textContent)).toEqual([
    'Log cardio session',
    'Import cardio screenshot',
    'New exercise',
  ]);
  expect(document.activeElement).toBe(items[0]);
  await act(async () =>
    items[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })),
  );
  expect(document.activeElement).toBe(items[2]);
  await act(async () =>
    items[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
  );
  expect(host.querySelector('[role="menu"]')).toBeNull();
  expect(document.activeElement).toBe(add);
  await click(add);
  await click(host.querySelector('[role="menuitem"]')!);
  expect(log).toHaveBeenCalledOnce();
  expect(create).not.toHaveBeenCalled();
  expect(host.querySelector('[role="menu"]')).toBeNull();
});

const twoExercises = exercises.slice(0, 2);
// One list for every render, as the app keeps it, so the rows must follow the block by themselves.
const trainedLibrary = {
  ...emptyLibrary,
  summaries: [
    { exercise_id: 'exercise-0', last_date: '2026-09-10', trend: [], minutes_trend: [] },
  ] as unknown as ExerciseLibrarySummary[],
};

function ListInBlock({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const [scope, setScope] = useState(selected);
  const blocks: TrainingBlock[] = [
    { id: 'old', name: 'Summer', start_date: '2026-01-05', end_date: '2026-09-07' },
    { id: 'now', name: 'Strength', start_date: '2026-09-07', end_date: null },
  ];
  return (
    <TrainingBlocksContext.Provider
      value={{
        config: { blocks },
        block: blocks.find((item) => item.id === scope) ?? null,
        select: (id) => {
          onSelect(id);
          setScope(id);
        },
        changed: () => {},
        loading: false,
        error: null,
        retry: () => {},
      }}
    >
      <ExerciseLibraryList exercises={twoExercises} library={trainedLibrary} onOpen={open} />
    </TrainingBlocksContext.Provider>
  );
}

it.each([
  ['now', 'This block', 'Strength'],
  ['old', 'Past block', 'Summer'],
])(
  'says the list shows one block only (%s), and shows all time with one tap',
  async (id, chip, name) => {
    const select = vi.fn();
    await act(async () => root.render(<ListInBlock selected={id} onSelect={select} />));
    const row = () =>
      host.querySelector('[data-exercise-id="exercise-1"]')!.closest('li')!.textContent;
    expect(row()).toContain('Not\u00a0in\u00a0this\u00a0block');
    expect(host.textContent).not.toContain('Not\u00a0trained');
    expect(
      host.querySelector('[data-exercise-id="exercise-0"]')!.closest('li')!.textContent,
    ).not.toContain('Not\u00a0in\u00a0this\u00a0block');
    expect(button('Exercise list options').hasAttribute('data-active')).toBe(true);

    const scope = button(`Showing ${name} only. Show all time.`);
    expect(scope.textContent).toBe(chip);
    expect(scope.getAttribute('aria-pressed')).toBe('true');
    scope.focus();
    await click(scope);
    expect(select).toHaveBeenCalledExactlyOnceWith('all');
    expect(row()).toContain('Not\u00a0trained');
    expect(host.textContent).not.toContain(chip);
    // The chip is gone, so focus stays in its row.
    expect(document.activeElement?.textContent).toBe('All');
    expect(button('Exercise list options').hasAttribute('data-active')).toBe(false);
  },
);
