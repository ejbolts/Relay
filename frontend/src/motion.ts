export function systemPrefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * True when the device's own setting asks for less motion. Relay has no setting for it: nothing in
 * the app sets data-reduce-motion any more, and only tests use it to skip animations.
 */
export function motionReduced(): boolean {
  if (typeof document === 'undefined') return true;
  return (
    document.documentElement.hasAttribute('data-reduce-motion') || systemPrefersReducedMotion()
  );
}
