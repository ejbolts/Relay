// @vitest-environment jsdom
import { act } from 'react';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CardioScreen } from './App';
import { api } from './api';
import { finishedCardioSession } from './cardioWorkout';
import { pendingWorkoutPreview } from './pendingWorkoutPreview';
import { createToastRoot, toastButton, toastElement, toastText } from './toastTestUtils';
import type { CardioOverview, CardioSession, CardioSessionInput, Exercise } from './types';

const session = (overrides: Partial<CardioSession> = {}): CardioSession => ({
  id: 'ride',
  session_date: '2026-10-24',
  activity_type: 'Cycling',
  duration_minutes: 30,
  calories_kcal: 300,
  average_heart_rate_bpm: 140,
  distance_km: 10,
  average_speed_kph: 20,
  incline_percent: null,
  average_mets: 6,
  estimated_mets: 7.4,
  estimated_elevation_gain_m: 150,
  intensity: null,
  zone: 'Zone 2',
  qualifies_zone2: true,
  notes: null,
  source_workout_id: null,
  created_at: '',
  updated_at: '',
  ...overrides,
});
const overview: CardioOverview = {
  preferences: {
    preferred_weight_unit: 'kg',
    week_start: 'monday',
    zone2_goal_minutes: 150,
    weekly_muscle_set_goal: 10,
  },
  current_week: {
    week_start: '2026-10-19',
    week_end: '2026-10-25',
    goal_minutes: 150,
    completed_minutes: 60,
    remaining_minutes: 90,
    percentage: 40,
    complete: false,
  },
  previous_weeks: [],
  sessions: [
    session(),
    session({
      id: 'walk',
      activity_type: 'Walking',
      duration_minutes: 20,
      session_date: '2026-10-23',
      workout_context: 'workout_plus_cardio',
      source_workout_id: 'workout',
      average_mets: null,
      elevation_gain_m: 90,
    }),
    session({ id: 'last-week', session_date: '2026-10-17', duration_minutes: 40 }),
  ],
  energy_periods: ['week', 'month', '3m', '6m', 'year', 'all'].map((period) => ({
    period,
    start_date: period === 'week' ? '2026-10-19' : '2026-10-01',
    end_date: '2026-10-24',
    total_sessions: 3,
    logged_sessions: 3,
    calories_kcal: period === 'week' ? 600 : 900,
    average_heart_rate_bpm: 140,
    distance_km: 30,
    average_speed_kph: 20,
    average_incline_percent: null,
    average_mets: 6,
    elevation_gain_m: 240,
    elevation_sessions: 2,
    heart_rate_sessions: 3,
    distance_sessions: 3,
    speed_sessions: 3,
    incline_sessions: 0,
    mets_sessions: 3,
    previous_start_date: null,
    previous_end_date: null,
    previous_calories_kcal: null,
    previous_average_heart_rate_bpm: null,
    previous_distance_km: null,
    previous_average_speed_kph: null,
    previous_average_incline_percent: null,
    previous_average_mets: null,
    previous_elevation_gain_m: null,
  })) as CardioOverview['energy_periods'],
};

let container: HTMLDivElement;
let root: Root;
const click = async (element: Element) => act(async () => (element as HTMLElement).click());
const named = (name: string) =>
  [...container.querySelectorAll('button')].find((button) => button.textContent?.trim() === name)!;
const field = (label: string) =>
  [...container.querySelectorAll('label')]
    .find((item) => item.textContent?.trim() === label)!
    .querySelector('input')!;

