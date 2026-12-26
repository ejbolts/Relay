import { useCallback, useEffect, useRef } from 'react';

/** After this long without a touch or a key press, nobody is taken to be in front of the app. */
export const IN_USE_MS = 60_000;

/**
 * Whether someone is in front of this app: it is on screen, and was opened, returned to, touched
 * or typed in lately. `onReturn` runs when that becomes true again, so what waited can go on.
 */
export function useAppInUse(onReturn: () => void): () => boolean {
  const lastUsed = useRef(Date.now());
  const latest = useRef(onReturn);
  latest.current = onReturn;
  const inUse = useCallback(
    () => document.visibilityState !== 'hidden' && Date.now() - lastUsed.current < IN_USE_MS,
    [],
  );
  useEffect(() => {
    let hidden = document.visibilityState === 'hidden';
    const used = () => {
      if (document.visibilityState === 'hidden') {
        hidden = true;
        return;
      }
      const away = hidden || !inUse();
      hidden = false;
      lastUsed.current = Date.now();
      if (away) latest.current();
    };
    const options = { capture: true, passive: true };
    document.addEventListener('pointerdown', used, options);
    document.addEventListener('keydown', used, options);
    // Some assistive tools press a button without a pointer or a key.
    document.addEventListener('click', used, options);
    document.addEventListener('visibilitychange', used);
    return () => {
      document.removeEventListener('pointerdown', used, options);
      document.removeEventListener('keydown', used, options);
      document.removeEventListener('click', used, options);
      document.removeEventListener('visibilitychange', used);
    };
  }, [inUse]);
  return inUse;
}
