import { PopupDialog } from './PopupDialog';
import './discardChangesDialog.css';

/** Asks before unsaved changes are thrown away, saying what would be lost where that helps. */
export function DiscardChangesDialog({
  message,
  onKeep,
  onDiscard,
}: {
  message?: string;
  onKeep: () => void;
  onDiscard: () => void;
}) {
  return (
    <PopupDialog
      title="Discard changes?"
      className="workout-finish-dialog workout-discard-dialog discard-changes-dialog"
      size="compact"
      onClose={onKeep}
      actionsClassName="workout-finish-actions"
      actions={
        <>
          <button type="button" autoFocus onClick={onKeep}>
            Keep editing
          </button>
          <button
            type="button"
            className="popup-primary-action is-danger discard-workout-button"
            onClick={onDiscard}
          >
            Discard
          </button>
        </>
      }
    >
      {message ? <p>{message}</p> : null}
    </PopupDialog>
  );
}
