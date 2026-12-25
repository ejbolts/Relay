import { useEffect, useId, useState, type CSSProperties, type RefObject } from 'react';
import { api } from './api';
import { RoutinePanel } from './RoutinePanel';
import { useUserSession } from './userContext';
import { Icon } from './Icon';
import { WorkoutCalendar } from './WorkoutCalendar';
import { splitCalendarMonths } from './splitCalendar';
import { addDays, parseLocalDate, shortDate } from './trainingSummary';
import {
  activeSplitId,
  needsSplitProgress,
  splitPreviewDayLabel,
  withSplitProgress,
} from './splitEditing';
import {
  followsWorkouts,
  splitPreview,
  splitPreviewLabel,
  type SplitPreviewDay,
} from './trainingSplit';
import { dayStripes } from './dayColors';
import type { TrainingSplit } from './types';
import { localDate } from './utils';
import type { LeaveGuard } from './WorkoutEditGuard';
import { useWorkoutTypes } from './workoutTypesContext';
import './trainingSplit.css';

export function TrainingSplitEditor({
  onSaved,
  initialRoutineId,
  editActive,
  onEditedActive,
  leaveGuard,
}: {
  onSaved: (split: TrainingSplit) => Promise<void>;
  initialRoutineId?: string;
  /** Opens straight on the active split's editor; see `RoutinePanel`. */
  editActive?: boolean;
  onEditedActive?: (message: string | null, next?: () => void) => void;
  leaveGuard?: RefObject<LeaveGuard | null>;
}) {
  const [split, setSplit] = useState<TrainingSplit | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const { user } = useUserSession();
  useEffect(() => {
    let live = true;
    api.getTrainingSplit().then(
      (saved) => {
        if (live) {
          setSplit(saved);
          setLoaded(true);
          setError(null);
        }
      },
      (reason) => {
        if (live)
          setError(reason instanceof Error ? reason.message : 'Could not load your splits.');
      },
    );
    return () => {
      live = false;
    };
  }, [attempt]);
  return (
    <section className="split-manager" aria-label="Your splits">
      {error ? (
        <div className="split-load-error" role="alert">
          {error}
          <button
            type="button"
            className="pulse-button block"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Try again
          </button>
        </div>
      ) : !loaded ? (
        <p role="status">Loading splits...</p>
      ) : (
        <RoutinePanel
          ownerId={user?.id ?? 'my-splits'}
          own
          embedded
          heading="My splits"
          trainingSplit={split}
          initialOpenId={initialRoutineId}
          activeId={activeSplitId(split)}
          editActive={editActive}
          onEditedActive={onEditedActive}
          leaveGuard={leaveGuard}
          renderPreview={(current) => (
            <SplitPreview
              key={`${current.routine_id}:${current.start_date}:${current.progression}`}
              split={current}
            />
          )}
          onUsed={(updated) => {
            setSplit(updated);
            void onSaved(updated);
            // Saved routines return no progress or skip, so ask the server. Only those are
            // taken, and only while the same schedule is still shown.
            if (needsSplitProgress(updated))
              void api.getTrainingSplit().then(
                (fresh) => setSplit((shown) => withSplitProgress(shown, fresh)),
                () => undefined,
              );
          }}
        />
      )}
    </section>
  );
}

export function SplitPreview({ split }: { split: TrainingSplit }) {
  const headingId = useId();
  const [calendarView, setCalendarView] = useState(false);
  const [previewWeek, setPreviewWeek] = useState(0);
  const { types } = useWorkoutTypes();
  // A mixed day lists each of its types' colours; rest and unstarted days have none.
  const coloursFor = (ids: string[]) =>
    ids.map((id) => types.find((t) => t.id === id)?.color ?? 'var(--p-muted)');
  const colourFor = (ids: string[]) =>
    ids.length ? dayStripes(coloursFor(ids), 'to right') : 'var(--p-muted)';
  const labelFor = ({ typeId, typeIds }: SplitPreviewDay) =>
    splitPreviewDayLabel(types, typeId, typeIds);
  const today = localDate();
  const firstDay = followsWorkouts(split)
    ? (split.next_date ?? split.start_date)
    : split.start_date;
  const previewStart = addDays(firstDay > today ? firstDay : today, previewWeek * 7);
  const preview = splitPreview(split, previewStart);
  const months = calendarView ? splitCalendarMonths(split, today) : [];
  const plannedDays = months.flatMap((month) =>
    month.days.map((day) => ({
      date: day.date,
      label: labelFor(day),
      colors: day.typeId === undefined ? [] : coloursFor(day.typeIds),
    })),
  );
  const monthLabel = (date: string) =>
    parseLocalDate(date).toLocaleDateString('en-AU', { month: 'short', year: 'numeric' });
  return (
    <section aria-labelledby={headingId}>
      <div className="split-section-heading split-preview-heading">
        <h2 id={headingId} className={calendarView ? 'sr-only' : undefined}>
          {calendarView ? 'Split calendar' : 'Next 7 days'}
        </h2>
        <span className="split-preview-controls">
          <button
            type="button"
            className="split-icon-button split-calendar-toggle"
            aria-label="Two-month calendar"
            title={calendarView ? 'Show next 7 days' : 'Show two-month calendar'}
            aria-pressed={calendarView}
            onClick={() => setCalendarView((current) => !current)}
          >
            <Icon name="calendar" />
          </button>
          {!calendarView && (
            <button
              type="button"
              className="split-icon-button"
              aria-label="Previous preview week"
              disabled={previewWeek === 0}
              onClick={() => setPreviewWeek((week) => Math.max(0, week - 1))}
            >
              <Icon name="chevron-left" />
            </button>
          )}
          <span>
            {calendarView
              ? `${monthLabel(months[0].first)} – ${monthLabel(months[1].first)}`
              : `${shortDate(previewStart)} – ${shortDate(addDays(previewStart, 6))}`}
          </span>
          {!calendarView && (
            <button
              type="button"
              className="split-icon-button"
              aria-label="Next preview week"
              onClick={() => setPreviewWeek((week) => week + 1)}
            >
              <Icon name="chevron-right" />
            </button>
          )}
        </span>
      </div>
      {calendarView ? (
        <div className="calendar-panel">
          <WorkoutCalendar preview={{ from: months[0].first, days: plannedDays }} />
        </div>
      ) : (
        <ol className="split-preview">
          {preview.map((day) => (
            <li
              key={day.date}
              style={{ '--split-type-colour': colourFor(day.typeIds) } as CSSProperties}
              aria-label={`${parseLocalDate(day.date).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' })}: ${labelFor(day)}`}
            >
              <span>
                {parseLocalDate(day.date).toLocaleDateString('en-AU', { weekday: 'short' })}
              </span>
              <b>{parseLocalDate(day.date).getDate()}</b>
              <i aria-hidden="true" />
              <strong title={labelFor(day)}>
                {splitPreviewLabel(splitPreviewDayLabel(types, day.typeId))}
                {day.typeIds.length > 1 && <small>+{day.typeIds.length - 1}</small>}
              </strong>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
