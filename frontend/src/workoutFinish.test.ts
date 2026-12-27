import { describe, expect, it } from 'vitest';
import type { Exercise } from './types';
import { withElapsedSeconds } from './workoutPause';
import { correctedSessionSeconds } from './workoutTimeCorrection';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';
import {
  checkWorkoutFinish,
  finishedWorkoutInput,
  liveWorkoutIdentity,
  type WorkoutFinishState,
} from './workoutFinish';
import type { WorkoutDraftMovement, WorkoutDraftSet } from './workoutMovements';

const press: Exercise = {
  id: 'press',
  name: 'Overhead Press',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Shoulders',
  equipment: 'barbell',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
};
const row: Exercise = {
  ...press,
  id: 'row',
  name: 'Rowing Machine',
  category: 'cardio',
  kind: 'cardio',
};

function set(values: Partial<WorkoutDraftSet>): WorkoutDraftSet {
  return {
    key: 'set',
    reps: null,
    weight_kg: null,
    rpe: null,
    rest_seconds: null,
    duration_seconds: null,
    distance_km: null,
    notes: null,
    set_type: 'normal',
    warmup: false,
    failed: false,
    completed: false,
    ...values,
  };
}

function movement(
  exercise: Exercise,
  sets: WorkoutDraftSet[],
  values: Partial<WorkoutDraftMovement> = {},
): WorkoutDraftMovement {
  return {
    key: exercise.id,
    exercise,
    notes: '',
    machinePhotoIds: [],
    machinePhotosInitialized: true,
    supersetKey: null,
    isComplete: false,
    sets,
    ...values,
  };
}

const startedAt = new Date(2026, 10, 22, 9, 0).getTime();
const push = DEFAULT_WORKOUT_TYPES.find((type) => type.id === 'push')!;

function state(values: Partial<WorkoutFinishState> = {}): WorkoutFinishState {
  return {
    movements: [movement(press, [set({ reps: 5, weight_kg: 50, completed: true })])],
    name: '',
    category: 'push',
    customTypeId: null,
    workoutTypeExplicit: false,
    selectedType: push,
    typeOptions: DEFAULT_WORKOUT_TYPES,
    types: DEFAULT_WORKOUT_TYPES,
    typesLoading: false,
    editing: false,
    resumedWorkoutId: null,
    startedAt,
    previousDurationMinutes: 0,
    durationOverrideMinutes: null,
    pause: { pausedMs: 0, pausedAt: null },
    editedDurationMinutes: 0,
    startTime: '',
    endTime: '',
    clientSessionId: '1b4e28ba-2fa1-41d2-883f-0016d3cca427',
    baseRevision: undefined,
    workoutDate: '2026-11-22',
    notes: '  ',
    ...values,
  };
}

