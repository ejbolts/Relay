import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { Icon } from './Icon';
import './homeRefresh.css';

const PULL_DISTANCE = 84;

/** Follow a downward touch from the very top. Leave taps, swipes and normal scrolling alone. */
export function HomeRefresh({
  content,
  onRefresh,
}: {
  content: RefObject<HTMLElement | null>;
  onRefresh: () => Promise<void>;
}) {
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;
  const [distance, setDistance] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const page = content.current;
    if (!page || busy) return;
    let start: Touch | undefined;
    let pull = 0;
    const cancel = () => {
      start = undefined;
      pull = 0;
      setDistance(0);
    };
    const begin = (event: TouchEvent) => {
      cancel();
      const target = event.target;
      if (
        event.touches.length !== 1 ||
        window.scrollY > 0 ||
        !(target instanceof Element) ||
        target.closest('input, textarea, select, [contenteditable], [role="slider"]')
      )
        return;
      for (let node: Element | null = target; node && node !== page; node = node.parentElement) {
        if (node.scrollTop > 0) return;
      }
      start = event.touches[0];
    };
    const move = (event: TouchEvent) => {
      if (!start) return;
      if (!event.cancelable || event.touches.length !== 1 || window.scrollY > 0) return cancel();
      const touch = event.touches[0];
      const dy = touch.clientY - start.clientY;
      const dx = Math.abs(touch.clientX - start.clientX);
      if (!pull && Math.max(dx, Math.abs(dy)) < 6) return;
      if (dy <= dx * 1.2) return cancel();
      // React's delegated touchmove is passive. Claim just this pull before the browser reloads.
      event.preventDefault();
      pull = dy;
      setDistance(pull);
    };
    const end = (event: TouchEvent) => {
      if (!start || !pull) return cancel();
      if (event.cancelable) event.preventDefault();
      const ready = pull >= PULL_DISTANCE;
      cancel();
      if (!ready) return;
      setBusy(true);
      void refresh.current().finally(() => setBusy(false));
    };
    page.addEventListener('touchstart', begin, { passive: true });
    page.addEventListener('touchmove', move, { passive: false });
    page.addEventListener('touchend', end);
    page.addEventListener('touchcancel', cancel);
    return () => {
      page.removeEventListener('touchstart', begin);
      page.removeEventListener('touchmove', move);
      page.removeEventListener('touchend', end);
      page.removeEventListener('touchcancel', cancel);
    };
  }, [busy, content]);

  const progress = busy ? 1 : Math.min(1, distance / PULL_DISTANCE);
  return (
    <div className="home-refresh" role="status">
      {progress > 0 && (
        <span style={{ '--pull-progress': progress } as CSSProperties}>
          <span className={busy ? 'spinning' : ''}>
            <Icon name="reset" />
          </span>
          {busy ? 'Refreshing…' : progress === 1 ? 'Release to refresh' : 'Pull to refresh'}
        </span>
      )}
    </div>
  );
}
