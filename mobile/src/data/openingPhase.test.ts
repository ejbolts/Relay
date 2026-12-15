import {
  beginOpening,
  homeDrawn,
  markHomeDrawn,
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
