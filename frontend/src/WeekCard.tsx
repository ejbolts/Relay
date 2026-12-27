import { useId, useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import {
  parseWeekCardView,
  WEEK_CARD_VIEW_KEY,
  WEEK_CARD_VIEWS,
  weekCardNote,
  type WeekCardView,
} from './weekCard';

function loadView(): WeekCardView {
  try {
    return parseWeekCardView(window.localStorage.getItem(WEEK_CARD_VIEW_KEY));
  } catch {
    return 'week';
  }
}

function saveView(view: WeekCardView) {
  try {
    window.localStorage.setItem(WEEK_CARD_VIEW_KEY, view);
  } catch {
    // Home opens on this week next time if browser storage is unavailable.
  }
}

/**
 * Home's one card for training days: this week's strip, which the calendar button opens out into
 * the full training calendar, and back. One view folds away as the other unfolds.
 */
export function WeekCard({
  counts,
  streak,
  week,
  calendar,
}: {
  /** "2 workouts · 1 cardio", beside the week's title. */
  counts: string | null;
  /** "9-week streak", on a line of its own under the counts. */
  streak: string | null;
  week: ReactNode;
  calendar: ReactNode;
}) {
  const titleId = useId();
  const [view, setView] = useState(loadView);
  // The calendar is drawn once first opened, then kept so it reopens on the month last seen.
  const [opened, setOpened] = useState(view === 'calendar');
  const { title, switchTo, switchLabel } = WEEK_CARD_VIEWS[view];
  const note = weekCardNote(view, counts);
  const streakNote = view === 'week' ? streak : null;
  const panel = (id: WeekCardView, content: ReactNode) => (
    <div className={`week-card-panel${view === id ? ' is-open' : ''}`} inert={view !== id}>
      <div className="week-card-clip">{content}</div>
    </div>
  );
  return (
    <section className="pulse-card week-card calendar-panel" aria-labelledby={titleId}>
      <header className="pulse-card-header">
        <h2 id={titleId}>{title}</h2>
        <div className="week-card-actions">
          {(note || streakNote) && (
            <p className="week-card-note">
              {note && <span>{note}</span>}
              {streakNote && <b>{streakNote}</b>}
            </p>
          )}
          <button
            type="button"
            className="week-card-switch"
            aria-label={switchLabel}
            title={switchLabel}
            onClick={() => {
              setView(switchTo);
              saveView(switchTo);
              if (switchTo === 'calendar') setOpened(true);
            }}
          >
            <Icon name={switchTo} />
          </button>
        </div>
      </header>
      {panel('week', week)}
      {panel('calendar', opened && calendar)}
    </section>
  );
}
