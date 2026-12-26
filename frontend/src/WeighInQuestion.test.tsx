// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { BodyCompositionScreen } from './App';
import { ToastProvider } from './Toast';
import { DashboardQuickBodyweight } from './TodayScreen';
import { TrainingPreferencesContext } from './trainingPreferencesContext';
import type { BodyMeasurement, BodyWeightGoal } from './types';
import { UserContext, type UserSession } from './userContext';
import { ANSWER_AFTER_MS } from './WeighInQuestionDialog';
import { addDays } from './trainingSummary';
import { localDate } from './utils';

let root: Root;
let host: HTMLDivElement;
// Each test is another account, as numbers already asked about are remembered while the app runs.
let account = 0;
/** When the next tap was made, if the page only gets to it later. */
let pressedAt: number | null = null;

const check = (date: string, weight_kg: number): BodyMeasurement => ({
  id: date,
  measurement_date: date,
  weight_kg,
  body_fat_pct: null,
  notes: null,
  is_sample: false,
  created_at: `${date}T07:00:00Z`,
});
const daysAgo = (days: number) => addDays(localDate(), -days);
const HISTORY = [check(daysAgo(1), 83.3), check(daysAgo(3), 83.6), check(daysAgo(8), 84.1)];
const goal: BodyWeightGoal = {
  id: 'goal',
  start_date: daysAgo(60),
  target_date: daysAgo(-60),
  start_weight_kg: 88,
  target_weight_kg: 82,
  active: true,
  created_at: `${daysAgo(60)}T08:00:00Z`,
};

beforeEach(() => {
  account += 1;
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
    ],
  });
  pressedAt = null;
  vi.spyOn(Event.prototype, 'timeStamp', 'get').mockImplementation(
    () => pressedAt ?? performance.now(),
  );
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.spyOn(api, 'listBodyWeightGoals').mockResolvedValue([goal]);
  vi.spyOn(api, 'listBodySizes').mockResolvedValue([]);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function render(children: ReactNode, unit: 'kg' | 'lb' = 'kg') {
  await act(async () =>
    root.render(
      <UserContext.Provider
        value={{ user: { id: `account-${account}`, sex: null } } as unknown as UserSession}
      >
        <TrainingPreferencesContext.Provider
          value={{
            preferences: {
              preferred_weight_unit: unit,
              week_start: 'monday',
              zone2_goal_minutes: 150,
              weekly_muscle_set_goal: 10,
            },
            error: null,
            applySaved: vi.fn(),
          }}
        >
          <ToastProvider>{children}</ToastProvider>
        </TrainingPreferencesContext.Provider>
      </UserContext.Provider>,
    ),
  );
}

async function home({
  save = vi.fn().mockResolvedValue(vi.fn()),
  history = HISTORY,
  unit = 'kg' as 'kg' | 'lb',
} = {}) {
  await render(
    <DashboardQuickBodyweight
      measurements={history}
      weightGoals={() => [goal]}
      latestBodyweight={history[0]?.weight_kg ?? null}
      todayBodyweight={null}
      onSave={save}
    />,
    unit,
  );
  return save;
}

async function body(onSave = vi.fn().mockResolvedValue(undefined)) {
  await render(
    <BodyCompositionScreen
      measurements={HISTORY}
      onSave={onSave}
      onDelete={vi.fn()}
      onDataChange={vi.fn().mockResolvedValue(undefined)}
    />,
  );
  return onSave;
}

const question = () => document.querySelector<HTMLDialogElement>('.weigh-in-question-dialog');
/** Read with plain spaces: a number keeps to its unit with one that never breaks. */
const words = (selector: string) =>
  document.querySelector(selector)?.textContent?.replaceAll('\u00a0', ' ') ?? '';
const toast = () => words('.toast');
const asked = () => words('.weigh-in-question-dialog');

async function press(text: string, within: ParentNode = document) {
  const found = [...within.querySelectorAll('button')].find(
    (item) => item.textContent?.trim() === text,
  );
  if (!found) throw new Error(`No ${text} button`);
  await act(async () => found.click());
}

/** Lets the question be on screen for longer than a double tap; a frame passes before it is. */
const readTheQuestion = () =>
  act(async () => {
    vi.advanceTimersByTime(20);
    vi.advanceTimersByTime(ANSWER_AFTER_MS);
  });

