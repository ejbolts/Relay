// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { lazyComponent, preloadLazyComponents, preloadSoonComponents } from './lazyComponent';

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

function Greeting({ name }: { name: string }) {
  return <p className="greeting">Hello {name}</p>;
}

/** A download that settles when the test says so. */
function controlledLoad() {
  let resolve: () => void = () => {};
  let reject: () => void = () => {};
  const load = vi.fn(
    () =>
      new Promise<typeof Greeting>((done, fail) => {
        resolve = () => done(Greeting);
        reject = () => fail(new Error('offline'));
      }),
  );
  return { load, resolve: () => resolve(), reject: () => reject() };
}

it('shows the placeholder while the file downloads, then the component as soon as it is in', async () => {
  const file = controlledLoad();
  const Lazy = lazyComponent(file.load, { placeholder: () => <p>Loading</p> });
  await act(async () => root.render(<Lazy name="Sam" />));
  expect(container.textContent).toBe('Loading');
  expect(file.load).toHaveBeenCalledTimes(1);

  await act(async () => file.resolve());
  expect(container.textContent).toBe('Hello Sam');
});

it('renders an already downloaded component on its first render, with no placeholder', async () => {
  const file = controlledLoad();
  const Lazy = lazyComponent(file.load, { placeholder: () => <p>Loading</p> });
  const preloaded = Lazy.preload();
  file.resolve();
  await preloaded;

  const seen: string[] = [];
  const observer = new MutationObserver(() => seen.push(container.textContent ?? ''));
  observer.observe(container, { childList: true, subtree: true, characterData: true });
  await act(async () => root.render(<Lazy name="Ana" />));
  observer.disconnect();
  expect(seen).toEqual(['Hello Ana']);
  expect(file.load).toHaveBeenCalledTimes(1);
});

it('leaves a background component for the prefetch until it is needed', async () => {
  const file = controlledLoad();
  const Lazy = lazyComponent(file.load, {
    placeholder: () => <p>Loading</p>,
    needed: ({ active }: { active: boolean; name: string }) => active,
  });
  await act(async () => root.render(<Lazy active={false} name="Lee" />));
  expect(container.textContent).toBe('');
  expect(file.load).not.toHaveBeenCalled();

  // Opening it starts the download at once.
  await act(async () => root.render(<Lazy active name="Lee" />));
  expect(file.load).toHaveBeenCalledTimes(1);
  expect(container.textContent).toBe('Loading');
  await act(async () => file.resolve());
  expect(container.textContent).toBe('Hello Lee');
});

it('shows a hidden background component once the prefetch has its file', async () => {
  const file = controlledLoad();
  const Lazy = lazyComponent(file.load, {
    needed: ({ active }: { active: boolean; name: string }) => active,
  });
  await act(async () => root.render(<Lazy active={false} name="Kai" />));
  const preloaded = Lazy.preload();
  await act(async () => {
    file.resolve();
    await preloaded;
  });
  expect(container.textContent).toBe('Hello Kai');
});

it('shows the failure, and a later preload tries the download again', async () => {
  const first = controlledLoad();
  let attempt = 0;
  const Lazy = lazyComponent(
    () => {
      attempt += 1;
      return attempt === 1 ? first.load() : Promise.resolve(Greeting);
    },
    { placeholder: () => <p>Loading</p>, failed: () => <p role="alert">Could not load</p> },
  );
  await act(async () => root.render(<Lazy name="Max" />));
  await act(async () => first.reject());
  expect(container.textContent).toBe('Could not load');
  // A failure does not retry by itself on every render.
  await act(async () => root.render(<Lazy name="Max" />));
  expect(attempt).toBe(1);

  await act(async () => Lazy.preload());
  expect(attempt).toBe(2);
  expect(container.textContent).toBe('Hello Max');
});

it('downloads every registered file one at a time, in the order they were declared', async () => {
  const order: string[] = [];
  const pending: Array<() => void> = [];
  const file = (name: string) => () => {
    order.push(`start ${name}`);
    return new Promise<typeof Greeting>((resolve) =>
      pending.push(() => {
        order.push(`done ${name}`);
        resolve(Greeting);
      }),
    );
  };
  lazyComponent(file('first'));
  lazyComponent(file('second'));

  const all = preloadLazyComponents();
  await vi.waitFor(() => expect(pending).toHaveLength(1));
  expect(order).toEqual(['start first']);
  pending[0]();
  await vi.waitFor(() => expect(pending).toHaveLength(2));
  pending[1]();
  await all;
  expect(order).toEqual(['start first', 'done first', 'start second', 'done second']);
});

it('downloads several files at once when asked, still starting them in declaration order', async () => {
  const order: string[] = [];
  const pending = new Map<string, () => void>();
  const file = (name: string) => () => {
    order.push(`start ${name}`);
    return new Promise<typeof Greeting>((resolve) =>
      pending.set(name, () => {
        order.push(`done ${name}`);
        resolve(Greeting);
      }),
    );
  };
  lazyComponent(file('one'));
  lazyComponent(file('two'));
  lazyComponent(file('three'));

  const all = preloadLazyComponents(() => Promise.resolve(), 2);
  await vi.waitFor(() => expect(pending.size).toBe(2));
  expect(order).toEqual(['start one', 'start two']);
  pending.get('two')!();
  await vi.waitFor(() => expect(pending.size).toBe(3));
  expect(order).toEqual(['start one', 'start two', 'done two', 'start three']);
  pending.get('one')!();
  pending.get('three')!();
  await all;
});

it('starts the reads of a hidden component when it mounts, unless its file is already in', async () => {
  const hidden = { load: vi.fn(() => new Promise<typeof Greeting>(() => {})), readAhead: vi.fn() };
  const Hidden = lazyComponent(hidden.load, { needed: () => false, readAhead: hidden.readAhead });
  await act(async () => root.render(<Hidden name="Sam" />));
  expect(hidden.readAhead).toHaveBeenCalledTimes(1);
  expect(hidden.load).not.toHaveBeenCalled();

  const loaded = { readAhead: vi.fn() };
  const Loaded = lazyComponent(async () => Greeting, { readAhead: loaded.readAhead });
  await Loaded.preload();
  await act(async () => root.render(<Loaded name="Sam" />));
  expect(container.textContent).toBe('Hello Sam');
  expect(loaded.readAhead).not.toHaveBeenCalled();
});

it('downloads the soon components with preloadSoonComponents', async () => {
  const early = vi.fn(async () => Greeting);
  lazyComponent(early, { soon: true });
  await preloadSoonComponents();
  expect(early).toHaveBeenCalledTimes(1);
});
