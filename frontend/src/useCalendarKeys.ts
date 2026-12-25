import { useState, type FocusEvent, type KeyboardEvent } from 'react';
import { calendarDayForKey, calendarTabStop, type DrawnDays } from './calendarKeys';

function dayOf(target: EventTarget): string | null {
  return target instanceof HTMLElement ? (target.dataset.date ?? null) : null;
}

/**
 * Makes the day buttons (`data-date`) inside one element a single Tab stop, `tabStop`, that the
 * arrow keys and friends move over. Give that day `tabIndex` 0, the others -1, and the element
 * the two handlers. Focus moves straight to the next button, so a key press draws no month again
 * beyond the ones whose Tab stop came or went.
 */
export function useCalendarKeys({
  drawn,
  today,
  selectedDate,
  weekStartDay,
  onMove,
}: {
  drawn: DrawnDays;
  today: string;
  selectedDate: string | null;
  weekStartDay: number;
  /** Called with the day a key moved to, or stayed on at the end of the drawn days. */
  onMove?: (day: HTMLElement) => void;
}) {
  const [visited, setVisited] = useState<string | null>(null);
  return {
    tabStop: calendarTabStop([visited, selectedDate, today], drawn),
    onFocus: (event: FocusEvent<HTMLElement>) => {
      const date = dayOf(event.target);
      if (date) setVisited(date);
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const date = dayOf(event.target);
      const next = date && calendarDayForKey(event.key, date, weekStartDay, drawn);
      if (!next) return;
      event.preventDefault();
      const day = event.currentTarget.querySelector<HTMLElement>(`[data-date="${next}"]`);
      if (!day) return;
      day.focus({ preventScroll: true });
      onMove?.(day);
    },
  };
}
