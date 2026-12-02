// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from './api';
import { FreshStartSetting } from './FreshStartSetting';
import { freshStartsOf, latestFreshStart, type FreshStartKind } from './freshStartView';
import { TrainingBlocksProvider } from './TrainingBlocksProvider';
import { recordBadgeLabel, recordScopeLabel } from './recordScope';
import { blockDay, freshStartOn } from './trainingBlocks';
import type { TrainingBlocks } from './types';
import { localDate } from './utils';

vi.mock('./api', async (importOriginal) => {
  const original = await importOriginal<typeof import('./api')>();
  return {
    ...original,
    api: {
      ...original.api,
      trainingBlocks: {
        ...original.api.trainingBlocks,
        get: vi.fn(),
        addFreshStart: vi.fn(),
        removeFreshStart: vi.fn(),
      },
    },
  };
});

let root: Root;
let container: HTMLDivElement;
let saved: TrainingBlocks;

const group = (kind: FreshStartKind) =>
  container.querySelector<HTMLElement>(`.fresh-start-group.is-${kind}`)!;
const rows = (kind: FreshStartKind = 'training') =>
  [...group(kind).querySelectorAll('.fresh-start-list li')].map((row) => row.textContent);
const dateInput = (kind: FreshStartKind = 'training') =>
  group(kind).querySelector<HTMLInputElement>('.fresh-start-add input')!;
const add = (kind: FreshStartKind = 'training') =>
  group(kind).querySelector<HTMLFormElement>('.fresh-start-add')!;
const alertText = () => container.querySelector('[role="alert"]')?.textContent ?? null;
const listKey = (kind: FreshStartKind = 'training') =>
  kind === 'body' ? 'body_fresh_starts' : 'fresh_starts';

