import { cardioMetricDraft, cardioMetricErrors, CARDIO_DURATION } from './cardioForm';
import { withCardioGoalMinutes, zoneForHeartRate } from './cardioZones';
import { addFinishedWorkout, type FinishedWorkout } from './finishedWorkoutQueue';
import { isPendingWorkoutId } from './pendingWorkoutPreview';
import type {
  CardioOverview,
  CardioPreferences,
  CardioSession,
  CardioSessionInput,
  TrackedMovement,
  TrackedSet,
  TrackedWorkout,
  WorkoutCardioMetrics,
  WorkoutInput,
  WorkoutSetInput,
} from './types';
import { isActiveWorkoutDraft, type DraftStorage } from './workoutDraft';

// A session from the cardio form is a finished workout with one exercise and one set. It is saved
// through the finished-workout queue, so it waits on the device, is sent when Relay can be reached
// and is recognised when it arrives twice, exactly as a workout is. Plain functions with no React
// or browser APIs.

export const CARDIO_NOTES_MAX = 2000;

/** Why the form can't be saved yet, or null. The server's limits, checked before it is queued. */
export function cardioFormProblem(session: CardioSessionInput): string | null {
  if (!session.exercise_id) return 'Choose a cardio exercise.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(session.session_date)) return 'Choose a date.';
  const { min, max } = CARDIO_DURATION;
  if (
    !Number.isInteger(session.duration_minutes) ||
    session.duration_minutes < min ||
    session.duration_minutes > max
  )
    return `Enter whole minutes from ${min} to ${max.toLocaleString()}.`;
  if ((session.notes?.length ?? 0) > CARDIO_NOTES_MAX)
    return `Notes can be up to ${CARDIO_NOTES_MAX.toLocaleString()} characters.`;
  return null;
}

/** The metrics that are out of range, by field, for the activity's own fields. */
export function cardioFormMetricErrors(session: CardioSessionInput) {
  return cardioMetricErrors(cardioMetricDraft(session), session.activity_type);
}

/** Watts, METs and climb, which no set has a place for. */
function cardioMetrics(session: CardioSessionInput): WorkoutCardioMetrics {
  return {
    average_power_watts: session.average_power_watts ?? null,
    average_mets: session.average_mets ?? null,
    elevation_gain_m: session.elevation_gain_m ?? null,
  };
}

/**
 * The session as the queue stores and sends it. `sessionId` (a UUID) identifies it however often
 * it is sent, so it must stay the same for one filled-in form.
 */
export function finishedCardioSession(
  session: CardioSessionInput,
  { userId, sessionId, now }: { userId: string | null; sessionId: string; now: number },
): FinishedWorkout {
  const exerciseId = session.exercise_id ?? '';
  const name = `${session.activity_type} cardio`.slice(0, 200);
  const notes = session.notes?.trim() || null;
  const metrics = cardioMetrics(session);
  const set: WorkoutSetInput = {
    reps: null,
    partial_reps: null,
    assisted_reps: null,
    machine_photo_id: null,
    weight_kg: null,
    rpe: null,
    rest_seconds: null,
    duration_seconds: session.duration_minutes * 60,
    distance_km: session.distance_km ?? null,
    calories_kcal: session.calories_kcal ?? null,
    average_heart_rate_bpm: session.average_heart_rate_bpm ?? null,
    incline_percent: session.incline_percent ?? null,
    steps_per_minute: session.average_steps_per_minute ?? null,
    speed_kph: session.average_speed_kph ?? null,
    warmup: false,
    set_type: 'normal',
    failed: false,
    notes: null,
    completed: true,
  };
  return {
    version: 1,
    clientSessionId: sessionId,
    startedAt: now,
    updatedAt: now,
    lastActiveAt: now,
    durationOverrideMinutes: session.duration_minutes,
    name,
    workoutDate: session.session_date,
    category: 'cardio',
    workoutTypeId: null,
    workoutTypeExplicit: true,
    notes: '',
    // What the logger opens if the server refuses the session.
    movements: [
      {
        key: `${sessionId}:exercise`,
        exerciseId,
        notes: notes ?? '',
        machinePhotoIds: [],
        supersetKey: null,
        isComplete: true,
        cardioMetrics: metrics,
        sets: [{ ...set, key: `${sessionId}:set` }],
      },
    ],
    pendingSave: {
      userId,
      finishedAt: now,
      workoutId: null,
      payload: {
        client_session_id: sessionId,
        name,
        workout_date: session.session_date,
        category: 'cardio',
        workout_type_id: null,
        notes: null,
        duration_minutes: session.duration_minutes,
        start_time: null,
        end_time: null,
        movements: [
          {
            exercise_id: exerciseId,
            notes,
            machine_photo_ids: [],
            machine_settings: [],
            superset_key: null,
            cardio_metrics: metrics,
            sets: [set],
          },
        ],
      },
    },
  };
}

