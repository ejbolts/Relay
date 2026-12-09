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
