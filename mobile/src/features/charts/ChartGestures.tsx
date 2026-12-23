import {
  createContext,
  useCallback,
  useContext,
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
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Text as SvgText } from 'react-native-svg';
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
  panChartWindow,
  pinchChartWindow,
  sameChartWindow,
  type ChartFrame,
  type ChartWindow,
} from '../../../../frontend/src/chartViewport';
import { haptics } from '../../ui/haptics';
import {
  chartLayerOpacity,
  chartMotionExtent,
  chartPinnedShift,
  chartShift,
  type ChartLabelPin,
} from './chartMotion';
import { Icon } from '../../ui/Icon';
import { useTheme } from '../../ui/theme';

// Touch for the app's time charts, as on the web's TrendChart: a finger scrubs the readings (the
// cursor moves on the UI thread; the readout changes only when the reading does), two fingers
// zoom and pan a window of time (chartViewport.ts), and a double tap or the dates pill zooms out.
//
// While fingers move, nothing is redrawn: the chart's series sit in a layer (ChartMovingLayer)
// that the UI thread moves and stretches to the live window, and its labels slide with it
// (ChartMovingLabels). Both stay mounted at rest, so a pinch starts by moving what is already
// drawn. A moment after a chart first draws, it also keeps its series drawn a view's width either
// side of the view (and the dates there labelled), all but invisible until fingers move the view,
// so a pan or pinch out that far draws nothing either; only when the view leaves that drawing is
// a wider layer drawn around it. Lifting the fingers redraws the chart once at the new window,
// both drawings in the same frame. (react-native-svg redraws a whole drawing into a new bitmap for
// any change to it, so a pinch that redraws each frame misses frames.)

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
  /**
   * While fingers move and the view has left what the chart drew at rest, the window a wider
   * moving layer is drawn around; null otherwise (a pinch that stays inside moves the rest drawing).
   */
  moving: ChartWindow | null;
  zoomed: boolean;
  canZoom: boolean;
  domain: ChartWindow | null;
  /** The usual view (from the range chip). */
  base: ChartWindow | null;
  move: (start: number, end: number) => void;
  settle: (start: number, end: number) => void;
  cancel: () => void;
  reset: () => void;
}

/** How long after a chart first draws it draws the layer kept for moving views (`drawsAhead`). */
const AHEAD_DELAY_MS = 600;

/**
 * Whether a chart keeps its series drawn a view's width either side of the settled view yet (see
 * ChartGestureArea's `drawsAhead`): from a moment after it first draws, so that wider layer doesn't
 * slow the chart's first frame, and only while it can zoom. After that it is redrawn with each
 * settled view, in the same frame.
 */
export function useDrawAhead(drawn: boolean, canZoom: boolean) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (on || !drawn || !canZoom) return;
    const timer = setTimeout(() => setOn(true), AHEAD_DELAY_MS);
    return () => clearTimeout(timer);
  }, [on, drawn, canZoom]);
  return on && canZoom;
}

/**
 * A chart's zoom: `domain` is everything it can show, `base` its usual view (from the range chip).
 * While fingers move, the live window stays on the UI thread; `moving` changes only when the
 * moving layer needs drawing around a new window.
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
  const [moving, setMoving] = useState<ChartWindow | null>(null);
  const current = controlled ? (zoom ?? null) : ownZoom?.key === baseKey ? ownZoom.zoom : null;
  const committed = useMemo(
    () =>
      domain && base && current
        ? clampChartWindow(current.start, current.end, domain.start, domain.end)
        : base,
    [domain, base, current],
  );
  const canZoom = Boolean(
    zoomable && domain && domain.end - domain.start > MIN_CHART_WINDOW_MS && pointCount > 1,
  );
  const zoomed = Boolean(canZoom && committed && base && !sameChartWindow(committed, base));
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
  const move = useCallback((start: number, end: number) => setMoving({ start, end }), []);
  const settle = useCallback(
    (start: number, end: number) => {
      setMoving(null);
      apply({ start, end });
    },
    [apply],
  );
  const cancel = useCallback(() => setMoving(null), []);
  const reset = useCallback(() => {
    setMoving(null);
    apply(null);
  }, [apply]);
  return { committed, moving, zoomed, canZoom, domain, base, move, settle, cancel, reset };
}

/** What the UI thread keeps while fingers move a chart's view (by pinching or panning). */
interface MotionValues {
  /** The window shown now; it stays after the fingers lift, until the chart is redrawn there. */
  live: SharedValue<ChartWindow | null>;
  /** Whether the view moved since the fingers came down. */
  moved: SharedValue<boolean>;
  /** What the moving layer was last asked to draw, and when; and when the pill last heard. */
  cover: SharedValue<ChartWindow | null>;
  redrawAt: SharedValue<number>;
  labelAt: SharedValue<number>;
  /** The gestures moving the view now (a pinch and a two-finger pan can overlap). */
  movers: SharedValue<number>;
}

