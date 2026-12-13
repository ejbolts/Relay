import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Icon } from './Icon';
import { PULL_REFRESH_OFFSET, pullOffset } from './pullToRefresh';
import './pullRefresh.css';

/** Matches the page's settle transition in pullRefresh.css. */
const SETTLE_MS = 300;

type Label = 'pull' | 'release' | 'refreshing';
const LABELS: Record<Label, string> = {
  pull: 'Pull to refresh',
  release: 'Release to refresh',
  refreshing: 'Refreshing…',
};

/**
 * Follow a downward touch from the very top, moving the whole page with it, and refresh when it
 * is let go far enough down. Leave taps, swipes and normal scrolling alone.
 */
export function PullRefresh({
  content,
  onRefresh,
}: {
  content: RefObject<HTMLElement | null>;
  onRefresh: () => Promise<void>;
}) {
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;
  const [offset, setOffset] = useState(0);
  // Following the finger, or easing to where it rests; null once the page is back in place.
  const [phase, setPhase] = useState<'drag' | 'settle' | null>(null);
  const [label, setLabel] = useState<Label>('pull');
  const [busy, setBusy] = useState(false);

  // `top` on the relatively placed page moves it without making it the frame of fixed bars and
  // sheets inside it, which a transform would.
  useLayoutEffect(() => {
    const page = content.current;
    if (!page) return;
    if (!phase) {
      delete page.dataset.pull;
      page.style.removeProperty('--pull-offset');
      page.style.removeProperty('--pull-progress');
      return;
    }
    page.dataset.pull = phase;
    page.style.setProperty('--pull-offset', `${offset}px`);
    page.style.setProperty('--pull-progress', `${Math.min(1, offset / PULL_REFRESH_OFFSET)}`);
  }, [content, offset, phase]);

  useLayoutEffect(() => {
    const page = content.current;
    return () => {
      if (!page) return;
      delete page.dataset.pull;
      page.style.removeProperty('--pull-offset');
      page.style.removeProperty('--pull-progress');
    };
  }, [content]);

  useEffect(() => {
    if (phase !== 'settle' || offset) return;
    const timer = window.setTimeout(() => setPhase(null), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [offset, phase]);

  useEffect(() => {
    const page = content.current;
    if (!page || busy) return;
    let start: Touch | undefined;
    let pull = 0;
    const release = () => {
      const pulled = pull > 0;
      start = undefined;
      pull = 0;
      if (!pulled) return;
      setPhase('settle');
      setOffset(0);
    };
    const begin = (event: TouchEvent) => {
      release();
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
        // Fixed layers stay put when the page moves, and some controls take their own drags.
        const style = getComputedStyle(node);
        if (style.position === 'fixed' || style.touchAction === 'none') return;
      }
      start = event.touches[0];
    };
    const move = (event: TouchEvent) => {
      if (!start) return;
      if (!event.cancelable || event.touches.length !== 1 || window.scrollY > 0) return release();
      const touch = event.touches[0];
      const dy = touch.clientY - start.clientY;
      const dx = Math.abs(touch.clientX - start.clientX);
      if (!pull && Math.max(dx, Math.abs(dy)) < 6) return;
      if (dy <= dx * 1.2) return release();
      // React's delegated touchmove is passive. Claim just this pull before the browser reloads.
      event.preventDefault();
      pull = dy;
      const next = pullOffset(pull, window.innerHeight);
      setPhase('drag');
      setOffset(next);
      setLabel(next >= PULL_REFRESH_OFFSET ? 'release' : 'pull');
    };
    const end = (event: TouchEvent) => {
      if (!start || !pull) return release();
      if (event.cancelable) event.preventDefault();
      const ready = pullOffset(pull, window.innerHeight) >= PULL_REFRESH_OFFSET;
      start = undefined;
      pull = 0;
      setPhase('settle');
      setOffset(ready ? PULL_REFRESH_OFFSET : 0);
      if (!ready) return;
      setLabel('refreshing');
      setBusy(true);
      void refresh.current().finally(() => {
        setBusy(false);
        setOffset(0);
      });
    };
    page.addEventListener('touchstart', begin, { passive: true });
    page.addEventListener('touchmove', move, { passive: false });
    page.addEventListener('touchend', end);
    page.addEventListener('touchcancel', release);
    return () => {
      page.removeEventListener('touchstart', begin);
      page.removeEventListener('touchmove', move);
      page.removeEventListener('touchend', end);
      page.removeEventListener('touchcancel', release);
    };
  }, [busy, content]);

  return (
    <div className="pull-refresh" role="status">
      {phase && (
        <span>
          <span className={busy ? 'spinning' : ''}>
            <Icon name="reset" />
          </span>
          {LABELS[label]}
        </span>
      )}
    </div>
  );
}
