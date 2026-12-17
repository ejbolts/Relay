import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Pressable, StyleSheet, Text, View, type ViewProps } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import {
  chartTimeAt,
  chartVisibleRange,
  chartWindowLabel,
  chartX,
  chartY,
  clampChartWindow,
  MIN_CHART_WINDOW_MS,
  nearestChartIndex,
  pinchChartWindow,
  sameChartWindow,
  type ChartFrame,
  type ChartWindow,
} from '../../../../frontend/src/chartViewport';
import { haptics } from '../../ui/haptics';
import { Icon } from '../../ui/Icon';
import { useTheme } from '../../ui/theme';

// Touch for the app's time charts, as on the web's TrendChart: a finger scrubs the readings (the
// cursor moves on the UI thread; the readout changes only when the reading does), two fingers
// zoom and pan a window of time (chartViewport.ts), and a double tap or the dates pill zooms out.

/** A chart's zoom settings, as its parent passes them. */
export interface ChartZoomProps {
  /** Pinch zoom on (the default) or off. */
  zoomable?: boolean;
  /** A zoom the parent holds (with `onZoomChange`); without it the chart keeps its own. */
  zoom?: ChartWindow | null;
  onZoomChange?: (zoom: ChartWindow | null) => void;
}

export interface ChartZoom {
  /** The window settled on (the zoom, or the usual view). */
  committed: ChartWindow | null;
  /** The window drawn now: the live one while fingers move. */
  shown: ChartWindow | null;
  live: boolean;
  zoomed: boolean;
  canZoom: boolean;
  domain: ChartWindow | null;
  preview: (start: number, end: number) => void;
  settle: (start: number, end: number) => void;
  cancel: () => void;
  reset: () => void;
}

/**
 * A chart's zoom: `domain` is everything it can show, `base` its usual view (from the range chip).
 * Live windows from a pinch are drawn at most once a frame, the latest one winning.
 */
export function useChartZoom(
  domain: ChartWindow | null,
  base: ChartWindow | null,
  { zoomable = true, zoom, onZoomChange }: ChartZoomProps,
  pointCount: number,
): ChartZoom {
  const controlled = onZoomChange !== undefined;
  // The chart's own zoom belongs to the usual view it was made on; a new range or data shows the
  // usual view again.
  const baseKey = base ? `${base.start}:${base.end}` : '';
  const [ownZoom, setOwnZoom] = useState<{ key: string; zoom: ChartWindow } | null>(null);
  const [live, setLive] = useState<ChartWindow | null>(null);
  const current = controlled ? (zoom ?? null) : ownZoom?.key === baseKey ? ownZoom.zoom : null;
  const committed = useMemo(
    () =>
      domain && base && current
        ? clampChartWindow(current.start, current.end, domain.start, domain.end)
        : base,
    [domain, base, current],
  );
  const shown = live ?? committed;
  const canZoom = Boolean(
    zoomable && domain && domain.end - domain.start > MIN_CHART_WINDOW_MS && pointCount > 1,
  );
  const zoomed = Boolean(canZoom && shown && base && !sameChartWindow(shown, base));
  const latest = useRef({ base, baseKey, controlled, onZoomChange });
  useLayoutEffect(() => {
    latest.current = { base, baseKey, controlled, onZoomChange };
  });
  const apply = useCallback((next: ChartWindow | null) => {
    const { base: usual, baseKey: key, controlled: held, onZoomChange: report } = latest.current;
    const value = next && usual && sameChartWindow(next, usual) ? null : next;
    if (held) report?.(value);
    else setOwnZoom(value ? { key, zoom: value } : null);
  }, []);
  const pending = useRef<ChartWindow | null>(null);
  const frame = useRef(0);
  const stopFrame = () => {
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = 0;
    pending.current = null;
  };
  const preview = useCallback((start: number, end: number) => {
    pending.current = { start, end };
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      if (pending.current) setLive(pending.current);
    });
  }, []);
  const settle = useCallback(
    (start: number, end: number) => {
      stopFrame();
      setLive(null);
      apply({ start, end });
    },
    [apply],
  );
  const cancel = useCallback(() => {
    stopFrame();
    setLive(null);
  }, []);
  const reset = useCallback(() => {
    stopFrame();
    setLive(null);
    apply(null);
  }, [apply]);
  useEffect(() => () => stopFrame(), []);
  return {
    committed,
    shown,
    live: live !== null,
    zoomed,
    canZoom,
    domain,
    preview,
    settle,
    cancel,
    reset,
  };
}

