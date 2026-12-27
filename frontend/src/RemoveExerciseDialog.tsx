import { useId } from 'react';
import { PopupDialog } from './PopupDialog';
import './appDialogs.css';

/** Asks before an exercise with logged sets leaves the workout, in the app's words (mobile/). */
export function RemoveExerciseDialog({
  name,
  onRemove,
  onKeep,
}: {
  name: string;
  onRemove: () => void;
  onKeep: () => void;
}) {
  const messageId = useId();
  return (
    <PopupDialog
      title={`Remove ${name}?`}
      size="compact"
      className="remove-exercise-dialog"
      describedBy={messageId}
      onClose={onKeep}
      actions={
        <>
          <button type="button" autoFocus onClick={onKeep}>
            Keep
          </button>
          <button type="button" className="popup-primary-action is-danger" onClick={onRemove}>
            Remove
          </button>
        </>
      }
    >
      <p id={messageId}>Its logged sets will be removed too.</p>
    </PopupDialog>
  );
}
