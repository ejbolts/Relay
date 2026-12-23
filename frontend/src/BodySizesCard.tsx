import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { HISTORY_PAGE_SIZE } from './appShared';
import { BodyFigure } from './BodyFigure';
import { FIGURE_HALF_WIDTH, FIGURE_HEIGHT } from './bodyFigureLayout';
import { readBodySizes, rememberBodySizes, shownBodySizes } from './bodyScreenData';
import {
  loadBodyFigure,
  loadDeclinedSex,
  saveBodyFigure,
  saveDeclinedSex,
} from './bodyFigurePreference';
import type { BodyFigureKind } from './bodyFigureShapes';
import { BODY_SIZE_FIELDS, type BodySizeField, type BodySizeLog } from './bodySizes';
import {
  bodyFigureValues,
  bodySizeChangeText,
  bodySizeChanges,
  bodySizeDraft,
  bodySizeEditText,
  bodySizeHistory,
  bodySizeLastValue,
  bodySizeShown,
  bodySizeSummary,
  bodySizeUnit,
  bodySizesPayload,
  figureEntry,
  formatBodySize,
  withBodySizeLog,
  type BodySizeDraft,
} from './bodySizeEntries';
import { Icon } from './Icon';
import { PaginationControls } from './PaginationControls';
import { PopupDialog } from './PopupDialog';
import { usePullRefresh } from './pullToRefresh';
import { SEX_LABELS } from './profileDisplay';
import './profileSex.css';
import type { Sex } from './types';
import { useWeightUnit } from './trainingPreferencesContext';
import { useUserSession } from './userContext';
import { localDate } from './utils';
import './bodySizes.css';