/**
 * A gesture starts moving the view from `from`, over a drawing of `drawn`; true for the first (the
 * chart starts moving).
 */
function motionBegin(motion: MotionValues, from: ChartWindow, drawn: ChartWindow | null) {
  'worklet';
  const first = motion.movers.get() === 0;
  motion.movers.set(motion.movers.get() + 1);
  if (!first) return false;
  motion.live.set(from);
  motion.moved.set(false);
  motion.cover.set(drawn ?? from);
  // The first time the view leaves the drawing, a wider one is drawn straight away.
  motion.redrawAt.set(0);
  motion.labelAt.set(0);
  return true;
}

/**
 * The view moves to `next`. 2: redraw the moving layer around it (the view left what it drew,
 * at most four times a second); 1: name it in the pill (at most ten times a second); 0: neither.
 */
function motionStep(motion: MotionValues, next: ChartWindow, domain: ChartWindow | null) {
  'worklet';
  motion.live.set(next);
  motion.moved.set(true);
  const now = Date.now();
  const cover = motion.cover.get();
  if (
    cover &&
    (next.start < cover.start || next.end > cover.end) &&
    now - motion.redrawAt.get() >= 250
  ) {
    motion.redrawAt.set(now);
    motion.labelAt.set(now);
    motion.cover.set(chartMotionExtent(next, domain));
    return 2;
  }
  if (now - motion.labelAt.get() >= 100) {
    motion.labelAt.set(now);
    return 1;
  }
  return 0;
}

/**
 * A gesture stops moving the view. Undefined while another still moves it; otherwise the window
 * to settle on, or null when the view never moved.
 */
function motionEnd(motion: MotionValues): ChartWindow | null | undefined {
  'worklet';
  const left = Math.max(motion.movers.get() - 1, 0);
  motion.movers.set(left);
  if (left > 0) return undefined;
  return motion.moved.get() ? motion.live.get() : null;
}

/** The live window while fingers move (null otherwise), for the moving layers under a chart. */
const ChartMotion = createContext<SharedValue<ChartWindow | null> | null>(null);

/**
 * A drawing of the window `frame` shows, laid out across `from`–`to` (chart x, so it may reach
 * past the plot) and `top`–`bottom` (chart y; the drawing inside starts at `top`), moved and
 * stretched with the live window on the UI thread and clipped to the plot's sides (`clip`). Give it
 * a `key` of its window, so a new drawing starts where the live window puts it. `shows` 'still'
 * shows it only while the view is still, 'moving' only while fingers move the view (a drawing
 * kept ready for that, so a gesture needs no redraw as it starts).
 */
