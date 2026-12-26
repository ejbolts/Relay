import { useEffect, useRef } from 'react';

/**
 * A band that spreads outward from the outline of the element it sits in, and fades, again and
 * again (still when motion is reduced). Only a transform and an opacity move, so the browser can
 * repeat it without drawing the page again: a mask hides the inside, and behind it a shape as large
 * as the band at its widest grows from the outline's own size. That size differs by screen, so it is
 * measured. `pulse.css` holds the band's reach, colour and speed for each use.
 */
export function OutlineRipple() {
  const ripple = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = ripple.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([{ contentRect }]) => {
      // The content box is the outline, and the padding around it, `left` and `top`, the reach.
      const { width, height, left, top } = contentRect;
      if (!width || !height) return; // On a hidden screen.
      // One screen pixel inside it all round, as rounding could leave a line beside the outline.
      const inside = 2 / window.devicePixelRatio;
      const across = (width - inside) / (width + 2 * left);
      const down = (height - inside) / (height + 2 * top);
      element.style.setProperty('--ripple-start', `${across.toFixed(4)}, ${down.toFixed(4)}`);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <span ref={ripple} className="outline-ripple" aria-hidden="true" />;
}
