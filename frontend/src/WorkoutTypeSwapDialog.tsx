import { PopupDialog } from './PopupDialog';
import { workoutTypeSwapLines, type WorkoutTypeSwap } from './workoutTypeSwap';

/** Asks whether a live workout should also take on its new type's exercises. */
export function WorkoutTypeSwapDialog({
  typeName,
  swap,
  onSwap,
  onKeep,
}: {
  typeName: string;
  swap: WorkoutTypeSwap;
  onSwap: () => void;
  onKeep: () => void;
}) {
  return (
    <PopupDialog
      title={`Switch to your ${typeName} exercises?`}
      size="compact"
      onClose={onKeep}
      actions={
        <>
          <button type="button" onClick={onKeep}>
            Keep current
          </button>
          <button type="button" className="popup-primary-action" autoFocus onClick={onSwap}>
            Switch exercises
          </button>
        </>
      }
    >
      <dl className="workout-type-swap">
        {workoutTypeSwapLines(swap).map((line) => (
          <div key={line.label}>
            <dt>{line.label}</dt>
            <dd>{line.text}</dd>
          </div>
        ))}
      </dl>
    </PopupDialog>
  );
}
