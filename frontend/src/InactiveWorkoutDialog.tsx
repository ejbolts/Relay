import { inactiveWorkoutTimes } from './activeWorkoutTimeout';
import { PopupDialog } from './PopupDialog';
import { savedUntickedNote } from './workingSetCheck';

/** Asks what to do with a workout left running, instead of saving it unasked. */
export function InactiveWorkoutDialog({
  name,
  dateLabel,
  startedAt,
  endedAt,
  logged,
  tickedOnSave,
  resuming,
  saving,
  onSave,
  onResume,
  onDiscard,
  onClose,
}: {
  name: string;
  /** The day it is saved on, when that is not the day it was started. */
  dateLabel?: string;
  startedAt: number;
  /** Its last activity, which Save records as the end. */
  endedAt: number;
  /** "3 sets", as the workout's header counts them. */
  logged: string;
  /** Sets filled in but not ticked, which Save counts too. */
  tickedOnSave: number;
  resuming: boolean;
  saving: boolean;
  onSave: () => void;
  onResume: () => void;
  onDiscard: () => void;
  /** Closing keeps the workout running without opening it. */
  onClose: () => void;
}) {
  const times = inactiveWorkoutTimes(startedAt, endedAt);
  return (
    <PopupDialog
      title="Unfinished workout"
      className="inactive-workout-dialog"
      onClose={onClose}
      actionsClassName="inactive-workout-actions"
      actions={
        <>
          <button
            type="button"
            className="popup-tertiary-action is-danger inactive-workout-discard"
            onClick={onDiscard}
          >
            {resuming ? 'Discard session' : 'Discard'}
          </button>
          <button type="button" autoFocus onClick={onResume}>
            Resume
          </button>
          <button type="button" className="popup-primary-action" disabled={saving} onClick={onSave}>
            {saving ? 'Saving…' : 'Save workout'}
          </button>
        </>
      }
    >
      <p>
        <strong>
          {name}
          {dateLabel && ` · ${dateLabel}`}
        </strong>
        <span>
          Started {times.started} · ended&nbsp;{times.ended} · {logged.replace(' ', '\u00a0')}
          &nbsp;logged
        </span>
        {tickedOnSave > 0 && <span>{savedUntickedNote(tickedOnSave)}</span>}
      </p>
    </PopupDialog>
  );
}
