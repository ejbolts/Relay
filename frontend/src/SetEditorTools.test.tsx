// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SetEditorTools } from './SetEditorTools';
import type { WeightStepsPlace } from './weightSteps';

let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function Set({ place, opened }: { place: WeightStepsPlace; opened: number | null }) {
  const [weightKg, setWeightKg] = useState(opened);
  return (
    <>
      <output>{weightKg}</output>
      <SetEditorTools
        setName="set 2"
        weightKg={weightKg}
        unit="kg"
        stepsPlace={place}
        onWeightChange={setWeightKg}
        rest={<select aria-label="Rest time for set 2" />}
        onDelete={() => {}}
      />
    </>
  );
}
const show = (place: WeightStepsPlace, opened: number | null = 80) =>
  act(async () => root.render(<Set place={place} opened={opened} />));
const labels = () =>
  [...container.querySelectorAll('button, select')].map((item) => item.getAttribute('aria-label'));
const press = (label: string) =>
  act(async () => container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!.click());

it('steps the weight up and down and names where each press leads', async () => {
  await show('instead-of-rest');
  expect(labels()).toEqual([
    'Take off 2.5 kg, to 77.5 kg, set 2',
    'Add 2.5 kg, to 82.5 kg, set 2',
    'Delete set 2',
  ]);
  await press('Add 2.5 kg, to 82.5 kg, set 2');
  await press('Add 2.5 kg, to 85 kg, set 2');
  expect(container.querySelector('output')?.textContent).toBe('85');
  await press('Take off 2.5 kg, to 82.5 kg, set 2');
  expect(container.querySelector('output')?.textContent).toBe('82.5');
});

it('stops at zero', async () => {
  await show('instead-of-rest', 1);
  await press('Take off 1 kg, to 0 kg, set 2');
  const down = container.querySelector<HTMLButtonElement>('[aria-label="Take off 2.5 kg, set 2"]');
  expect(down?.disabled).toBe(true);
  expect(container.querySelector('output')?.textContent).toBe('0');
});

it('keeps the layout it opened with until the set closes', async () => {
  await show('own-line');
  const before = labels();
  expect(before).toContain('Rest time for set 2');
  await show('instead-of-rest');
  expect(labels()).toEqual(before);
});

it('leaves a set without a weight as it was', async () => {
  await show('none', null);
  expect(labels()).toEqual(['Rest time for set 2', 'Delete set 2']);
});

it('keeps the weight field focused, so the keyboard stays open', async () => {
  await show('instead-of-rest');
  const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
  container.querySelector('.set-weight-step')!.dispatchEvent(press);
  expect(press.defaultPrevented).toBe(true);
});
