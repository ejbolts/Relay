// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { ExercisePicker } from './ExercisePicker';
import { api } from './api';
import { formatLastDone } from './exerciseLastDone';
import type { Exercise, MachinePhotoUsage } from './types';
import { localDate } from './utils';

vi.mock('./api', async (importOriginal) => {
  const original = await importOriginal<typeof import('./api')>();
  return {
    ...original,
    api: { ...original.api, listAllMachinePhotos: vi.fn(), uploadMachinePhoto: vi.fn() },
  };
});
vi.mock('./photoOptimise', () => ({ optimisePhoto: vi.fn(async (file: File) => file) }));
// Counts which rows are drawn: every row shows its icon.
const drawnRow = vi.hoisted(() => vi.fn<(id: string) => void>());
vi.mock('./ExerciseIcon', () => ({
  ExerciseIcon: ({ exercise }: { exercise: { id: string } }) => {
    drawnRow(exercise.id);
    return null;
  },
}));

const cable: Exercise = {
  id: 'cable',
  name: 'Cable Biceps Curl',
  equipment: 'Cable',
  muscle_group: 'Biceps',
  category: 'pull',
  kind: 'strength',
  is_custom: false,
  is_favorite: true,
  muscle_contributions: [],
};
const exercises: Exercise[] = [
  cable,
  {
    ...cable,
    id: 'db',
    name: 'Dumbbell Curl',
    equipment: 'Dumbbell',
    is_favorite: false,
    is_custom: true,
  },
  { ...cable, id: 'single', name: 'Single-Arm Cable Biceps Curl', is_favorite: false },
  {
    ...cable,
    id: 'push',
    name: 'Cable Triceps Pushdown',
    category: 'push',
    muscle_group: 'Triceps',
  },
];
function machine(id: string, caption: string, lastUsed: string | null): MachinePhotoUsage {
  return {
    id,
    exercise_id: cable.id,
    exercise_name: cable.name,
    caption,
    thumbnail_url: `/api/machine-photos/${id}/image?variant=thumbnail`,
    full_url: `/api/machine-photos/${id}/image?variant=full`,
    width: 64,
    height: 48,
    created_at: '2026-01-01T00:00:00Z',
    workout_count: lastUsed ? 1 : 0,
    last_used_date: lastUsed,
  };
}
// Most recently used first, as the API returns them.
const cableMachines = [
  machine('matrix', 'Matrix cable stack', '2026-10-20'),
  machine('hammer', 'Hammer dual cable', '2026-09-01'),
  machine('spare', 'Spare cable', null),
];

let root: Root, host: HTMLDivElement;
const onChoose = vi.fn();

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLElement.prototype.scrollTo = vi.fn();
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
  URL.createObjectURL = vi.fn(() => 'blob:machine-preview');
  URL.revokeObjectURL = vi.fn();
  vi.mocked(api.listAllMachinePhotos).mockReset().mockResolvedValue(cableMachines);
  vi.mocked(api.uploadMachinePhoto).mockReset();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  onChoose.mockReset();
  await act(async () =>
    root.render(
      <ExercisePicker
        exercises={exercises}
        excludedIds={['single']}
        recentExerciseIds={['cable', 'db']}
        onChoose={onChoose}
        onClose={vi.fn()}
        onFavoriteChange={vi.fn()}
        onCreateExercise={vi.fn()}
      />,
    ),
  );
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
async function setValue(selector: string, value: string) {
  const field = document.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
  await act(async () => {
    const prototype =
      field instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLSelectElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(field, value);
    field.dispatchEvent(
      new Event(field instanceof HTMLInputElement ? 'input' : 'change', { bubbles: true }),
    );
  });
}
const names = () =>
  [...document.querySelectorAll('.exercise-option-copy > strong')].map((item) => item.textContent);

