import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Pressable, Text } from 'react-native';
import { DraggableSheet, dragCloses } from './SheetDrag';

type MockPan = {
  activeOffsetY?: number;
  failOffsetX?: [number, number];
  onUpdate: (event: { translationY: number }) => void;
  onDeactivate: (event: { velocityY: number }) => void;
};
let mockPan: MockPan | null = null;
jest.mock('react-native-gesture-handler', () => ({
  usePanGesture: (config: MockPan) => {
    mockPan = config;
    return config;
  },
  GestureDetector: ({ children }: { children: ReactNode }) => children,
}));
/** Animations finish at once, as on a phone once they have run. */
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View },
    useSharedValue: <T,>(initial: T) => {
      const shared = {
        value: initial,
        get: () => shared.value,
        set: (next: T) => void (shared.value = next),
      };
      return shared;
    },
    useAnimatedStyle: (fn: () => object) => fn(),
    withTiming: (to: number, _config: unknown, done?: (finished: boolean) => void) => {
      done?.(true);
      return to;
    },
    withSpring: (to: number) => to,
  };
});
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: () => void) => fn(),
}));

test('a drag closes the sheet past a third of its height, or with a flick down', () => {
  expect(dragCloses(130, 0, 400)).toBe(true);
  expect(dragCloses(110, 0, 400)).toBe(false);
  expect(dragCloses(40, 1200, 400)).toBe(true);
  // A flick back up keeps it, however far it was dragged.
  expect(dragCloses(300, -400, 400)).toBe(false);
  // A tap-sized move isn't a flick.
  expect(dragCloses(4, 1500, 400)).toBe(false);
});

async function sheet(onClose: () => void, onPress = jest.fn()) {
  await render(
    <DraggableSheet onClose={onClose} testID="sheet">
      <Pressable accessibilityRole="button" onPress={onPress}>
        <Text>Empty</Text>
      </Pressable>
    </DraggableSheet>,
  );
  await fireEvent(screen.getByTestId('sheet'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 300 } },
  });
}

test('dragging the sheet down a third of the way closes it; a short drag springs back', async () => {
  const onClose = jest.fn();
  await sheet(onClose);
  // Only downward drags move it; sideways swipes are left alone.
  expect(mockPan).toMatchObject({ activeOffsetY: 10, failOffsetX: [-20, 20] });
  mockPan!.onUpdate({ translationY: 60 });
  mockPan!.onDeactivate({ velocityY: 100 });
  expect(onClose).not.toHaveBeenCalled();
  mockPan!.onUpdate({ translationY: 120 });
  mockPan!.onDeactivate({ velocityY: 100 });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('its buttons still take taps', async () => {
  const onPress = jest.fn();
  await sheet(jest.fn(), onPress);
  await fireEvent.press(screen.getByRole('button'));
  expect(onPress).toHaveBeenCalledTimes(1);
});
