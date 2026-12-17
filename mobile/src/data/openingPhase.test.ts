import { QueryClient } from '@tanstack/react-query';
import {
  beginOpening,
  homeDrawn,
  markHomeDrawn,
  openingAfterSignIn,
  openingSettled,
  whenOpeningSettled,
} from './openingPhase';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('outside an app launch, nothing waits', () => {
  expect(openingSettled()).toBe(true);
  const run = jest.fn();
  whenOpeningSettled(run);
  expect(run).toHaveBeenCalledTimes(1);
});

test('on opening, the waiting reads start shortly after Home has drawn, and only then', async () => {
  beginOpening();
  const run = jest.fn();
  const cancelled = jest.fn();
  whenOpeningSettled(run);
  whenOpeningSettled(cancelled)();
  expect(openingSettled()).toBe(false);
  expect(homeDrawn()).toBe(false);

  await jest.advanceTimersByTimeAsync(1000);
  expect(run).not.toHaveBeenCalled();
  markHomeDrawn();
  expect(homeDrawn()).toBe(true);
  expect(openingSettled()).toBe(false);
  await jest.advanceTimersByTimeAsync(1500);
  expect(openingSettled()).toBe(true);
  expect(run).toHaveBeenCalledTimes(1);
  expect(cancelled).not.toHaveBeenCalled();
});

test('when Home never draws (the app opened elsewhere), they start after a few seconds', async () => {
  beginOpening();
  const run = jest.fn();
  whenOpeningSettled(run);
  await jest.advanceTimersByTimeAsync(7000);
  expect(run).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1000);
  expect(run).toHaveBeenCalledTimes(1);
  expect(homeDrawn()).toBe(true);
});

test("after Home has drawn, they also wait for Home's other reads to finish", async () => {
  const client = new QueryClient();
  let finish!: (value: string) => void;
  void client.fetchQuery({
    queryKey: ['history'],
    queryFn: () => new Promise<string>((resolve) => (finish = resolve)),
  });
  beginOpening();
  const run = jest.fn();
  whenOpeningSettled(run);
  markHomeDrawn(client);
  expect(homeDrawn()).toBe(true);
  // Past the opening's own fallback: drawing Home replaced it.
  await jest.advanceTimersByTimeAsync(7500);
  expect(run).not.toHaveBeenCalled();

  finish('done');
  await jest.advanceTimersByTimeAsync(1500);
  expect(run).toHaveBeenCalledTimes(1);
  client.clear();
});

test("they start after a few seconds even while one of Home's reads hangs", async () => {
  const client = new QueryClient();
  // Cleared at the end, which cancels it.
  client
    .fetchQuery({ queryKey: ['hangs'], queryFn: () => new Promise<string>(() => {}) })
    .catch(() => undefined);
  beginOpening();
  const run = jest.fn();
  whenOpeningSettled(run);
  markHomeDrawn(client);
  await jest.advanceTimersByTimeAsync(7900);
  expect(run).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1500);
  expect(run).toHaveBeenCalledTimes(1);
  client.clear();
});

test('with nothing in flight, they start as soon as Home has drawn', async () => {
  const client = new QueryClient();
  beginOpening();
  const run = jest.fn();
  whenOpeningSettled(run);
  markHomeDrawn(client);
  await jest.advanceTimersByTimeAsync(1500);
  expect(run).toHaveBeenCalledTimes(1);
});

test('a first open after signing in is marked until it settles; an app launch is not', async () => {
  expect(openingAfterSignIn()).toBe(false);
  beginOpening({ signIn: true });
  expect(openingAfterSignIn()).toBe(true);
  markHomeDrawn();
  expect(openingAfterSignIn()).toBe(true);
  await jest.advanceTimersByTimeAsync(1500);
  expect(openingSettled()).toBe(true);
  expect(openingAfterSignIn()).toBe(false);

  beginOpening();
  expect(openingAfterSignIn()).toBe(false);
  await jest.advanceTimersByTimeAsync(10_000);
  expect(openingSettled()).toBe(true);
});
