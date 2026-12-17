let loading: Promise<void> | undefined;

/** The build leaves a subset of appStyles.ts in place for Home. Append the original sheet in
 * one piece so even interleaved and equally specific rules win in exactly the original order. */
export function loadScreenStyles(): Promise<void> | undefined {
  if (loading || typeof document === 'undefined') return loading;
  const home = document.querySelector<HTMLLinkElement>('link[data-screen-styles]');
  const href = home?.dataset.screenStyles;
  if (!home || !href) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.crossOrigin = 'anonymous';
  link.href = href;
  loading = new Promise<void>((resolve, reject) => {
    link.onload = () => {
      home.remove();
      resolve();
    };
    link.onerror = () => {
      link.remove();
      loading = undefined;
      reject(new Error('Could not load screen styles.'));
    };
  });
  home.after(link);
  return loading;
}