describe('finishing a live workout', () => {
  it('leaves what a set was suggested out of the saved workout', () => {
    const suggested = { weight_kg: 47.5, reps: 5 };
    const finishing = state({
      movements: [movement(press, [set({ reps: 5, weight_kg: 50, completed: true, suggested })])],
    });
    const check = checkWorkoutFinish(finishing, undefined, startedAt + 45 * 60_000);
    if (check.kind !== 'ready') throw new Error('not ready');
    const [saved] = finishedWorkoutInput(finishing, check).movements[0].sets;
    expect(saved).toMatchObject({ weight_kg: 50, reps: 5 });
    expect(saved).not.toHaveProperty('suggested');
  });

  it('builds the workout the server saves, with its session id and clock times', () => {
    const finishing = state({ pause: { pausedMs: 10 * 60_000, pausedAt: null } });
    const check = checkWorkoutFinish(finishing, undefined, startedAt + 55 * 60_000);
    expect(check).toMatchObject({ kind: 'ready', durationMinutes: 45 });
    if (check.kind !== 'ready') throw new Error('not ready');
    expect(finishedWorkoutInput(finishing, check)).toEqual({
      client_session_id: '1b4e28ba-2fa1-41d2-883f-0016d3cca427',
      name: 'Push workout',
      workout_date: '2026-11-22',
      category: 'push',
      workout_type_id: null,
      notes: null,
      duration_minutes: 45,
      // Paused time comes off the start: the workout ends when it was finished.
      start_time: '09:10',
      end_time: '09:55',
      movements: [
        {
          exercise_id: 'press',
          notes: null,
          machine_photo_ids: [],
          machine_settings: [],
          superset_key: null,
          sets: [
            {
              reps: 5,
              partial_reps: null,
              assisted_reps: null,
              machine_photo_id: null,
              weight_kg: 50,
              rpe: null,
              rest_seconds: null,
              duration_seconds: null,
              distance_km: null,
              calories_kcal: undefined,
              average_heart_rate_bpm: undefined,
              incline_percent: null,
              steps_per_minute: null,
              speed_kph: null,
              bodyweight_kg: undefined,
              percentile: undefined,
              warmup: false,
              set_type: 'normal',
              failed: false,
              target_reps: undefined,
              notes: null,
              completed: true,
            },
          ],
        },
      ],
    });
  });

  it('sends a superset of two, and an exercise left without its partner on its own', () => {
    const done = () => [set({ reps: 5, weight_kg: 50, completed: true })];
    const grouped = (id: string, supersetKey: string) =>
      movement({ ...press, id }, done(), { supersetKey });
    const finishing = state({
      movements: [grouped('press', 'alone'), grouped('squat', 'pair'), grouped('curl', 'pair')],
    });
    const check = checkWorkoutFinish(finishing, undefined, startedAt + 45 * 60_000);
    if (check.kind !== 'ready') throw new Error('not ready');
    expect(
      finishedWorkoutInput(finishing, check).movements.map((item) => item.superset_key),
    ).toEqual([null, 'pair', 'pair']);
  });

  it('needs a ticked set, and never saves a ticked set with nothing in it', () => {
    expect(checkWorkoutFinish(state({ movements: [] }))).toMatchObject({ kind: 'blocked' });
    const empty = state({ movements: [movement(press, [set({ completed: true })])] });
    expect(checkWorkoutFinish(empty)).toMatchObject({
      kind: 'blocked',
      message: expect.stringMatching(/^No sets have been marked complete/),
    });
  });

  it('waits for workout types and refuses a type that could not load', () => {
    expect(checkWorkoutFinish(state({ typesLoading: true }))).toMatchObject({ kind: 'blocked' });
    expect(checkWorkoutFinish(state({ customTypeId: 'mine' }))).toMatchObject({
      kind: 'blocked',
      message: expect.stringMatching(/could not load/),
    });
  });

  it('counts logged cardio towards the duration and names a mixed workout by its parts', () => {
    const mixed = state({
      movements: [
        movement(press, [set({ reps: 5, weight_kg: 50, completed: true })]),
        movement(row, [set({ duration_seconds: 40 * 60, completed: true })]),
      ],
    });
    const check = checkWorkoutFinish(mixed, undefined, startedAt + 20 * 60_000);
    expect(check).toMatchObject({ kind: 'ready', durationMinutes: 40 });
    expect(liveWorkoutIdentity(mixed).name).toBe('Push + Cardio workout');
  });

  it('keeps a name the person typed', () => {
    expect(liveWorkoutIdentity(state({ name: 'Morning lift' })).name).toBe('Morning lift');
  });

  it('names the exercise, set and allowed range when a set value is out of bounds', () => {
    const highHeartRate = state({
      movements: [
        movement(row, [
          set({ duration_seconds: 1800, average_heart_rate_bpm: 1132, completed: true }),
        ]),
      ],
    });
    expect(checkWorkoutFinish(highHeartRate)).toEqual({
      kind: 'blocked',
      message:
        'Rowing Machine, set 1: average heart rate (1132 bpm) must be a whole number between 20 and 250 bpm.',
    });

    const fastSpeed = state({
      movements: [
        movement(row, [set({ duration_seconds: 1800, speed_kph: 120, completed: true })]),
      ],
    });
    expect(checkWorkoutFinish(fastSpeed)).toEqual({
      kind: 'blocked',
      message: 'Rowing Machine, set 1: speed (120 km/h) must be between 0 and 100 km/h.',
    });

    const badRpe = state({
      movements: [
        movement(press, [
          set({ key: 's1', reps: 5, weight_kg: 50, completed: true }),
          set({ key: 's2', reps: 5, weight_kg: 50, rpe: 12, completed: false }),
        ]),
      ],
    });
    expect(checkWorkoutFinish(badRpe)).toEqual({
      kind: 'blocked',
      message: 'Overhead Press, set 2: RPE (12) must be between 1 and 10.',
    });
  });
});

