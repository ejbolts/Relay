import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { DiscardChangesDialog } from './DiscardChangesDialog';

/**
 * Asked before leaving an editor; returns true when it keeps the person there instead. `leave` is
 * where they were going, and runs if they discard; without it the editor just closes.
 */
export type LeaveGuard = (leave?: () => void) => boolean;

/**
 * While an editor has unsaved changes, leaving it (Back, the edge swipe or the browser's Back)
 * asks first. Discard leaves, through `onDiscard` unless the guard was told where to go; Keep
 * editing stays. Returns the dialog to render.
 */
export function useDiscardChangesGuard({
  guard,
  unsaved,
  hasLooseText,
  message,
  onDiscard,
}: {
  guard: RefObject<LeaveGuard | null> | undefined;
  unsaved: boolean;
  /** Whether a field holds text that is not part of the workout yet, looked at when leaving. */
  hasLooseText?: () => boolean;
  /** What would be lost, where the title alone does not say it. */
  message?: string;
  onDiscard: () => void;
}): ReactNode {
  const [asking, setAsking] = useState<{ leave?: () => void } | null>(null);
  const unsavedRef = useRef(unsaved);
  unsavedRef.current = unsaved;
  const hasLooseTextRef = useRef(hasLooseText);
  hasLooseTextRef.current = hasLooseText;
  const discardedRef = useRef(false);

  useEffect(() => {
    if (!guard) return;
    const ask: LeaveGuard = (leave) => {
      if (discardedRef.current) return false;
      if (!unsavedRef.current && !hasLooseTextRef.current?.()) return false;
      setAsking({ leave });
      return true;
    };
    guard.current = ask;
    return () => {
      if (guard.current === ask) guard.current = null;
    };
  }, [guard]);

  if (!asking) return null;
  return (
    <DiscardChangesDialog
      message={message}
      onKeep={() => setAsking(null)}
      onDiscard={() => {
        discardedRef.current = true;
        setAsking(null);
        (asking.leave ?? onDiscard)();
      }}
    />
  );
}
