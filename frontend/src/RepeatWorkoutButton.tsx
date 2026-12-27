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
  starting = false,
  onRepeat,
  onOpenCurrent,
}: {
  name: string;
  activeWorkout: boolean;
  /** It was pressed, and waits for the latest training. The page's own line can be covered. */
  starting?: boolean;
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
        aria-label={`${starting ? 'Starting…' : 'Repeat workout:'} ${name}`}
        aria-describedby={hintId}
        aria-busy={starting || undefined}
        aria-disabled={starting || undefined}
        onClick={starting ? undefined : onRepeat}
      >
        <Icon name="reset" />
        {starting ? 'Starting…' : 'Repeat workout'}
      </button>
      <small id={hintId}>Same exercises, with your latest sets</small>
    </div>
  );
}
