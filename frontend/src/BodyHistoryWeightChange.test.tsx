// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { BodyCompositionScreen } from './App';
import { TrainingPreferencesContext } from './trainingPreferencesContext';
import type { BodyMeasurement, BodyWeightGoal, User } from './types';
import { UserContext, type UserSession } from './userContext';
import type { WeightUnit } from './weightUnits';
import type { BodyTrendStatistic } from './bodyTrend';

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function goal(
  start: number,
  target: number,
  active = true,
  startDate = '2026-01-01',
): BodyWeightGoal {
  return {
    id: `goal-${startDate}`,
    start_date: startDate,
    target_date: '2026-12-31',
    start_weight_kg: start,
    target_weight_kg: target,
    active,
    created_at: '2026-01-01T00:00:00Z',
  };
}

function measurement(date: string, weight: number): BodyMeasurement {
  return {
    id: date,
    measurement_date: date,
    weight_kg: weight,
    body_fat_pct: null,
    notes: null,
    is_sample: true,
    created_at: `${date}T00:00:00Z`,
  };
}

async function render(
  measurements: BodyMeasurement[],
  goals: BodyWeightGoal[],
  unit: WeightUnit = 'kg',
  statistic: BodyTrendStatistic = 'average',
  sex: 'male' | 'female' | null = null,
) {
  vi.spyOn(api, 'listBodyWeightGoals').mockResolvedValue(goals);
  const user = { id: 'sample-body', display_name: 'Lifter', sex } as User;
  await act(async () =>
    root.render(
      <UserContext.Provider value={{ user } as UserSession}>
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
          <BodyCompositionScreen
            measurements={measurements}
            onSave={vi.fn()}
            onDelete={vi.fn()}
            onDataChange={vi.fn()}
            trendPreference={{ duration: '30d', statistic }}
          />
        </TrainingPreferencesContext.Provider>
      </UserContext.Provider>,
    ),
  );
}

function rows() {
  return [...container.querySelectorAll('.body-history-panel > article')];
}

function arrow(row: Element) {
  return row.querySelector('.body-history-weight-change');
}

