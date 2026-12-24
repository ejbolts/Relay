// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, ApiError } from './api';
import { SessionSearch } from './SessionSearch';
import type { SessionSearchAnswer, SessionSearchMatch, SessionSearchResult } from './workoutSearch';
import type { Exercise, TrackedWorkout, WorkoutTypeColors } from './types';
import type { SessionSearchView } from './useSessionSearch';

const match = (changes: Partial<SessionSearchMatch> = {}): SessionSearchMatch => ({
  movement_id: null,
  exercise_id: null,
  exercise_name: null,
  other_name: null,
  note: null,
  ...changes,
});
const result = (id: string, changes: Partial<SessionSearchResult> = {}): SessionSearchResult => ({
  id,
  name: id,
  workout_date: '2026-10-12',
  category: 'push',
  workout_type_id: null,
  duration_minutes: 65,
  is_sample: false,
  exercise_ids: ['press'],
  matches: [],
  ...changes,
});
const answer = (results: SessionSearchResult[], total = results.length, page = 1) => ({
  total,
  page,
  page_size: 10,
  results,
});
const press = {
  id: 'press',
  name: 'Overhead Press',
  category: 'push',
  kind: 'strength',
  alternative_names: ['Military Press'],
} as Exercise;
const workout = (id: string, date: string, notes: string | null = null) =>
  ({
    id,
    name: id,
    workout_date: date,
    category: 'push',
    notes,
    duration_minutes: 65,
    is_sample: false,
    movements: [
      { id: `${id}-press`, order_index: 0, notes: null, exercise: press, sets: [] },
    ] as unknown,
  }) as TrackedWorkout;

let container: HTMLDivElement;
let root: Root;
let kept: SessionSearchView;
const onClose = vi.fn();
const asked = vi.spyOn(api, 'searchWorkouts');
const readWeek = vi.spyOn(api, 'listOlderHistory');
const loaded = [
  workout('Garage day', '2026-10-14', 'Slept badly'),
  workout('Push day', '2026-10-12'),
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLElement.prototype.scrollIntoView = vi.fn();
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  kept = { query: '', outcome: null, found: null, scroll: 0 };
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const show = (changes: Partial<Parameters<typeof SessionSearch>[0]> = {}) =>
  act(async () =>
    root.render(
      <SessionSearch
        view={kept}
        onChange={(view) => (kept = view)}
        workouts={loaded}
        exercises={[press]}
        loadedFrom="2026-09-01"
        deletingWorkoutId={null}
        categoryColors={{} as WorkoutTypeColors}
        weekStartDay={1}
        today="2026-10-16"
        renderCard={(item, card) => (
          <article key={item.id}>
            <button ref={card.summaryRef} aria-expanded={card.open} onClick={card.onToggle}>
              {item.name}
            </button>
            {card.open &&
              item.movements.map((movement) => (
                <div
                  key={movement.id}
                  tabIndex={-1}
                  ref={movement.id === card.targetMovementId ? card.targetExerciseRef : null}
                >
                  {movement.exercise.name}
                </div>
              ))}
          </article>
        )}
        onClose={onClose}
        {...changes}
      />,
    ),
  );
const field = () => document.querySelector<HTMLInputElement>('input[type="search"]')!;
async function type(value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field(), value);
    field().dispatchEvent(new Event('input', { bubbles: true }));
  });
}
const wait = (ms = 400) => act(async () => vi.advanceTimersByTime(ms));
const search = async (value: string) => {
  await type(value);
  await wait();
};
const said = () => document.querySelector('[role="status"]')!.textContent;
const listed = () =>
  [...document.querySelectorAll<HTMLButtonElement>('ul[aria-label="Sessions found"] button')].map(
    (item) => item.querySelector('strong')!.textContent,
  );
const button = (name: string) =>
  [...document.querySelectorAll('button')].find(
    (item) => (item.getAttribute('aria-label') ?? item.textContent) === name,
  )!;
const click = (element: HTMLElement) => act(async () => element.click());
const frames = () =>
  act(async () => {
    for (let index = 0; index < 2; index += 1)
      await new Promise((resolve) => requestAnimationFrame(resolve));
  });

