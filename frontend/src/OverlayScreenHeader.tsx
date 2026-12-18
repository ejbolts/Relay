import { useTips } from './Tips';
import type { ReactNode } from 'react';
import { runningAsInstalledApp } from './homeScreenGuideState';

export function OverlayScreenHeader({
  title,
  subtitle,
  onBack,
  actions,
  onTitleClick,
  titleActionLabel,
  backLabel = 'Go back',
}: {
  title: string;
  subtitle: ReactNode;
  onBack: () => void;
  actions?: ReactNode;
  onTitleClick?: () => void;
  titleActionLabel?: string;
  backLabel?: string;
}) {
  const tips = useTips();
  return (
    <header className="overlay-screen-header">
      <button
        className="overlay-header-back"
        type="button"
        onClick={() => {
          if (runningAsInstalledApp()) tips.event('back-button', 'back', 10);
          onBack();
        }}
        aria-label={backLabel}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M14.5 5.5 8 12l6.5 6.5" />
        </svg>
      </button>
      <div className="overlay-header-copy">
        {onTitleClick ? (
          <button
            className="overlay-header-title-button"
            type="button"
            onClick={onTitleClick}
            aria-label={titleActionLabel ?? `Edit ${title}`}
          >
            <strong>{title}</strong>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m4 20 4.2-1 10.6-10.6a2.1 2.1 0 0 0-3-3L5.2 16 4 20Zm10.5-13.5 3 3" />
            </svg>
          </button>
        ) : (
          <strong>{title}</strong>
        )}
        {subtitle && <span>{subtitle}</span>}
      </div>
      {actions && <div className="overlay-header-actions">{actions}</div>}
    </header>
  );
}
