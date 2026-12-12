import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { GestureDetector, usePinchGesture } from 'react-native-gesture-handler';
import type { ChartPinchHandlers } from './rangePinch';

/**
 * Stable native pinch wrapper for range-zoomable charts. Keeping the gesture config memoised and
 * reading callbacks from a ref stops Gesture Handler re-configuring the native recogniser on every
 * frame while the chart re-renders mid-pinch.
 */
export function PinchWrapper({
  pinch,
  onActiveChange,
  children,
}: {
  pinch: ChartPinchHandlers;
  onActiveChange?: (active: boolean) => void;
  children: ReactNode;
}) {
  const latestRef = useRef({ pinch, onActiveChange });
  useLayoutEffect(() => {
    latestRef.current = { pinch, onActiveChange };
  });
  const activeRef = useRef(false);
  useEffect(
    () => () => {
      if (activeRef.current) {
        activeRef.current = false;
        latestRef.current.onActiveChange?.(false);
        latestRef.current.pinch.onPinchEnd();
      }
    },
    [],
  );
  const config = useMemo(
    () => ({
      runOnJS: true,
      onActivate: () => {
        if (!activeRef.current) {
          activeRef.current = true;
          latestRef.current.onActiveChange?.(true);
          latestRef.current.pinch.onPinchStart?.();
        }
      },
      onUpdate: (event: { scale: number }) => {
        if (!activeRef.current) {
          activeRef.current = true;
          latestRef.current.onActiveChange?.(true);
          latestRef.current.pinch.onPinchStart?.();
        }
        latestRef.current.pinch.onPinch(event.scale);
      },
      onFinalize: () => {
        const wasActive = activeRef.current;
        activeRef.current = false;
        if (wasActive) latestRef.current.onActiveChange?.(false);
        latestRef.current.pinch.onPinchEnd();
      },
    }),
    [],
  );
  const gesture = usePinchGesture(config);
  return <GestureDetector gesture={gesture}>{children}</GestureDetector>;
}
