import { useId, useRef, useState } from 'react';
import { PopupDialog } from './PopupDialog';
import { useDiscardChangesGuard, type LeaveGuard } from './WorkoutEditGuard';
import './appDialogs.css';

/**
 * Names the live workout; a blank name falls back to the workout type's name. Closing it by anything
 * but Cancel asks first while the name differs from the one it opened with.
 */
export function WorkoutNameDialog({
  value,
  fallbackName,
  onChange,
  onCancel,
  onSave,
}: {
  value: string;
  fallbackName: string;
  onChange: (value: string) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const formId = useId();
  const descriptionId = useId();
  const [openedWith] = useState(value);
  const guard = useRef<LeaveGuard | null>(null);
  const discardQuestion = useDiscardChangesGuard({
    guard,
    unsaved: value.trim() !== openedWith.trim(),
    message: 'Your changes to this name will be lost.',
    onDiscard: onCancel,
  });

  return (
    <PopupDialog
      title="Name this workout"
      className="workout-name-dialog"
      describedBy={descriptionId}
      onClose={() => {
        if (!guard.current?.()) onCancel();
      }}
      actions={
        <>
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" form={formId} className="popup-primary-action">
            Save name
          </button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          onSave();
        }}
      >
        <p id={descriptionId}>
          Give this session a name, or leave it blank to use “{fallbackName}”.
        </p>
        <label>
          Workout name
          <input
            autoFocus
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={fallbackName}
            maxLength={120}
          />
        </label>
      </form>
      {discardQuestion}
    </PopupDialog>
  );
}
