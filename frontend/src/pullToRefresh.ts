import { useEffect, useRef } from 'react';
import { usePanelShown } from './panelShown';

/** How far the page must be pulled down to refresh, and where it waits while refreshing. */
export const PULL_REFRESH_OFFSET = 60;

/**
 * How far the page follows a finger that has moved `distance` down a screen `height` tall: as
 * iOS does past the top of a page, about half as far at first and then with growing resistance.
 */
export function pullOffset(distance: number, height: number) {
  if (distance <= 0 || height <= 0) return 0;
  return (1 - 1 / ((distance * 0.55) / height + 1)) * height;
}

type Reload = () => Promise<unknown>;

/** What the parts of the shown screen reload, beyond the app's shared data, on a pull. */
const parts = new Set<{ current: Reload }>();

/** Reloads every part of the shown screen that asked to be refreshed with it. */
export async function reloadPullRefreshParts() {
  await Promise.allSettled(Array.from(parts, (part) => part.current()));
}

/** Runs `reload` too when the page is pulled to refresh, while its tab panel is shown. */
export function usePullRefresh(reload: Reload) {
  const shown = usePanelShown();
  const latest = useRef(reload);
  latest.current = reload;
  useEffect(() => {
    if (!shown) return;
    parts.add(latest);
    return () => {
      parts.delete(latest);
    };
  }, [shown]);
}
