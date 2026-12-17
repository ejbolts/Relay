import { useEffect, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import { loadScreenStyles } from './screenStyles';

type LoadState<P> =
  | { status: 'idle' | 'loading' | 'failed'; component: null }
  | { status: 'loaded'; component: ComponentType<P> };

export interface LazyOptions<P> {
  /** Sign-in can render with the opening sheet, without waiting for every app screen. */
  openingStyles?: boolean;
  /** Shown while the file downloads the first time it is needed. Nothing by default. */
  placeholder?: (props: P) => ReactNode;
  /** Shown when the file could not be downloaded. Nothing by default. */
  failed?: (props: P) => ReactNode;
  /**
   * False while the component is mounted but not on screen, such as a hidden tab that loads in
   * the background. It then waits for `preloadLazyComponents` instead of downloading at once, so
   * the first screen has the connection to itself.
   */
  needed?: (props: P) => boolean;
  /**
   * Download as soon as the first screen shows (`preloadSoonComponents`), ahead of the idle
   * prefetch: for a hidden tab that reads its data in the background once its file is in.
   */
  soon?: boolean;
  /**
   * Starts the component's first data reads when it mounts, so they need not wait for its file
   * (`readAhead.ts`). Skipped when the file is already in, as the component then reads for itself.
   */
  readAhead?: () => void;
}

export interface LazyComponent<P extends object> {
  (props: P): ReactNode;
  /** Downloads the component's file now. Settles either way. */
  preload: () => Promise<void>;
}

const preloads: Array<() => Promise<void>> = [];
const soonPreloads: Array<() => Promise<void>> = [];

/**
 * A component whose code is a file of its own, downloaded the first time it is needed or when
 * `preloadLazyComponents` runs after the first screen shows.
 *
 * Once the file is in, the component renders straight away like any other. There is no Suspense
 * boundary: its fallback would hold the screen back for a fraction of a second.
 */
export function lazyComponent<P extends object>(
  load: () => Promise<ComponentType<P>>,
  options: LazyOptions<P> = {},
): LazyComponent<P> {
  let state: LoadState<P> = { status: 'idle', component: null };
  let loading: Promise<void> | null = null;
  const listeners = new Set<() => void>();
  const set = (next: LoadState<P>) => {
    state = next;
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const snapshot = () => state;

  const preload = (): Promise<void> => {
    if (state.status === 'loaded') return Promise.resolve();
    if (!loading) {
      set({ status: 'loading', component: null });
      // A direct visit may need this screen before Home's background prefetch starts.
      const styles = options.openingStyles ? undefined : loadScreenStyles();
      const file = load();
      const ready = styles ? Promise.all([file, styles]).then(([component]) => component) : file;
      loading = ready.then(
        (component) => set({ status: 'loaded', component }),
        () => {
          loading = null;
          set({ status: 'failed', component: null });
        },
      );
    }
    return loading;
  };

  function Lazy(props: P) {
    const current = useSyncExternalStore(subscribe, snapshot, snapshot);
    const needed = options.needed?.(props) ?? true;
    useEffect(() => {
      if (state.status !== 'loaded') options.readAhead?.();
    }, []);
    useEffect(() => {
      if (needed && current.status === 'idle') void preload();
    }, [needed, current.status]);
    if (current.status === 'loaded') {
      const Loaded = current.component;
      return <Loaded {...props} />;
    }
    if (!needed) return null;
    if (current.status === 'failed') return options.failed?.(props) ?? null;
    return options.placeholder?.(props) ?? null;
  }
  Lazy.preload = preload;
  preloads.push(preload);
  if (options.soon) soonPreloads.push(preload);
  return Lazy;
}

/**
 * Downloads every lazy component's file in the order they were declared, `atOnce` at a time, so
 * the screens and dialogs open at once later without crowding a slow connection. `between` runs
 * after each file, to leave the page time to respond.
 */
export async function preloadLazyComponents(
  between: () => Promise<void> = () => Promise.resolve(),
  atOnce = 1,
): Promise<void> {
  const queue = [...preloads];
  const next = async () => {
    for (let preload = queue.shift(); preload; preload = queue.shift()) {
      await preload();
      await between();
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, atOnce) }, next));
}

/** Downloads the files of the components declared with `soon`, all at once. Settles either way. */
export async function preloadSoonComponents(): Promise<void> {
  await Promise.all(soonPreloads.map((preload) => preload()));
}

/** Downloads every lazy component's file at once. For tests, which render them all at once. */
export async function loadAllLazyComponents(): Promise<void> {
  await Promise.all(preloads.map((preload) => preload()));
}
