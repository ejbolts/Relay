import { describe, expect, it } from 'vitest';
import { cardioFormMetricErrors, cardioFormProblem } from './cardioFormCheck';
import {
  cardioNotIn,
  cardioSessionsOf,
  finishedCardioSession,
  keepSentCardioMetrics,
  isDeviceCardio,
  queueCardioSession,
  withSentCardioMetrics,
  withWaitingCardio,
} from './cardioWorkout';
import {
  FINISHED_WORKOUTS_KEY,
  holdFinishedWorkouts,
  keepFinishedWorkoutsFor,
  readFinishedWorkouts,
} from './finishedWorkoutQueue';
import { reviewedFinishedWorkout } from './finishedWorkoutSend';
import { dashboardWithPreviews, waitingWorkoutPreviews } from './homePendingWorkouts';
import type {
  CardioOverview,
  CardioPreferences,
  CardioSession,
  CardioSessionInput,
  DashboardData,
  Exercise,
  TrackedMovement,
} from './types';
import type { DraftStorage } from './workoutDraft';
import { finishedWorkoutInput } from './workoutFinish';
import { restoreWorkoutDraftMovements } from './workoutMovements';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';

const NOW = Date.UTC(2026, 11, 24, 10);
const SESSION_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const cycling: Exercise = {
  id: 'bike',
  name: 'Cycling',
  category: 'cardio',
  kind: 'cardio',
  muscle_group: 'Cardio',
  equipment: null,
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
};

const form: CardioSessionInput = {
  session_date: '2026-12-24',
  exercise_id: 'bike',
  activity_type: 'Cycling',
  duration_minutes: 45,
  calories_kcal: 410,
  average_heart_rate_bpm: 120,
  distance_km: 18.25,
  average_steps_per_minute: null,
  average_speed_kph: 24.3,
  incline_percent: 1.5,
  average_power_watts: 182,
  average_mets: 7.4,
  elevation_gain_m: 96,
  intensity: null,
  zone: null,
  qualifies_zone2: false,
  notes: ' Easy spin ',
};

const preferences: CardioPreferences = {
  heart_rate_zones: [
    { zone: 1, min_bpm: 90, max_bpm: 109 },
    { zone: 2, min_bpm: 110, max_bpm: 139 },
  ],
  goals: [{ zone: 2, minutes: 150 }],
};

function memory(): DraftStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

const options = (sessionId = SESSION_ID, userId: string | null = 'account-a') => ({
  userId,
  sessionId,
  now: NOW,
});

const previews = (storage: DraftStorage, refusals = {}) =>
  waitingWorkoutPreviews(readFinishedWorkouts(storage), refusals, [cycling], DEFAULT_WORKOUT_TYPES);

