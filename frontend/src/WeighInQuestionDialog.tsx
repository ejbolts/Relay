import { useId } from 'react';
import { PopupDialog } from './PopupDialog';
import type { WeighInQuestion } from './weighInCheck';
import './appDialogs.css';

/** Asks before saving a check-in whose weight looks like a typing slip. */
export function WeighInQuestionDialog({
  question,
  onChange,
  onSave,
}: {
  question: WeighInQuestion;
  /** Goes back to the field, with the number still in it. Closing the popup does the same. */
  onChange: () => void;
  onSave: () => void;
}) {
  const messageId = useId();
  return (
    <PopupDialog
      title={question.title}
      size="compact"
      role="alertdialog"
      className="weigh-in-question-dialog"
      describedBy={messageId}
      onClose={onChange}
      actions={
        <>
          <button type="button" autoFocus onClick={onChange}>
            Change it
          </button>
          <button type="button" className="popup-primary-action" onClick={onSave}>
            Yes, save it
          </button>
        </>
      }
    >
      <p id={messageId}>{question.message}</p>
    </PopupDialog>
  );
}
