import { act, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import { Collapsible, COLLAPSE_DURATION } from './Collapsible';

jest.mock('expo-sqlite/kv-store', () => jest.requireActual('../testing/memoryKvStore'));

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const panel = (open: boolean) => (
  <Collapsible open={open}>
    <Text>Workout notes</Text>
  </Collapsible>
);

it('slides open at once and slides shut before the content goes', async () => {
  const view = await render(panel(false));
  expect(screen.queryByText('Workout notes')).toBeNull();

  // Opening shows the content straight away, growing into view.
  await view.rerender(panel(true));
  expect(screen.getByText('Workout notes')).toBeOnTheScreen();
  expect(screen.getByTestId('collapsible-moving')).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTime(COLLAPSE_DURATION + 100));
  expect(screen.queryByTestId('collapsible-moving')).toBeNull();
  expect(screen.getByText('Workout notes')).toBeOnTheScreen();

  // Closing keeps the content painted while it slides away, then removes it.
  await view.rerender(panel(false));
  expect(screen.getByText('Workout notes')).toBeOnTheScreen();
  expect(screen.getByTestId('collapsible-moving')).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTime(COLLAPSE_DURATION + 100));
  expect(screen.queryByText('Workout notes')).toBeNull();
});

it('turns back halfway without dropping the content', async () => {
  const view = await render(panel(true));
  await view.rerender(panel(false));
  await act(async () => jest.advanceTimersByTime(COLLAPSE_DURATION / 2));
  await view.rerender(panel(true));
  await act(async () => jest.advanceTimersByTime(COLLAPSE_DURATION + 100));
  expect(screen.getByText('Workout notes')).toBeOnTheScreen();
  expect(screen.queryByTestId('collapsible-moving')).toBeNull();
});

it('keeps the same content mounted when the motion ends, so a field keeps its focus', async () => {
  const mounts = jest.fn();
  function Probe() {
    useEffect(() => mounts(), []);
    return <Text>Workout notes</Text>;
  }
  const view = await render(
    <Collapsible open={false}>
      <Probe />
    </Collapsible>,
  );
  await view.rerender(
    <Collapsible open>
      <Probe />
    </Collapsible>,
  );
  await act(async () => jest.advanceTimersByTime(COLLAPSE_DURATION + 100));
  expect(screen.queryByTestId('collapsible-moving')).toBeNull();
  expect(mounts).toHaveBeenCalledTimes(1);
});

it('opens and closes without motion when animations are reduced', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const view = await render(panel(false));
  await view.rerender(panel(true));
  expect(screen.getByText('Workout notes')).toBeOnTheScreen();
  expect(screen.queryByTestId('collapsible-moving')).toBeNull();
  await view.rerender(panel(false));
  expect(screen.queryByText('Workout notes')).toBeNull();
});