it('combines equipment, body part and search instead of bypassing filters', async () => {
  await setValue('[aria-label="Equipment"]', 'Cable');
  await setValue('[aria-label="Body part"]', 'pull');
  await setValue('.exercise-search', 'bicep curl');
  expect(names()).toEqual(['Cable Biceps Curl']);
  await setValue('[aria-label="Equipment"]', 'Dumbbell');
  expect(names()).toEqual(['Dumbbell Curl']);
  await setValue('[aria-label="Body part"]', 'push');
  expect(names()).toEqual([]);
  expect(document.querySelector('.muted-empty')?.textContent).toContain('No exercises match');
});

it('names the search field for screen readers', () => {
  expect(document.querySelector('.exercise-search')?.getAttribute('aria-label')).toBe(
    'Search exercises',
  );
});

it('offers Body part and Equipment menus with no separate category menu', () => {
  const bodyPart = document.querySelector<HTMLSelectElement>('[aria-label="Body part"]')!;
  const equipment = document.querySelector<HTMLSelectElement>('[aria-label="Equipment"]')!;
  expect(bodyPart.options[0]!.textContent).toBe('Body part');
  expect([...equipment.options].map((option) => option.textContent).slice(0, 2)).toEqual([
    'Equipment',
    'Custom',
  ]);
  expect(document.querySelector('[aria-label="Exercise category"]')).toBeNull();
  expect(document.querySelector('[aria-label="Custom exercises"]')).toBeNull();
});

it('retains a chosen variant across filter changes and submits its own ID', async () => {
  await setValue('.exercise-search', 'db bicep curl');
  expect(names()).toEqual(['Dumbbell Curl']);
  await act(async () =>
    document.querySelector<HTMLButtonElement>('.exercise-option-select')!.click(),
  );
  await setValue('[aria-label="Equipment"]', 'Cable');
  await setValue('.exercise-search', '');
  expect(names()).not.toContain('Single-Arm Cable Biceps Curl');
  const add = document.querySelector<HTMLButtonElement>('.add-selected-button')!;
  await act(async () => add.click());
  expect(onChoose).toHaveBeenCalledWith([exercises[1]], {});
});

it('leaves hidden exercises out of every list, including search', async () => {
  const shown = names();
  const hiddenName = shown[0]!;
  await act(async () =>
    root.render(
      <ExercisePicker
        exercises={exercises.map((item) =>
          item.name === hiddenName ? { ...item, hidden: true } : item,
        )}
        excludedIds={['single']}
        recentExerciseIds={['cable', 'db']}
        onChoose={onChoose}
        onClose={vi.fn()}
        onFavoriteChange={vi.fn()}
        onCreateExercise={vi.fn()}
      />,
    ),
  );
  expect(names()).not.toContain(hiddenName);
  await setValue('.exercise-search', hiddenName);
  expect(names()).not.toContain(hiddenName);
});

it('shows only custom exercises when Custom is picked from the Equipment menu', async () => {
  await setValue('[aria-label="Equipment"]', ':custom');
  expect(names()).toEqual(['Dumbbell Curl']);
  await setValue('[aria-label="Body part"]', 'pull');
  await setValue('.exercise-search', 'bicep curl');
  expect(names()).toEqual(['Dumbbell Curl']);
  // Picking a piece of equipment replaces Custom rather than combining with it.
  await setValue('[aria-label="Equipment"]', 'Cable');
  expect(names()).toEqual(['Cable Biceps Curl']);
  await setValue('[aria-label="Equipment"]', '');
  await setValue('.exercise-search', '');
  expect(names()).toContain('Cable Biceps Curl');
  expect(names()).toContain('Dumbbell Curl');
});

