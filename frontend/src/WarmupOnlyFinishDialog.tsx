import { useId } from 'react';
import { PopupDialog } from './PopupDialog';
import type { WeightUnit } from './weightUnits';
import { untickedSetsNote, warmupReminderTitle, warmupSetLabel } from './workingSetCheck';
import './warmupOnlyFinishDialog.css';

type LoggedWarmup = {
  key: string;
  completed: boolean;
  weight_kg: number | null;
  reps: number | null;
};
export type WarmupOnlyMovement = {
  key: string;
  name: string;
  iconUrl: string;
  sets: LoggedWarmup[];
};

/**
 * Before finishing, names the exercises logged with only warm-up sets and offers to save those
 * sets as working sets instead.
 */
export function WarmupOnlyFinishDialog({
  movements,
  workingSets,
  untickedSets,
  weightUnit,
  saving,
  onKeepWorkingOut,
  onFinishAsWarmups,
  onFinishAsWorkingSets,
}: {
  movements: WarmupOnlyMovement[];
  /** Ticked working sets of the whole workout, which its other exercises have. */
  workingSets: number;
  /** Entered sets of the whole workout that aren't ticked, which finishing leaves out. */
  untickedSets: number;
  weightUnit: WeightUnit;
  saving: boolean;
  onKeepWorkingOut: () => void;
  onFinishAsWarmups: () => void;
  onFinishAsWorkingSets: () => void;
}) {
  const messageId = useId();
  const untickedNote = untickedSetsNote(untickedSets);
  return (
    <PopupDialog
      title={warmupReminderTitle(movements.length, workingSets)}
      className="warmup-only-finish-dialog"
      describedBy={messageId}
      onClose={onKeepWorkingOut}
      actions={
        <>
          <button
            type="button"
            className="popup-tertiary-action"
            disabled={saving}
            onClick={onFinishAsWarmups}
          >
            Finish as warm-ups
          </button>
          <button type="button" autoFocus onClick={onKeepWorkingOut}>
            Keep working out
          </button>
          <button
            type="button"
            className="popup-primary-action"
            disabled={saving}
            onClick={onFinishAsWorkingSets}
          >
            Finish as working sets
          </button>
        </>
      }
    >
      <div id={messageId} className="warmup-only-message">
        <p>Warm-ups don't count towards volume or records.</p>
        {untickedNote && <p>{untickedNote}</p>}
      </div>
      <div className="warmup-only-movements">
        {movements.map((movement) => (
          <section key={movement.key} aria-label={movement.name}>
            <h3>
              <img src={movement.iconUrl} alt="" />
              {movement.name}
            </h3>
            <ul className="warmup-only-sets">
              {movement.sets
                .filter((item) => item.completed)
                .map((item, index) => (
                  <li key={item.key} className="warmup-only-set">
                    <b className="warmup-only-badge" aria-hidden="true">
                      W
                    </b>
                    <span className="sr-only">Warm-up: </span>
                    {warmupSetLabel(item, weightUnit, index + 1)}
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </PopupDialog>
  );
}
