import { PopupDialog } from './PopupDialog';
import type { WorkoutTypeOffer } from './workoutTypeSwap';

/** Asks whether a live workout should also take on its new type's exercises. */
export function WorkoutTypeSwapDialog({
  offer,
  onSwap,
  onKeep,
}: {
  offer: WorkoutTypeOffer;
  onSwap: () => void;
  onKeep: () => void;
}) {
  return (
    <PopupDialog
      title={offer.title}
      size="compact"
      onClose={onKeep}
      actions={
        <>
          <button type="button" onClick={onKeep}>
            {offer.keepLabel}
          </button>
          <button type="button" className="popup-primary-action" autoFocus onClick={onSwap}>
            {offer.confirmLabel}
          </button>
        </>
      }
    >
      {offer.note && <p className="workout-type-swap-note">{offer.note}</p>}
      <dl className="workout-type-swap">
        {offer.lines.map((line) => (
          <div key={line.label}>
            <dt>{line.label}</dt>
            <dd>{line.text}</dd>
          </div>
        ))}
      </dl>
    </PopupDialog>
  );
}
