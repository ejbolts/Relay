// Home's This week card and its two views. Plain data and rules only: the web card and the native
// app's (mobile/) both use them.

export type WeekCardView = 'week' | 'calendar';

/** Where each device keeps the view last chosen, so Home opens on it again. */
export const WEEK_CARD_VIEW_KEY = 'gym-logger-week-card-view';

/** Each view's heading, and the button that turns the card over to the other one. */
export const WEEK_CARD_VIEWS: Record<
  WeekCardView,
  { title: string; switchTo: WeekCardView; switchLabel: string }
> = {
  week: { title: 'This week', switchTo: 'calendar', switchLabel: 'Show calendar' },
  calendar: { title: 'Calendar', switchTo: 'week', switchLabel: 'Show this week' },
};

/** Beside the heading: the week's own summary, or what the calendar's totals cover. */
export function weekCardNote(view: WeekCardView, summary: string | null): string | null {
  return view === 'week' ? summary : 'Last 12 weeks';
}

export function parseWeekCardView(value: unknown): WeekCardView {
  return value === 'calendar' ? 'calendar' : 'week';
}