async function answer(text: 'Change it' | 'Yes, save it') {
  await readTheQuestion();
  await press(text, question()!);
}

async function type(target: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(target, value);
    target.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const homeWeight = () => host.querySelector<HTMLInputElement>('input[aria-label^="Bodyweight"]')!;
async function logOnHome(value: string) {
  await type(homeWeight(), value);
  await act(async () =>
    host.querySelector<HTMLButtonElement>('button[aria-label="Log weight"]')!.click(),
  );
}

describe('A weight that looks like a typing slip on Home', () => {
  it('is asked about before it is saved, and stays in the field to change', async () => {
    const save = await home();
    await logOnHome('38.1');
    expect(save).not.toHaveBeenCalled();
    expect(question()?.getAttribute('role')).toBe('alertdialog');
    expect(asked()).toContain('Is 38.1 kg right?');
    expect(asked()).toContain('was 83.3 kg.');

    await answer('Change it');
    expect(question()).toBeNull();
    expect(save).not.toHaveBeenCalled();
    expect(homeWeight().value).toBe('38.1');
    expect(document.activeElement).toBe(homeWeight());

    await logOnHome('83.1');
    expect(question()).toBeNull();
    expect(save).toHaveBeenCalledExactlyOnceWith(83.1);
  });

  it('stays in the field when the server answers late with another weight', async () => {
    const save = await home();
    await logOnHome('38.1');
    await home({ save, history: [check(daysAgo(0), 83.1), ...HISTORY] });
    await answer('Change it');
    expect(homeWeight().value).toBe('38.1');
    expect(save).not.toHaveBeenCalled();
  });

  it('is saved as typed, and says nothing about a goal', async () => {
    const save = await home();
    await logOnHome('38.1');
    await answer('Yes, save it');
    expect(question()).toBeNull();
    expect(save).toHaveBeenCalledExactlyOnceWith(38.1);
    expect(toast()).toContain('Body weight saved');
  });

  it('is not asked about again when saving it failed and is tried once more', async () => {
    const save = await home({ save: vi.fn().mockRejectedValueOnce(new Error('Try again.')) });
    await logOnHome('38.1');
    await answer('Yes, save it');
    await logOnHome('38.1');
    expect(question()).toBeNull();
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('is never asked about twice', async () => {
    const save = await home({ save: vi.fn().mockRejectedValueOnce(new Error('Try again.')) });
    await logOnHome('38.1');
    await answer('Change it');
    await logOnHome('38.1');
    expect(question()).toBeNull();
    expect(save).toHaveBeenCalledExactlyOnceWith(38.1);
    // Nor when the save failed and is tried again, or on Body.
    await body();
    await press('Log weigh-in');
    await type(document.querySelector('.body-entry-form input[inputmode="decimal"]')!, '38.1');
    await press('Save check-in');
    expect(question()).toBeNull();
  });

  it('is not answered by the second tap of a double tap, nor by a tap beside the question', async () => {
    const save = await home();
    await logOnHome('38.1');
    for (const text of ['Yes, save it', 'Change it']) await press(text, question()!);
    await act(async () => question()!.dispatchEvent(new Event('cancel', { cancelable: true })));
    expect(question()).not.toBeNull();

    // Made before the question was there, but a busy phone only gets to it now.
    pressedAt = performance.now();
    await readTheQuestion();
    await press('Yes, save it', question()!);
    expect(question()).not.toBeNull();
    pressedAt = null;
    vi.spyOn(question()!, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 200, 300, 200));
    await act(async () => {
      for (const name of ['pointerdown', 'click']) {
        const outside = { bubbles: true, clientX: 5, clientY: 5 };
        question()!.dispatchEvent(new MouseEvent(name, outside));
      }
    });
    expect(question()).not.toBeNull();
    expect(save).not.toHaveBeenCalled();
    await act(async () => question()!.dispatchEvent(new Event('cancel', { cancelable: true })));
    expect(question()).toBeNull();
    expect(homeWeight().value).toBe('38.1');
  });

  it('is not answered or saved by an Enter that is held down', async () => {
    await home();
    const enter = (repeat: boolean) => {
      const event = new KeyboardEvent('keydown', {
        key: 'Enter',
        repeat,
        bubbles: true,
        cancelable: true,
      });
      document.activeElement!.dispatchEvent(event);
      return event.defaultPrevented ? 'ignored' : 'used';
    };
    await logOnHome('38.1');
    expect(enter(false)).toBe('ignored');
    await readTheQuestion();
    expect(enter(true)).toBe('ignored');
    expect(enter(false)).toBe('used');
    // The Enter that answers may stay down over the field it goes back to.
    await answer('Change it');
    expect(document.activeElement).toBe(homeWeight());
    expect(enter(true)).toBe('ignored');
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    expect(enter(true)).toBe('used');
  });

  it('is asked about again when the question went away without an answer', async () => {
    const save = await home();
    await logOnHome('38.1');
    await render(null);
    await home({ save });
    await logOnHome('38.1');
    expect(question()).not.toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it('is asked about again as another slip, once a usual weight was saved', async () => {
    await home();
    await logOnHome('38.1');
    await answer('Change it');
    await logOnHome('83.1');
    await logOnHome('38.1');
    expect(question()).not.toBeNull();
  });

  it('is compared in the unit it was typed in', async () => {
    const save = await home({ unit: 'lb' });
    await logOnHome('83.3');
    expect(asked()).toContain('Is 83.3 lb right?');
    expect(asked()).toContain('If you typed kilograms, that is 183.6 lb.');
    await answer('Change it');
    await logOnHome('183.4');
    expect(question()).toBeNull();
    expect(save).toHaveBeenCalledOnce();
  });

  it('does not hold up a first check-in', async () => {
    const save = await home({ history: [] });
    await logOnHome('38.1');
    expect(question()).toBeNull();
    expect(save).toHaveBeenCalledExactlyOnceWith(38.1);
  });
});

describe('A weight that looks like a typing slip on Body', () => {
  it('is asked about over the weigh-in form, which keeps everything typed', async () => {
    const save = await body();
    await press('Log weigh-in');
    const form = document.querySelector('.body-entry-form')!;
    const weight = form.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!;
    await type(weight, '38.1');
    await type(form.querySelector<HTMLInputElement>('input[max="70"]')!, '17.5');
    await press('Save check-in');
    expect(save).not.toHaveBeenCalled();
    await answer('Change it');
    expect(document.querySelector('.body-entry-form')).toBe(form);
    expect(weight.value).toBe('38.1');
    expect(document.activeElement).toBe(weight);

    await press('Save check-in');
    expect(save).toHaveBeenCalledExactlyOnceWith({
      measurement_date: localDate(),
      weight_kg: 38.1,
      body_fat_pct: 17.5,
      notes: null,
    });
    expect(document.querySelector('.body-entry-form')).toBeNull();
    expect(toast()).toBe('');
  });

  it('is asked about when an older check-in is changed, but not when only its body fat is', async () => {
    const save = await body();
    const menu = host.querySelectorAll<HTMLDetailsElement>('.body-row-menu')[1];
    await act(async () => {
      menu.open = true;
      menu.dispatchEvent(new Event('toggle'));
    });
    const inputs = () => host.querySelectorAll<HTMLInputElement>('.body-edit-form input');
    await press('Edit', menu);
    await type(inputs()[0], '836');
    await press('Save changes');
    expect(host.querySelector('.body-edit-form .inline-error')).not.toBeNull();
    await type(inputs()[0], '8.36');
    await press('Save changes');
    expect(host.querySelector('.body-edit-form .inline-error')).toBeNull();
    expect(save).not.toHaveBeenCalled();
    await answer('Change it');
    expect(document.activeElement).toBe(inputs()[0]);

    await type(inputs()[0], '83.6');
    await type(inputs()[1], '18');
    await press('Save changes');
    expect(question()).toBeNull();
    expect(save).toHaveBeenCalledOnce();
  });
});

describe('The check-in that reaches the weight goal', () => {
  it('says so on Home beside Undo', async () => {
    await home();
    await logOnHome('81.8');
    expect(toast()).toContain('Goal reached: 82 kg');
    expect(document.querySelector('.toast-action')?.textContent).toContain('Undo');
  });

  it('says so on Body, and Body stays quiet otherwise', async () => {
    await body();
    await press('Log weigh-in');
    const weight = () =>
      document.querySelector<HTMLInputElement>('.body-entry-form input[inputmode="decimal"]')!;
    await type(weight(), '82.4');
    await press('Save check-in');
    expect(toast()).toBe('');
    await press('Log weigh-in');
    await type(weight(), '82');
    await press('Save check-in');
    expect(toast()).toContain('Goal reached: 82 kg');
  });
});