it('searches once typing rests, and shows where the words were found', async () => {
  asked.mockResolvedValue(
    answer([
      result('Garage press', {
        matches: [
          match({ note: 'Pressed for time' }),
          match({
            movement_id: 'one',
            exercise_name: 'Overhead Press',
            other_name: 'Military Press',
          }),
          match({ movement_id: 'two', exercise_name: 'Squat', note: 'Then a slow leg press' }),
          match({ movement_id: 'three', exercise_name: 'Bench Press' }),
          match({ movement_id: 'four', exercise_name: 'Leg Press' }),
        ],
      }),
    ]),
  );
  await show();
  expect(document.activeElement).toBe(field());
  await type('pre');
  await wait(300);
  await type('press');
  await wait(300);
  expect(asked).not.toHaveBeenCalled();
  expect(said()).toBe('Searching…');
  await wait(100);
  expect(asked).toHaveBeenCalledTimes(1);
  expect(asked).toHaveBeenCalledWith('press', 1, expect.any(AbortSignal));

  expect(said()).toBe('1 session');
  expect(listed()).toEqual(['Garage press']);
  const [card] = document.querySelectorAll('ul[aria-label="Sessions found"] li');
  expect(card.querySelector('small')!.textContent).toBe('Mon 12 Oct 2026 · 1h 5min');
  expect(
    [...card.querySelectorAll('.session-search-match')].map((item) => item.textContent),
  ).toEqual([
    'Pressed for time',
    'Overhead Press (also Military Press)',
    'Squat: Then a slow leg press',
    'and 2 more',
  ]);
  expect([...card.querySelectorAll('mark')].map((item) => item.textContent)).toEqual([
    'press',
    'Press',
    'Press',
    'Press',
    'press',
  ]);

  // Another space is not another search.
  await search('press ');
  expect(asked).toHaveBeenCalledTimes(1);
});

it('asks for two letters, and says when nothing matches', async () => {
  asked.mockResolvedValue(answer([]));
  await show();
  await search('a');
  expect(asked).not.toHaveBeenCalled();
  expect(said()).toBe('Type at least 2 letters.');
  await search('incline%');
  expect(said()).toBe('No sessions match “incline%”.');
  await click(button('Clear search'));
  expect(field().value).toBe('');
  expect(said()).toBe('');
  expect(document.activeElement).toBe(field());
});

it('drops an answer to older words', async () => {
  const answers: ((value: SessionSearchAnswer) => void)[] = [];
  asked.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
  await show();
  await search('sq');
  await search('squat');
  const [older, newer] = asked.mock.calls.map((call) => call[2]);
  expect([older.aborted, newer.aborted]).toEqual([true, false]);
  await act(async () => answers[1](answer([result('Squat day')])));
  await act(async () => answers[0](answer([result('Older words')])));
  expect(listed()).toEqual(['Squat day']);
  expect(said()).toBe('1 session');
});

it('turns pages', async () => {
  asked.mockImplementation(async (_query, page) => answer([result(`Page ${page}`)], 21, page));
  await show();
  await search('press');
  expect(said()).toBe('21 sessions');
  await click(button('Page 3 of 3'));
  expect(asked).toHaveBeenLastCalledWith('press', 3, expect.any(AbortSignal));
  expect(listed()).toEqual(['Page 3']);
  // New words start at the first page again.
  await search('squat');
  expect(asked).toHaveBeenLastCalledWith('squat', 1, expect.any(AbortSignal));
});

it('searches the sessions saved here without a connection, and asks again when it is back', async () => {
  asked.mockRejectedValue(new TypeError('Failed to fetch'));
  await show();
  await search('slept');
  expect(said()).toBe(
    'Search needs a connection. Only sessions saved on this device since Tue 1 Sep 2026 were searched: 1 found.',
  );
  expect(listed()).toEqual(['Garage day']);
  await search('military');
  expect(listed()).toEqual(['Garage day', 'Push day']);
  await search('squat');
  expect(said()).toContain('were searched: none found.');

  // Quietly, now and then, and at once when the device is online again.
  let before = asked.mock.calls.length;
  await wait(9_999);
  expect(asked).toHaveBeenCalledTimes(before);
  await wait(1);
  expect(asked).toHaveBeenCalledTimes(before + 1);
  expect(said()).toContain('Search needs a connection.');

  before = asked.mock.calls.length;
  asked.mockResolvedValue(answer([result('Squat day')]));
  await act(async () => window.dispatchEvent(new Event('online')));
  expect(asked).toHaveBeenCalledTimes(before + 1);
  expect(said()).toBe('1 session');
  expect(listed()).toEqual(['Squat day']);
  await wait(60_000);
  expect(asked).toHaveBeenCalledTimes(before + 1);
});

it('stops waiting for a server that never answers', async () => {
  asked.mockImplementation(
    (_query, _page, signal) =>
      new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))),
      ),
  );
  await show();
  await search('slept');
  await wait(14_000);
  expect(said()).toBe('Searching…');
  await wait(1_000);
  expect(said()).toContain('Search needs a connection.');
});

