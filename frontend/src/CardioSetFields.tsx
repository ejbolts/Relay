import { useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { numberOrNull } from './appShared';
import {
  cardioSetFields,
  cardioTimeSeconds,
  cardioTimeText,
  type CardioSetField,
} from './cardioEditor';
import './cardioEditor.css';
import { CardioSetScreenshotUpload } from './CardioSetScreenshotUpload';
import type { CardioScreenshotScan, Exercise, WorkoutSetInput } from './types';

type SetUpdate = Partial<WorkoutSetInput>;

/** A set's time. The text being typed stays as it is until the field is left. */
export function CardioTimeInput({
  seconds,
  onSecondsChange,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  seconds: number | null;
  onSecondsChange: (seconds: number | null) => void;
}) {
  const [draft, setDraft] = useState<{ text: string; seconds: number | null } | null>(null);
  return (
    <input
      aria-label="Duration minutes"
      {...props}
      data-set-field="duration"
      type="text"
      inputMode="decimal"
      // A value from elsewhere, such as a screenshot, replaces the text that was typed.
      value={draft && draft.seconds === seconds ? draft.text : cardioTimeText(seconds)}
      onChange={(event) => {
        const text = event.target.value;
        if (!/^[\d:.,]*$/.test(text)) return;
        const typed = cardioTimeSeconds(text);
        const next = typed === undefined ? seconds : typed;
        setDraft({ text, seconds: next });
        if (next !== seconds) onSecondsChange(next);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

function MetricInput({
  field,
  item,
  onUpdate,
}: {
  field: CardioSetField;
  item: WorkoutSetInput;
  onUpdate: (update: SetUpdate) => void;
}) {
  return (
    <input
      data-set-field={field.key === 'distance_km' ? 'distance' : field.key}
      inputMode={field.step === 1 ? 'numeric' : 'decimal'}
      type="number"
      min={field.min}
      max={field.max}
      step={field.step}
      value={item[field.key] ?? ''}
      onChange={(event) => onUpdate({ [field.key]: numberOrNull(event.target.value) })}
      aria-label={field.name}
    />
  );
}

/** A cardio set's measurements as labelled fields: all of them, or the ones a set row has no place for. */
export function CardioSetFields({
  exercise,
  item,
  onUpdate,
  besideRow = false,
  timeProps,
  effort,
}: {
  exercise: Exercise;
  item: WorkoutSetInput;
  onUpdate: (update: SetUpdate) => void;
  besideRow?: boolean;
  timeProps?: InputHTMLAttributes<HTMLInputElement>;
  /** The RPE field, which every kind of set has. */
  effort?: ReactNode;
}) {
  // A field that was there when the set opened stays, also once it is emptied.
  const [opened] = useState(item);
  const kept = new Set(cardioSetFields(exercise, opened).map((field) => field.key));
  const inRow = ['duration_seconds', 'distance_km'];
  const fields = cardioSetFields(exercise, item, kept).filter(
    ({ key }) => !besideRow || !inRow.includes(key),
  );
  return (
    <div className={besideRow ? 'set-editor-metrics' : 'cardio-set-fields'}>
      {fields.map((field) => (
        <label key={field.key}>
          {besideRow ? field.shortLabel : field.label}
          {field.key === 'duration_seconds' ? (
            <CardioTimeInput
              seconds={item.duration_seconds}
              onSecondsChange={(duration_seconds) => onUpdate({ duration_seconds })}
              {...timeProps}
            />
          ) : (
            <MetricInput field={field} item={item} onUpdate={onUpdate} />
          )}
        </label>
      ))}
      {effort && (
        <label>
          RPE
          {effort}
        </label>
      )}
    </div>
  );
}

/** The one logged entry of an exercise in a cardio session, as a form without set controls. */
export function CardioEntryForm({
  exercise,
  item,
  onUpdate,
  effort,
  notes,
  onNotesChange,
  onScan,
}: {
  exercise: Exercise;
  item: WorkoutSetInput;
  onUpdate: (update: SetUpdate) => void;
  effort: ReactNode;
  /** The session's note, which the cardio form and the history show. */
  notes: string;
  onNotesChange?: (notes: string) => void;
  onScan: (scan: CardioScreenshotScan) => void;
}) {
  // Imported sets can have a note of their own beside the session's.
  const [setNoteShown] = useState(Boolean(item.notes));
  return (
    <div className="cardio-entry">
      <CardioSetFields exercise={exercise} item={item} onUpdate={onUpdate} effort={effort} />
      {onNotesChange && (
        <textarea
          className="set-editor-note"
          rows={2}
          maxLength={2000}
          value={notes}
          onChange={(event) => onNotesChange(event.target.value)}
          placeholder="Add a note"
          aria-label={`Note for ${exercise.name}`}
        />
      )}
      {(setNoteShown || item.notes) && (
        <label className="cardio-entry-set-note">
          Set note
          <textarea
            data-set-field="notes"
            className="set-editor-note"
            rows={2}
            value={item.notes ?? ''}
            onChange={(event) => onUpdate({ notes: event.target.value || null })}
          />
        </label>
      )}
      <CardioSetScreenshotUpload onScan={onScan} />
    </div>
  );
}
