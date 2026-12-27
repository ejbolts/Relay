import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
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
import { useAfterPress } from './unreadableTime';

/** `fromPrevious`: the measurements are only a suggestion from an earlier workout. */
type SetUpdate = Partial<WorkoutSetInput> & { fromPrevious?: boolean };
type TimeUpdate = Pick<SetUpdate, 'duration_seconds' | 'fromPrevious'>;

/**
 * A set's time. The text being typed stays as it is until the field is left. Text that can't be read
 * changes nothing: the set keeps the time it had, a suggested one stays a suggestion, the text
 * stays, and `onRefused` says so.
 */
export function CardioTimeInput({
  seconds,
  suggested = false,
  onUpdate,
  onRefused,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  seconds: number | null;
  suggested?: boolean;
  onUpdate: (update: TimeUpdate) => void;
  /** Called with true when the field is left with text that is no time, with false once it is gone. */
  onRefused: (refused: boolean) => void;
}) {
  const [draft, setDraft] = useState<{
    text: string;
    seconds: number | null;
    /** What the set held before anything was typed. */
    before: TimeUpdate;
  } | null>(null);
  // A value from elsewhere, such as a screenshot, replaces the text that was typed.
  const typing = draft && draft.seconds === seconds ? draft : null;
  const unreadable = typing !== null && cardioTimeSeconds(typing.text) === undefined;
  const afterPress = useAfterPress();
  const refusedRef = useRef(onRefused);
  refusedRef.current = onRefused;
  // Corrected, replaced by a screenshot or gone with its set: nothing is wrong any more.
  useEffect(() => (unreadable ? () => refusedRef.current(false) : undefined), [unreadable]);
  return (
    <input
      aria-label="Duration minutes"
      {...props}
      data-set-field="duration"
      data-unreadable={unreadable || undefined}
      type="text"
      inputMode="decimal"
      value={typing ? typing.text : cardioTimeText(seconds)}
      onChange={(event) => {
        const text = event.target.value;
        // While its text can't be read, the set holds what it did before.
        const before =
          typing && !unreadable
            ? typing.before
            : { duration_seconds: seconds, ...(suggested && { fromPrevious: true }) };
        const typed = cardioTimeSeconds(text);
        const next = typed === undefined ? before : { duration_seconds: typed };
        setDraft({ text, seconds: next.duration_seconds ?? null, before });
        onRefused(false);
        if ((next.duration_seconds ?? null) !== seconds) onUpdate(next);
      }}
      onBlur={() => (unreadable ? afterPress(() => refusedRef.current(true)) : setDraft(null))}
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
  onTimeRefused = () => {},
  effort,
}: {
  exercise: Exercise;
  item: WorkoutSetInput & { fromPrevious?: boolean };
  onUpdate: (update: SetUpdate) => void;
  besideRow?: boolean;
  timeProps?: InputHTMLAttributes<HTMLInputElement>;
  onTimeRefused?: (refused: boolean) => void;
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
              suggested={item.fromPrevious}
              onUpdate={onUpdate}
              onRefused={onTimeRefused}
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
  timeProps,
  onTimeRefused,
  problem,
  effort,
  notes,
  onNotesChange,
  onScan,
}: {
  exercise: Exercise;
  item: WorkoutSetInput & { fromPrevious?: boolean };
  onUpdate: (update: SetUpdate) => void;
  timeProps: InputHTMLAttributes<HTMLInputElement>;
  onTimeRefused: (refused: boolean) => void;
  /** What is wrong with the time, right above it. */
  problem: ReactNode;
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
      {problem}
      <CardioSetFields
        exercise={exercise}
        item={item}
        onUpdate={onUpdate}
        timeProps={timeProps}
        onTimeRefused={onTimeRefused}
        effort={effort}
      />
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
