import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** A drag down past this share of the sheet's height closes it. */
const CLOSE_SHARE = 0.3;
/** A flick down at least this fast (points per second) closes it from anywhere. */
const CLOSE_VELOCITY = 900;
/** How long the sheet takes to leave once let go. */
const LEAVE_MS = 160;

/**
 * Whether a drag that ends `offset` points down, moving at `velocity` points per second, closes a
 * sheet `height` points tall: dragged a third of the way, or flicked down. A flick back up keeps it.
 */
export function dragCloses(offset: number, velocity: number, height: number): boolean {
  'worklet';
  if (velocity < 0) return false;
  return offset > height * CLOSE_SHARE || (offset > 8 && velocity > CLOSE_VELOCITY);
}

/**
 * Android's drawn bottom sheet, which drags down to close as iOS's native sheet does. It follows
 * the finger on the UI thread, closes when dragged down a third of its height or flicked down, and
 * otherwise springs back. Taps still reach its buttons; sideways swipes are left alone. With
 * `instant` (reduced motion) it closes and returns without animating.
 */
export function DraggableSheet({
  onClose,
  instant = false,
  style,
  testID,
  children,
}: {
  onClose: () => void;
  instant?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: ReactNode;
}) {
  const offset = useSharedValue(0);
  const height = useSharedValue(0);
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });
  const close = useCallback(() => latest.current(), []);
  const config = useMemo(
    () => ({
      // Down only: a drag up or sideways never moves the sheet.
      activeOffsetY: 10,
      failOffsetX: [-20, 20] as [number, number],
      onUpdate: (event: { translationY: number }) => {
        'worklet';
        offset.value = Math.max(0, event.translationY);
      },
      onDeactivate: (event: { velocityY: number }) => {
        'worklet';
        if (dragCloses(offset.value, event.velocityY, height.value)) {
          offset.value = withTiming(
            height.value,
            { duration: instant ? 0 : LEAVE_MS },
            (finished) => {
              if (finished) scheduleOnRN(close);
            },
          );
        } else {
          offset.value = instant ? 0 : withSpring(0, { damping: 22, stiffness: 280 });
        }
      },
    }),
    [offset, height, instant, close],
  );
  const pan = usePanGesture(config);
  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));
  const measure = useCallback(
    (event: LayoutChangeEvent) => {
      height.value = event.nativeEvent.layout.height;
    },
    [height],
  );
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[style, moved]} onLayout={measure} testID={testID}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}
