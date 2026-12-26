// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SetRestControl } from './SetRestControl';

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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('compact rest controls', () => {
  it('shows a suggested rest dim beside REST and a chosen one in full', async () => {
    const change = vi.fn();
    const render = (seconds: number, suggested: boolean) =>
      act(async () =>
        root.render(
          <SetRestControl
            seconds={seconds}
            setName="set 1"
            suggested={suggested}
            onChange={change}
          />,
        ),
      );
    await render(150, true);
    expect(container.querySelector('.rest-is-suggested')).not.toBeNull();
    expect(container.querySelector('.rest-between-controls')?.textContent).toContain('rest');
    expect(container.querySelector('button')).toBeNull();
    const select = container.querySelector('select')!;
    await act(async () => {
      select.value = '180';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(change).toHaveBeenCalledWith(180);
    await render(180, false);
    expect(container.querySelector('.rest-is-suggested')).toBeNull();
    expect(container.querySelector('select')?.value).toBe('180');
    expect(container.querySelector('.rest-between-controls')?.textContent).toContain('rest');
    expect(container.querySelector('button')).toBeNull();
    expect(document.querySelector('dialog')).toBeNull();
  });
});
