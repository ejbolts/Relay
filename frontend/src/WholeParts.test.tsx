// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import { WholeParts } from './WholeParts';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function render(text: string) {
  const host = document.createElement('div');
  const root = createRoot(host);
  await act(async () => root.render(<WholeParts text={text} />));
  return host;
}

it('keeps each fact whole, with its dot, and reads the same as before', async () => {
  const host = await render('Yesterday · 6:15 PM · 17 sets');
  expect(host.textContent).toBe('Yesterday · 6:15 PM · 17 sets');
  expect([...host.querySelectorAll('.whole-part')].map((part) => part.textContent)).toEqual([
    'Yesterday ·',
    '6:15 PM ·',
    '17 sets',
  ]);
});

it('shows a single fact without a dot', async () => {
  const host = await render('Week 3 of 8');
  expect(host.textContent).toBe('Week 3 of 8');
  expect(host.querySelector('.whole-part-dot')).toBeNull();
});
