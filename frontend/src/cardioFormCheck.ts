import { CARDIO_DURATION, cardioMetricDraft, cardioMetricErrors } from './cardioForm';
import type { CardioSessionInput } from './types';

// What the cardio form checks before it hands a session to the queue (`cardioWorkout.ts`).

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
