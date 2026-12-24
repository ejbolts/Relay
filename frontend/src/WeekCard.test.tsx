// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WeekCard } from './WeekCard';
import { parseWeekCardView, WEEK_CARD_VIEW_KEY } from './weekCard';

let root: Root;
let host: HTMLDivElement;
const render = (counts: string | null = '2 workouts · 1 cardio', streak = true) =>
  act(async () =>
    root.render(
      <WeekCard
        counts={counts}
        streak={streak ? '9-week streak' : null}
        week={<button type="button">Wednesday</button>}
        calendar={<button type="button">December</button>}
      />,
    ),
  );
/** The lines beside the title. */
const note = () =>
  [...host.querySelectorAll('.week-card-note > *')].map((line) => line.textContent);
const title = () => host.querySelector('h2')!.textContent;
const toggle = () => host.querySelector<HTMLButtonElement>('.week-card-switch')!;
/** What can be reached: a folded view stays drawn but out of the way. */
const reachable = () =>
  [...host.querySelectorAll('.week-card-panel:not([inert]) button')].map(
    (button) => button.textContent,
  );

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  window.localStorage.clear();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

it('turns the one card between this week and the calendar, and back', async () => {
  await render();
  expect(title()).toBe('This week');
  // A line each, so neither pushes the title onto a second one.
  expect(note()).toEqual(['2 workouts · 1 cardio', '9-week streak']);
  expect(reachable()).toEqual(['Wednesday']);
  // The calendar isn't drawn until it is first opened.
  expect(host.textContent).not.toContain('December');

  toggle().focus();
  await act(async () => toggle().click());
  expect(title()).toBe('Calendar');
  expect(reachable()).toEqual(['December']);
  expect(note()).toEqual(['Last 12 weeks']);
  // The same button turns it back, so focus never moves.
  expect(document.activeElement).toBe(toggle());
  expect(toggle().getAttribute('aria-label')).toBe('Show this week');

  await act(async () => toggle().click());
  expect(title()).toBe('This week');
  expect(reachable()).toEqual(['Wednesday']);
  expect(toggle().getAttribute('aria-label')).toBe('Show calendar');
  expect(host.querySelectorAll('section')).toHaveLength(1);
});

it('keeps to the title when there is nothing to say', async () => {
  await render(null);
  expect(note()).toEqual(['9-week streak']);
  await render('0 workouts', false);
  expect(note()).toEqual(['0 workouts']);
  await render(null, false);
  expect(host.querySelector('.week-card-note')).toBeNull();
});

it('opens on the view last chosen on this device', async () => {
  await render();
  await act(async () => toggle().click());
  expect(window.localStorage.getItem(WEEK_CARD_VIEW_KEY)).toBe('calendar');
  await act(async () => root.unmount());
  root = createRoot(host);
  await render();
  expect(title()).toBe('Calendar');
  expect(reachable()).toEqual(['December']);
  // Anything unreadable falls back to this week.
  expect(parseWeekCardView('month')).toBe('week');
  expect(parseWeekCardView(null)).toBe('week');
});
