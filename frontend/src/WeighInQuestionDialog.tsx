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
  const shownAt = useRef(Infinity);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      shownAt.current = performance.now();
    });
    // Judged by when it was pressed: a busy phone can hand over the second tap much later.
    const tooSoon = (event: Event) => event.timeStamp - shownAt.current < ANSWER_AFTER_MS;
    const ignore = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    const checkClick = (event: MouseEvent) => {
      if (tooSoon(event)) ignore(event);
    };
    // A key held down repeats; only a new press is an answer.
    const checkKey = (event: KeyboardEvent) => {
      const answers = event.key === 'Enter' || event.key === 'Escape';
      if (answers && (event.repeat || tooSoon(event))) ignore(event);
    };
    window.addEventListener('click', checkClick, true);
    window.addEventListener('keydown', checkKey, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('click', checkClick, true);
      // An Enter that answers and stays down must not save from the field it goes back to.
      const stop = () => window.removeEventListener('keydown', checkKey, true);
      window.addEventListener('keyup', stop, { once: true, capture: true });
    };
  }, []);

  return (
    <PopupDialog
      title={question.title}
      size="compact"
      role="alertdialog"
      className="weigh-in-question-dialog"
      describedBy={messageId}
      dismissOnBackdrop={false}
      onClose={() => {
        // The phone's Back arrives here without a click or a key.
        if (performance.now() - shownAt.current >= ANSWER_AFTER_MS) onChange();
      }}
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