it('says why a search failed and tries again', async () => {
  asked.mockRejectedValueOnce(new ApiError('That was a lot of searches.', 'limited', 429));
  await show();
  await search('press');
  expect(said()).toBe('That was a lot of searches.');
  expect(listed()).toEqual([]);
  asked.mockResolvedValue(answer([result('Push day')]));
  await click(button('Try again'));
  expect(listed()).toEqual(['Push day']);
  expect(button('Try again')).toBeUndefined();
});

it('opens a session in its week, and Back returns to the results as they were', async () => {
  asked.mockResolvedValue(
    answer([
      result('Garage day'),
      result('Push day', {
        matches: [match({ movement_id: 'Push day-press', exercise_name: 'Overhead Press' })],
      }),
    ]),
  );
  await show();
  await search('press');
  await click(document.querySelectorAll<HTMLButtonElement>('ul button')[1]);
  await frames();

  expect(document.querySelector('.popup-dialog-heading')!.textContent).toBe('Push day');
  const week = document.querySelector('section[aria-label="This week"]')!;
  expect(
    [...week.querySelectorAll('button')].map((item) => [
      item.textContent,
      item.getAttribute('aria-expanded'),
    ]),
  ).toEqual([
    ['Garage day', 'false'],
    ['Push day', 'true'],
  ]);
  // At the exercise with the words.
  expect(document.activeElement!.textContent).toBe('Overhead Press');
  expect(readWeek).not.toHaveBeenCalled();

  await act(async () => {
    document.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
  });
  expect(onClose).not.toHaveBeenCalled();
  expect(field().value).toBe('press');
  expect(listed()).toEqual(['Garage day', 'Push day']);
  expect(document.activeElement).toBe(document.querySelectorAll('ul button')[1]);
  expect(asked).toHaveBeenCalledTimes(1);
  await click(button('Back'));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('reads only the week of a session that is not loaded', async () => {
  asked.mockResolvedValue(answer([result('Old day', { workout_date: '2024-03-06' })]));
  readWeek.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await show();
  await search('old');
  await click(document.querySelector<HTMLButtonElement>('ul button')!);
  expect(said()).toBe('This session is not saved on this device. Opening it needs a connection.');
  readWeek.mockResolvedValue({ workouts: [workout('Old day', '2024-03-06')], heatmap: [] });
  await click(button('Try again'));
  expect(readWeek).toHaveBeenLastCalledWith('2024-03-04', '2024-03-10');
  await frames();
  expect(document.activeElement!.textContent).toBe('Old day');
});

/** What the open week says: its totals, its sessions and whether each is open, and its last line. */
const week = () => {
  const section = document.querySelector('section.history-week')!;
  return {
    totals: section.querySelector('header .num')?.textContent,
    sessions: [...section.querySelectorAll('article > button')].map(
      (item) =>
        `${item.textContent} ${item.getAttribute('aria-expanded') === 'true' ? 'open' : ''}`,
    ),
    line: section.parentElement!.querySelector('[role="status"]')?.textContent,
  };
};
const REST_NOT_SAVED =
  'Only part of this week is saved on this device. The rest needs a connection.';

it.each([
  [
    'a week from Monday, over two months',
    1,
    '2026-09-01',
    '2026-09-02',
    '2026-08-31',
    '2026-09-06',
  ],
  ['a week from Sunday', 0, '2026-09-01', '2026-09-02', '2026-08-30', '2026-09-05'],
  ['a week over two years', 1, '2026-01-01', '2026-01-02', '2025-12-29', '2026-01-04'],
])(
  'opens a saved session of %s whose first days are not saved',
  async (_week, weekStartDay, loadedFrom, date, start, end) => {
    const saved = [workout('Garage day', date)];
    const changes = { workouts: saved, loadedFrom, weekStartDay };
    asked.mockRejectedValue(new TypeError('Failed to fetch'));
    readWeek.mockRejectedValue(new TypeError('Failed to fetch'));
    await show(changes);
    await search('garage');
    await click(document.querySelector<HTMLButtonElement>('ul button')!);
    await frames();
    expect(readWeek).toHaveBeenCalledWith(start, end);
    expect(week()).toEqual({
      totals: undefined,
      sessions: ['Garage day open'],
      line: REST_NOT_SAVED,
    });
    expect(document.activeElement!.textContent).toBe('Garage day');

    // The rest comes by itself with the connection, and the session stays open.
    readWeek.mockResolvedValue({ workouts: [...saved, workout('Leg day', start)], heatmap: [] });
    await act(async () => window.dispatchEvent(new Event('online')));
    expect(week()).toEqual({
      totals: '2 workouts',
      sessions: ['Garage day open', 'Leg day '],
      line: undefined,
    });
    await click(button('Back'));
    expect(listed()).toEqual(['Garage day']);
  },
);

it('opens a saved session at once and adds the rest of its week, also after a failure', async () => {
  const saved = [workout('Garage day', '2026-09-02')];
  asked.mockResolvedValue(answer([result('Garage day', { workout_date: '2026-09-02' })]));
  let fail!: (reason: Error) => void;
  readWeek.mockImplementationOnce(() => new Promise((_resolve, reject) => (fail = reject)));
  await show({ workouts: saved });
  await search('garage');
  await click(document.querySelector<HTMLButtonElement>('ul button')!);
  expect(week()).toEqual({
    totals: undefined,
    sessions: ['Garage day open'],
    line: 'Loading the rest of this week…',
  });
  await act(async () => fail(new ApiError('Something went wrong.', 'server_error', 500)));
  expect(week().sessions).toEqual(['Garage day open']);
  expect(week().line).toBe('Could not load the rest of this week.');

  readWeek.mockResolvedValue({
    workouts: [...saved, workout('Leg day', '2026-08-31')],
    heatmap: [],
  });
  await click(button('Try again'));
  expect(week()).toEqual({
    totals: '2 workouts',
    sessions: ['Garage day open', 'Leg day '],
    line: undefined,
  });
  // Deleting it leads back to the results, as in any other week.
  await show({ workouts: [], deletingWorkoutId: 'Garage day' });
  expect(field().value).toBe('garage');
  expect(listed()).toEqual([]);
});

it('needs no connection for a week that starts with the first saved day', async () => {
  const saved = [workout('Garage day', '2026-06-03')];
  asked.mockResolvedValue(answer([result('Garage day', { workout_date: '2026-06-03' })]));
  await show({ workouts: saved, loadedFrom: '2026-06-01' });
  await search('garage');
  await click(document.querySelector<HTMLButtonElement>('ul button')!);
  expect(week()).toEqual({ totals: '1 workout', sessions: ['Garage day open'], line: undefined });
  expect(readWeek).not.toHaveBeenCalled();
});

it('says when a session is not saved, also when another one of its week is', async () => {
  asked.mockResolvedValue(answer([result('Leg day', { workout_date: '2026-08-31' })]));
  readWeek.mockRejectedValue(new TypeError('Failed to fetch'));
  await show({ workouts: [workout('Garage day', '2026-09-02')] });
  await search('leg');
  await click(document.querySelector<HTMLButtonElement>('ul button')!);
  expect(said()).toBe('This session is not saved on this device. Opening it needs a connection.');
  expect(document.querySelector('section.history-week')).toBeNull();
});

it('leaves out a session that was just deleted', async () => {
  asked.mockResolvedValue(answer([result('Garage day'), result('Push day')], 12));
  await show();
  await search('day');
  await click(document.querySelectorAll<HTMLButtonElement>('ul button')[1]);
  await show({ deletingWorkoutId: 'Push day', workouts: [loaded[0]] });
  expect(field().value).toBe('day');
  expect(listed()).toEqual(['Garage day']);
  expect(said()).toBe('11 sessions');
});

it('shows the page before when the only session on the last page is deleted', async () => {
  const pages = [result('Garage day'), result('Push day')];
  asked.mockImplementation(async (_query, page) => answer([pages[page - 1]], 11, page));
  await show();
  await search('day');
  await click(button('Page 2 of 2'));
  await click(document.querySelector<HTMLButtonElement>('ul button')!);
  await show({ deletingWorkoutId: 'Push day', workouts: [loaded[0]] });
  expect(listed()).toEqual(['Garage day']);
  expect(said()).toBe('10 sessions');
  expect(button('Page 2 of 2')).toBeUndefined();
  // Undo brings the session back to its page.
  await show();
  expect(said()).toBe('11 sessions');
  expect(button('Page 2 of 2')).toBeDefined();
});

it('shows the page before without a connection too', async () => {
  asked.mockRejectedValue(new TypeError('Failed to fetch'));
  const days = Array.from({ length: 11 }, (_, index) => workout(`Day ${index}`, '2026-10-12'));
  await show({ workouts: days });
  await search('day');
  await click(button('Page 2 of 2'));
  const [last] = listed();
  await click(document.querySelector<HTMLButtonElement>('ul button')!);
  await show({ deletingWorkoutId: last, workouts: days.filter((day) => day.id !== last) });
  expect(listed()).toHaveLength(10);
  expect(said()).toContain('were searched: 10 found.');
});
