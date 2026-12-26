import { useEffect, useRef, useState } from 'react';

/** An element's layout size, kept up to date while it is on the page. */
export function useElementSize<T extends HTMLElement>(fallback: number, fallbackHeight = 0) {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: fallback, height: fallbackHeight });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      // Layout width, not the visual box: the landscape viewer rotates the chart with a transform.
      const width = Math.round(element.clientWidth);
      const height = Math.round(element.clientHeight);
      if (width > 0 && height > 0) {
        setSize((current) =>
          current.width === width && current.height === height ? current : { width, height },
        );
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, ...size };
}
