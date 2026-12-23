// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from './api';
import { MachineFilterPicker } from './MachineHistoryFilter';
import type { MachinePhotoUsage } from './types';

let container: HTMLDivElement;
let root: Root;
const onSelect = vi.fn();

function machine(caption: string, exerciseName: string): MachinePhotoUsage {
  return {
    id: caption,
    exercise_id: `id-${exerciseName}`,
    caption,
    thumbnail_url: '/sample.jpg',
    full_url: '/sample.jpg',
    width: 1,
    height: 1,
    created_at: '2026-01-01T00:00:00Z',
    exercise_name: exerciseName,
    workout_count: 1,
    last_used_date: '2026-10-12',
  };
}
const machines = [
  machine('Travel press', 'Leg Press'),
  machine('Cybex tower', 'Lat Pulldown'),
  machine('Hammer row', 'Row'),
  machine('Hammer tower', 'Lat Pulldown'),
  machine('Old press', 'Leg Press'),
  machine('Matrix tower', 'Lat Pulldown'),
  machine('Garage tower', 'Lat Pulldown'),
];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  onSelect.mockReset();
  vi.restoreAllMocks();
});

async function open(items: MachinePhotoUsage[]) {
  vi.spyOn(api, 'listAllMachinePhotos').mockResolvedValue(items);
  await act(async () =>
    root.render(<MachineFilterPicker today="2026-10-16" onSelect={onSelect} onClose={vi.fn()} />),
  );
}
const chips = () => [
  ...document.querySelectorAll<HTMLButtonElement>('[role="group"][aria-label="Exercise"] button'),
];
const chip = (name: string) =>
  chips().find((item) => item.getAttribute('aria-label')?.startsWith(`${name},`))!;
const pressed = () =>
  chips()
    .filter((item) => item.getAttribute('aria-pressed') === 'true')
    .map((item) => item.getAttribute('aria-label'));
const listed = () =>
  [...document.querySelectorAll('.machine-filter-list strong')].map((item) => item.textContent);
const click = (element: HTMLElement) => act(async () => element.click());
async function search(value: string) {
  const input = document.querySelector<HTMLInputElement>('[aria-label="Search machines"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

it('narrows the list to one exercise, and back with a second tap or All', async () => {
  await open(machines);
  expect(chips().map((item) => item.textContent)).toEqual([
    'All7',
    'Lat Pulldown4',
    'Leg Press2',
    'Row1',
  ]);
  expect(chip('Lat Pulldown').getAttribute('aria-label')).toBe('Lat Pulldown, 4 machines');
  expect(chip('Row').getAttribute('aria-label')).toBe('Row, 1 machine');
  expect(pressed()).toEqual(['All, 7 machines']);

  await click(chip('Leg Press'));
  expect(pressed()).toEqual(['Leg Press, 2 machines']);
  expect(listed()).toEqual(['Travel press', 'Old press']);
  await click(chip('Leg Press'));
  expect(pressed()).toEqual(['All, 7 machines']);
  expect(listed()).toHaveLength(7);

  await click(chip('Row'));
  await click(chip('All'));
  expect(listed()).toHaveLength(7);

  await click(chip('Row'));
  await click(document.querySelector<HTMLButtonElement>('.machine-filter-list button')!);
  expect(onSelect).toHaveBeenCalledWith({ photo: machines[2], exerciseName: 'Row' });
});

it('applies the search and the exercise together, with the chips unchanged', async () => {
  await open(machines);
  const before = chips().map((item) => item.textContent);
  await click(chip('Lat Pulldown'));
  await search('hammer');
  expect(listed()).toEqual(['Hammer tower']);
  expect(chips().map((item) => item.textContent)).toEqual(before);

  await search('travel');
  expect(document.querySelector('.machine-filter-message')?.textContent).toBe(
    'No Lat Pulldown machines match “travel”.',
  );
  await click(chip('All'));
  expect(listed()).toEqual(['Travel press']);
  await search('rower');
  expect(document.querySelector('.machine-filter-message')?.textContent).toBe(
    'No machines match “rower”.',
  );
});

it('shows the exercises without a search box when there are few machines', async () => {
  await open(machines.slice(0, 2));
  expect(chips()).toHaveLength(3);
  expect(document.querySelector('[aria-label="Search machines"]')).toBeNull();
});

it('has no exercises to choose from when every machine is for one', async () => {
  await open([machines[1], machines[3]]);
  expect(listed()).toHaveLength(2);
  expect(chips()).toHaveLength(0);
});