export function ChartMovingLayer({
  frame,
  from,
  to,
  top = 0,
  bottom,
  clip,
  shows = 'always',
  children,
}: {
  frame: ChartFrame;
  from: number;
  to: number;
  top?: number;
  bottom: number;
  clip: { left: number; right: number };
  shows?: 'always' | 'still' | 'moving';
  children: ReactNode;
}) {
  const live = useContext(ChartMotion);
  const { start, end, left, width } = frame;
  const centre = (from + to) / 2;
  const height = Math.max(bottom - top, 0);
  const moved = useAnimatedStyle(() => {
    const { k, e } = chartShift(left, width, start, end, live ? live.get() : null);
    // Scaling is about the layer's centre.
    const transform = [{ translateX: e - centre * (1 - k) }, { scaleX: k }];
    if (shows === 'always') return { transform };
    return { transform, opacity: chartLayerOpacity(shows, k, e) };
  });
  return (
    <View
      pointerEvents="none"
      style={[
        styles.clip,
        { left: clip.left, top, width: Math.max(clip.right - clip.left, 0), height },
      ]}
    >
      <Animated.View
        style={[styles.layer, { left: from - clip.left, width: to - from, height }, moved]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

/** A chart label (as an SVG text: `y` is its baseline). */
export interface ChartLabel {
  key: string;
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  text: string;
  fontSize: number;
  fontWeight?: '600';
  fill: string;
  /** A label placed by the visible end of a line (a goal) stays there, inside the plot. */
  pin?: ChartLabelPin;
  /** What a screen reader finds on the label, when it should find it. */
  accessibilityLabel?: string;
  /** Placed beside the view, for a moving view to bring in: shown only while fingers move it. */
  beside?: boolean;
}

const LABEL_BOX = { width: 176, height: 18, baseline: 13 };

/**
 * Labels placed for the window `frame` shows, sliding (not stretching) with the live window on
 * the UI thread, inside `clip` (chart coordinates).
 */
export function ChartMovingLabels({
  frame,
  labels,
  clip,
}: {
  frame: ChartFrame;
  labels: ChartLabel[];
  clip: { left: number; top: number; right: number; bottom: number };
}) {
  return (
    <View
      pointerEvents="none"
      style={[
        styles.clip,
        {
          left: clip.left,
          top: clip.top,
          width: Math.max(clip.right - clip.left, 0),
          height: Math.max(clip.bottom - clip.top, 0),
        },
      ]}
    >
      {labels.map((label) => (
        <MovingLabel key={label.key} frame={frame} label={label} origin={clip} />
      ))}
    </View>
  );
}

function MovingLabel({
  frame,
  label,
  origin,
}: {
  frame: ChartFrame;
  label: ChartLabel;
  origin: { left: number; top: number };
}) {
  const live = useContext(ChartMotion);
  const { start, end, left, width } = frame;
  const { x, pin, beside } = label;
  const moved = useAnimatedStyle(() => {
    const { k, e } = chartShift(left, width, start, end, live ? live.get() : null);
    if (beside) {
      return {
        transform: [{ translateX: x * (k - 1) + e }],
        opacity: chartLayerOpacity('moving', k, e),
      };
    }
    if (!pin) return { transform: [{ translateX: x * (k - 1) + e }] };
    const { dx, dy } = chartPinnedShift(pin, k, e);
    return { transform: [{ translateX: dx }, { translateY: dy }] };
  });
  const boxLeft =
    label.anchor === 'start'
      ? x - 2
      : label.anchor === 'end'
        ? x - LABEL_BOX.width + 2
        : x - LABEL_BOX.width / 2;
  return (
    <Animated.View
      style={[
        styles.label,
        {
          left: boxLeft - origin.left,
          top: label.y - LABEL_BOX.baseline - origin.top,
          width: LABEL_BOX.width,
          height: LABEL_BOX.height,
        },
        moved,
      ]}
    >
      <Svg width={LABEL_BOX.width} height={LABEL_BOX.height}>
        <SvgText
          accessibilityLabel={label.accessibilityLabel}
          x={x - boxLeft}
          y={LABEL_BOX.baseline}
          fontSize={label.fontSize}
          fontWeight={label.fontWeight}
          fill={label.fill}
          textAnchor={label.anchor}
        >
          {label.text}
        </SvgText>
      </Svg>
    </Animated.View>
  );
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
  drawsAhead = false,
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
  /**
   * The chart also keeps its series drawn a view's width either side of the settled view (in a
   * layer shown only while fingers move), so a gesture moves that far before anything is redrawn.
   */
  drawsAhead?: boolean;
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
  // The window the chart's series are drawn around now: the settled view (with the drawing kept
  // either side of it, when the chart keeps one), or the wider layer drawn once a moving view left
  // that. A gesture moves this drawing until the view leaves it.
  const drawn = zoom.moving
    ? chartMotionExtent(zoom.moving, zoom.domain)
    : drawsAhead && zoom.committed
      ? chartMotionExtent(zoom.committed, zoom.domain)
      : zoom.committed;
  const drawnValue = useSharedValue<ChartWindow | null>(drawn);
  const panStart = useSharedValue({ y: 0, active: false });
  const twoPanning = useSharedValue(false);
  const twoPanFrom = useSharedValue<{ window: ChartWindow; x: number; last: number } | null>(null);
  const motionMoved = useSharedValue(false);
  const coverValue = useSharedValue<ChartWindow | null>(null);
  const redrawAt = useSharedValue(0);
  const labelAt = useSharedValue(0);
  const movers = useSharedValue(0);
  const motion = useMemo<MotionValues>(
    () => ({
      live: liveWindow,
      moved: motionMoved,
      cover: coverValue,
      redrawAt,
      labelAt,
      movers,
    }),
    [liveWindow, motionMoved, coverValue, redrawAt, labelAt, movers],
  );

  // What the UI runtime holds. It starts with the first render's values, so the effects below
  // copy only changes across (a series of every reading is not small).
  const sent = useRef({ frame, times, values, domain: zoom.domain, zoomed: zoom.zoomed, drawn });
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
  useLayoutEffect(() => {
    const was = sent.current.drawn;
    if (was === drawn || (was && drawn && sameChartWindow(was, drawn))) return;
    sent.current.drawn = drawn;
    drawnValue.set(drawn);
  }, [drawn, drawnValue]);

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
  // The window the dates pill names while fingers move (a few times a second at most).
  const [liveLabel, setLiveLabel] = useState<ChartWindow | null>(null);
  // The chart's drawing is already mounted in its moving layer, so a gesture starting needs no
  // redraw: only the reading readout closes and an enclosing scroll view holds still.
  const pinchBegan = useCallback(() => {
    reported.current = null;
    latest.current.onSelect(null);
    latest.current.onPinchActiveChange?.(true);
  }, []);
  // The pill hears at most ten times a second, so the last moves before the fingers stop can miss
  // it. Once it stops hearing, it reads the live window once more.
  const trailing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopTrailing = useCallback(() => {
    if (trailing.current !== null) clearTimeout(trailing.current);
    trailing.current = null;
  }, []);
  useEffect(() => stopTrailing, [stopTrailing]);
  const liveMoved = useCallback(
    (start: number, end: number, redraw: boolean) => {
      setLiveLabel({ start, end });
      if (redraw) latest.current.zoom.move(start, end);
      stopTrailing();
      trailing.current = setTimeout(() => {
        trailing.current = null;
        const last = liveWindow.get();
        if (!last) return;
        setLiveLabel((shown) =>
          shown && sameChartWindow(shown, last) ? shown : { start: last.start, end: last.end },
        );
      }, 150);
    },
    [liveWindow, stopTrailing],
  );
  const pinchEnded = useCallback(
    (start: number, end: number) => {
      stopTrailing();
      setLiveLabel(null);
      latest.current.onPinchActiveChange?.(false);
      if (Number.isFinite(start) && Number.isFinite(end)) {
        latest.current.zoom.settle(start, end);
      } else {
        latest.current.zoom.cancel();
        // The view never moved, so the drawing is where it was.
        if (movers.get() === 0) liveWindow.set(null);
      }
    },
    [stopTrailing, movers, liveWindow],
  );
  // Once the chart is drawn at rest at the settled window, the live window has done its job (the
  // new drawing is unmoved by it either way). Not while another gesture already moves the view.
  const restKey =
    zoom.moving === null && zoom.committed ? `${zoom.committed.start}:${zoom.committed.end}` : null;
  useEffect(() => {
    if (restKey !== null && movers.get() === 0) liveWindow.set(null);
  }, [restKey, movers, liveWindow]);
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
          // A pinch straight after another (or joining a two-finger pan) starts where the view
          // is, even before the chart is redrawn there.
          const from = liveWindow.get() ?? { start: shown.start, end: shown.end };
          pinching.set(true);
          index.set(-1);
          pinchFrom.set(from);
          pinchStart.set({
            scale: event.scale || 1,
            anchor: (event.focalX - shown.left) / shown.width,
          });
          lastPinch.set({ focalX: event.focalX, scale: event.scale || 1 });
          if (motionBegin(motion, from, drawnValue.get())) scheduleOnRN(pinchBegan);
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
          const step = motionStep(motion, next, whole);
          if (step) scheduleOnRN(liveMoved, next.start, next.end, step === 2);
        },
        onFinalize: () => {
          'worklet';
          if (!pinching.get()) return;
          pinching.set(false);
          pinchFrom.set(null);
          // Two fingers still panning carry on from where the pinch left the view.
          const panned = twoPanFrom.get();
          if (twoPanning.get() && panned) {
            twoPanFrom.set({
              window: liveWindow.get() ?? panned.window,
              x: panned.last,
              last: panned.last,
            });
          }
          // The live window stays until the chart is redrawn at it (the effect above clears it).
          const next = motionEnd(motion);
          if (next === undefined) return;
          scheduleOnRN(pinchEnded, next ? next.start : Number.NaN, next ? next.end : Number.NaN);
        },
      }),
      [
        zoom.canZoom,
        frameValue,
        domainValue,
        drawnValue,
        index,
        pinching,
        pinchFrom,
        pinchStart,
        liveWindow,
        lastPinch,
        twoPanning,
        twoPanFrom,
        motion,
        pinchBegan,
        liveMoved,
        pinchEnded,
      ],
    ),
  );

  // Two fingers moving sideways without spreading pan the view (a pinch needs a spread to start).
  const twoFingerPan = usePanGesture(
    useMemo(
      () => ({
        enabled: zoom.canZoom,
        minPointers: 2,
        activeOffsetX: [-6, 6] as [number, number],
        failOffsetY: [-14, 14] as [number, number],
        onActivate: (event: { translationX: number }) => {
          'worklet';
          const shown = frameValue.get();
          if (!shown || shown.width <= 0) return;
          const from = liveWindow.get() ?? { start: shown.start, end: shown.end };
          twoPanning.set(true);
          index.set(-1);
          twoPanFrom.set({ window: from, x: event.translationX, last: event.translationX });
          if (motionBegin(motion, from, drawnValue.get())) scheduleOnRN(pinchBegan);
        },
        onUpdate: (event: { translationX: number; numberOfPointers?: number }) => {
          'worklet';
          const held = twoPanFrom.get();
          if (!twoPanning.get() || !held) return;
          // A finger lifting or landing moves the centre in one step; carry on from there rather
          // than jumping. A pinch, once started, moves the view instead.
          const live = liveWindow.get() ?? held.window;
          if (
            (event.numberOfPointers !== undefined && event.numberOfPointers < 2) ||
            Math.abs(event.translationX - held.last) > 40 ||
            pinching.get()
          ) {
            twoPanFrom.set({ window: live, x: event.translationX, last: event.translationX });
            return;
          }
          twoPanFrom.set({ ...held, last: event.translationX });
          const shown = frameValue.get();
          const whole = domainValue.get();
          if (!shown || !whole || shown.width <= 0) return;
          const next = panChartWindow(
            held.window,
            -(event.translationX - held.x) / shown.width,
            whole.start,
            whole.end,
          );
          const step = motionStep(motion, next, whole);
          if (step) scheduleOnRN(liveMoved, next.start, next.end, step === 2);
        },
        onFinalize: () => {
          'worklet';
          if (!twoPanning.get()) return;
          twoPanning.set(false);
          twoPanFrom.set(null);
          const next = motionEnd(motion);
          if (next === undefined) return;
          scheduleOnRN(pinchEnded, next ? next.start : Number.NaN, next ? next.end : Number.NaN);
        },
      }),
      [
        zoom.canZoom,
        frameValue,
        domainValue,
        drawnValue,
        index,
        pinching,
        liveWindow,
        twoPanning,
        twoPanFrom,
        motion,
        pinchBegan,
        liveMoved,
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

  const gesture = useSimultaneousGestures(pan, pinch, twoFingerPan, doubleTap);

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

  // The pill names the live window while fingers move, and the zoom otherwise.
  const pill = liveLabel
    ? sameChartWindow(liveLabel, zoom.base)
      ? null
      : liveLabel
    : zoom.zoomed
      ? zoom.committed
      : null;
  const zoomLabel = pill && frame ? chartWindowLabel(pill) : null;

  return (
    <View style={{ height }}>
      <GestureDetector gesture={gesture}>
        <View
          style={StyleSheet.absoluteFill}
          {...accessibility}
          onLayout={(event) => onWidth(event.nativeEvent.layout.width)}
        >
          <ChartMotion.Provider value={liveWindow}>{children}</ChartMotion.Provider>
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
  clip: { position: 'absolute', top: 0, overflow: 'hidden' },
  layer: { position: 'absolute', top: 0 },
  label: { position: 'absolute' },
});
