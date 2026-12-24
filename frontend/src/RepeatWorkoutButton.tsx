import { useId } from 'react';
import { Icon } from './Icon';
import './repeatWorkout.css';

/**
 * Starts a new workout with a saved one's exercises, as the app does. Each exercise takes the sets
 * of its own latest session, which can be newer than the one repeated, so the button says so. While
 * a workout is live, the button opens that one instead, as every start does.
 */
export function RepeatWorkoutButton({
  name,
  activeWorkout,
  onRepeat,
  onOpenCurrent,
}: {
  name: string;
  activeWorkout: boolean;
  onRepeat: () => void;
  onOpenCurrent: () => void;
}) {
  const hintId = useId();
  if (activeWorkout)
    return (
      <div className="repeat-workout">
        <button type="button" className="pulse-button secondary block" onClick={onOpenCurrent}>
          <Icon name="timer" />
          Open current workout
        </button>
      </div>
    );
  return (
    <div className="repeat-workout">
      <button
        type="button"
        className="pulse-button secondary block"
        aria-label={`Repeat workout: ${name}`}
        aria-describedby={hintId}
        onClick={onRepeat}
      >
        <Icon name="reset" />
        Repeat workout
      </button>
      <small id={hintId}>Same exercises, with your latest weights</small>
    </div>
  );
}