describe('saved times after correcting the live clock', () => {
  const minutes = (count: number) => count * 60_000;
  /** Finishes `finishing` at `finishedAt` and returns the saved times. */
  function saved(finishing: WorkoutFinishState, finishedAt: number) {
    const check = checkWorkoutFinish(finishing, undefined, finishedAt);
    if (check.kind !== 'ready') throw new Error(`not ready: ${check.kind}`);
    const { start_time, end_time, duration_minutes } = finishedWorkoutInput(finishing, check);
    return { start_time, end_time, duration_minutes };
  }
  /** The clock corrected at `at` to read `totalMinutes` for the whole workout. */
  const corrected = (finishing: WorkoutFinishState, at: number, totalMinutes: number) => ({
    ...finishing,
    pause: withElapsedSeconds(
      finishing.pause,
      finishing.startedAt,
      correctedSessionSeconds(totalMinutes * 60, finishing.previousDurationMinutes),
      at,
    ),
  });

  it('ends when it was finished and moves the start back by the corrected time', () => {
    // Started at 09:00 but begun at 08:30: at 09:10 the clock is set to 40 minutes.
    const finishing = corrected(state(), startedAt + minutes(10), 40);
    // Finished at 09:40, with the clock reading 70 minutes. It used to save 09:00 to 10:10.
    expect(saved(finishing, startedAt + minutes(40))).toEqual({
      start_time: '08:30',
      end_time: '09:40',
      duration_minutes: 70,
    });
  });

  it('moves the start back across midnight', () => {
    const lateStart = new Date(2026, 10, 22, 23, 30).getTime();
    const finishing = corrected(state({ startedAt: lateStart }), lateStart + minutes(10), 45);
    // Finished at 00:05 with 70 minutes on the clock. It used to save 23:30 to 00:40.
    expect(saved(finishing, lateStart + minutes(35))).toEqual({
      start_time: '22:55',
      end_time: '00:05',
      duration_minutes: 70,
    });
  });

  it('saves no clock times when the corrected start falls before the midnight it is dated after', () => {
    // The timer started at 00:10 on the 27th, so the workout is dated the 27th. At 00:15 it is
    // set to 30 minutes, as the session began at 23:45, and it finishes at 00:20 with 35 on the
    // clock. A 23:45 start would read as the night of the 27th, a day late (it used to save
    // 00:10 to 00:45), so no times are saved; the date and duration stay.
    const afterMidnight = new Date(2026, 10, 27, 0, 10).getTime();
    const finishing = corrected(
      state({ startedAt: afterMidnight, workoutDate: '2026-11-27' }),
      afterMidnight + minutes(5),
      30,
    );
    expect(saved(finishing, afterMidnight + minutes(10))).toEqual({
      start_time: null,
      end_time: null,
      duration_minutes: 35,
    });
  });

  it('saves the duration but no clock times for a workout logged on another day', () => {
    // Yesterday's evening typed in this morning: 08:40 is when it was typed, not when it was done.
    const typedAt = new Date(2026, 10, 23, 8, 35).getTime();
    for (const workoutDate of ['2026-11-22', '2026-11-24']) {
      const other = state({ startedAt: typedAt, workoutDate, durationOverrideMinutes: 50 });
      expect(saved(other, typedAt + minutes(5))).toEqual({
        start_time: null,
        end_time: null,
        duration_minutes: 50,
      });
    }
  });

  it('keeps the start of a workout that ran past midnight', () => {
    const lateStart = new Date(2026, 10, 22, 23, 0).getTime();
    const late = state({ startedAt: lateStart });
    expect(saved(late, lateStart + minutes(80))).toEqual({
      start_time: '23:00',
      end_time: '00:20',
      duration_minutes: 80,
    });
    // Paused for 65 minutes: counted back from 00:50, its 45 minutes would begin on the 23rd.
    const paused = { ...late, pause: { pausedMs: minutes(65), pausedAt: null } };
    expect(saved(paused, lateStart + minutes(110))).toEqual({
      start_time: '23:00',
      end_time: '23:45',
      duration_minutes: 45,
    });
    // Finished the next morning, with the forgotten night taken off its clock.
    const morning = lateStart + minutes(540);
    expect(saved(corrected(late, morning, 45), morning)).toEqual({
      start_time: '23:00',
      end_time: '23:45',
      duration_minutes: 45,
    });
    expect(saved({ ...late, durationOverrideMinutes: 45 }, morning)).toEqual({
      start_time: '23:00',
      end_time: '23:45',
      duration_minutes: 45,
    });
  });

  it('counts the minutes already saved when a resumed workout is corrected', () => {
    // 40 minutes were saved; resumed at 09:00, and at 09:10 the whole workout is set to 60.
    const resumed = state({ resumedWorkoutId: 'saved', previousDurationMinutes: 40 });
    const finishing = corrected(resumed, startedAt + minutes(10), 60);
    // Finished at 09:20: 60 + 10 minutes. It used to save 40 + 60 + 10 = 110. A resumed
    // workout keeps sending no clock times, as before.
    expect(saved(finishing, startedAt + minutes(20))).toEqual({
      start_time: null,
      end_time: null,
      duration_minutes: 70,
    });
  });
});

