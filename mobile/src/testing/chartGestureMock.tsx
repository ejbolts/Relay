import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';

// Stand-ins for react-native-gesture-handler's hooks, for screens with time charts
// (ChartGestures.tsx). Gestures can't be made in a test, so each detector hands its gestures to
// the view it wraps, as a `gestures` prop, and a test calls their callbacks directly:
// jest.mock('react-native-gesture-handler', () =>
//   jest.requireActual('../../testing/chartGestureMock').chartGestureStubs);

export type ChartGestureKind = 'pan' | 'pinch' | 'tap';

export interface ChartGestureEvent {
  x?: number;
  y?: number;
  numberOfPointers?: number;
  scale?: number;
  focalX?: number;
  focalY?: number;
  canceled?: boolean;
}

export interface ChartGestureCallbacks {
  kind: ChartGestureKind;
  enabled?: boolean;
  onBegin?: (event: ChartGestureEvent) => void;
  onActivate?: (event: ChartGestureEvent) => void;
  onUpdate?: (event: ChartGestureEvent) => void;
  onFinalize?: (event: ChartGestureEvent) => void;
}

const record = (kind: ChartGestureKind) => (config: object) => ({ ...config, kind });

export const chartGestureStubs = {
  GestureHandlerRootView: ({ children }: { children: ReactNode }) => children,
  GestureDetector: ({ gesture, children }: { gesture: unknown; children: ReactNode }) =>
    isValidElement(children)
      ? cloneElement(children as ReactElement<{ gestures?: unknown }>, { gestures: gesture })
      : children,
  usePanGesture: record('pan'),
  usePinchGesture: record('pinch'),
  useTapGesture: record('tap'),
  useSimultaneousGestures: (...gestures: unknown[]) => gestures,
};

/** One of a chart's gestures, read from the view its detector wraps. */
export function chartGesture(
  view: { props: Record<string, unknown> },
  kind: ChartGestureKind,
): ChartGestureCallbacks {
  const held = view.props.gestures;
  const gestures = (Array.isArray(held) ? held : held ? [held] : []) as ChartGestureCallbacks[];
  const found = gestures.find((gesture) => gesture.kind === kind);
  if (!found) throw new Error(`No ${kind} gesture on this view`);
  return found;
}