async function typeDate(value: string, kind: FreshStartKind = 'training') {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  await act(async () => {
    setValue.call(dateInput(kind), value);
    dateInput(kind).dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  saved = { blocks: [], fresh_starts: [] };
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  vi.mocked(api.trainingBlocks.get).mockImplementation(async () => saved);
  vi.mocked(api.trainingBlocks.addFreshStart).mockImplementation(async (value, kind) => {
    const key = listKey(kind);
    saved = { ...saved, [key]: [...(saved[key] ?? []), value].sort() };
    return saved;
  });
  vi.mocked(api.trainingBlocks.removeFreshStart).mockImplementation(async (value, kind) => {
    const key = listKey(kind);
    saved = { ...saved, [key]: saved[key]!.filter((item) => item !== value) };
    return saved;
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

async function render() {
  await act(async () =>
    root.render(
      <TrainingBlocksProvider>
        <FreshStartSetting />
      </TrainingBlocksProvider>,
    ),
  );
}

it('adds fresh starts newest first and removes them', async () => {
  await render();
  expect(rows()).toEqual([]);
  expect(dateInput().value).toBe(localDate());
  expect(dateInput().max).toBe(localDate());

  await act(async () => add().requestSubmit());
  expect(api.trainingBlocks.addFreshStart).toHaveBeenLastCalledWith(localDate(), 'training');
  await typeDate('2026-01-05');
  await act(async () => add().requestSubmit());
  expect(api.trainingBlocks.addFreshStart).toHaveBeenLastCalledWith('2026-01-05', 'training');
  expect(rows()).toEqual([`${blockDay(localDate(), true)}Current`, '5 Jan 2026']);

  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[aria-label="Remove training fresh start on 5 Jan 2026"]')!
      .click(),
  );
  expect(api.trainingBlocks.removeFreshStart).toHaveBeenLastCalledWith('2026-01-05', 'training');
  expect(rows()).toEqual([`${blockDay(localDate(), true)}Current`]);
});

it('keeps body fresh starts apart from training fresh starts', async () => {
  saved = { blocks: [], fresh_starts: ['2026-01-05'], body_fresh_starts: [] };
  await render();
  expect(rows('body')).toEqual([]);
  // The same day can start both, each in its own list.
  await typeDate('2026-01-05', 'body');
  await act(async () => add('body').requestSubmit());
  expect(api.trainingBlocks.addFreshStart).toHaveBeenLastCalledWith('2026-01-05', 'body');
  expect(rows('body')).toEqual(['5 Jan 2026Current']);
  expect(rows('training')).toEqual(['5 Jan 2026Current']);

  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[aria-label="Remove body fresh start on 5 Jan 2026"]')!
      .click(),
  );
  expect(api.trainingBlocks.removeFreshStart).toHaveBeenLastCalledWith('2026-01-05', 'body');
  expect(rows('body')).toEqual([]);
  expect(saved.fresh_starts).toEqual(['2026-01-05']);
});

it('folds each kind to its current fresh start until opened', async () => {
  saved = { blocks: [], fresh_starts: ['2026-01-05', '2026-03-01'], body_fresh_starts: [] };
  await render();
  const toggle = (kind: FreshStartKind) =>
    group(kind).querySelector<HTMLButtonElement>('.collapsible-toggle')!;
  for (const kind of ['training', 'body'] as const) {
    expect(group(kind).classList).toContain('is-collapsed');
    expect(toggle(kind).getAttribute('aria-expanded')).toBe('false');
  }
  expect(toggle('training').textContent).toBe('Training1 Mar 2026');
  expect(toggle('body').textContent).toBe('BodyNone');

  await act(async () => toggle('body').click());
  expect(group('body').classList).not.toContain('is-collapsed');
  expect(group('training').classList).toContain('is-collapsed');

  // Saving a new latest date updates the folded summary.
  await typeDate('2026-02-01', 'body');
  await act(async () => add('body').requestSubmit());
  expect(toggle('body').textContent).toBe('Body1 Feb 2026');
});

it('opens body graphs at body fresh starts and exercise graphs at training ones', () => {
  const config = { blocks: [], fresh_starts: ['2026-03-01'], body_fresh_starts: ['2026-05-01'] };
  expect(latestFreshStart(freshStartsOf(config, 'training'), '2026-06-01')).toBe('2026-03-01');
  expect(latestFreshStart(freshStartsOf(config, 'body'), '2026-06-01')).toBe('2026-05-01');
  // Older servers send no body fresh starts.
  expect(freshStartsOf({ fresh_starts: ['2026-03-01'] }, 'body')).toEqual([]);
});

it('refuses a repeated date and shows failed saves beside the setting', async () => {
  saved = { blocks: [], fresh_starts: ['2026-01-05'] };
  await render();
  await typeDate('2026-01-05');
  await act(async () => add().requestSubmit());
  expect(api.trainingBlocks.addFreshStart).not.toHaveBeenCalled();
  expect(alertText()).toBe('A fresh start already begins on that date.');

  vi.mocked(api.trainingBlocks.addFreshStart).mockRejectedValueOnce(new Error('Offline.'));
  await typeDate('2026-02-01');
  expect(alertText()).toBeNull();
  await act(async () => add().requestSubmit());
  expect(alertText()).toBe('Could not add the fresh start. Offline.');
  expect(rows()).toEqual(['5 Jan 2026Current']);
});

it('finds the fresh start a day belongs to', () => {
  const starts = ['2026-03-01', '2026-06-01'];
  expect(freshStartOn(starts, '2026-02-28')).toBeNull();
  expect(freshStartOn(starts, '2026-03-01')).toEqual({ start: '2026-03-01', end: '2026-06-01' });
  expect(freshStartOn(starts, '2026-07-01')).toEqual({ start: '2026-06-01', end: null });
  expect(freshStartOn([], '2026-07-01')).toBeNull();
});

it('names records by scope, treating unscoped records as all-time', () => {
  expect(recordScopeLabel({})).toBe('All-time');
  expect(recordScopeLabel({ scope: 'fresh_start' })).toBe('Fresh start');
  expect(recordScopeLabel({ scope: 'block' })).toBe('Block');
  expect(recordBadgeLabel([{ scope: 'block' }, { scope: 'fresh_start' }])).toBe('Fresh start PR');
  expect(recordBadgeLabel([{ scope: 'block' }, { scope: 'all_time' }])).toBe('All-time PR');
  expect(recordBadgeLabel([{ scope: 'block' }])).toBe('Block PR');
});