describe('finishing a workout logged after its day', () => {
  it('saves a workout logged after its day without a time, unless one is set', () => {
    const save = (values: Partial<WorkoutFinishState>, minutes = 2) => {
      const finishing = state({ workoutDate: '2026-11-20', ...values });
      const check = checkWorkoutFinish(finishing, undefined, startedAt + minutes * 60_000);
      if (check.kind !== 'ready') throw new Error('not ready');
      const { workout_date, duration_minutes, start_time, end_time } = finishedWorkoutInput(
        finishing,
        check,
      );
      return { workout_date, duration_minutes, start_time, end_time };
    };
    const untimed = { workout_date: '2026-11-20', start_time: null, end_time: null };
    expect(save({})).toEqual({ ...untimed, duration_minutes: null });
    // A form left open for more than a day is not a workout of more than a day.
    expect(save({}, 30 * 60)).toEqual({ ...untimed, duration_minutes: null });
    expect(save({ durationOverrideMinutes: 45 })).toEqual({ ...untimed, duration_minutes: 45 });
    const cardio = [movement(row, [set({ duration_seconds: 20 * 60, completed: true })])];
    expect(save({ movements: cardio })).toEqual({ ...untimed, duration_minutes: 20 });
    // Resumed from the finish popup: what was saved stays, and typing adds nothing.
    const resumed = { resumedWorkoutId: 'saved' };
    expect(save(resumed)).toEqual({ ...untimed, duration_minutes: null });
    expect(save({ ...resumed, previousDurationMinutes: 45 })).toEqual({
      ...untimed,
      duration_minutes: 45,
    });
    // Started just after midnight, it can belong to the evening before and was timed.
    const lateStart = new Date(2026, 10, 21, 0, 20).getTime();
    const late = state({ workoutDate: '2026-11-20', startedAt: lateStart });
    const check = checkWorkoutFinish(late, undefined, lateStart + 40 * 60_000);
    expect(check).toMatchObject({ kind: 'ready', durationMinutes: 40 });
    if (check.kind !== 'ready') throw new Error('not ready');
    expect(finishedWorkoutInput(late, check)).toMatchObject({ start_time: null, end_time: null });
  });

  it('keeps an unknown duration unknown when the saved workout is edited', () => {
    const editing = state({ editing: true, baseRevision: 3, workoutDate: '2026-11-20' });
    const check = checkWorkoutFinish(editing);
    if (check.kind !== 'ready') throw new Error('not ready');
    expect(finishedWorkoutInput(editing, check).duration_minutes).toBeNull();
  });
});
