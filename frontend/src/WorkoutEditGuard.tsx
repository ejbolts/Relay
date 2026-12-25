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
  message,
  onDiscard,
  onLeaveWhileSaving,
}: {
  guard: RefObject<LeaveGuard | null> | undefined;
  unsaved: boolean;
  /** What would be lost, where the title alone does not say it. */
  message?: string;
  onDiscard: () => void;
  /**
   * Given while the changes are being saved. Nothing is asked then, but the save may still fail, so
   * `leave` is handed over here, to run once the editor has closed.
   */
  onLeaveWhileSaving?: (leave: () => void) => void;
}): ReactNode {
  const [asking, setAsking] = useState<{ leave?: () => void } | null>(null);
  const unsavedRef = useRef(unsaved);
  unsavedRef.current = unsaved;
  const whileSavingRef = useRef(onLeaveWhileSaving);
  whileSavingRef.current = onLeaveWhileSaving;
  const discardedRef = useRef(false);

  useEffect(() => {
    if (!guard) return;
    const ask: LeaveGuard = (leave) => {
      if (discardedRef.current) return false;
      if (leave && whileSavingRef.current) {
        whileSavingRef.current(leave);
        return true;
      }
      if (!unsavedRef.current) return false;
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
