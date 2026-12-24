import { useEffect, useId, useRef } from 'react';
import { PopupDialog } from './PopupDialog';
import type { WeighInQuestion } from './weighInCheck';
import './appDialogs.css';

/** How long the question is on screen before it can be answered: longer than a double tap. */
export const ANSWER_AFTER_MS = 400;

/**
 * Asks before saving a check-in whose weight looks like a typing slip. The tap or key that opened
 * it can't also answer it, and a tap beside it does nothing.
 */
export function WeighInQuestionDialog({
  question,
  onChange,
  onSave,
}: {
  question: WeighInQuestion;
  /** Goes back to the field, with the number still in it. ×, Escape and Back do the same. */
  onChange: () => void;
  onSave: () => void;
}) {
  const messageId = useId();
  const canAnswer = useRef(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      canAnswer.current = true;
    }, ANSWER_AFTER_MS);
    // A key held down repeats; only a new press is an answer.
    const ignoreRepeat = (event: KeyboardEvent) => {
      if (event.repeat && (event.key === 'Enter' || event.key === 'Escape')) event.preventDefault();
    };
    window.addEventListener('keydown', ignoreRepeat, true);
    return () => {
      window.clearTimeout(timer);
      // An Enter that answers and stays down must not save from the field it goes back to.
      const stop = () => window.removeEventListener('keydown', ignoreRepeat, true);
      window.addEventListener('keyup', stop, { once: true, capture: true });
    };
  }, []);
  const answer = (run: () => void) => () => {
    if (canAnswer.current) run();
  };
  return (
    <PopupDialog
      title={question.title}
      size="compact"
      role="alertdialog"
      className="weigh-in-question-dialog"
      describedBy={messageId}
      dismissOnBackdrop={false}
      onClose={answer(onChange)}
      actions={
        <>
          <button type="button" autoFocus onClick={answer(onChange)}>
            Change it
          </button>
          <button type="button" className="popup-primary-action" onClick={answer(onSave)}>
            Yes, save it
          </button>
        </>
      }
    >
      <p id={messageId}>{question.message}</p>
    </PopupDialog>
  );
}