const shortDate = (date: string) =>
  new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${date}T12:00:00`));
const dayAndMonth = (date: string) =>
  new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(
    new Date(`${date}T12:00:00`),
  );

export function BodySizesCard({ dataRevision = null }: { dataRevision?: string | null }) {
  const weightUnit = useWeightUnit();
  const size = bodySizeUnit(weightUnit);
  const unit = size.unit;
  const editText = (cm: number) => bodySizeEditText(cm, size);
  // Read ahead at opening (or saved on this device), so the card opens at its full size.
  const [logs, setLogs] = useState<BodySizeLog[] | null>(
    () => shownBodySizes(dataRevision) ?? null,
  );
  /** Changes the list here, keeping it as the latest copy so a later visit opens with it. */
  const changeLogs = (change: (items: BodySizeLog[] | null) => BodySizeLog[]) =>
    setLogs((items) => {
      const next = change(items);
      rememberBodySizes(next);
      return next;
    });
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(localDate());
  const [draft, setDraft] = useState<BodySizeDraft>({} as BodySizeDraft);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const historyRef = useRef<HTMLDetailsElement>(null);
  const [historyPart, setHistoryPart] = useState<BodySizeField | 'all'>('all');
  const [retry, setRetry] = useState(0);
  // The entry drawn on the figure: the latest one until another is stepped to or saved.
  const [shownDate, setShownDate] = useState<string | null>(null);
  const session = useUserSession();
  const user = session.user;
  const userId = user?.id ?? null;
  const [chosenFigure, setFigure] = useState<BodyFigureKind>(() => loadBodyFigure(userId));
  // The sex set on the profile decides the outline; the choice is only offered until it is set.
  const profileSex = user?.sex ?? null;
  const figure = profileSex ?? chosenFigure;
  // Saving a measurement before the profile has a sex offers to save the outline it was drawn on
  // as the account's sex. Looking at either outline asks nothing, and nor does one turned down.
  const [measured, setMeasured] = useState(false);
  const [declinedSex, setDeclinedSex] = useState(() => loadDeclinedSex(userId));
  const offeredSex: Sex | null =
    measured && user && !profileSex && figure !== declinedSex ? figure : null;
  const [savingSex, setSavingSex] = useState(false);
  const [sexError, setSexError] = useState<string | null>(null);
  // The measurement being typed straight onto the figure, and why it was not accepted.
  const [inlineField, setInlineField] = useState<BodySizeField | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  // Each save replaces a whole day, so saves run one after another and a later one cannot undo
  // an earlier change.
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  // The measurement tapped on the figure, so the form opens on that field.
  const [focusField, setFocusField] = useState<BodySizeField | null>(null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!editing || !focusField) return;
    const field = form.current?.elements.namedItem(focusField);
    if (field instanceof HTMLInputElement) {
      field.focus();
      field.select();
    }
  }, [editing, focusField]);

  const readLogs = useCallback(
    (current: () => boolean, force = false) =>
      readBodySizes(dataRevision, force).then(
        (items) => {
          if (!current()) return;
          setLogs(items);
          setError(null);
        },
        (reason) => {
          if (current())
            setError(reason instanceof Error ? reason.message : 'Could not load measurements.');
        },
      ),
    [dataRevision],
  );

  useEffect(() => {
    let cancelled = false;
    // Retry asks the server again rather than reusing an answer for this revision.
    void readLogs(() => !cancelled, retry > 0);
    return () => {
      cancelled = true;
    };
  }, [retry, readLogs]);

  // Measurements are kept with the account's settings, outside the training data a pull reads.
  usePullRefresh(() => readLogs(() => true, true));

  function chooseDate(nextDate: string) {
    setDate(nextDate);
    setDraft(bodySizeDraft(logs, nextDate, size));
    setError(null);
  }

  function queueSave(payload: BodySizeLog) {
    const result = saveQueue.current.then(() => api.saveBodySizes(payload));
    saveQueue.current = result.catch(() => undefined);
    return result;
  }

  /**
   * Saves one measurement typed on the figure into today's entry, starting it if needed, so an
   * earlier entry is only changed through Edit.
   */
  function saveOnFigure(field: BodySizeField, typed: string): boolean {
    const day = localDate();
    const result = figureEntry({
      logs,
      day,
      field,
      typed,
      shownCm: figureValues[field],
      size,
    });
    if (result.kind === 'unchanged') {
      setInlineField(null);
      setInlineError(null);
      return true;
    }
    if (result.kind === 'invalid') {
      setInlineError(result.error);
      return false;
    }
    const next = result.entry;
    changeLogs((items) => withBodySizeLog(items, next));
    setShownDate(day);
    setInlineField(null);
    setInlineError(null);
    queueSave(next).then(
      () => setMeasured(true),
      (reason) => {
        setInlineError(reason instanceof Error ? reason.message : 'Could not save measurement.');
        // Reload, so the figure shows what is actually stored.
        setRetry((count) => count + 1);
      },
    );
    return true;
  }

  async function save() {
    // Starts from the stored entry, so a part no longer offered here (ankle) is kept.
    const stored = logs?.find((row) => row.measurement_date === date);
    const checked = bodySizesPayload(stored, date, draft, size);
    if (checked.error !== null) {
      setError(checked.error);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await queueSave(checked.payload);
      changeLogs((items) => withBodySizeLog(items, saved));
      setShownDate(saved.measurement_date);
      setEditing(false);
      setMeasured(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save measurements.');
    } finally {
      setSaving(false);
    }
  }

  function keepSexUnset() {
    setMeasured(false);
    setSexError(null);
    setDeclinedSex(figure);
    saveDeclinedSex(userId, figure);
  }

  async function saveSex() {
    if (!offeredSex) return;
    setSavingSex(true);
    setSexError(null);
    try {
      session.updateUser(await api.updateProfile({ sex: offeredSex }));
      setMeasured(false);
    } catch (reason) {
      setSexError(reason instanceof Error ? reason.message : 'Could not save your sex.');
    } finally {
      setSavingSex(false);
    }
  }

  async function remove() {
    if (!deleting) return;
    setSaving(true);
    setError(null);
    try {
      await api.deleteBodySizes(deleting);
      changeLogs((items) => items?.filter((row) => row.measurement_date !== deleting) ?? []);
      setDeleting(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not delete measurements.');
    } finally {
      setSaving(false);
    }
  }

  const shownIndex = Math.max(0, logs?.findIndex((row) => row.measurement_date === shownDate) ?? 0);
  const shown = logs?.[shownIndex];
  const previous = logs?.[shownIndex + 1];
  // The figure shows the shown entry's values, and for parts it lacks, the latest earlier value,
  // muted, so it stays complete without copying old values into the entry.
  const { values: figureValues, carried } = bodyFigureValues(logs, shownIndex);
  const history = bodySizeHistory(logs, historyPart);
  const historyPages = Math.max(1, Math.ceil(history.length / HISTORY_PAGE_SIZE));
  const currentHistoryPage = Math.min(historyPage, historyPages);
  const firstRow = (currentHistoryPage - 1) * HISTORY_PAGE_SIZE;
  const partLabel = BODY_SIZE_FIELDS.find(([key]) => key === historyPart)?.[1];
  const format = (cm: number) => formatBodySize(cm, size);
  const changeFromPrevious = (index: number) =>
    bodySizeChangeText(history, index, historyPart, size);
  const display = (cm: number) => bodySizeShown(cm, size);
  const shownDay = shown?.measurement_date ?? localDate();
  const changes = bodySizeChanges(shown, previous, size);
  /** The most recent measurement of a part before the dialog's date, as a hint to type over. */
  const lastValue = (key: BodySizeField) => bodySizeLastValue(logs, date, key, size);
  const open = (day: string, field: BodySizeField | null = null) => {
    chooseDate(day);
    setFocusField(field);
    setEditing(true);
  };

  return (
    <section className="pulse-card body-sizes-card" aria-label="Body measurements">
      <header className="pulse-card-header">
        <h2>Body measurements</h2>
        <button
          type="button"
          className="body-sizes-add pulse-button tonal small"
          disabled={logs === null}
          onClick={() => open(localDate())}
        >
          Log measurements
        </button>
      </header>
      {error && !editing && !deleting && (
        <p role="alert" className="inline-error">
          {error}
          <button
            type="button"
            className="pulse-button link small"
            onClick={() => setRetry((count) => count + 1)}
          >
            Retry
          </button>
        </p>
      )}
      {logs === null ? (
        error ? (
          <p className="body-sizes-empty">Measurements unavailable</p>
        ) : (
          // Holds the figure's space, so the cards below stay put when the measurements arrive.
          <div className="body-sizes-loading" aria-busy="true">
            <p className="body-sizes-stepper body-sizes-loading-label">Loading measurements…</p>
            <div className="body-figure-frame">
              <div
                className="body-sizes-loading-figure"
                style={{ aspectRatio: `${FIGURE_HALF_WIDTH * 2} / ${FIGURE_HEIGHT}` }}
              />
            </div>
          </div>
        )
      ) : (
        <>
          <div className="body-sizes-stepper">
            {logs.length > 1 && (
              <button
                type="button"
                aria-label="Earlier measurements"
                disabled={!previous}
                onClick={() => previous && setShownDate(previous.measurement_date)}
              >
                <Icon name="chevron-left" />
              </button>
            )}
            <time dateTime={shownDay}>{shortDate(shownDay)}</time>
            {logs.length > 1 && (
              <button
                type="button"
                aria-label="Later measurements"
                disabled={shownIndex === 0}
                onClick={() => setShownDate(logs[shownIndex - 1].measurement_date)}
              >
                <Icon name="chevron-right" />
              </button>
            )}
          </div>
          <BodyFigure
            kind={figure}
            unit={unit}
            onPick={(field) => {
              setInlineError(null);
              setInlineField(field);
            }}
            editing={inlineField}
            editValue={
              inlineField && figureValues[inlineField] != null
                ? editText(figureValues[inlineField]!)
                : ''
            }
            invalid={inlineError !== null && inlineField !== null}
            onCommit={saveOnFigure}
            onCancel={() => {
              setInlineField(null);
              setInlineError(null);
            }}
            values={Object.fromEntries(
              Object.entries(figureValues).map(([key, cm]) => [key, String(display(cm))]),
            )}
            carried={carried}
          />
          {inlineError && (
            <p id="body-figure-error" role="alert" className="inline-error body-figure-error">
              {inlineError}
            </p>
          )}
          {profileSex ? (
            <p className="body-sizes-figure-locked">
              <Icon name={profileSex} />
              {SEX_LABELS[profileSex]}
              <Icon name="lock" />
              <span className="sr-only">, set on your profile</span>
            </p>
          ) : (
            <div
              className="segmented-control compact body-sizes-figure-kind"
              role="radiogroup"
              aria-label="Body outline"
            >
              {(
                [
                  ['male', 'Male'],
                  ['female', 'Female'],
                ] as const
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  role="radio"
                  aria-checked={figure === kind}
                  className={figure === kind ? 'active' : ''}
                  onClick={() => {
                    setFigure(kind);
                    saveBodyFigure(userId, kind);
                    setMeasured(false);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {shown && (
            <>
              {changes.length > 0 && previous && (
                <div className="body-sizes-changes">
                  <h3>Changed since {dayAndMonth(previous.measurement_date)}</h3>
                  <ul>
                    {changes.map(({ key, label, change }) => (
                      <li
                        key={key}
                        aria-label={`${label} ${change > 0 ? 'up' : 'down'} ${Math.abs(change)} ${unit}`}
                      >
                        {label}
                        <b>
                          {change > 0 ? '↑' : '↓'} {Math.abs(change)}
                        </b>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="body-sizes-entry-actions">
                <button
                  type="button"
                  className="pulse-button secondary small"
                  onClick={() => open(shown.measurement_date)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="pulse-button danger-soft small"
                  onClick={() => {
                    setError(null);
                    setDeleting(shown.measurement_date);
                  }}
                >
                  Delete
                </button>
              </div>
              <details className="body-sizes-history" ref={historyRef}>
                <summary>
                  Measurement history <span>{history.length}</span>
                </summary>
                <label className="body-sizes-history-filter">
                  Body part
                  <select
                    value={historyPart}
                    onChange={(event) => {
                      setHistoryPart(event.target.value as BodySizeField | 'all');
                      setHistoryPage(1);
                    }}
                  >
                    <option value="all">All measurements</option>
                    {BODY_SIZE_FIELDS.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                {history.length === 0 && <p>No {partLabel?.toLowerCase()} measurements yet.</p>}
                {history.slice(firstRow, firstRow + HISTORY_PAGE_SIZE).map((row, index) => (
                  <article key={row.measurement_date}>
                    <div className="body-sizes-history-heading">
                      <time dateTime={row.measurement_date}>{shortDate(row.measurement_date)}</time>
                      <div>
                        <button
                          type="button"
                          className="pulse-button secondary small"
                          aria-label={`Edit measurements ${row.measurement_date}`}
                          onClick={() => open(row.measurement_date)}
                        >
                          Edit
                        </button>
                        {historyPart === 'all' && (
                          <button
                            type="button"
                            className="pulse-button danger-soft small"
                            aria-label={`Delete measurements ${row.measurement_date}`}
                            onClick={() => {
                              setError(null);
                              setDeleting(row.measurement_date);
                            }}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                    {historyPart !== 'all' ? (
                      <div className="body-sizes-part-value">
                        <strong>{format(row[historyPart]!)}</strong>
                        <span
                          aria-label={`Change from previous measurement: ${changeFromPrevious(firstRow + index)}`}
                        >
                          {changeFromPrevious(firstRow + index)}
                        </span>
                      </div>
                    ) : (
                      <p>{bodySizeSummary(row, size)}</p>
                    )}
                  </article>
                ))}
                <PaginationControls
                  currentPage={currentHistoryPage}
                  totalPages={historyPages}
                  onPageChange={setHistoryPage}
                  label="measurement history"
                  scrollTarget={historyRef}
                />
              </details>
            </>
          )}
        </>
      )}
      {editing && (
        <PopupDialog
          title="Log body measurements"
          className="body-sizes-popup"
          busy={saving}
          onClose={() => {
            setEditing(false);
            setError(null);
          }}
          actions={
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setEditing(false);
                  setError(null);
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="body-sizes-form"
                className="popup-primary-action"
                disabled={saving}
              >
                {saving
                  ? 'Saving…'
                  : logs?.some((row) => row.measurement_date === date)
                    ? 'Update measurements'
                    : 'Save measurements'}
              </button>
            </>
          }
        >
          <form
            ref={form}
            id="body-sizes-form"
            className="body-entry-form"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <label className="body-sizes-date-input">
              Date
              <input
                type="date"
                required
                disabled={saving}
                value={date}
                onChange={(event) => chooseDate(event.target.value)}
              />
            </label>
            <div className="body-entry-fields">
              {BODY_SIZE_FIELDS.map(([key, label]) => (
                <label key={key}>
                  {label} ({unit})
                  <input
                    type="number"
                    name={key}
                    disabled={saving}
                    step="any"
                    inputMode="decimal"
                    placeholder={lastValue(key)}
                    value={draft[key] ?? ''}
                    onChange={(event) =>
                      setDraft((current) => ({ ...current, [key]: event.target.value }))
                    }
                  />
                </label>
              ))}
            </div>
            {error && (
              <p role="alert" className="inline-error">
                {error}
              </p>
            )}
          </form>
        </PopupDialog>
      )}
      {offeredSex && (
        <PopupDialog
          title={`Save your sex as ${SEX_LABELS[offeredSex]}?`}
          className="profile-sex-confirm"
          size="compact"
          busy={savingSex}
          onClose={keepSexUnset}
          actions={
            <>
              <button type="button" disabled={savingSex} onClick={keepSexUnset}>
                Not now
              </button>
              <button
                type="button"
                className="popup-primary-action"
                disabled={savingSex}
                onClick={() => void saveSex()}
              >
                {savingSex ? 'Saving…' : 'Save'}
              </button>
            </>
          }
        >
          <p>
            It sets your body measurement outline. After you save, only an administrator can change
            it.
          </p>
          {sexError && (
            <p role="alert" className="inline-error">
              {sexError}
            </p>
          )}
        </PopupDialog>
      )}
      {deleting && (
        <PopupDialog
          title="Delete body measurements?"
          className="body-sizes-delete"
          size="compact"
          busy={saving}
          onClose={() => {
            setDeleting(null);
            setError(null);
          }}
          actions={
            <>
              <button
                type="button"
                autoFocus
                disabled={saving}
                onClick={() => {
                  setDeleting(null);
                  setError(null);
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="popup-primary-action is-danger"
                disabled={saving}
                onClick={() => void remove()}
              >
                {saving ? 'Deleting…' : 'Delete measurements'}
              </button>
            </>
          }
        >
          <p>Delete the measurements for {shortDate(deleting)}?</p>
          {error && (
            <p role="alert" className="inline-error">
              {error}
            </p>
          )}
        </PopupDialog>
      )}
    </section>
  );
}