const enter = (input: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

const cycling = { id: 'bike', name: 'Cycling', kind: 'cardio', equipment: 'Bike' } as Exercise;
const walking = { id: 'walking', name: 'Walking', kind: 'cardio' } as Exercise;
const onSaveSession = vi.fn((input: CardioSessionInput, sessionId: string) =>
  finishedCardioSession(input, { userId: 'account', sessionId, now: Date.now() }),
);
type ScreenProps = Parameters<typeof CardioScreen>[0];
const show = (props: Partial<ScreenProps> & Pick<ScreenProps, 'view'>) =>
  act(async () =>
    root.render(
      <CardioScreen
        dataRevision={null}
        exercises={[cycling, walking]}
        onDataChange={vi.fn().mockResolvedValue(undefined)}
        onOpenWorkout={vi.fn()}
        onSaveSession={onSaveSession}
        {...props}
      />,
    ),
  );

/** The message is above the form and Add at its end, so it has to come into view. */
const messageScrolledTo = () =>
  expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toContain(
    container.querySelector('.inline-error'),
  );

beforeEach(async () => {
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  onSaveSession.mockClear();
  // Editing scrolls to the form in a frame that can run after its test; jsdom cannot scroll.
  Element.prototype.scrollIntoView = vi.fn();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-24T12:00:00'));
  vi.spyOn(api, 'cardioOverview').mockResolvedValue(structuredClone(overview));
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  container = document.createElement('div');
  document.body.append(container);
  root = createToastRoot(container);
  await show({ view: 'trend' });
});
afterEach(async () => {
  await act(async () => root.unmount());
  window.localStorage.removeItem('relay-workout-share-reminder:device');
  container.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('cardio waiting to be sent', () => {
  const waiting = () => {
    const { pendingSave } = finishedCardioSession(
      {
        ...session({ id: undefined, duration_minutes: 45, average_power_watts: 182 }),
        exercise_id: 'bike',
      },
      { userId: 'account', sessionId: crypto.randomUUID(), now: Date.now() },
    );
    return pendingWorkoutPreview(pendingSave, [cycling, walking], [])!;
  };
  const strip = () => container.querySelector('.cardio-week-strip-value')?.textContent;

  it("counts in this week's cardio at once", async () => {
    await show({ view: 'week' });
    expect(strip()).toBe('50 min · 2 sessions');
    await show({ view: 'week', workouts: [waiting()] });
    expect(strip()).toBe('95 min · 3 sessions');
  });
  it("is on its exercise's page with its numbers, and changes once it is sent", async () => {
    await show({ view: 'machine', machine: cycling, workouts: [waiting()] });
    const row = [...container.querySelectorAll('details')].find((item) =>
      item.textContent?.includes('45 min'),
    )!;
    expect(row.textContent).toContain('182 W avg');
    expect([...row.querySelectorAll('button')].map((button) => button.textContent)).toEqual([
      'Share card',
    ]);
  });
});

describe('cardio log form', () => {
  it('automatically classifies saved cardio without showing a zone popup, then closes', async () => {
    vi.mocked(api.cardioOverview).mockResolvedValue({
      ...overview,
      cardio_preferences: {
        heart_rate_zones: [{ zone: 2, min_bpm: 110, max_bpm: 139 }],
        goals: [{ zone: 2, minutes: 150 }],
      },
      goal_weeks: [
        {
          zone: 2,
          goal_minutes: 150,
          completed_minutes: 30,
          remaining_minutes: 120,
          complete: false,
        },
      ],
    });
    const onClose = vi.fn();
    await show({ view: 'log', dataRevision: 'zones', onClose });
    expect(
      [...container.querySelectorAll('label')].some(
        (label) => label.textContent?.trim() === 'Zone',
      ),
    ).toBe(false);
    await click(named('Add cardio session'));
    expect(onSaveSession).toHaveBeenCalledWith(
      expect.objectContaining({ zone: null, qualifies_zone2: false }),
      expect.stringMatching(/^[0-9a-f-]{36}$/),
    );
    expect(onClose).toHaveBeenCalledOnce();
    expect(toastText()).toBe('Cardio saved');
    expect(document.querySelector('dialog, [aria-modal="true"]')).toBeNull();
    expect(toastButton('Share card')).toBeDefined();
    await show({ view: 'trend', dataRevision: 'zones' });
    await click(container.querySelector('[aria-label="Edit heart-rate zones and goals"]')!);
    expect(document.querySelector('dialog')!.textContent).toContain('Personal ranges (bpm)');
  });
  it('offers the share card from the saved toast, or just confirms when the reminder is off', async () => {
    await show({ view: 'log' });
    await click(named('Add cardio session'));
    await click(toastButton('Share card')!);
    expect(toastElement()).toBeNull();
    expect(document.querySelector('dialog h2')?.textContent).toBe('Share workout');
    await click(document.querySelector('dialog [aria-label^="Close"]')!);

    window.localStorage.setItem('relay-workout-share-reminder:device', 'off');
    await act(async () => window.dispatchEvent(new StorageEvent('storage')));
    await click(named('Add cardio session'));
    expect(toastText()).toBe('Cardio saved');
    expect(toastElement()!.querySelector('.toast-action')).toBeNull();
  });
  it('hands the share card to its host, which outlives the closed form', async () => {
    const onShare = vi.fn();
    await show({ view: 'log', onShare });
    await click(named('Add cardio session'));
    await click(toastButton('Share card')!);
    expect(onShare).toHaveBeenCalledWith(
      expect.objectContaining({ activity_type: 'Cycling', duration_minutes: 30 }),
    );
    expect(document.querySelector('dialog')).toBeNull();
  });
  it('saves one filled-in form once, however fast Add is tapped again', async () => {
    await show({ view: 'log' });
    const add = named('Add cardio session');
    await act(async () => {
      add.click();
      add.click();
    });
    expect(onSaveSession).toHaveBeenCalledOnce();
    // The cleared form is another session, with an id of its own.
    await click(named('Add cardio session'));
    const [first, second] = onSaveSession.mock.calls.map(([, sessionId]) => sessionId);
    expect(second).not.toBe(first);
  });
  it('says the session is on this device when there is no signal, and needs no sessions to open', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    vi.mocked(api.cardioOverview).mockRejectedValue(new TypeError('Failed to fetch'));
    await act(async () => root.render(null));
    await show({ view: 'log', dataRevision: 'offline' });
    expect(container.querySelector('.inline-error')).toBeNull();
    await click(named('Add cardio session'));
    expect(onSaveSession).toHaveBeenCalledOnce();
    expect(toastText()).toBe('Cardio saved on this device');
  });
  it('keeps the form when the week behind it could not be loaded', async () => {
    vi.mocked(api.cardioOverview).mockRejectedValue(new TypeError('Failed to fetch'));
    await act(async () => root.render(null));
    await show({ view: 'week', dataRevision: 'offline' });
    await show({ view: 'log', dataRevision: 'offline' });
    expect(container.querySelector('[role="alert"]')).toBeNull();
    await click(named('Add cardio session'));
    expect(onSaveSession).toHaveBeenCalledOnce();
  });
  it('keeps the form and its id when the session could not be stored', async () => {
    const onClose = vi.fn();
    onSaveSession.mockImplementationOnce(() => {
      throw new Error('Free some storage and try again.');
    });
    await show({ view: 'log', onClose });
    await enter(field('Minutes'), '52');
    await click(named('Add cardio session'));
    expect(container.querySelector('.inline-error')?.textContent).toContain('Free some storage');
    await vi.waitFor(messageScrolledTo);
    expect(field('Minutes').value).toBe('52');
    expect(onClose).not.toHaveBeenCalled();
    await click(named('Add cardio session'));
    expect(onSaveSession.mock.calls[1]).toEqual(onSaveSession.mock.calls[0]);
    expect(onClose).toHaveBeenCalledOnce();
  });
  it('goes to its message when the minutes are missing', async () => {
    await show({ view: 'log' });
    await enter(field('Minutes'), '');
    await click(named('Add cardio session'));
    expect(onSaveSession).not.toHaveBeenCalled();
    expect(container.querySelector('.inline-error')?.textContent).toBe(
      'Enter whole minutes from 1 to 1,440.',
    );
    await vi.waitFor(messageScrolledTo);
  });
  it('marks a number the server would refuse instead of storing it', async () => {
    await show({ view: 'log' });
    await enter(field('Average HR (bpm)'), '12');
    await click(named('Add cardio session'));
    expect(onSaveSession).not.toHaveBeenCalled();
    const input = container.querySelector<HTMLInputElement>('[aria-invalid="true"]')!;
    expect(document.getElementById(input.getAttribute('aria-describedby')!)?.textContent).toBe(
      'Enter a whole number from 20 to 250.',
    );
    await vi.waitFor(() => expect(document.activeElement).toBe(input));
    await enter(input, '120');
    expect(container.querySelector('[aria-invalid="true"]')).toBeNull();
    await click(named('Add cardio session'));
    expect(onSaveSession).toHaveBeenCalledOnce();
    expect(container.querySelector('.inline-error')).toBeNull();
  });
  it('scans a screenshot picked from the + menu once, previewing values without saving', async () => {
    const scan = vi.spyOn(api, 'scanCardioScreenshot').mockResolvedValue({
      session_date: '2026-10-22',
      activity_type: 'Cycling',
      duration_minutes: 45,
      calories_kcal: 410,
      average_heart_rate_bpm: 135,
      distance_km: 15,
      average_speed_kph: 20,
      elevation_gain_m: 180,
      fields_found: ['duration', 'calories'],
      warning: null,
    });
    const onClose = vi.fn();
    const file = new File(['sample image'], 'sample.png', { type: 'image/png' });
    await show({ view: 'log', screenshot: file, onClose });
    await show({ view: 'log', screenshot: file, onClose });
    expect(scan).toHaveBeenCalledOnce();
    expect(scan).toHaveBeenCalledWith(file);
    expect(field('Minutes').value).toBe('45');
    expect(field('Calories burned (kcal)').value).toBe('410');
    expect(field('Elevation gain (m)').value).toBe('180');
    expect(field('Average MET').placeholder).toBe('Auto');
    expect(onSaveSession).not.toHaveBeenCalled();
    // The page's title names the form, so the form leaves out its own heading.
    expect(container.querySelector('.cardio-form h2')).toBeNull();
    expect(named('Cancel').className).toContain('pulse-button secondary');
    await click(named('Cancel'));
    expect(onClose).toHaveBeenCalledOnce();
    expect(field('Calories burned (kcal)').value).toBe('');
  });
  it('rescans from the form’s own screenshot picker', async () => {
    const scan = vi.spyOn(api, 'scanCardioScreenshot').mockResolvedValue({
      session_date: null,
      activity_type: null,
      duration_minutes: 25,
      calories_kcal: null,
      average_heart_rate_bpm: null,
      distance_km: null,
      average_speed_kph: null,
      fields_found: ['duration'],
      warning: null,
    });
    await show({ view: 'log' });
    const upload = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(['sample image'], 'sample.png', { type: 'image/png' });
    Object.defineProperty(upload, 'files', { value: [file] });
    await act(async () => upload.dispatchEvent(new Event('change', { bubbles: true })));
    expect(scan).toHaveBeenCalledWith(file);
    expect(field('Minutes').value).toBe('25');
  });
});

describe('cardio this week, in Sessions', () => {
  it('shows this week’s minutes and sessions, the Zone 2 goal and its actions', async () => {
    vi.mocked(api.cardioOverview).mockResolvedValue({
      ...overview,
      cardio_preferences: {
        heart_rate_zones: [{ zone: 2, min_bpm: 110, max_bpm: 139 }],
        goals: [{ zone: 2, minutes: 150 }],
      },
      goal_weeks: [
        {
          zone: 2,
          goal_minutes: 150,
          completed_minutes: 45,
          remaining_minutes: 105,
          complete: false,
        },
      ],
    });
    const onLog = vi.fn();
    const onTrend = vi.fn();
    await show({ view: 'week', dataRevision: 'strip', onLog, onTrend });
    const strip = container.querySelector('.cardio-week-strip')!;
    expect(strip.querySelector('h2')!.textContent).toBe('Cardio this week');
    // The ride and the walk; last week's ride is left out.
    expect(strip.querySelector('.cardio-week-strip-value')!.textContent).toBe(
      '50 min · 2 sessions',
    );
    expect(strip.querySelector('.cardio-week-strip-goal')!.textContent).toContain('45 / 150 min');
    const meter = strip.querySelector('[role="meter"]')!;
    expect(meter.getAttribute('aria-valuenow')).toBe('45');
    expect(meter.querySelector('i')!.getAttribute('style')).toContain('width: 30%');
    await click(named('Log cardio'));
    expect(onLog).toHaveBeenCalledOnce();
    await click(named('Cardio trend'));
    expect(onTrend).toHaveBeenCalledOnce();
  });
  it('shows the Zone 2 minutes the weekly review counts before zones are set', async () => {
    await show({ view: 'week', dataRevision: 'no-zones' });
    const goal = container.querySelector('.cardio-week-strip-goal')!;
    expect(goal.textContent).toContain('60 / 150 min');
    expect(goal.querySelector('[role="meter"]')).toBeNull();
  });
  it('says zone minutes are not known, not none, and offers the zones that decide them', async () => {
    vi.mocked(api.cardioOverview).mockResolvedValue({
      ...overview,
      cardio_preferences: { heart_rate_zones: [], goals: [{ zone: 2, minutes: 150 }] },
      goal_weeks: [
        {
          zone: 2,
          goal_minutes: 150,
          completed_minutes: 0,
          remaining_minutes: 150,
          complete: false,
        },
      ],
    });
    await show({ view: 'week', dataRevision: 'unknown-minutes' });
    const goal = container.querySelector('.cardio-week-strip-goal')!;
    expect(goal.querySelector('b')!.textContent).toBe('– / 150 min');
    await click(named('Set zones'));
    expect(document.querySelector('dialog')).not.toBeNull();
    await show({ view: 'trend', dataRevision: 'unknown-minutes-trend' });
    expect(container.querySelector('.cardio-goal-list')!.textContent).toContain('– / 150 min');
  });
  it('keeps its place for an account with cardio while the figures load, or could not be', async () => {
    let fail!: (reason: Error) => void;
    vi.mocked(api.cardioOverview).mockReturnValue(new Promise((_, reject) => (fail = reject)));
    const onLog = vi.fn();
    await act(async () => root.unmount());
    root = createToastRoot(container);
    await show({ view: 'week', dataRevision: 'slow', hasCardio: true, onLog });
    const value = () => container.querySelector('.cardio-week-strip-value')!;
    expect(value().querySelector('.pending-value')).not.toBeNull();
    expect(value().textContent).not.toContain('0 min');
    await click(named('Log cardio'));
    expect(onLog).toHaveBeenCalledOnce();

    await act(async () => fail(new Error('Failed')));
    expect(value().textContent).toBe('– min');
  });
  it('stays hidden for an account with no cardio and no zones', async () => {
    vi.mocked(api.cardioOverview).mockResolvedValue({ ...overview, sessions: [] });
    await show({ view: 'week', dataRevision: 'none' });
    expect(container.querySelector('.cardio-week-strip')).toBeNull();
    vi.mocked(api.cardioOverview).mockResolvedValue({
      ...overview,
      sessions: [],
      cardio_preferences: {
        heart_rate_zones: [{ zone: 2, min_bpm: 110, max_bpm: 139 }],
        goals: [{ zone: 2, minutes: 150 }],
      },
    });
    await show({ view: 'week', dataRevision: 'zones-only' });
    expect(container.querySelector('.cardio-week-strip-value')!.textContent).toBe(
      '0 min · 0 sessions',
    );
  });
});

describe('cardio that cannot be loaded', () => {
  it('says so instead of loading for ever, and Retry reads it again', async () => {
    await act(async () => root.unmount());
    root = createToastRoot(container);
    const read = vi.mocked(api.cardioOverview);
    read.mockReset();
    read.mockRejectedValueOnce(new Error('Could not load cardio.'));
    await show({ view: 'trend' });
    const problem = () => container.querySelector('[role="alert"]');
    expect(problem()!.textContent).toContain('Could not load cardio.');
    // It fails once more: the button waits in place, asks only once and keeps the keyboard focus.
    let fail!: (reason: Error) => void;
    read.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    const retry = named('Retry');
    retry.focus();
    await click(retry);
    expect(retry.getAttribute('aria-busy')).toBe('true');
    await click(retry);
    expect(read).toHaveBeenCalledTimes(2);
    await act(async () => fail(new Error('Still not.')));
    expect(problem()!.textContent).toContain('Still not.');
    expect(document.activeElement).toBe(retry);
    read.mockResolvedValueOnce(structuredClone(overview));
    await click(retry);
    expect(read).toHaveBeenCalledTimes(3);
    expect(problem()).toBeNull();
    expect(container.querySelector('.cardio-week-value')!.textContent).toContain('50 min');
  });

  it('offers no Retry beside a session that could not be saved: its form is still there', async () => {
    await show({ view: 'log' });
    onSaveSession.mockImplementationOnce(() => {
      throw new Error('Could not save.');
    });
    await click(named('Add cardio session'));
    const problem = container.querySelector('[role="alert"]')!;
    expect(problem.textContent).toBe('Could not save.');
    expect(problem.querySelector('button')).toBeNull();
  });
});

describe('cardio trend', () => {
  it.each(['en-AU', 'en-US'])(
    'switches metrics and selected weeks together, with the current week as the default (%s)',
    async (locale) => {
      const toLocaleDateString = Date.prototype.toLocaleDateString;
      vi.spyOn(Date.prototype, 'toLocaleDateString').mockImplementation(function (
        this: Date,
        locales,
        options,
      ) {
        return toLocaleDateString.call(this, locales ?? locale, options);
      });
      const hero = () => container.querySelector('.cardio-week-value')!.textContent;
      expect(hero()).toContain('50 min');
      expect(named('MET-min')).toBeUndefined();
      expect(container.textContent).not.toMatch(/METs|MET-min/);
      await click(named('Elevation'));
      // The ride's climb is estimated; the walk's 90 m was logged.
      expect(hero()).toContain('240 m');
      const previousWeekDate = new Date('2026-10-12T12:00:00').toLocaleDateString(locale, {
        day: 'numeric',
        month: 'short',
      });
      const previousWeek = container.querySelector(
        `[aria-label="Week of ${previousWeekDate}: 150 m"]`,
      );
      expect(previousWeek).not.toBeNull();
      expect(previousWeek!.getAttribute('aria-pressed')).toBe('false');
      await click(previousWeek!);
      expect(previousWeek!.getAttribute('aria-pressed')).toBe('true');
      expect(hero()).toContain('150 m');
      expect(container.querySelector('.cardio-week-comparison')!.textContent).toContain(
        '1 session',
      );
      await click(named('Calories'));
      expect(hero()).toContain('300 kcal burnt');
    },
  );

  it('splits distance by activity group and switches between groups', async () => {
    const hero = () => container.querySelector('.cardio-week-value')!.textContent;
    const comparison = () => container.querySelector('.cardio-week-comparison')!.textContent;
    const distanceTile = container.querySelectorAll('.cardio-week-stats > div')[2];
    expect(distanceTile.querySelector('dt')!.textContent).toBe('Cycling');
    expect(distanceTile.querySelector('dd')!.textContent).toBe('10 km');
    expect(container.querySelector('.cardio-distance-groups')).toBeNull();
    await click(named('Distance'));
    const groups = container.querySelector('[aria-label="Distance activity"]')!;
    expect([...groups.querySelectorAll('button')].map((item) => item.textContent)).toEqual([
      'Cycling',
      'Walk & run',
      'Rowing',
    ]);
    expect(hero()).toContain('10 km');
    expect(comparison()).toContain('1 session');
    expect(comparison()).toContain('No change');
    await click(named('Walk & run'));
    expect(named('Walk & run').getAttribute('aria-pressed')).toBe('true');
    expect(hero()).toContain('10 km');
    expect(comparison()).toBe('1 session');
    await click(named('Rowing'));
    expect(named('Rowing').getAttribute('aria-pressed')).toBe('true');
    expect(hero()).toContain('—');
    expect(comparison()).toBe('0 sessions');
    await click(named('Walk & run'));
    await click(named('Time'));
    expect(distanceTile.querySelector('dt')!.textContent).toBe('Walk & run');
  });

  it('opens all stats, switches periods and explains MET in a dismissible popup', async () => {
    await click(container.querySelector('.cardio-all-stats > summary')!);
    expect(container.querySelector('details.cardio-all-stats')!.hasAttribute('open')).toBe(true);
    await click(named('Month'));
    expect(container.querySelector('.cardio-progress-grid')!.textContent).toContain('900 kcal');
    await click(container.querySelector('[aria-label="About cardio progress"]')!);
    expect(document.querySelector('dialog')!.textContent).toContain('not measured fat loss');
    expect(document.querySelector('dialog')!.textContent).toContain('no MET logged');
    expect(document.body.textContent).not.toMatch(/METs|MET-min/);
    await click(document.querySelector('[aria-label="Close Cardio progress"]')!);
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('offers heart-rate zones beside the goal minutes until they are set', async () => {
    vi.mocked(api.cardioOverview).mockResolvedValue({
      ...overview,
      cardio_preferences: { heart_rate_zones: [], goals: [{ zone: 2, minutes: 150 }] },
    });
    await show({ view: 'trend', dataRevision: 'no-zones-trend' });
    expect(named('Set zones').getAttribute('aria-label')).toBe('Set heart-rate zones');
    expect(container.querySelector('.cardio-goal-list')!.textContent).toContain('60 / 150 min');
  });

  it('shows an empty chart without inventing unlogged metrics', async () => {
    vi.mocked(api.cardioOverview).mockResolvedValue({
      ...overview,
      sessions: [],
      energy_periods: [],
    });
    await show({ view: 'trend', dataRevision: 'empty' });
    expect(container.querySelector('.cardio-week-value')!.textContent).toBe('0 min');
    await click(named('Elevation'));
    expect(container.querySelector('.cardio-week-value')!.textContent).toContain('—');
    expect(container.querySelectorAll('.cardio-trend-week')).toHaveLength(8);
  });
});

describe('a cardio exercise’s page', () => {
  it('charts minutes per week over the chosen range, with the selected week’s change', async () => {
    await show({ view: 'machine', machine: cycling, dataRevision: 'machine-chart' });
    const card = container.querySelector('.cardio-minutes-card')!;
    expect(card.querySelector('.progress-hero-value')!.textContent).toBe('30min');
    expect(card.querySelector('.progress-hero-caption')!.textContent).toBe('This week · 1 session');
    expect(card.querySelector('.progress-delta')!.textContent).toBe('−10 min vs previous week');
    // Three months of weeks by default, as a lift's chart.
    expect(card.querySelectorAll('.cardio-trend-week')).toHaveLength(14);
    await click(named('1M'));
    expect(card.querySelectorAll('.cardio-trend-week')).toHaveLength(5);
    const bars = card.querySelectorAll('.cardio-trend-week');
    await click(bars[bars.length - 2]);
    expect(card.querySelector('.progress-hero-value')!.textContent).toBe('40min');
    expect(card.querySelector('.progress-hero-caption')!.textContent).toMatch(/^Week of /);
  });
  it('lists records that suit the machine', async () => {
    vi.mocked(api.cardioOverview).mockResolvedValue({
      ...overview,
      sessions: [
        session({ id: 'climb', activity_type: 'Stair Climber', average_steps_per_minute: 64 }),
        session({
          id: 'climb-2',
          activity_type: 'Stair Climber',
          session_date: '2026-10-20',
          duration_minutes: 45,
          calories_kcal: 410,
          average_steps_per_minute: 70,
        }),
      ],
    });
    const stairs = { id: 'stairs', name: 'Stair Climber', kind: 'cardio' } as Exercise;
    await show({ view: 'machine', machine: stairs, exercises: [stairs], dataRevision: 'records' });
    const records = [...container.querySelectorAll('.cardio-records > div')].map((tile) => [
      tile.querySelector('span')!.textContent,
      tile.querySelector('b')!.textContent,
    ]);
    expect(records).toEqual([
      ['Longest', '45 min'],
      ['Most calories', '410 kcal'],
      ['Best step rate', '70 spm'],
      ['Sessions', '2'],
    ]);
  });
  it('lists its sessions by week inside expandable rows', async () => {
    await show({ view: 'machine', machine: walking, dataRevision: 'walking' });
    expect(container.querySelectorAll('.cardio-history-row')).toHaveLength(1);
    expect(container.querySelector('.cardio-history-week h3')!.textContent).toContain('20 min');
    await click(container.querySelector('.cardio-history-row > summary')!);
    // The walk logged its elevation; its MET was left blank, so it is estimated.
    expect(container.querySelector('.cardio-session-performance')!.textContent).toContain(
      '90\u00A0m elevation · ≈\u00A07.4\u00A0MET avg',
    );
    await click(named('Edit metrics'));
    expect(document.querySelector('dialog')!.textContent).toContain('Cardio metrics');
  });
  it('confirms an edited session in a toast', async () => {
    const update = vi.spyOn(api, 'updateCardio').mockResolvedValue(session());
    await show({ view: 'machine', machine: cycling, dataRevision: 'edit' });
    await click(named('Edit'));
    expect(container.querySelector('.cardio-form h2')!.textContent).toBe('Edit cardio session');
    // The form is scrolled to in the next frame.
    await vi.waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalledOnce());
    await click(named('Save changes'));
    expect(update).toHaveBeenCalledOnce();
    expect(toastText()).toBe('Cardio saved');
  });
  it('shows an edited and a deleted session at once, while the sessions are still being read', async () => {
    const deleteCardio = vi.spyOn(api, 'deleteCardio').mockResolvedValue(undefined);
    vi.spyOn(api, 'updateCardio').mockResolvedValue(session({ duration_minutes: 47 }));
    await show({ view: 'machine', machine: cycling, dataRevision: 'edit-slow' });
    const rows = () => [...container.querySelectorAll('.cardio-history-row')];
    const all = rows().length;
    // From here on the line is slow: nothing that is asked for again is answered.
    vi.mocked(api.cardioOverview).mockImplementation(() => new Promise(() => undefined));
    await click(named('Edit'));
    await click(named('Save changes'));
    expect(container.querySelector('.cardio-form')).toBeNull();
    expect(rows()[0].textContent).toContain('47 min');
    await click(
      [...rows()[0].querySelectorAll('button')].find((item) => item.textContent === 'Delete')!,
    );
    await click(
      [...rows()[0].querySelectorAll('button')].find(
        (item) => item.textContent === 'Delete session',
      )!,
    );
    expect(deleteCardio).toHaveBeenCalledOnce();
    expect(rows()).toHaveLength(all - 1);
    expect(container.textContent).not.toContain('47 min');
  });
  it('keeps an edited session when a read asked for before the save answers after it', async () => {
    vi.spyOn(api, 'updateCardio').mockResolvedValue(session({ duration_minutes: 47 }));
    await show({ view: 'machine', machine: cycling, dataRevision: 'edit-held' });
    const minutes = () => container.querySelector('.cardio-history-row')!.textContent;
    // A new revision asks again, as when the app has just been opened on a slow line.
    let answer!: (value: CardioOverview) => void;
    vi.mocked(api.cardioOverview).mockImplementation(
      () => new Promise((resolve) => (answer = resolve)),
    );
    // Everything that is read again after the save is slow too.
    const onDataChange = () => new Promise<void>(() => undefined);
    await show({
      view: 'machine',
      machine: cycling,
      dataRevision: 'edit-held-2',
      onDataChange,
    });
    const early = answer;
    await click(named('Edit'));
    await click(named('Save changes'));
    expect(minutes()).toContain('47 min');
    await act(async () => early(overview));
    expect(minutes()).toContain('47 min');
  });
  it('separates history days while keeping sessions on the same day together', async () => {
    vi.mocked(api.cardioOverview).mockResolvedValue({
      ...overview,
      sessions: [
        session(),
        session({ id: 'same-day' }),
        session({ id: 'previous-day', session_date: '2026-10-23' }),
      ],
    });
    await show({ view: 'machine', machine: cycling, dataRevision: 'day-dividers' });
    const rows = container.querySelectorAll('.cardio-history-row');
    expect(rows).toHaveLength(3);
    expect(rows[0].classList.contains('cardio-history-new-day')).toBe(false);
    expect(rows[1].classList.contains('cardio-history-new-day')).toBe(false);
    expect(rows[2].classList.contains('cardio-history-new-day')).toBe(true);
  });
  it('pages history by whole weeks', async () => {
    vi.mocked(api.cardioOverview).mockResolvedValue({
      ...overview,
      sessions: [
        // Seven sessions in one week stay on one page.
        ...Array.from({ length: 7 }, (_, index) => session({ id: `ride-${index}` })),
        session({ id: 'week-2', session_date: '2026-10-14' }),
        session({ id: 'week-3', session_date: '2026-10-07' }),
        session({ id: 'week-4', session_date: '2026-09-30' }),
      ],
    });
    await show({ view: 'machine', machine: cycling, dataRevision: 'pages' });
    expect(container.querySelectorAll('.cardio-history-week')).toHaveLength(3);
    expect(container.querySelectorAll('.cardio-history-row')).toHaveLength(9);
    expect(container.querySelector('.cardio-history-week h3')!.textContent).toContain('210 min');
    await click(container.querySelector('[aria-label="Next cardio history page"]')!);
    expect(container.querySelectorAll('.cardio-history-row')).toHaveLength(1);
    expect(container.querySelector('.cardio-history-week h3')!.textContent).toContain('30 min');
    await click(container.querySelector('[aria-label="Previous cardio history page"]')!);
    expect(container.querySelectorAll('.cardio-history-row')).toHaveLength(9);
  });
  it('edits and deletes sessions logged with a workout from their rows', async () => {
    const onEditWorkout = vi.fn();
    const deleteWorkout = vi.spyOn(api, 'deleteWorkout').mockResolvedValue(undefined);
    vi.mocked(api.cardioOverview).mockResolvedValue({
      ...overview,
      sessions: [
        session({ id: 'tab', source_workout_id: 'w-tab', workout_context: 'pure_cardio' }),
        session({
          id: 'finisher',
          session_date: '2026-10-23',
          source_workout_id: 'w-legs',
          source_workout_name: 'Lower A',
          workout_context: 'workout_plus_cardio',
        }),
        // Another exercise in the same workout is not this page's, but it keeps the workout.
        session({ id: 'rower', activity_type: 'Rowing', source_workout_id: 'w-legs' }),
      ],
    });
    await show({ view: 'machine', machine: cycling, dataRevision: 'linked', onEditWorkout });
    const [tab, finisher] = [...container.querySelectorAll('.cardio-history-row')];
    expect(container.querySelectorAll('.cardio-history-row')).toHaveLength(2);
    expect(tab.querySelector('.cardio-session-title-row')).toBeNull();
    expect(finisher.querySelector('summary')!.textContent).toContain('With Lower A');
    const buttons = (row: Element) =>
      [...row.querySelectorAll('.cardio-session-actions button')].map((item) =>
        item.textContent?.trim(),
      );
    expect(buttons(tab)).toEqual(['Share card', 'Edit metrics', 'Edit', 'Delete']);
    // Removing the finisher would change the strength workout, so that happens there.
    expect(buttons(finisher)).toEqual(['Share card', 'Edit metrics', 'Edit']);

    await click(
      [...finisher.querySelectorAll('button')].find((item) => item.textContent === 'Edit')!,
    );
    expect(onEditWorkout).toHaveBeenCalledWith('w-legs');
    await click([...tab.querySelectorAll('button')].find((item) => item.textContent === 'Delete')!);
    await click(
      [...tab.querySelectorAll('button')].find((item) => item.textContent === 'Delete session')!,
    );
    expect(deleteWorkout).toHaveBeenCalledWith('w-tab');
  });
  it('gives a free-text activity a page of its own', async () => {
    vi.mocked(api.cardioOverview).mockResolvedValue({
      ...overview,
      sessions: [session({ id: 'coast', activity_type: 'Coastal walk', duration_minutes: 55 })],
    });
    const { cardioLibrary } = await import('./cardioLibrary');
    const row = cardioLibrary(
      [cycling],
      [session({ id: 'coast', activity_type: 'Coastal walk' })],
    ).rows.at(-1)!;
    await show({ view: 'machine', machine: row, exercises: [cycling], dataRevision: 'free' });
    expect(container.querySelectorAll('.cardio-history-row')).toHaveLength(1);
    expect(container.querySelector('.cardio-history-row-minutes')!.textContent).toBe('55 min');
  });
  it('shows an empty history for a machine with no sessions', async () => {
    vi.mocked(api.cardioOverview).mockResolvedValue({ ...overview, sessions: [] });
    await show({ view: 'machine', machine: cycling, dataRevision: 'empty-machine' });
    expect(container.querySelector('.cardio-history-empty')!.textContent).toBe(
      'No sessions logged yet.',
    );
    expect(container.querySelector('.progress-delta')!.textContent).toBe(
      'No change vs previous week',
    );
  });
});
