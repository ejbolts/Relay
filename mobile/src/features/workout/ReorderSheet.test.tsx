import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { REORDER_HOLD_MS, ReorderSheet } from './ReorderSheet';

type PanConfig = {
  activateAfterLongPress: number;
  onActivate: () => void;
  onUpdate: (event: { translationY: number }) => void;
  onDeactivate: (event: { canceled: boolean }) => void;
};
const mockPans: PanConfig[] = [];

jest.mock('expo-sqlite/kv-store', () => jest.requireActual('../../testing/memoryKvStore'));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('react-native-gesture-handler', () => ({
  usePanGesture: (config: PanConfig) => {
    mockPans.push(config);
    return config;
  },
  GestureDetector: ({ children }: { children: ReactNode }) => children,
  GestureHandlerRootView: ({ children }: { children: ReactNode }) => children,
}));

const movements = ['Bench Press', 'Overhead Press', 'Rowing Machine', 'Leg Press'].map(
  (name, index) => ({ key: `m${index + 1}`, exercise: { name } }),
);

/** Each row is 44 pt with a 6 pt gap, as laid out on a phone. */
async function layOut() {
  for (const index of movements.keys())
    await fireEvent(screen.getByTestId(`reorder-row-${index + 1}`), 'layout', {
      nativeEvent: { layout: { x: 0, y: index * 50, width: 320, height: 44 } },
    });
}

/** The newest gesture for each row, as the last render made them. */
const panFor = (row: number) => mockPans[mockPans.length - movements.length + row - 1];

/** The sheet on a phone-sized screen. */
function open(sheet: ReactNode) {
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      {sheet}
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  mockPans.length = 0;
});

test('lists the exercises by name and drags one several places at once', async () => {
  const onMove = jest.fn();
  await open(
    <ReorderSheet
      visible
      movements={movements}
      focusKey="m4"
      onMove={onMove}
      onClose={jest.fn()}
    />,
  );
  expect(screen.getByText('Reorder exercises')).toBeVisible();
  expect(screen.getByLabelText('Leg Press, place 4 of 4')).toBeVisible();
  await layOut();

  // A short hold picks a row up, quicker than a set in the logger.
  expect(panFor(4).activateAfterLongPress).toBe(REORDER_HOLD_MS);
  await act(async () => panFor(4).onActivate());
  // Dragged up two rows: its middle is over the second row, so it takes that place.
  await act(async () => panFor(4).onUpdate({ translationY: -100 }));
  await act(async () => panFor(4).onDeactivate({ canceled: false }));
  expect(onMove).toHaveBeenCalledWith('m4', 'm2');
});

test('a cancelled or unmoved drag leaves the order alone', async () => {
  const onMove = jest.fn();
  await open(
    <ReorderSheet
      visible
      movements={movements}
      focusKey={null}
      onMove={onMove}
      onClose={jest.fn()}
    />,
  );
  await layOut();
  await act(async () => panFor(1).onActivate());
  await act(async () => panFor(1).onUpdate({ translationY: 120 }));
  await act(async () => panFor(1).onDeactivate({ canceled: true }));
  await act(async () => panFor(2).onActivate());
  await act(async () => panFor(2).onUpdate({ translationY: 10 }));
  await act(async () => panFor(2).onDeactivate({ canceled: false }));
  expect(onMove).not.toHaveBeenCalled();
});
