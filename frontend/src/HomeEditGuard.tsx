import { useEffect, useRef, type RefObject } from 'react';
import { overlayOpen } from './overlayBack';
import type { useHomeLayout } from './useHomeLayout';
import { useDiscardChangesGuard, type LeaveGuard } from './WorkoutEditGuard';

/**
 * Shown while Home is being edited. Back and Escape end the editing, and ask first when something
 * was changed; Cancel in the bottom bar is the button for dropping the changes.
 */
export function HomeEditGuard({
  home,
  guard,
  onBack,
}: {
  home: ReturnType<typeof useHomeLayout>;
  guard: RefObject<LeaveGuard | null>;
  onBack: () => void;
}) {
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !overlayOpen()) back.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  return useDiscardChangesGuard({
    guard,
    unsaved: home.changed,
    message: 'Your changes to Home will be lost.',
    onDiscard: home.cancel,
  });
}