/**
 * Stores the session on this device, before any network request. Throws with a message for the
 * person when it cannot be stored.
 */
export function queueCardioSession(
  session: CardioSessionInput,
  options: { userId: string | null; sessionId: string; now: number },
  storage?: DraftStorage | null,
): FinishedWorkout {
  const finished = finishedCardioSession(session, options);
  // An entry the queue would not read back must never be confirmed as saved.
  if (!isActiveWorkoutDraft(finished) || !addFinishedWorkout(finished, storage))
    throw new Error(
      'This cardio session could not be stored on this device. Free some storage and try again.',
    );
  return finished;
}

const loggedSets = (movement: TrackedMovement) =>
  movement.sets.filter((set) => set.completed && (set.duration_seconds ?? 0) > 0);

/** The sets' values added up, or their average by time; null when none was logged. */
function combined(
  sets: TrackedSet[],
  read: (set: TrackedSet) => number | null | undefined,
  how: 'total' | 'average',
): number | null {
  const logged = sets.filter((set) => read(set) != null);
  if (!logged.length) return null;
  if (logged.length === 1) return read(logged[0])!;
  if (how === 'total') return logged.reduce((sum, set) => sum + read(set)!, 0);
  const seconds = logged.reduce((sum, set) => sum + set.duration_seconds!, 0);
  return logged.reduce((sum, set) => sum + read(set)! * set.duration_seconds!, 0) / seconds;
}

/** The decimals the server keeps. */
const rounded = (value: number | null, decimals: number) =>
  value === null ? null : Number(value.toFixed(decimals));

const DEVICE_SESSION = ':cardio:';

/**
 * A saved workout with the watts, METs and climb that were sent with it. The server keeps them with
 * its cardio session, not with the workout, so they stay here until the sessions are read again.
 *
 * Its exercises are in the order they were sent in, but only in the version this save made. When
 * its first answer was lost, the answer to the repeat can hold what another device changed since.
 */
export function withSentCardioMetrics(saved: TrackedWorkout, sent: WorkoutInput): TrackedWorkout {
  if (
    (saved.revision ?? 1) !== (sent.base_revision ?? 0) + 1 ||
    saved.movements.length !== sent.movements.length ||
    !sent.movements.some((movement) => movement.cardio_metrics)
  )
    return saved;
  return {
    ...saved,
    movements: saved.movements.map((movement) => {
      const metrics = sent.movements[movement.order_index]?.cardio_metrics;
      return metrics ? { ...movement, cardio_metrics: metrics } : movement;
    }),
  };
}

/**
 * The server's `list` with the watts, METs and climb the same saves have on screen, and nothing
 * else of them: merging or renaming an exercise changes a workout but not its revision. The
 * figures stay with the entry that has the same id, whichever exercise it is now.
 */
export function keepSentCardioMetrics(
  list: TrackedWorkout[],
  onScreen: readonly TrackedWorkout[],
): TrackedWorkout[] {
  const shown = new Map(
    onScreen
      .filter((workout) => workout.movements.some((movement) => movement.cardio_metrics))
      .map((workout) => [workout.id, workout]),
  );
  if (!shown.size) return list;
  return list.map((workout) => {
    const copy = shown.get(workout.id);
    if (!copy || copy.revision !== workout.revision) return workout;
    const sent = new Map(copy.movements.map((movement) => [movement.id, movement.cardio_metrics]));
    return {
      ...workout,
      movements: workout.movements.map((movement) => {
        const metrics = sent.get(movement.id);
        return metrics ? { ...movement, cardio_metrics: metrics } : movement;
      }),
    };
  });
}

