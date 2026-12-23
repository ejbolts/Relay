import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { beginOpening, markHomeDrawn } from '../data/openingPhase';
import { DeferredTab } from './DeferredTab';

const mockFocus = { current: false };
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocus.current }));
jest.mock('expo-sqlite/kv-store', () => jest.requireActual('../testing/memoryKvStore'));

beforeEach(() => {
  jest.useFakeTimers();
  mockFocus.current = false;
});
afterEach(() => jest.useRealTimers());

const tab = (order: number) => (
  <DeferredTab order={order}>
    <Text>Tab {order}</Text>
  </DeferredTab>
);

test('outside an app launch, a tab draws at once', async () => {
  await render(tab(2));
  expect(screen.getByText('Tab 2')).toBeVisible();
});

test('while the app opens, a tab waits until Home has drawn, then follows in turn', async () => {
  beginOpening();
  await render(
    <>
      {tab(1)}
      {tab(2)}
    </>,
  );
  expect(screen.queryByText('Tab 1')).toBeNull();
  await act(async () => markHomeDrawn());
  for (let step = 0; step < 60 && !screen.queryByText('Tab 1'); step += 1)
    await act(async () => jest.advanceTimersByTimeAsync(50));
  expect(screen.getByText('Tab 1')).toBeVisible();
  expect(screen.queryByText('Tab 2')).toBeNull();
  await act(async () => jest.advanceTimersByTimeAsync(400));
  expect(screen.getByText('Tab 2')).toBeVisible();
});

test('a tab opened while the app opens draws at once', async () => {
  beginOpening();
  mockFocus.current = true;
  await render(tab(3));
  expect(screen.getByText('Tab 3')).toBeVisible();
  // Settle, so later test files' state is unaffected.
  await act(async () => jest.advanceTimersByTimeAsync(8000));
});
