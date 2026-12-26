import { useState } from 'react';
import { api } from './api';
import { PopupDialog } from './PopupDialog';
import { REP_RANGE_PRESETS, repRangeKey, repRangeLabel } from './repProgression';
import { activeRoutineWithout, suggestedRepRange, withRepRange } from './routineRepRange';

/** Gives a planned exercise a rep range without opening the split editor. */
export function RepRangeDialog({
  exerciseId,
  exerciseName,
  reps,
  routineId,
  onClose,
  onSaved,
}: {
  exerciseId: string;
  exerciseName: string;
  /** The reps the exercise has been stuck at, used to suggest a range with room above them. */
  reps: number;
  /** The active split's plan, read again when saving. */
  routineId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [selected, setSelected] = useState(() =>
    repRangeKey(suggestedRepRange(reps, REP_RANGE_PRESETS)),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const range = REP_RANGE_PRESETS.find((item) => repRangeKey(item) === selected);
    if (!range || saving) return;
    setSaving(true);
    setError(null);
    try {
      // Saving replaces the whole split, and the plan the tip was made from can be hours old.
      // Read it again so the range lands on the split as it is now, edits included.
      const current = (await api.routines.list()).find((item) => item.id === routineId);
      if (!current || !activeRoutineWithout(current, exerciseId)) {
        setError('Your split has changed since this workout. Set the range in your split.');
        setSaving(false);
        return;
      }
      await api.routines.save(withRepRange(current, exerciseId, range));
      onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save the rep range.');
      setSaving(false);
    }
  }

  return (
    <PopupDialog
      title="Rep range"
      kicker={exerciseName.toUpperCase()}
      className="rep-range-dialog"
      busy={saving}
      onClose={onClose}
      actions={
        <>
          <button type="button" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="popup-primary-action"
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <div className="rep-range-form">
        <div className="rep-range-options" role="radiogroup" aria-label="Rep range">
          {REP_RANGE_PRESETS.map((range) => {
            const key = repRangeKey(range);
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={selected === key}
                className={selected === key ? 'is-selected' : undefined}
                onClick={() => setSelected(key)}
              >
                {repRangeLabel(range)}
              </button>
            );
          })}
        </div>
        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </PopupDialog>
  );
}
