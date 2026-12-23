import { useEffect } from 'react';

/** Longer than the splash's own fade in index.html. */
const LEAVE_MS = 250;

let holds = 0;

function endWhenReady() {
  if (holds > 0) return;
  const splash = document.getElementById('startup-splash');
  if (!splash || splash.classList.contains('is-leaving')) return;
  splash.classList.add('is-leaving');
  window.setTimeout(() => splash.remove(), LEAVE_MS);
}

/** Keeps the opening logo up while a loading outline is all there is to show behind it. */
export function useHoldStartupSplash(): void {
  useEffect(() => {
    holds += 1;
    return () => {
      holds -= 1;
      // The next screen may be another outline, which takes its hold just after this.
      queueMicrotask(endWhenReady);
    };
  }, []);
}

/** Takes the logo in index.html away once the first screen is drawn. Render it after the app. */
export function StartupSplashEnd(): null {
  useEffect(() => queueMicrotask(endWhenReady), []);
  return null;
}
