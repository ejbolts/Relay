import { useEffect, useRef } from 'react';
import { useToast } from './Toast';

const reload = () => window.location.reload();

/** A screen's outline while its file downloads, the first time it opens before it was fetched. */
export function ScreenSkeleton() {
  return (
    <section
      className="content-page today-loading-skeleton"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <p className="sr-only">Loading</p>
      <div className="page-header" aria-hidden="true">
        <div>
          <span className="skeleton-block skeleton-eyebrow" />
          <span className="skeleton-block skeleton-title" />
        </div>
      </div>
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
    <section className="pulse-card">
      <p className="inline-error" role="alert">
        This could not load. Check your connection and try again.
      </p>
      <button type="button" className="pulse-button secondary small" onClick={reload}>
        Try again
      </button>
    </section>
  );
}

/** The inbox opens at once; its rows follow when their file is in. */
export function NotificationsLoading() {
  return (
    <p className="shared-card-empty" role="status">
      Loading notifications…
    </p>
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
