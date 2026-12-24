import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useWeightUnit } from './trainingPreferencesContext';
import { useUserSession } from './userContext';
import { weighInQuestion, type WeighIn, type WeighInQuestion } from './weighInCheck';
import { WeighInQuestionDialog } from './WeighInQuestionDialog';

/**
 * The weights already asked about, on whichever screen, so a number is never questioned twice.
 * Saving a number that raised no question starts again: the same slip another day is a new one.
 */
const asked = new Set<string>();

/**
 * Saves a check-in at once, unless its weight looks like a typing slip: then `dialog` asks first,
 * and either saves it as typed or goes back to `field` with the number still there. `keep` puts
 * the number back in a field that follows the server, as an answer can land while the popup is open.
 */
export function useWeighInQuestion(history: readonly WeighIn[]): {
  askThenSave: (
    weighIn: WeighIn,
    field: RefObject<HTMLElement | null>,
    save: () => void,
    keep?: () => void,
  ) => void;
  dialog: ReactNode;
} {
  const unit = useWeightUnit();
  const { user } = useUserSession();
  const [open, setOpen] = useState<{
    question: WeighInQuestion;
    field: RefObject<HTMLElement | null>;
    save: () => void;
    keep?: () => void;
  } | null>(null);
  const goBackTo = useRef<RefObject<HTMLElement | null> | null>(null);

  // Once the popup is gone: closing it gives focus to the button that opened it.
  useLayoutEffect(() => {
    if (open) return;
    goBackTo.current?.current?.focus();
    goBackTo.current = null;
  }, [open]);

  return {
    askThenSave(weighIn, field, save, keep) {
      const key = `${user?.id ?? ''}:${weighIn.weight_kg.toFixed(2)}`;
      if (!asked.has(key)) {
        const question = weighInQuestion(weighIn, history, unit);
        if (question) {
          asked.add(key);
          setOpen({ question, field, save, keep });
          return;
        }
        asked.clear();
      }
      save();
    },
    dialog: open && (
      <WeighInQuestionDialog
        question={open.question}
        onChange={() => {
          open.keep?.();
          goBackTo.current = open.field;
          setOpen(null);
        }}
        onSave={() => {
          setOpen(null);
          open.save();
        }}
      />
    ),
  };
}