async function selectTab(label: string) {
  const button = [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(
    (item) => item.textContent === label,
  )!;
  await act(async () => button.click());
}

describe('Body history goal-aware arrows', () => {
  it.each([
    { target: 75, statuses: ['favorable', 'unfavorable'], goalWord: 'loss' },
    { target: 90, statuses: ['unfavorable', 'favorable'], goalWord: 'gain' },
  ])(
    'renders daily and grouped directions for a weight-$goalWord goal',
    async ({ target, statuses }) => {
      await render(
        [
          measurement('2026-08-03', 80),
          measurement('2026-10-05', 80),
          measurement('2026-09-07', 81),
        ],
        [goal(82, target)],
      );

      for (const tab of ['Daily', 'Avg Week', 'Avg Monthly']) {
        await selectTab(tab);
        expect(rows()).toHaveLength(3);
        expect(arrow(rows()[0])?.classList.contains(statuses[0])).toBe(true);
        expect(arrow(rows()[0])?.getAttribute('aria-label')).toContain('Weight decreased');
        // Only a change towards the goal is judged in words.
        const judged = arrow(rows()[0])?.getAttribute('aria-label')?.includes('goal');
        expect(judged).toBe(statuses[0] === 'favorable');
        expect(arrow(rows()[1])?.classList.contains(statuses[1])).toBe(true);
        expect(arrow(rows()[1])?.getAttribute('aria-label')).toContain('Weight increased');
        expect(arrow(rows()[2])).toBeNull();
      }
    },
  );

  it('compares across page boundaries in each history view and keeps pounds independent of status', async () => {
    await render(
      Array.from({ length: 10 }, (_, index) =>
        measurement(`2026-${String(10 - index).padStart(2, '0')}-15`, 80 + index / 10),
      ),
      [goal(82, 75)],
      'lb',
    );
    expect(rows()[0].querySelector('.body-history-weight')?.textContent).toContain('176.4 lb');
    for (const [tab, period] of [
      ['Daily', 'daily'],
      ['Avg Week', 'week'],
      ['Avg Monthly', 'month'],
    ]) {
      await selectTab(tab);
      expect(rows()).toHaveLength(8);
      expect(arrow(rows()[7])?.classList.contains('favorable')).toBe(true);
      await act(async () =>
        container
          .querySelector<HTMLButtonElement>(
            `[aria-label="Next ${period} bodyweight history page"]`,
          )!
          .click(),
      );
      expect(rows()).toHaveLength(2);
      expect(arrow(rows()[0])?.classList.contains('favorable')).toBe(true);
      expect(arrow(rows()[1])).toBeNull();
    }
  });

  it.each([{ goals: [] }, { goals: [goal(90, 75, true, '2026-11-01')] }])(
    'keeps changes neutral before any goal has started: $goals',
    async ({ goals }) => {
      await render([measurement('2026-10-02', 80), measurement('2026-10-01', 81)], goals);
      expect(arrow(rows()[0])?.classList.contains('neutral')).toBe(true);
      expect(arrow(rows()[0])?.getAttribute('aria-label')).toBe(
        'Weight decreased by 1 kg since previous check-in',
      );
      expect(container.querySelector('.body-history-goal-divider')).toBeNull();
    },
  );

  it.each(['en-AU', 'en-US'])(
    'colours rows by their goal and marks its start using the %s date format',
    async (locale) => {
      const DateTimeFormat = Intl.DateTimeFormat;
      vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function (locales, options) {
        return new DateTimeFormat(locales ?? locale, options);
      });
      await render(
        [
          measurement('2026-10-20', 83.9),
          measurement('2026-10-17', 84.5),
          measurement('2026-09-29', 83.6),
          measurement('2026-09-28', 83.3),
          measurement('2026-08-20', 85),
        ],
        // An earlier cut, then a bulk set on 17 October that is still active.
        [goal(84.5, 86, true, '2026-10-17'), goal(84, 82, false, '2026-09-01')],
      );
      expect(rows().map((row) => arrow(row)?.className.split(' ').at(-1) ?? null)).toEqual([
        'unfavorable',
        'favorable',
        'unfavorable',
        'favorable',
        null,
      ]);
      const dividers = () => [
        ...container.querySelectorAll<HTMLElement>('.body-history-goal-divider'),
      ];
      // Each divider sits in a swipe row so the goal can be swiped away.
      const rule = (divider: HTMLElement) => divider.closest<HTMLElement>('.body-goal-swipe')!;
      expect(dividers()).toHaveLength(2);
      const goalStart = new Date(2026, 9, 17);
      const goalDate = new DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        ...(goalStart.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
      }).format(goalStart);
      // Each rule sits directly below the oldest row under its goal.
      expect(rule(dividers()[0]).previousElementSibling).toBe(rows()[1]);
      expect(dividers()[0].getAttribute('aria-label')).toBe(
        `New goal from ${goalDate}: Gain to 86 kg`,
      );
      expect(dividers()[0].textContent).toContain(`from ${goalDate}`);
      expect(rule(dividers()[1]).previousElementSibling).toBe(rows()[3]);
      expect(dividers()[1].textContent).toContain('Lose to 82 kg');

      await selectTab('Avg Monthly');
      expect(rows()).toHaveLength(3);
      expect(arrow(rows()[0])?.classList.contains('favorable')).toBe(true);
      expect(dividers().map((divider) => rule(divider).previousElementSibling)).toEqual([
        rows()[0],
        rows()[1],
      ]);
    },
  );

  it('describes maintain goals and favours moving back towards the target weight', async () => {
    await render(
      [
        measurement('2026-10-03', 83.2),
        measurement('2026-10-02', 83.6),
        measurement('2026-10-01', 83),
      ],
      [goal(83, 83, true, '2026-09-01')],
    );
    expect(arrow(rows()[0])?.classList.contains('favorable')).toBe(true);
    expect(arrow(rows()[0])?.getAttribute('aria-label')).toBe(
      'Weight decreased by 0.4 kg since previous check-in; closer to maintenance weight',
    );
    expect(arrow(rows()[1])?.classList.contains('unfavorable')).toBe(true);
    // Away from the goal: the number, without a judgement.
    expect(arrow(rows()[1])?.getAttribute('aria-label')).toBe(
      'Weight increased by 0.6 kg since previous check-in',
    );
  });

  it('does not show arrows for equal weights or the first chronological check-in', async () => {
    await render([measurement('2026-10-02', 80), measurement('2026-10-01', 80)], [goal(90, 75)]);
    expect(container.querySelectorAll('.body-history-weight-change')).toHaveLength(0);
  });

  it('updates period comparisons when the saved statistic changes', async () => {
    const checkIns = [
      measurement('2026-10-07', 100),
      measurement('2026-10-06', 80),
      measurement('2026-10-05', 80),
      measurement('2026-09-07', 82),
    ];
    await render(checkIns, [goal(90, 75)]);
    await selectTab('Avg Week');
    expect(arrow(rows()[0])?.classList.contains('unfavorable')).toBe(true);
    await render(checkIns, [goal(90, 75)], 'kg', 'median');
    await selectTab('Median Week');
    expect(arrow(rows()[0])?.classList.contains('favorable')).toBe(true);
    await selectTab('Median Monthly');
    expect(arrow(rows()[0])?.classList.contains('favorable')).toBe(true);
  });

  it('shows the gain or loss beside each arrow in the row units and rounding', async () => {
    await render(
      [
        measurement('2026-10-06', 84.15),
        measurement('2026-10-05', 83.4),
        measurement('2026-09-10', 83.36),
        measurement('2026-09-03', 85.9),
        measurement('2026-08-12', 88.5),
        measurement('2026-07-08', 89.5),
      ],
      [],
    );
    const amounts = () =>
      rows().map(
        (row) => row.querySelector('.body-history-weight-change-amount')?.textContent ?? null,
      );

    expect(amounts()).toEqual(['0.75', '0.04', '2.54', '2.6', '1', null]);
    expect(arrow(rows()[0])?.getAttribute('aria-label')).toBe(
      'Weight increased by 0.75 kg since previous check-in',
    );

    await selectTab('Avg Monthly');
    // Shown as 83.8, 84.6, 88.5 and 89.5 kg, keeping the rows' single decimal.
    expect(amounts()).toEqual(['0.8', '3.9', '1.0', null]);
    expect(arrow(rows()[1])?.getAttribute('aria-label')).toBe(
      'Weight decreased by 3.9 kg since previous month with check-ins',
    );
  });

  it('shows a loss to a low weight in grey, by the sex of the account', async () => {
    const checkIns = [measurement('2026-10-08', 57), measurement('2026-10-01', 58)];
    for (const sex of ['male', 'female'] as const) {
      await render(checkIns, [goal(66, 52)], 'kg', 'average', sex);
      for (const tab of ['Daily', 'Avg Week']) {
        await selectTab(tab);
        const change = arrow(rows()[0])!;
        expect(change.classList.contains('favorable')).toBe(sex === 'female');
        expect(/weight-loss goal/.test(change.getAttribute('aria-label')!)).toBe(sex === 'female');
      }
    }
  });

  it('names the year of older rows only, and says once that body fat is an estimate', async () => {
    const year = new Date().getFullYear();
    const checkIns = [
      { ...measurement(`${year}-01-06`, 84), body_fat_pct: 18 },
      { ...measurement(`${year - 1}-12-30`, 84.4), body_fat_pct: 18.4 },
      measurement(`${year - 1}-11-02`, 85),
    ];
    await render(checkIns, []);
    const years = () =>
      rows().map((row) => row.querySelector('.body-history-date small')?.textContent ?? null);
    expect(years()).toEqual([null, `${year - 1}`, `${year - 1}`]);
    expect(container.textContent?.match(/estimate/g)).toHaveLength(1);
    // The heading is only drawn, so each row names its number for a screen reader.
    const fat = () => rows().map((row) => row.querySelector('.body-history-fat')?.textContent);
    expect(fat()).toEqual(['18% body fat', '18.4% body fat', '–No body fat']);

    await selectTab('Avg Monthly');
    expect(years()).toEqual([null, `${year - 1}`, `${year - 1}`]);

    await render([measurement(`${year}-01-06`, 84)], []);
    expect(container.textContent).not.toContain('estimate');
  });

  it('converts the amount to pounds and never shows a zero change beside an arrow', async () => {
    await render(
      [
        measurement('2026-10-02', 80.02),
        measurement('2026-10-01', 80.019),
        measurement('2026-09-30', 79),
      ],
      [],
      'lb',
    );
    const amount = (row: Element) =>
      row.querySelector('.body-history-weight-change-amount')?.textContent;

    // 80.02 kg and 80.019 kg both show as 176.4 lb; 79 kg shows as 174.2 lb.
    expect(amount(rows()[0])).toBe('<0.1');
    expect(amount(rows()[1])).toBe('2.2');
  });

  describe('goal form', () => {
    function setInput(input: HTMLInputElement, value: string) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function buttonNamed(label: string) {
      return [...container.querySelectorAll<HTMLButtonElement>('button')].find(
        (button) => button.textContent === label,
      )!;
    }

    beforeEach(() => {
      HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
      };
      HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
        this.removeAttribute('open');
      };
    });

    async function openGoalForm() {
      await act(async () => buttonNamed('Set a goal').click());
      return document.querySelector<HTMLFormElement>('.body-goal-form')!;
    }

    it.each(['kg', 'lb'] as const)('saves a maintenance range entered in %s', async (unit) => {
      const create = vi.spyOn(api, 'createBodyWeightGoal').mockResolvedValue(goal(84, 84));
      await render([measurement('2026-10-02', 84), measurement('2026-10-01', 85)], [], unit);
      const form = await openGoalForm();
      const maintain = form.querySelector<HTMLButtonElement>('[role="radio"]:nth-child(3)')!;
      await act(async () => maintain.click());
      expect(maintain.getAttribute('aria-checked')).toBe('true');
      const [minimum, maximum, date] = form.querySelectorAll<HTMLInputElement>('input');
      await act(async () => setInput(minimum, unit === 'kg' ? '82' : '180'));
      await act(async () => setInput(maximum, unit === 'kg' ? '86' : '190'));
      await act(async () => setInput(date, '2026-12-31'));
      await act(async () => form.requestSubmit());

      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          maintenance_min_kg: expect.closeTo(unit === 'kg' ? 82 : 81.6466, 3),
          maintenance_max_kg: expect.closeTo(unit === 'kg' ? 86 : 86.1826, 3),
          target_date: '2026-12-31',
        }),
      );
    });

    it('keeps invalid ranges open with an error, then saves a corrected range', async () => {
      const create = vi
        .spyOn(api, 'createBodyWeightGoal')
        .mockResolvedValue({ ...goal(84, 84), maintenance_min_kg: 82, maintenance_max_kg: 86 });
      await render([measurement('2026-10-02', 84)], []);
      const form = await openGoalForm();
      await act(async () =>
        form.querySelector<HTMLButtonElement>('[role="radio"]:nth-child(3)')!.click(),
      );
      const [minimum, maximum, date] = form.querySelectorAll<HTMLInputElement>('input');
      await act(async () => {
        setInput(minimum, '86');
        setInput(maximum, '82');
        setInput(date, '2026-12-31');
      });
      await act(async () => form.requestSubmit());
      expect(create).not.toHaveBeenCalled();
      expect(form.textContent).toContain('Enter a minimum and a higher maximum');
      await act(async () => {
        setInput(minimum, '82');
        setInput(maximum, '86');
      });
      await act(async () => form.requestSubmit());
      expect(container.textContent).toContain('82–86 kg');
      expect(container.textContent).toContain('In range');
      expect(document.querySelector('.body-goal-form')).toBeNull();
    });

    it('asks for a target on the right side of the current weight', async () => {
      const create = vi.spyOn(api, 'createBodyWeightGoal');
      await render([measurement('2026-10-02', 84)], []);
      const form = await openGoalForm();
      const [target, date] = form.querySelectorAll<HTMLInputElement>('input');
      await act(async () => setInput(target, '88'));
      await act(async () => setInput(date, '2026-12-31'));
      await act(async () => form.requestSubmit());

      expect(create).not.toHaveBeenCalled();
      expect(form.textContent).toContain(
        'For a weight-loss goal, choose a target below your current 84 kg.',
      );
    });
  });
});
