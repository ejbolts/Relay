/** Background reads never compete with a hidden page, an offline device or Data Saver. */
export function canPrefetch(): boolean {
  if (typeof navigator === 'undefined' || typeof document === 'undefined') return false;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return (
    navigator.onLine !== false && document.visibilityState !== 'hidden' && !connection?.saveData
  );
}

export function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(run, { timeout: 1000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, 200);
  return () => window.clearTimeout(id);
}
