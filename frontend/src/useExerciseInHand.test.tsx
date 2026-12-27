// @vitest-environment jsdom
import { act, StrictMode, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { refillStart, rememberStart, type StartedRows } from './startRefill';
import type { SessionTemplateExercise } from './trainingSummary';
import { useHeldWhileTyping, useStartRefill } from './useExerciseInHand';
import type { WorkoutDraftMovement } from './workoutMovements';

// A small workout on the two hooks, run in StrictMode: React then runs every state update twice.

const items = ['bench', 'press'].map(
  (id) => ({ exercise: { id } }) as unknown as SessionTemplateExercise,
);
/** Every exercise gets one row with the weight of the history, here a single number. */
const fill = (weight: number) => (wanted: SessionTemplateExercise[]) =>
  wanted.map(
    ({ exercise }) =>
      ({
        key: exercise.id,
        exercise,
        isComplete: false,
        sets: [{ key: 'row', weight_kg: weight }],
      }) as unknown as WorkoutDraftMovement,
  );

let host: HTMLElement;
let root: Root;
let show: (history: number) => Promise<void>;
let ticked: string[];

function Card(props: {
  movement: WorkoutDraftMovement;
  history: number;
  onHold: (held: boolean) => void;
}) {
  const [asking, setAsking] = useState(false);
  const { value, focus } = useHeldWhileTyping(props.history, props.onHold, asking);
  const weight = props.movement.sets[0].weight_kg;
  return (
    <article {...focus} id={props.movement.key}>
      <output>{`line ${value}, row ${weight}`}</output>
      <input aria-label="weight" />
      <input aria-label="reps" />
      <button type="button" onClick={() => ticked.push(`${weight}`)}>
        <span>Tick</span>
      </button>
      {asking ? (
        <dialog open>
          <button type="button" onClick={() => (ticked.push(`${weight}`), setAsking(false))}>
            Yes
          </button>
        </dialog>
      ) : (
        <button type="button" className="ask" onClick={() => setAsking(true)}>
          Tick many reps
        </button>
      )}
      <button type="button">Add set</button>
    </article>
  );
}

function Workout({ history }: { history: number }) {
  const [started] = useState<StartedRows>(() => new WeakMap());
  const [movements, setMovements] = useState(() => {
    const drafts = fill(history)(items);
    rememberStart(started, items, drafts);
    return drafts;
  });
  const hold = useStartRefill(history, null, (inHand) => {
    // Another change of the rows in the same pass, as when a note is typed.
    setMovements((current) => current.map((movement) => ({ ...movement })));
    setMovements((current) => refillStart(current, started, fill(history), inHand));
  });
  return movements.map((movement) => (
    <Card
      key={movement.key}
      movement={movement}
      history={history}
      onHold={(held) => hold(movement.key, held)}
    />
  ));
}

const shown = () => [...host.querySelectorAll('output')].map((output) => output.textContent);
const field = (exercise: string, name = 'weight') =>
  host.querySelector<HTMLInputElement>(`#${exercise} [aria-label="${name}"]`)!;
const tick = (exercise: string) => host.querySelector<HTMLButtonElement>(`#${exercise} button`)!;
const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(1)));
const pointer = (type: string, target: EventTarget = window, isPrimary = true) =>
  target.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { isPrimary }));
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  ticked = [];
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  show = (history) =>
    act(async () =>
      root.render(
        <StrictMode>
          <Workout history={history} />
        </StrictMode>,
      ),
    );
  await show(60);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('fills in every exercise, also when React runs each update twice', async () => {
  await show(61);
  expect(shown()).toEqual(['line 61, row 61', 'line 61, row 61']);
  await show(62);
  expect(shown()).toEqual(['line 62, row 62', 'line 62, row 62']);
});

it('holds the exercise in hand alone, and lets it follow when the focus leaves it', async () => {
  await act(async () => field('bench').focus());
  await show(61);
  expect(shown()).toEqual(['line 60, row 60', 'line 61, row 61']);
  await act(async () => field('bench', 'reps').focus());
  await settle();
  expect(shown()).toEqual(['line 60, row 60', 'line 61, row 61']);

  await act(async () => field('press').focus());
  await settle();
  expect(shown()).toEqual(['line 61, row 61', 'line 61, row 61']);
  // Now the second exercise is the one in hand.
  await show(62);
  expect(shown()).toEqual(['line 62, row 62', 'line 61, row 61']);
});

it('waits for the end of a tap, so a tick logs the number that was on the screen', async () => {
  await act(async () => field('bench').focus());
  await show(61);
  // Some browsers give a tapped button no focus: the field loses it to the page before the click.
  await act(async () => {
    pointer('pointerdown');
    field('bench').blur();
  });
  await settle();
  expect(shown()[0]).toBe('line 60, row 60');
  await act(async () => {
    pointer('pointerup');
    tick('bench').click();
  });
  expect(ticked).toEqual(['60']);
  await settle();
  expect(shown()[0]).toBe('line 61, row 61');
});

it('lets go of a field that was taken off the page', async () => {
  await act(async () => field('bench').focus());
  await act(async () => field('bench').remove());
  await show(61);
  await settle();
  expect(shown()[0]).toBe('line 61, row 61');
});

it('keeps the weight visible at pointer down when the first action is a tick', async () => {
  const button = tick('bench');
  expect(shown()[0]).toBe('line 60, row 60');
  await act(async () => {
    button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    button.focus();
  });
  await show(85);
  await act(async () => {
    button.dispatchEvent(new Event('pointerup', { bubbles: true }));
    button.click();
  });
  expect(ticked).toEqual(['60']);
});