/** Whether a session is this device's own copy, which the server has not listed yet. */
export function isDeviceCardio(session: Pick<CardioSession, 'id'>): boolean {
  return session.id.includes(DEVICE_SESSION);
}

/** The cardio sessions the server makes from a workout, one for each cardio exercise. */
export function cardioSessionsOf(
  workout: TrackedWorkout,
  preferences?: CardioPreferences | null,
): CardioSession[] {
  const strength = workout.movements.some((movement) => movement.exercise.kind !== 'cardio');
  return workout.movements.flatMap((movement): CardioSession[] => {
    if (movement.exercise.kind !== 'cardio') return [];
    const sets = loggedSets(movement);
    const minutes = Math.floor((combined(sets, (set) => set.duration_seconds, 'total') ?? 0) / 60);
    if (minutes < 1) return [];
    const heartRate = combined(sets, (set) => set.average_heart_rate_bpm, 'average');
    const bpm = heartRate === null ? null : Math.round(heartRate);
    const zone = zoneForHeartRate(bpm, preferences);
    return [
      {
        id: `${workout.id}${DEVICE_SESSION}${movement.order_index}`,
        session_date: workout.workout_date,
        exercise_id: movement.exercise.id,
        activity_type: movement.exercise.name,
        duration_minutes: minutes,
        calories_kcal: combined(sets, (set) => set.calories_kcal, 'total'),
        average_heart_rate_bpm: bpm,
        distance_km: rounded(
          combined(sets, (set) => set.distance_km, 'total'),
          2,
        ),
        average_steps_per_minute: rounded(
          combined(sets, (set) => set.steps_per_minute, 'average'),
          1,
        ),
        average_speed_kph: rounded(
          combined(sets, (set) => set.speed_kph, 'average'),
          1,
        ),
        incline_percent: rounded(
          combined(sets, (set) => set.incline_percent, 'average'),
          1,
        ),
        average_power_watts: movement.cardio_metrics?.average_power_watts ?? null,
        average_mets: movement.cardio_metrics?.average_mets ?? null,
        elevation_gain_m: movement.cardio_metrics?.elevation_gain_m ?? null,
        intensity: null,
        zone: zone ? `Zone ${zone}` : null,
        qualifies_zone2: zone === 2,
        notes: movement.notes,
        source_workout_id: workout.id,
        workout_context: strength ? 'workout_plus_cardio' : 'pure_cardio',
        source_workout_name: workout.name,
        created_at: workout.created_at,
        updated_at: workout.updated_at,
      },
    ];
  });
}

/**
 * Cardio logged on this device that `sessions` does not have yet: a workout still waiting to be
 * sent, or one just saved while the sessions are read again. Imported workouts have no client
 * session, so an older one without a cardio session is never counted twice.
 */
export function cardioNotIn(
  sessions: readonly CardioSession[],
  workouts: readonly TrackedWorkout[],
  preferences?: CardioPreferences | null,
): CardioSession[] {
  const known = new Set(sessions.map((session) => session.source_workout_id));
  return workouts.flatMap((workout) =>
    (isPendingWorkoutId(workout.id) || workout.client_session_id) && !known.has(workout.id)
      ? cardioSessionsOf(workout, preferences)
      : [],
  );
}

/**
 * The cardio overview with this device's own cardio counted straight away: its sessions and the
 * week's zone minutes. The energy totals stay as the server last calculated them.
 */
export function withWaitingCardio(
  overview: CardioOverview,
  workouts: readonly TrackedWorkout[],
  today: string,
): CardioOverview {
  const waiting = cardioNotIn(overview.sessions, workouts, overview.cardio_preferences);
  if (!waiting.length) return overview;
  const week = overview.current_week;
  const end = week.week_end < today ? week.week_end : today;
  const thisWeek = waiting.filter(
    (session) => week.week_start <= session.session_date && session.session_date <= end,
  );
  return {
    ...overview,
    sessions: [...waiting, ...overview.sessions],
    current_week: withCardioGoalMinutes(week, 2, thisWeek),
    ...(overview.goal_weeks && {
      goal_weeks: overview.goal_weeks.map((goal) =>
        withCardioGoalMinutes(goal, goal.zone, thisWeek),
      ),
    }),
  };
}
