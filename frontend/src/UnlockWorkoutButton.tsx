import type { ReactNode } from 'react';
import { Icon } from './Icon';

/** The small chevron beside an unlock date that opens the workout that earned it. */
export function UnlockWorkoutButton({ label, onOpen }: { label: string; onOpen: () => void }) {
  return (
    <button
      type="button"
      className="unlock-workout-link"
      aria-label={label}
      title={label}
      onClick={onOpen}
    >
      <Icon name="chevron-right" />
    </button>
  );
}

/** "Unlocked 12 Nov 2026" with its button, which on a narrow phone breaks after the first word. */
export function UnlockDate({ label, children }: { label: string; children?: ReactNode }) {
  const dateAt = label.indexOf(' ') + 1;
  return (
    <p className="border-preview-unlocked">
      {label.slice(0, dateAt)}
      <span>
        {label.slice(dateAt)}
        {children}
      </span>
    </p>
  );
}