it('shows when each exercise was last done and skips unlogged ones', async () => {
  const today = localDate();
  await act(async () =>
    root.render(
      <ExercisePicker
        exercises={exercises}
        excludedIds={['single']}
        recentExerciseIds={['cable', 'db']}
        lastDoneDates={
          new Map([
            ['cable', today],
            ['db', '2020-01-15'],
          ])
        }
        onChoose={onChoose}
        onClose={vi.fn()}
        onFavoriteChange={vi.fn()}
        onCreateExercise={vi.fn()}
      />,
    ),
  );
  const lastDone = (id: string) =>
    document.querySelector(`[data-exercise-id="${id}"] .exercise-option-last-done`);
  expect(lastDone('cable')?.textContent).toBe(`Last done ${formatLastDone(today, today)}`);
  expect(lastDone('db')?.textContent).toBe(`Last done ${formatLastDone('2020-01-15', today)}`);
  expect(lastDone('push')).toBeNull();
});

describe('choosing a machine beneath an exercise', () => {
  const row = (id: string) => document.querySelector<HTMLElement>(`[data-exercise-id="${id}"]`)!;
  const card = (caption: string) =>
    [...row('cable').querySelectorAll<HTMLButtonElement>('.exercise-machine-card')].find(
      (item) => item.querySelector('strong')?.textContent === caption,
    )!;
  const pressed = () =>
    [...row('cable').querySelectorAll('.exercise-machine-card[aria-pressed="true"] strong')].map(
      (item) => item.textContent,
    );
  const click = (target: HTMLElement) => act(async () => target.click());
  const select = (id: string) =>
    click(row(id).querySelector<HTMLButtonElement>('.exercise-option-select')!);
  const summary = () => row('cable').querySelector('.exercise-option-machine')?.textContent;
  async function stagePhoto(file: File) {
    const input = row('cable').querySelector<HTMLInputElement>('.exercise-machine-add input')!;
    await act(async () => {
      Object.defineProperty(input, 'files', { configurable: true, value: [file] });
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    return input;
  }

  it('preselects the last-used machine and returns to the baseline exercise when it is tapped again', async () => {
    expect(row('db').querySelector('.exercise-machine-toggle')).toBeNull();
    expect(row('cable').classList.contains('machines-open')).toBe(false);
    const accordion = row('cable').querySelector('.exercise-machine-accordion')!;
    expect(accordion.hasAttribute('inert')).toBe(true);

    await select('cable');
    expect(row('cable').classList.contains('machines-open')).toBe(true);
    expect(accordion.hasAttribute('inert')).toBe(false);
    expect(
      row('cable').querySelector('.exercise-machine-toggle')?.getAttribute('aria-expanded'),
    ).toBe('true');
    expect(pressed()).toEqual(['Matrix cable stack']);
    expect(summary()).toBe('Matrix cable stack');
    expect(card('Matrix cable stack').querySelector('.exercise-machine-badge')?.textContent).toBe(
      'Last used',
    );
    expect(card('Spare cable').textContent).toContain('Not used yet');

    await click(card('Matrix cable stack'));
    expect(pressed()).toEqual([]);
    expect(summary()).toBe('Baseline exercise');
    expect(
      row('cable').querySelector('.exercise-option-select')?.getAttribute('aria-pressed'),
    ).toBe('true');

    await click(document.querySelector<HTMLButtonElement>('.add-selected-button')!);
    expect(onChoose).toHaveBeenCalledWith([cable], { cable: null });
  });

  it('switches machines, and picks an exercise from a strip opened without selecting it', async () => {
    const toggle = row('cable').querySelector<HTMLButtonElement>('.exercise-machine-toggle')!;
    expect(toggle.getAttribute('aria-label')).toBe('Show machines for Cable Biceps Curl');
    await click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(pressed()).toEqual([]);

    await click(card('Hammer dual cable'));
    expect(
      row('cable').querySelector('.exercise-option-select')?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(pressed()).toEqual(['Hammer dual cable']);
    await click(card('Spare cable'));
    expect(pressed()).toEqual(['Spare cable']);

    await select('db');
    await click(document.querySelector<HTMLButtonElement>('.add-selected-button')!);
    expect(onChoose).toHaveBeenCalledWith([cable, exercises[1]], { cable: 'spare' });

    // Removing the exercise closes its machines and forgets the choice.
    await select('cable');
    expect(row('cable').classList.contains('machines-open')).toBe(false);
    await select('cable');
    expect(pressed()).toEqual(['Matrix cable stack']);
  });

  it('names and saves a new machine from the strip, then selects it', async () => {
    vi.mocked(api.uploadMachinePhoto).mockResolvedValue(machine('cybex', 'Cybex crossover', null));
    await select('cable');
    const file = new File(['machine'], 'cybex.jpg', { type: 'image/jpeg' });
    const input = await stagePhoto(file);
    expect(input.getAttribute('aria-label')).toBe('Add machine for Cable Biceps Curl');
    const form = document.querySelector<HTMLFormElement>('.exercise-machine-add-form')!;
    await act(async () => form.requestSubmit());
    expect(form.querySelector('[role="alert"]')?.textContent).toBe('Enter the machine name.');
    expect(api.uploadMachinePhoto).not.toHaveBeenCalled();

    await setValue('.exercise-machine-add-form input', '  Cybex crossover ');
    expect(form.querySelector('[role="alert"]')).toBeNull();
    await act(async () => form.requestSubmit());
    expect(api.uploadMachinePhoto).toHaveBeenCalledWith('cable', file, 'Cybex crossover');
    expect(document.querySelector('.exercise-machine-add-form')).toBeNull();
    expect(pressed()).toEqual(['Cybex crossover']);
    expect(summary()).toBe('Cybex crossover');

    await click(document.querySelector<HTMLButtonElement>('.add-selected-button')!);
    expect(onChoose).toHaveBeenCalledWith([cable], { cable: 'cybex' });
  });

  it('keeps the staged machine and reports a failed upload', async () => {
    vi.mocked(api.uploadMachinePhoto).mockRejectedValue(new Error('Upload failed.'));
    await select('cable');
    await stagePhoto(new File(['machine'], 'cybex.jpg', { type: 'image/jpeg' }));
    await setValue('.exercise-machine-add-form input', 'Cybex crossover');
    await act(async () =>
      document.querySelector<HTMLFormElement>('.exercise-machine-add-form')!.requestSubmit(),
    );
    expect(document.querySelector('.exercise-machine-add-form [role="alert"]')?.textContent).toBe(
      'Upload failed.',
    );
    expect(
      document.querySelector<HTMLInputElement>('.exercise-machine-add-form input')?.value,
    ).toBe('Cybex crossover');
    expect(pressed()).toEqual(['Matrix cable stack']);
  });
});

it('is a tall sheet sized to the visible area, and Escape in a pop-up over it leaves it open', async () => {
  // Reduced motion closes the sheet at once, so a stray close would show straight away.
  document.documentElement.setAttribute('data-reduce-motion', '');
  onTestFinished(() => document.documentElement.removeAttribute('data-reduce-motion'));
  const onClose = vi.fn();
  await act(async () =>
    root.render(
      <ExercisePicker
        exercises={exercises}
        excludedIds={['single']}
        recentExerciseIds={['cable', 'db']}
        onChoose={onChoose}
        onClose={onClose}
        onFavoriteChange={vi.fn()}
        onCreateExercise={vi.fn()}
      />,
    ),
  );
  const picker = document.querySelector<HTMLDialogElement>('dialog.exercise-picker')!;
  expect(picker.classList).toContain('popup-dialog--sheet');
  expect(picker.classList).toContain('popup-dialog--tall');
  expect(picker.style.getPropertyValue('--exercise-picker-height')).toMatch(/^\d+(\.\d+)?px$/);
  expect(picker.style.getPropertyValue('--exercise-picker-viewport-height')).toMatch(/px$/);

  const cancel = async (dialog: Element) =>
    act(async () => {
      dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    });
  await act(async () =>
    document.querySelector<HTMLButtonElement>('.exercise-muscle-help-button')!.click(),
  );
  const help = [...document.querySelectorAll('dialog')].find((item) => item !== picker)!;
  await cancel(help);
  await act(async () =>
    document.querySelector<HTMLButtonElement>('.create-exercise-trigger')!.click(),
  );
  await cancel(document.querySelector('dialog.create-exercise-dialog')!);
  expect(document.querySelector('dialog.create-exercise-dialog')).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
  await cancel(picker);
  expect(onClose).toHaveBeenCalledTimes(1);
});

describe('a long list', () => {
  const many: Exercise[] = Array.from({ length: 40 }, (_, index) => ({
    ...cable,
    id: `lift-${index}`,
    name: `Lift ${String(index).padStart(2, '0')} ${index % 2 ? 'Row' : 'Press'}`,
    is_favorite: index === 30,
  }));
  const wanted = ['Lift 30 Press', 'Lift 35 Row', 'Lift 02 Press'].concat(
    many.map((item) => item.name).filter((name) => !/30|35|02/.test(name)),
  );
  const list = () => document.querySelector<HTMLElement>('.exercise-list')!;
  const headings = () => [...list().querySelectorAll('h3')].map((heading) => heading.textContent);
  const button = (id: string, name: string) =>
    list().querySelector<HTMLButtonElement>(`[data-exercise-id="${id}"] ${name}`)!;
  const select = (id: string) => act(async () => button(id, '.exercise-option-select').click());
  const favorite = vi.fn<(id: string, isFavorite: boolean) => Promise<void>>();

  const picker = (props: Partial<Parameters<typeof ExercisePicker>[0]> = {}) => (
    <ExercisePicker
      key="long"
      exercises={many}
      excludedIds={[]}
      recentExerciseIds={['lift-35', 'lift-30', 'lift-2']}
      onChoose={onChoose}
      onClose={vi.fn()}
      onFavoriteChange={favorite}
      onCreateExercise={vi.fn()}
      {...props}
    />
  );
  const show = (props?: Partial<Parameters<typeof ExercisePicker>[0]>) =>
    act(async () => root.render(picker(props)));
  const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    favorite.mockReset().mockResolvedValue(undefined);
    await show();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens with the first rows and draws the others a moment later, in the same order', async () => {
    expect(names()).toEqual(wanted.slice(0, 16));
    expect(headings()).toEqual(['Favorites', 'Recently used', 'All exercises']);
    await wait(240);
    expect(names()).toHaveLength(16);
    await wait(20);
    expect(names()).toEqual(wanted);
    expect(headings()).toEqual(['Favorites', 'Recently used', 'All exercises']);
  });

  it.each([
    ['touched', Object.assign(new Event('touchstart', { bubbles: true }), { touches: [] })],
    ['scrolled', new Event('scroll')],
    ['scrolled with a wheel', new Event('wheel', { bubbles: true })],
    ['used with the keyboard', new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })],
  ])('draws every row at once when the list is %s', async (_, event) => {
    await act(async () => {
      list().dispatchEvent(event);
    });
    expect(names()).toEqual(wanted);
  });

  it('draws the first matches of a search, then the others, and does the same when it is cleared', async () => {
    const presses = wanted.filter((name) => name.includes('Press'));
    await wait(260);
    await setValue('.exercise-search', 'press');
    const first = names();
    expect(first).toHaveLength(16);
    expect(headings()).toEqual(['Search results']);
    await wait(260);
    expect(names().slice(0, 16)).toEqual(first);
    expect([...names()].sort()).toEqual([...presses].sort());

    await setValue('.exercise-search', '');
    expect(names()).toEqual(wanted.slice(0, 16));
    expect(headings()).toEqual(['Favorites', 'Recently used', 'All exercises']);
    await wait(260);
    expect(names()).toEqual(wanted);
  });

  it('waits for the last letter before drawing the other matches', async () => {
    await setValue('.exercise-search', 'pre');
    await wait(200);
    await setValue('.exercise-search', 'pres');
    await wait(200);
    expect(names()).toHaveLength(16);
    await wait(60);
    expect(names()).toHaveLength(20);
  });

  it('starts again from the top when the results change, and not for a space after them', async () => {
    const scrollTo = vi.mocked(list().scrollTo);
    scrollTo.mockClear();
    await setValue('.exercise-search', 'row');
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
    await setValue('.exercise-search', 'row ');
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('chooses and unchooses an exercise, drawing only its row again', async () => {
    await wait(260);
    drawnRow.mockClear();
    await select('lift-5');
    expect(button('lift-5', '.exercise-option-select').getAttribute('aria-pressed')).toBe('true');
    expect(button('lift-5', '.exercise-option-selected')).not.toBeNull();
    await select('lift-7');
    expect(new Set(drawnRow.mock.calls.flat())).toEqual(new Set(['lift-5', 'lift-7']));

    await select('lift-5');
    expect(button('lift-5', '.exercise-option-select').getAttribute('aria-pressed')).toBe('false');
    expect(button('lift-5', '.exercise-option-selected')).toBeNull();
    await act(async () =>
      document.querySelector<HTMLButtonElement>('.add-selected-button')!.click(),
    );
    expect(onChoose).toHaveBeenCalledWith([many[7]], {});
  });

  describe('a tap while the list changes', () => {
    const chosen = () =>
      [...list().querySelectorAll('.exercise-option-select[aria-pressed="true"]')].map(
        (row) => row.closest<HTMLElement>('[data-exercise-id]')!.dataset.exerciseId,
      );
    const send = (id: string, type: string, at = performance.now()) =>
      act(async () => {
        const event = new MouseEvent(type, { bubbles: true, cancelable: true, detail: 1 });
        Object.defineProperty(event, 'timeStamp', { value: at });
        button(id, '.exercise-option-select').dispatchEvent(event);
      });

    beforeEach(async () => {
      // A frame every 16 ms, with the message sent in it arriving right after.
      vi.stubGlobal('requestAnimationFrame', (run: () => void) => window.setTimeout(run, 16));
      vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
      vi.stubGlobal(
        'MessageChannel',
        class {
          port1 = { onmessage: () => {}, close: () => {} };
          port2 = { postMessage: () => this.port1.onmessage() };
        },
      );
      await setValue('.exercise-search', 'press');
      await wait(20);
    });

    it('chooses the row that was tapped, also when the other rows arrive meanwhile', async () => {
      await send('lift-2', 'pointerdown');
      await wait(260);
      expect(names()).toHaveLength(20);
      await send('lift-2', 'click');
      expect(chosen()).toEqual(['lift-2']);
    });

    it('chooses a row right after the workout behind it was drawn again', async () => {
      await show({ excludedIds: [], recentExerciseIds: ['lift-35', 'lift-30', 'lift-2'] });
      await send('lift-2', 'pointerdown');
      await send('lift-2', 'click');
      expect(chosen()).toEqual(['lift-2']);
    });

    it('chooses nothing when another row came under the finger', async () => {
      await send('lift-2', 'pointerdown');
      await setValue('.exercise-search', 'row');
      await send('lift-1', 'click');
      expect(chosen()).toEqual([]);
      await wait(20);
      await send('lift-1', 'pointerdown');
      await send('lift-1', 'click');
      expect(chosen()).toEqual(['lift-1']);
    });

    it('chooses nothing when the finger landed before these rows were shown', async () => {
      const landed = performance.now();
      await setValue('.exercise-search', 'row');
      await wait(20);
      // A busy phone hands the touch over only now.
      await send('lift-1', 'pointerdown', landed);
      await send('lift-1', 'click');
      expect(chosen()).toEqual([]);
    });

    it('chooses both rows when the second finger is reported before the first click', async () => {
      await send('lift-2', 'pointerdown');
      await send('lift-4', 'pointerdown');
      await send('lift-2', 'click');
      await send('lift-4', 'click');
      expect(chosen().sort()).toEqual(['lift-2', 'lift-4']);
    });

    it('chooses neither row when the list changed under two fingers', async () => {
      await send('lift-2', 'pointerdown');
      await send('lift-4', 'pointerdown');
      await setValue('.exercise-search', 'row');
      await send('lift-1', 'click');
      await send('lift-3', 'click');
      expect(chosen()).toEqual([]);
    });

    it('keeps working when the clock of the touches runs behind that of the page', async () => {
      const later = performance.now() + 5000;
      const clock = vi.spyOn(performance, 'now').mockReturnValue(later);
      onTestFinished(() => clock.mockRestore());
      await send('lift-2', 'pointerdown', later - 60_000);
      await send('lift-2', 'click');
      expect(chosen()).toEqual(['lift-2']);
    });

    it('leaves the keyboard and a screen reader alone, also after scrolling by touch', async () => {
      await setValue('.exercise-search', 'row');
      await select('lift-1');
      await send('lift-3', 'pointerdown');
      await send('lift-3', 'pointercancel');
      await send('lift-5', 'click');
      expect(chosen().sort()).toEqual(['lift-1', 'lift-5']);
    });
  });

  it('says how many exercises the button adds', async () => {
    const add = () => document.querySelector('.add-selected-button')!.textContent;
    await select('lift-5');
    expect(add()).toBe('Add 1 exercise');
    await select('lift-7');
    expect(add()).toBe('Add 2 exercises');
    await show({ singleSelect: true });
    expect(add()).toBe('Swap exercise');
  });

  it('keeps one choice when switching an exercise', async () => {
    await show({ singleSelect: true });
    await select('lift-5');
    await select('lift-7');
    expect(button('lift-5', '.exercise-option-select').getAttribute('aria-pressed')).toBe('false');
    expect(button('lift-7', '.exercise-option-select').getAttribute('aria-pressed')).toBe('true');
  });

  it('saves a favorite once, moves it to Favorites, and reports a failure', async () => {
    const star = () => button('lift-5', '.exercise-favorite-button');
    await wait(260);
    let saved = () => {};
    favorite.mockReturnValue(new Promise((resolve) => (saved = () => resolve())));
    await act(async () => star().click());
    expect(star().disabled).toBe(true);
    await act(async () => star().click());
    expect(favorite.mock.calls).toEqual([['lift-5', true]]);
    // The screen behind saves with its newest handler and hands back the changed exercise.
    const latest = vi.fn().mockRejectedValue(new Error('You are offline.'));
    const changed = many.map((item) =>
      item.id === 'lift-5' ? { ...item, is_favorite: true } : item,
    );
    drawnRow.mockClear();
    await show({ exercises: changed, onFavoriteChange: latest });
    await act(async () => saved());
    expect(new Set(drawnRow.mock.calls.flat())).toEqual(new Set(['lift-5']));
    expect(names().slice(0, 2)).toEqual(['Lift 05 Row', 'Lift 30 Press']);
    expect(star().disabled).toBe(false);
    expect(star().getAttribute('aria-label')).toBe('Remove Lift 05 Row from favorites');

    await act(async () => star().click());
    expect(latest).toHaveBeenCalledWith('lift-5', false);
    expect(list().querySelector('.inline-error')?.textContent).toBe('You are offline.');
    expect(star().disabled).toBe(false);
  });

  it('offers to create the exercise a search did not find, under the name typed', async () => {
    await setValue('.exercise-search', 'zercher squat');
    expect(names()).toEqual([]);
    const create = document.querySelector<HTMLButtonElement>('.exercise-picker-create')!;
    expect(create.textContent).toBe('Create “Zercher Squat”');
    await act(async () => create.click());
    await vi.waitFor(() =>
      expect(document.querySelector<HTMLInputElement>('.create-exercise-dialog input')?.value).toBe(
        'Zercher Squat',
      ),
    );
  });
});