export interface ChartCursorLook {
  line: string;
  lineOpacity?: number;
  dot: string;
  ring: string;
  radius: number;
}

interface Series {
  times: number[];
  values: number[];
}

/**
 * The touch layer over a chart's plot. `children` is the drawing (under the cursor); `overlay`
 * sits above it and outside the touch layer, so its buttons take their own presses.
 */
export function ChartGestureArea({
  frame,
  times,
  values,
  selected,
  onSelect,
  zoom,
  onPinchActiveChange,
  cursor,
  height,
  onWidth,
  accessibility,
  children,
  overlay,
}: {
  /** Where the window drawn now sits; null before the chart has a width. */
  frame: ChartFrame | null;
  /** The series, oldest first (ms and values). */
  times: number[];
  values: number[];
  selected: number | null;
  onSelect: (index: number | null) => void;
  zoom: ChartZoom;
  /** Lets an enclosing scroll view hold still while two fingers zoom. */
  onPinchActiveChange?: (active: boolean) => void;
  cursor: ChartCursorLook;
  height: number;
  onWidth: (width: number) => void;
  /** What a screen reader finds on the chart (its role, label, value and actions). */
  accessibility?: Omit<ViewProps, 'style' | 'children' | 'onLayout'>;
  children: ReactNode;
  overlay?: ReactNode;
}) {
  const { colors, type } = useTheme();
  const frameValue = useSharedValue<ChartFrame | null>(frame);
  const seriesValue = useSharedValue<Series>({ times, values });
  const index = useSharedValue(selected ?? -1);
  const pinching = useSharedValue(false);
  const pinchFrom = useSharedValue<ChartWindow | null>(null);
  const pinchStart = useSharedValue({ scale: 1, anchor: 0.5 });
  const liveWindow = useSharedValue<ChartWindow | null>(null);
  const lastPinch = useSharedValue({ focalX: 0, scale: 1 });
  const domainValue = useSharedValue<ChartWindow | null>(zoom.domain);
  const zoomedValue = useSharedValue(zoom.zoomed);
  const panStart = useSharedValue({ y: 0, active: false });

  // What the UI runtime holds. It starts with the first render's values, so the effects below
  // copy only changes across (a series of every reading is not small).
  const sent = useRef({ frame, times, values, domain: zoom.domain, zoomed: zoom.zoomed });
  useLayoutEffect(() => {
    if (sent.current.frame === frame) return;
    sent.current.frame = frame;
    frameValue.set(frame);
  }, [frame, frameValue]);
  useLayoutEffect(() => {
    if (sent.current.times === times && sent.current.values === values) return;
    sent.current.times = times;
    sent.current.values = values;
    seriesValue.set({ times, values });
  }, [times, values, seriesValue]);
  useLayoutEffect(() => {
    if (sent.current.domain === zoom.domain && sent.current.zoomed === zoom.zoomed) return;
    sent.current.domain = zoom.domain;
    sent.current.zoomed = zoom.zoomed;
    domainValue.set(zoom.domain);
    zoomedValue.set(zoom.zoomed);
  }, [zoom.domain, zoom.zoomed, domainValue, zoomedValue]);

  // The reading the gesture last reported, so the parent's echo of it doesn't move the cursor
  // back while the finger has already moved on.
  const reported = useRef<number | null>(selected);
  useEffect(() => {
    if (selected !== reported.current) {
      reported.current = selected;
      index.set(selected ?? -1);
    }
  }, [selected, index]);

  const latest = useRef({ onSelect, onPinchActiveChange, zoom });
  useLayoutEffect(() => {
    latest.current = { onSelect, onPinchActiveChange, zoom };
  });
  const report = useCallback((next: number) => {
    const value = next < 0 ? null : next;
    if (value === reported.current) return;
    reported.current = value;
    latest.current.onSelect(value);
  }, []);
  const pinchBegan = useCallback(() => {
    reported.current = null;
    latest.current.onSelect(null);
    latest.current.onPinchActiveChange?.(true);
  }, []);
  const pinchMoved = useCallback((start: number, end: number) => {
    latest.current.zoom.preview(start, end);
  }, []);
  const pinchEnded = useCallback((start: number, end: number) => {
    latest.current.onPinchActiveChange?.(false);
    if (Number.isFinite(start) && Number.isFinite(end)) latest.current.zoom.settle(start, end);
    else latest.current.zoom.cancel();
  }, []);
  const zoomOut = useCallback(() => {
    reported.current = null;
    latest.current.onSelect(null);
    latest.current.zoom.reset();
    haptics.selection();
  }, []);

  const pan = usePanGesture(
    useMemo(
      () => ({
        maxPointers: 1,
        activeOffsetX: [-8, 8] as [number, number],
        failOffsetY: [-12, 12] as [number, number],
        onBegin: (event: { x: number; y: number }) => {
          'worklet';
          panStart.set({ y: event.y, active: false });
          if (pinching.get()) return;
          const shown = frameValue.get();
          if (!shown) return;
          const { times: at } = seriesValue.get();
          const [first, last] = chartVisibleRange(at, shown.start, shown.end);
          const next = nearestChartIndex(at, chartTimeAt(shown, event.x), first, last);
          if (next === index.get()) return;
          index.set(next);
          scheduleOnRN(report, next);
        },
        onActivate: () => {
          'worklet';
          panStart.set({ y: panStart.get().y, active: true });
        },
        onUpdate: (event: { x: number; numberOfPointers: number }) => {
          'worklet';
          if (pinching.get() || event.numberOfPointers > 1) return;
          const shown = frameValue.get();
          if (!shown) return;
          const { times: at } = seriesValue.get();
          const [first, last] = chartVisibleRange(at, shown.start, shown.end);
          const next = nearestChartIndex(at, chartTimeAt(shown, event.x), first, last);
          if (next === index.get()) return;
          index.set(next);
          scheduleOnRN(report, next);
        },
        onFinalize: (event: { y: number }) => {
          'worklet';
          // A scroll that began on the chart leaves no reading picked.
          if (!panStart.get().active && Math.abs(event.y - panStart.get().y) > 6) {
            index.set(-1);
            scheduleOnRN(report, -1);
          }
        },
      }),
      [frameValue, seriesValue, index, pinching, panStart, report],
    ),
  );

  const pinch = usePinchGesture(
    useMemo(
      () => ({
        enabled: zoom.canZoom,
        onActivate: (event: { scale: number; focalX: number }) => {
          'worklet';
          const shown = frameValue.get();
          if (!shown || shown.width <= 0) return;
          pinching.set(true);
          index.set(-1);
          pinchFrom.set({ start: shown.start, end: shown.end });
          pinchStart.set({
            scale: event.scale || 1,
            anchor: (event.focalX - shown.left) / shown.width,
          });
          lastPinch.set({ focalX: event.focalX, scale: event.scale || 1 });
          scheduleOnRN(pinchBegan);
        },
        onUpdate: (event: { scale: number; focalX: number; numberOfPointers?: number }) => {
          'worklet';
          // A finger lifting before the other moves the centre to the remaining finger in one
          // step (and can jump the spread). Skip that update so the view stays where both fingers
          // left it; each window is worked out from the pinch's start, so nothing is lost.
          const previous = lastPinch.get();
          lastPinch.set({ focalX: event.focalX, scale: event.scale });
          if (event.numberOfPointers !== undefined && event.numberOfPointers < 2) return;
          if (Math.abs(event.focalX - previous.focalX) > 40) return;
          if (previous.scale > 0 && Math.abs(event.scale / previous.scale - 1) > 0.3) return;
          const from = pinchFrom.get();
          const shown = frameValue.get();
          const whole = domainValue.get();
          if (!pinching.get() || !from || !shown || !whole || shown.width <= 0) return;
          const next = pinchChartWindow(
            from,
            event.scale / pinchStart.get().scale,
            pinchStart.get().anchor,
            (event.focalX - shown.left) / shown.width,
            whole.start,
            whole.end,
          );
          liveWindow.set(next);
          scheduleOnRN(pinchMoved, next.start, next.end);
        },
        onFinalize: () => {
          'worklet';
          if (!pinching.get()) return;
          pinching.set(false);
          const next = liveWindow.get();
          liveWindow.set(null);
          pinchFrom.set(null);
          scheduleOnRN(pinchEnded, next ? next.start : Number.NaN, next ? next.end : Number.NaN);
        },
      }),
      [
        zoom.canZoom,
        frameValue,
        domainValue,
        index,
        pinching,
        pinchFrom,
        pinchStart,
        liveWindow,
        lastPinch,
        pinchBegan,
        pinchMoved,
        pinchEnded,
      ],
    ),
  );

  const doubleTap = useTapGesture(
    useMemo(
      () => ({
        enabled: zoom.canZoom,
        numberOfTaps: 2,
        maxDistance: 30,
        onActivate: () => {
          'worklet';
          if (!zoomedValue.get()) return;
          index.set(-1);
          scheduleOnRN(zoomOut);
        },
      }),
      [zoom.canZoom, zoomedValue, index, zoomOut],
    ),
  );

  const gesture = useSimultaneousGestures(pan, pinch, doubleTap);

  const lineStyle = useAnimatedStyle(() => {
    const shown = frameValue.get();
    const at = index.get();
    const { times: when } = seriesValue.get();
    if (!shown || at < 0 || at >= when.length) {
      return { opacity: 0, transform: [{ translateX: 0 }] };
    }
    return {
      opacity: cursor.lineOpacity ?? 1,
      transform: [{ translateX: chartX(shown, when[at]) - 0.5 }],
    };
  });
  const dotSize = cursor.radius * 2 + 4;
  const dotStyle = useAnimatedStyle(() => {
    const shown = frameValue.get();
    const at = index.get();
    const { times: when, values: what } = seriesValue.get();
    if (!shown || at < 0 || at >= when.length) {
      return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }] };
    }
    return {
      opacity: 1,
      transform: [
        { translateX: chartX(shown, when[at]) - dotSize / 2 },
        { translateY: chartY(shown, what[at]) - dotSize / 2 },
      ],
    };
  });

  const zoomLabel = zoom.zoomed && frame ? chartWindowLabel(frame) : null;

  return (
    <View style={{ height }}>
      <GestureDetector gesture={gesture}>
        <View
          style={StyleSheet.absoluteFill}
          {...accessibility}
          onLayout={(event) => onWidth(event.nativeEvent.layout.width)}
        >
          {children}
          {frame && (
            <>
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.cursorLine,
                  {
                    top: frame.top,
                    height: Math.max(frame.height, 0),
                    backgroundColor: cursor.line,
                  },
                  lineStyle,
                ]}
              />
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.cursorDot,
                  {
                    width: dotSize,
                    height: dotSize,
                    borderRadius: dotSize / 2,
                    backgroundColor: cursor.dot,
                    borderColor: cursor.ring,
                  },
                  dotStyle,
                ]}
              />
            </>
          )}
        </View>
      </GestureDetector>
      {overlay}
      {zoomLabel && frame && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Showing ${zoomLabel}. Zoom out to the whole range`}
          onPress={zoomOut}
          hitSlop={8}
          style={[
            styles.zoomPill,
            {
              top: frame.top + 2,
              left: frame.left + 4,
              backgroundColor: colors.surface2,
              borderColor: colors.lineStrong,
            },
          ]}
        >
          <Text style={[type.caption, type.number, styles.zoomText, { color: colors.secondary }]}>
            {zoomLabel}
          </Text>
          <Icon name="close" size={12} color={colors.muted} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cursorLine: { position: 'absolute', left: 0, width: 1 },
  cursorDot: { position: 'absolute', left: 0, top: 0, borderWidth: 2 },
  zoomPill: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 24,
    paddingLeft: 10,
    paddingRight: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  zoomText: { fontWeight: '600' },
});