describe('a session from the cardio form as a finished workout', () => {
  it('sends one exercise with one set, and the metrics no set has a place for', () => {
    const { payload, workoutId, userId } = finishedCardioSession(form, options()).pendingSave;
    expect({ workoutId, userId }).toEqual({ workoutId: null, userId: 'account-a' });
    expect(payload).toMatchObject({
      client_session_id: SESSION_ID,
      name: 'Cycling cardio',
      workout_date: '2026-12-24',
      category: 'cardio',
      notes: null,
      duration_minutes: 45,
      start_time: null,
      end_time: null,
    });
    // It never claims the live workout, which the server would end with it.
    expect(payload.active_workout_revision).toBeUndefined();
    expect(payload.movements).toHaveLength(1);
    expect(payload.movements[0]).toMatchObject({
      exercise_id: 'bike',
      notes: 'Easy spin',
      cardio_metrics: { average_power_watts: 182, average_mets: 7.4, elevation_gain_m: 96 },
    });
    expect(payload.movements[0].sets).toEqual([
      expect.objectContaining({
        duration_seconds: 2700,
        distance_km: 18.25,
        calories_kcal: 410,
        average_heart_rate_bpm: 120,
        speed_kph: 24.3,
        incline_percent: 1.5,
        completed: true,
      }),
    ]);
  });

  it('is read back by the queue, once, however often the same form is stored', () => {
    const storage = memory();
    queueCardioSession(form, options(), storage);
    queueCardioSession(form, options(), storage);
    expect(readFinishedWorkouts(storage)).toHaveLength(1);
    queueCardioSession(form, options(OTHER_ID), storage);
    expect(readFinishedWorkouts(storage)).toHaveLength(2);
  });

  it('is never confirmed when the device could not keep it', () => {
    const full = {
      ...memory(),
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(() => queueCardioSession(form, options(), full)).toThrow('could not be stored');
    // An entry the queue would drop on reading is refused as well.
    const storage = memory();
    const broken = { ...form, session_date: '' };
    expect(() => queueCardioSession(broken, options(), storage)).toThrow('could not be stored');
    expect(storage.getItem(FINISHED_WORKOUTS_KEY)).toBeNull();
  });

  it('waits for its own account when another signs in on the phone', () => {
    const storage = memory();
    queueCardioSession(form, options(), storage);
    holdFinishedWorkouts(storage);
    keepFinishedWorkoutsFor('account-b', storage);
    expect(readFinishedWorkouts(storage)).toEqual([]);
    keepFinishedWorkoutsFor('account-a', storage);
    expect(
      readFinishedWorkouts(storage)[0].pendingSave.payload.movements[0].cardio_metrics,
    ).toEqual({ average_power_watts: 182, average_mets: 7.4, elevation_gain_m: 96 });
  });

  it('keeps every number when a refused session is reviewed and saved again', () => {
    const finished = finishedCardioSession(form, options());
    // Through storage, as the logger reads it.
    const draft = JSON.parse(JSON.stringify(reviewedFinishedWorkout(finished, NOW + 60_000)));
    const movements = restoreWorkoutDraftMovements(draft.movements, [cycling])!;
    const type = DEFAULT_WORKOUT_TYPES.find((item) => item.id === 'cardio')!;
    const again = finishedWorkoutInput(
      {
        movements,
        name: draft.name,
        category: draft.category,
        customTypeId: null,
        workoutTypeExplicit: draft.workoutTypeExplicit,
        selectedType: type,
        typeOptions: DEFAULT_WORKOUT_TYPES,
        types: DEFAULT_WORKOUT_TYPES,
        typesLoading: false,
        editing: false,
        resumedWorkoutId: null,
        startedAt: draft.startedAt,
        previousDurationMinutes: 0,
        durationOverrideMinutes: draft.durationOverrideMinutes,
        pause: { pausedMs: 0, pausedAt: null },
        editedDurationMinutes: 0,
        startTime: '',
        endTime: '',
        clientSessionId: draft.clientSessionId,
        baseRevision: undefined,
        workoutDate: draft.workoutDate,
        notes: draft.notes,
      },
      {
        kind: 'ready',
        movementsToSave: movements,
        durationMinutes: 45,
        cardioDurationSeconds: 2700,
        finishedAt: NOW + 60_000,
      },
    );
    const sent = finished.pendingSave.payload;
    expect({ ...again, start_time: null, end_time: null, movements: null }).toEqual({
      ...sent,
      movements: null,
    });
    const [movement] = again.movements;
    expect(movement.cardio_metrics).toEqual(sent.movements[0].cardio_metrics);
    expect(movement.notes).toBe('Easy spin');
    expect(movement.sets[0]).toMatchObject(sent.movements[0].sets[0]);
  });
});

describe('the checks before a session is stored', () => {
  it('names what is missing', () => {
    expect(cardioFormProblem(form)).toBeNull();
    expect(cardioFormProblem({ ...form, exercise_id: null })).toBe('Choose a cardio exercise.');
    expect(cardioFormProblem({ ...form, session_date: '' })).toBe('Choose a date.');
    for (const duration_minutes of [0, 1441, 12.5, Number.NaN])
      expect(cardioFormProblem({ ...form, duration_minutes })).toBe(
        'Enter whole minutes from 1 to 1,440.',
      );
    expect(cardioFormProblem({ ...form, notes: 'x'.repeat(2001) })).toContain('2,000 characters');
  });

  it('marks a number the server would refuse', () => {
    expect(cardioFormMetricErrors(form)).toEqual({});
    expect(cardioFormMetricErrors({ ...form, average_heart_rate_bpm: 12 })).toEqual({
      average_heart_rate_bpm: 'Enter a whole number from 20 to 250.',
    });
  });
});

describe('figures while a session waits', () => {
  const saved = {
    id: 'earlier',
    session_date: '2026-12-22',
    activity_type: 'Cycling',
    duration_minutes: 30,
    source_workout_id: 'workout-1',
    average_heart_rate_bpm: 125,
    zone: 'Zone 2',
    created_at: '',
    updated_at: '',
  } as CardioSession;
  const week = {
    week_start: '2026-12-21',
    week_end: '2026-12-27',
    goal_minutes: 60,
    completed_minutes: 30,
    remaining_minutes: 30,
    percentage: 50,
    complete: false,
  };
  const goal = {
    zone: 2,
    goal_minutes: 60,
    completed_minutes: 30,
    remaining_minutes: 30,
    complete: false,
  };
  const overview = {
    sessions: [saved],
    current_week: week,
    goal_weeks: [goal, { ...goal, zone: 3, completed_minutes: 0, remaining_minutes: 60 }],
    cardio_preferences: preferences,
  } as unknown as CardioOverview;

  function waiting(changes: Partial<CardioSessionInput> = {}) {
    const storage = memory();
    queueCardioSession({ ...form, ...changes }, options(), storage);
    return previews(storage).map((preview) => preview.workout);
  }

  it('counts the session and its zone minutes at once', () => {
    const shown = withWaitingCardio(overview, waiting(), '2026-12-24');
    expect(shown.sessions).toHaveLength(2);
    expect(shown.sessions[0]).toMatchObject({
      session_date: '2026-12-24',
      exercise_id: 'bike',
      duration_minutes: 45,
      distance_km: 18.25,
      average_speed_kph: 24.3,
      average_power_watts: 182,
      average_mets: 7.4,
      elevation_gain_m: 96,
      zone: 'Zone 2',
      workout_context: 'pure_cardio',
    });
    expect(isDeviceCardio(shown.sessions[0])).toBe(true);
    expect(isDeviceCardio(saved)).toBe(false);
    expect(shown.current_week).toMatchObject({
      completed_minutes: 75,
      remaining_minutes: 0,
      percentage: 100,
      complete: true,
    });
    expect(shown.goal_weeks!.map((item) => item.completed_minutes)).toEqual([75, 0]);
  });

  it('leaves the week alone for another week, and the overview itself with nothing waiting', () => {
    const old = withWaitingCardio(overview, waiting({ session_date: '2026-12-15' }), '2026-12-24');
    expect(old.sessions).toHaveLength(2);
    expect(old.current_week.completed_minutes).toBe(30);
    expect(withWaitingCardio(overview, [], '2026-12-24')).toBe(overview);
  });

  it('counts a saved session once, before and after the server lists it', () => {
    const [preview] = waiting();
    const workout = { ...preview, id: 'workout-2' };
    expect(cardioNotIn([saved], [workout])).toHaveLength(1);
    const listed = { ...saved, id: 'new', source_workout_id: 'workout-2' };
    expect(cardioNotIn([listed, saved], [workout])).toEqual([]);
    // Imports have no client session: an old one without a session is not guessed at.
    expect(cardioNotIn([], [{ ...workout, client_session_id: null }])).toEqual([]);
  });

  it('counts the cardio of any waiting workout as the server will', () => {
    const [preview] = waiting();
    const [movement] = preview.movements;
    const set = movement.sets[0];
    const workout = {
      ...preview,
      movements: [
        {
          ...movement,
          sets: [
            { ...set, duration_seconds: 600, speed_kph: 10, distance_km: 2 },
            { ...set, duration_seconds: 1230, speed_kph: 20, distance_km: 5 },
            { ...set, duration_seconds: 900, completed: false },
          ],
        },
        { ...movement, order_index: 1, sets: [{ ...set, duration_seconds: 59 }] },
        { ...movement, order_index: 2, exercise: { ...cycling, id: 'squat', kind: 'strength' } },
      ],
    } as typeof preview;
    const sessions = cardioSessionsOf(workout, preferences);
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      duration_minutes: 30,
      distance_km: 7,
      workout_context: 'workout_plus_cardio',
    });
    // (10 × 600 s + 20 × 1,230 s) ÷ 1,830 s, to the server's one decimal.
    expect(sessions[0].average_speed_kph).toBe(16.7);
  });

  it('shows the figures with the decimals the server keeps', () => {
    const typed = { distance_km: 21.0975, average_speed_kph: 10.548, incline_percent: 1.26 };
    const [preview] = waiting({ ...typed, average_steps_per_minute: 161.44 });
    expect(preview.movements[0].sets[0].distance_km).toBe(21.0975);
    expect(cardioSessionsOf(preview)[0]).toMatchObject({
      distance_km: 21.1,
      average_speed_kph: 10.5,
      incline_percent: 1.3,
      average_steps_per_minute: 161.4,
    });
  });

  it('keeps watts, METs and climb on a saved session until the sessions are read again', () => {
    const [preview] = waiting();
    const { payload } = finishedCardioSession(form, options()).pendingSave;
    const { cardio_metrics: metrics, ...movement } = preview.movements[0];
    const answer = { ...preview, id: 'workout-2', revision: 1, movements: [movement] };
    const saved = withSentCardioMetrics(answer, payload);
    expect(saved.movements[0].cardio_metrics).toEqual(metrics);
    expect(cardioSessionsOf(saved)[0]).toMatchObject(metrics!);

    // The server's list has the workout, but not these: they stay for the same version only.
    expect(keepSentCardioMetrics([answer], [saved])).toEqual([saved]);
    const edited = [{ ...answer, revision: 2 }];
    expect(keepSentCardioMetrics(edited, [saved])).toEqual(edited);
    expect(keepSentCardioMetrics(edited, [answer])).toBe(edited);

    // A workout without them, or one the server stored differently, is left as it is.
    const plain = { ...payload, movements: [{ ...payload.movements[0], cardio_metrics: null }] };
    expect(withSentCardioMetrics(answer, plain)).toBe(answer);
    expect(withSentCardioMetrics({ ...answer, movements: [] }, payload)).toEqual({
      ...answer,
      movements: [],
    });
  });

  describe('watts, METs and climb beside what the server lists', () => {
    const [preview] = waiting();
    const { payload } = finishedCardioSession(form, options()).pendingSave;
    const { cardio_metrics: ride, ...cyclingEntry } = preview.movements[0];
    const walk = { average_power_watts: null, average_mets: 3.5, elevation_gain_m: 12 };
    const bike = { ...cyclingEntry, id: 'entry-1' };
    const second = { ...cyclingEntry, id: 'entry-2', order_index: 1 };
    // What was sent, and the server's answer to it: the same exercise twice, then a third entry
    // that was sent without them.
    const [sent] = payload.movements;
    const twice = {
      ...payload,
      movements: [sent, { ...sent, cardio_metrics: walk }, { ...sent, cardio_metrics: null }],
    };
    const plain = { ...cyclingEntry, id: 'entry-3', order_index: 2 };
    const answer = { ...preview, id: 'workout-2', revision: 1, movements: [bike, second, plain] };
    const saved = withSentCardioMetrics(answer, twice);
    const shown = (movements: TrackedMovement[], revision = 1) =>
      keepSentCardioMetrics([{ ...answer, revision, movements }], [saved])[0].movements;

    it('keeps a refreshed exercise after a merge without dropping the logged watts', () => {
      // The merge leaves the workout's revision as it was.
      expect(saved.movements.map((entry) => entry.cardio_metrics)).toEqual([ride, walk, undefined]);
      const exercise = { ...bike.exercise, id: 'merged-bike', name: 'Stationary bike' };
      const merged = [bike, second, plain].map((entry) => ({ ...entry, exercise }));
      expect(shown(merged)).toEqual([
        { ...merged[0], cardio_metrics: ride },
        { ...merged[1], cardio_metrics: walk },
        merged[2],
      ]);
    });

    it('follows each entry when others move, go or arrive', () => {
      const moved = [
        { ...second, order_index: 0 },
        { ...bike, order_index: 1 },
      ];
      expect(shown(moved)).toEqual([
        { ...moved[0], cardio_metrics: walk },
        { ...moved[1], cardio_metrics: ride },
      ]);
      const other = { ...bike, id: 'entry-9' };
      expect(shown([other, second])).toEqual([other, { ...second, cardio_metrics: walk }]);
      expect(shown([])).toEqual([]);
    });

    it("leaves another device's edit as the server lists or answers it", () => {
      expect(shown([bike, second, plain], 2)).toEqual([bike, second, plain]);
      // The first answer was lost, and the exercises were swapped before the save was repeated.
      const edited = { ...answer, revision: 2, movements: [second, bike, plain] };
      expect(withSentCardioMetrics(edited, twice)).toBe(edited);
      // A resumed workout's answer is one version after the one it was opened from.
      const resumed = { ...twice, base_revision: 1 };
      expect(withSentCardioMetrics({ ...answer, revision: 2 }, resumed).movements).toEqual(
        saved.movements,
      );
    });
  });

  it("adds to Home's cardio goals, but not twice and not for a refused session", () => {
    const dashboard = {
      zone2: week,
      cardio_goals: [goal],
      recent_workouts: [],
      heatmap: [],
      weekly_days: [],
      current_streak: 0,
    } as unknown as DashboardData;
    const storage = memory();
    queueCardioSession(form, options(), storage);
    const shown = (
      data: DashboardData,
      refusals = {},
      zones: CardioPreferences | null = preferences,
    ) =>
      dashboardWithPreviews(
        data,
        previews(storage, refusals),
        DEFAULT_WORKOUT_TYPES,
        '2026-12-24',
        zones,
      );
    expect(shown(dashboard).cardio_goals![0]).toMatchObject({
      completed_minutes: 75,
      complete: true,
    });
    expect(shown(dashboard).zone2.completed_minutes).toBe(75);
    expect(shown(dashboard, { [SESSION_ID]: 'refused' })).toBe(dashboard);
    expect(shown(dashboard, {}, null).zone2).toBe(week);
    const [{ workout }] = previews(storage);
    const included = { ...dashboard, recent_workouts: [{ ...workout, id: 'workout-2' }] };
    expect(shown(included)).toBe(included);
  });
});