it('holds only the pressed exercise through a touch on the tick icon without focus', async () => {
  const button = tick('bench');
  await act(async () => {
    button.querySelector('span')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  });
  await show(85);
  await settle();
  expect(shown()).toEqual(['line 60, row 60', 'line 85, row 85']);
  await act(async () => {
    pointer('pointerup');
    button.click();
  });
  expect(ticked).toEqual(['60']);
  await settle();
  expect(shown()[0]).toBe('line 85, row 85');
});

it('waits for the click of a touch, which comes after the finger is lifted', async () => {
  const button = tick('bench');
  await act(async () => void pointer('pointerdown', button));
  await show(85);
  await act(async () => void pointer('pointerup', button));
  // Timers run in between, also those of a busy page.
  await wait(300);
  expect(shown()).toEqual(['line 60, row 60', 'line 85, row 85']);
  await act(async () => button.click());
  expect(ticked).toEqual(['60']);
  await settle();
  expect(shown()[0]).toBe('line 85, row 85');
});

it('waits for that click too when a field had the focus until then', async () => {
  await act(async () => field('bench').focus());
  await show(85);
  await act(async () => void pointer('pointerdown', tick('bench')));
  await act(async () => void pointer('pointerup', tick('bench')));
  await wait(300);
  // The browser takes the focus from the field first, and gives the tapped button none.
  await act(async () => field('bench').blur());
  await settle();
  expect(shown()[0]).toBe('line 60, row 60');
  await act(async () => tick('bench').click());
  expect(ticked).toEqual(['60']);
  await settle();
  expect(shown()[0]).toBe('line 85, row 85');
});

it('lets go soon after a press that slid off its button, which has no click', async () => {
  await act(async () => void pointer('pointerdown', tick('bench')));
  await show(85);
  await act(async () => void pointer('pointerup'));
  await wait(300);
  expect(shown()[0]).toBe('line 60, row 60');
  await wait(300);
  expect(shown()[0]).toBe('line 85, row 85');
  expect(ticked).toEqual([]);
});

it('lets go at once when the browser takes over a press, even if the button keeps the focus', async () => {
  const button = host.querySelector<HTMLButtonElement>('#bench button:last-child')!;
  await act(async () => {
    pointer('pointerdown', button);
    button.focus();
  });
  await show(85);
  await settle();
  expect(shown()[0]).toBe('line 60, row 60');
  await act(async () => void pointer('pointercancel', button));
  await settle();
  expect(shown()[0]).toBe('line 85, row 85');
  expect(ticked).toEqual([]);
});

it('holds through whatever else happens during a press', async () => {
  const button = tick('bench');
  await act(async () => void pointer('pointerdown', button));
  await show(85);
  await act(async () => {
    // The workout scrolls by itself after a tick, a mouse leaves the button and comes back, and a
    // second finger touches the screen.
    host.dispatchEvent(new Event('scroll'));
    button.dispatchEvent(new Event('pointerleave'));
    pointer('pointerdown', tick('press'), false);
    pointer('pointerup', tick('press'), false);
  });
  await wait(900);
  expect(shown()).toEqual(['line 60, row 60', 'line 85, row 85']);
  await act(async () => void pointer('pointerup', button));
  await wait(50);
  await act(async () => button.click());
  expect(ticked).toEqual(['60']);
});

it('holds an exercise in use while a press starts and ends on another one', async () => {
  await act(async () => field('bench').focus());
  await act(async () => void pointer('pointerdown', tick('press')));
  await show(85);
  expect(shown()).toEqual(['line 60, row 60', 'line 60, row 60']);
  // The page scrolls with it: the other exercise follows, the one with the focus still waits.
  await act(async () => void pointer('pointercancel', tick('press')));
  await settle();
  expect(shown()).toEqual(['line 60, row 60', 'line 85, row 85']);
  await show(90);
  expect(shown()).toEqual(['line 60, row 60', 'line 90, row 90']);

  await act(async () => {
    pointer('pointerdown', tick('bench'));
    field('bench').blur();
  });
  await wait(100);
  await act(async () => {
    pointer('pointerup', tick('bench'));
    tick('bench').click();
  });
  expect(ticked).toEqual(['60']);
  await settle();
  expect(shown()).toEqual(['line 90, row 90', 'line 90, row 90']);
});

it('holds the exercise until the question a press opened is answered', async () => {
  const ask = host.querySelector<HTMLButtonElement>('#bench .ask')!;
  await act(async () => void pointer('pointerdown', ask));
  await act(async () => {
    pointer('pointerup', ask);
    ask.click();
  });
  await wait(900);
  await show(85);
  await settle();
  expect(shown()).toEqual(['line 60, row 60', 'line 85, row 85']);
  await act(async () => host.querySelector<HTMLButtonElement>('#bench dialog button')!.click());
  expect(ticked).toEqual(['60']);
  await settle();
  expect(shown()[0]).toBe('line 85, row 85');
});

it('keeps waiting for the last of two quick taps', async () => {
  await act(async () => void pointer('pointerdown', tick('bench')));
  await show(85);
  await act(async () => void pointer('pointerup'));
  await wait(400);
  await act(async () => void pointer('pointerdown', tick('bench')));
  await wait(400);
  expect(shown()[0]).toBe('line 60, row 60');
  await act(async () => {
    pointer('pointerup');
    tick('bench').click();
  });
  expect(ticked).toEqual(['60']);
});

it.each([' ', 'Enter'])('holds the weight through keyboard activation with %j', async (key) => {
  const button = tick('bench');
  await act(async () => {
    button.focus();
    button.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
  await show(85);
  await settle();
  expect(shown()).toEqual(['line 60, row 60', 'line 85, row 85']);
  await act(async () => {
    button.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
    button.click();
  });
  expect(ticked).toEqual(['60']);
  await settle();
  expect(shown()[0]).toBe('line 85, row 85');
});
