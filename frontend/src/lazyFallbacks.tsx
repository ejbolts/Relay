import { useEffect, useRef } from 'react';
import { LoadProblem } from './LoadProblem';
import { useToast } from './Toast';

const reload = () => window.location.reload();

const OUTLINES = {
  training: { title: 'Training', bars: ['skeleton-sections'] },
  body: { title: 'Body', bars: ['skeleton-figures', 'skeleton-actions'] },
};

/**
 * A screen's outline while its data loads or its file downloads. Training and Body show their
 * own title and controls, so the screen that follows stays in place.
 */
export function ScreenSkeleton({ screen }: { screen?: keyof typeof OUTLINES }) {
  const outline = screen && OUTLINES[screen];
  return (
    <section
      className="content-page today-loading-skeleton"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <p className="sr-only">Loading</p>
      <div className="page-header">
        <div>
          <span className="skeleton-block skeleton-eyebrow" aria-hidden="true" />
          {outline ? (
            <h1>{outline.title}</h1>
          ) : (
            <span className="skeleton-block skeleton-title" aria-hidden="true" />
          )}
        </div>
      </div>
      {outline?.bars.map((bar) => (
        <span className={`skeleton-block ${bar}`} aria-hidden="true" key={bar} />
      ))}
      <div className="pulse-card skeleton-card skeleton-card-tall" aria-hidden="true" />
      <div className="pulse-card skeleton-card" aria-hidden="true" />
    </section>
  );
}

/**
 * A screen or panel whose file could not be downloaded: no connection before it was fetched, or a
 * new release replaced it. Reloading fetches the page and its files again.
 */
export function LoadFailed() {
  return (
    <LoadProblem
      message="This could not load. Check your connection and try again."
      onRetry={reload}
    />
  );
}

/** A dialog whose file could not be downloaded: it closes again and says why. */
export function DialogLoadFailed({ onClose }: { onClose?: () => void }) {
  const toast = useToast();
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    toast.show({
      message: 'This could not open. Check your connection and try again.',
      variant: 'error',
      action: { label: 'Reload', run: reload },
    });
    onClose?.();
  }, [toast, onClose]);
  return null;
}
