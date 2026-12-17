import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { EDGE_SWIPE_START_PX } from './edgeSwipe';
import { chartDateTicks, chartPointerX, goalLabelPlacement } from './chartLayout';
import {
  CHART_DAY_MS,
  chartAreaPath,
  chartDotsPath,
  chartIndexRange,
  chartLinePath,
  chartLowerBound,
  chartRecordIndexes,
  chartTimeAt,
  chartValueAt,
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
} from './chartViewport';
import { chartYearChange, chartYearLabel, chartYears, chartYearSummary } from './chartYears';
import { Icon } from './Icon';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from 'react';
import { niceTicks, parseLocalDate, shortDate } from './trainingSummary';

export type { ChartWindow } from './chartViewport';

function useElementSize<T extends HTMLElement>(fallback: number, fallbackHeight = 0) {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: fallback, height: fallbackHeight });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      // Layout width, not the visual box: the landscape viewer rotates the chart with a transform.
      const width = Math.round(element.clientWidth);
      const height = Math.round(element.clientHeight);
      if (width > 0 && height > 0) {
        setSize((current) =>
          current.width === width && current.height === height ? current : { width, height },
        );
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, ...size };
}

export interface TrendPoint {
  date: string;
  value: number;
  /** Secondary tooltip line, e.g. “125 kg × 7 · RPE 8”. */
  detail?: string;
  id?: string;
}

export interface TrendChartProps {
  /** Every point the chart can show, oldest first. `viewStart` picks the usual view. */
  points: TrendPoint[];
  label: string;
  seriesLabel: string;
  unit: string;
  height?: number;
  /** Fit the available height in the expanded viewer and follow viewport changes. */
  fillHeight?: boolean;
  /** Mark each new running maximum as a record. */
  markRecords?: boolean;
  /** Lower-is-better series mark running minimums instead. */
  recordDirection?: 'up' | 'down';
  goal?: number | null;
  goalLabel?: string;
  /** A sloped target line, e.g. a dated bodyweight goal. */
  goalPath?: GoalPath | null;
  area?: boolean;
  /** Extra context drawn as small de-emphasised dots (e.g. daily weigh-ins behind an average). */
  backgroundPoints?: TrendPoint[];
  formatValue?: (value: number) => string;
  onSelect?: (point: TrendPoint) => void;
  /**
   * The first date of the chart's usual view, such as its range chip's; earlier points are
   * reached by pinching out or panning. Undefined shows every point.
   */
  viewStart?: string;
  /**
   * Two-finger pinch zoom and pan (and trackpad pinch, sideways scroll and the + and − keys), on
   * by default. The chart keeps a zoomed view itself unless `onZoomChange` is given: then `zoom`
   * holds it, and null is the usual view.
   */
  zoomable?: boolean;
  zoom?: ChartWindow | null;
  /** Runs when a pinch, pan or reset settles, with the new view (null for the usual view). */
  onZoomChange?: (zoom: ChartWindow | null) => void;
  /**
   * A dotted line at each 1 January, with a pill per year above the plot that shows where that
   * year started and ended. Nothing is drawn while the chart stays inside one year.
   */
  yearLines?: boolean;
  /** A dated event marked with a dotted vertical line and a label, e.g. the latest fresh start. */
  marker?: { date: string; label: string } | null;
}

export interface GoalPath {
  startDate: string;
  startValue: number;
  endDate: string;
  endValue: number;
  label: string;
  minValue?: number;
  maxValue?: number;
}

const defaultFormat = (value: number) => Number(value.toFixed(1)).toLocaleString('en-GB');
/** Room above the plot for the year pills. */
const YEAR_PILL_SPACE = 40;
const PAD = { left: 40, right: 12, top: 12, bottom: 26 };
/** How far the series may draw past the plot's sides, so dots and markers at an edge stay whole. */
const PLOT_BLEED = 5;
/** Where the series layer starts: just left of the plot, so its wipe begins at the first point. */
const SERIES_LEFT = PAD.left - PLOT_BLEED - 3;
/** Two taps this close together (ms, px) reset a zoom. */
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_PX = 32;
/** Trackpad pinches and sideways scrolls settle this long (ms) after their last event. */
const WHEEL_SETTLE_MS = 260;
const KEY_ZOOM = 1.5;
const EMPTY_POINTS: TrendPoint[] = [];

interface Series {
  times: number[];
  values: number[];
}

function seriesOf(points: TrendPoint[]): Series {
  return {
    times: points.map((point) => parseLocalDate(point.date).getTime()),
    values: points.map((point) => point.value),
  };
}

/** The part of a sloped goal inside a window, with its values at the cut ends. */
function goalInWindow(
  goal: GoalPath,
  start: number,
  end: number,
  window: ChartWindow,
): { start: number; end: number; startValue: number; endValue: number } | null {
  const from = Math.max(start, window.start);
  const to = Math.min(end, window.end);
  if (from > to) return null;
  const valueAt = (time: number) =>
    end === start
      ? goal.endValue
      : goal.startValue + ((time - start) / (end - start)) * (goal.endValue - goal.startValue);
  return { start: from, end: to, startValue: valueAt(from), endValue: valueAt(to) };
}

/** Where everything in a trend chart's plot sits for one view. */
interface TrendLayout {
  frame: ChartFrame;
  top: number;
  baseline: number;
  ticks: Array<{ value: number; y: number }>;
  line: string;
  area: string;
  dots: string;
  markers: Array<{ index: number; x: number; y: number }>;
  xTicks: Array<{ x: number; label: string }>;
  goalY: number | null;
  goalLine: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    label: string;
    band: { top: number; bottom: number } | null;
    /** Where the label sits: by the line's end, clear of the plotted series when it can be. */
    text: { x: number; y: number; anchor: 'start' | 'end' };
  } | null;
  years: Array<{ year: number; x0: number; x1: number }>;
  markerLine: { x: number; label: string } | null;
}

export function TrendChart({
  points,
  label,
  seriesLabel,
  unit,
  height: compactHeight = 190,
  fillHeight = false,
  markRecords = false,
  recordDirection = 'up',
  goal = null,
  goalLabel,
  goalPath = null,
  area = true,
  backgroundPoints = EMPTY_POINTS,
  formatValue = defaultFormat,
  onSelect,
  viewStart,
  zoomable = true,
  zoom: zoomProp = null,
  onZoomChange,
  yearLines = false,
  marker = null,
}: TrendChartProps) {
  const { ref, width, height: measuredHeight } = useElementSize<HTMLDivElement>(340, compactHeight);
  const height = fillHeight ? measuredHeight : compactHeight;
  const [active, setActive] = useState<number | null>(null);
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const [ownZoom, setOwnZoom] = useState<ChartWindow | null>(null);
  // The view while a pinch, pan or trackpad zoom is under way; it settles into the zoom.
  const [live, setLive] = useState<ChartWindow | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const clipId = `pulse-chart-clip-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const controlled = onZoomChange !== undefined;
  const zoom = controlled ? zoomProp : ownZoom;

  const series = useMemo(() => seriesOf(points), [points]);
  const background = useMemo(() => seriesOf(backgroundPoints), [backgroundPoints]);
  const goalStart = goalPath ? parseLocalDate(goalPath.startDate).getTime() : null;
  const goalEnd = goalPath ? parseLocalDate(goalPath.endDate).getTime() : null;
  const markerTime = marker ? parseLocalDate(marker.date).getTime() : null;

  // Everything the chart can show, and its usual view: from `viewStart` on, beginning at the
  // first thing drawn there, as a range of the data does.
  const { domain, base } = useMemo(() => {
    const ends = [
      series.times[0],
      series.times.at(-1),
      background.times[0],
      background.times.at(-1),
      goalStart,
      goalEnd,
      markerTime,
    ].filter((time): time is number => typeof time === 'number');
    if (!series.times.length || !ends.length) return { domain: null, base: null };
    const whole = { start: Math.min(...ends), end: Math.max(...ends) };
    if (!viewStart) return { domain: whole, base: whole };
    const cutoff = parseLocalDate(viewStart).getTime();
    const firstShown = chartLowerBound(series.times, cutoff);
    // Nothing of the series in the range: the chart says so, as it did before zooming existed.
    if (firstShown >= series.times.length) return { domain: whole, base: null };
    const firsts = [
      series.times[firstShown],
      background.times[chartLowerBound(background.times, cutoff)],
      goalEnd !== null && goalStart !== null && goalEnd >= cutoff
        ? Math.max(goalStart, cutoff)
        : undefined,
      markerTime !== null && markerTime >= cutoff ? markerTime : undefined,
    ].filter((time): time is number => typeof time === 'number');
    const start = firsts.length ? Math.min(...firsts) : whole.end;
    return { domain: whole, base: { start, end: whole.end } };
  }, [series, background, goalStart, goalEnd, markerTime, viewStart]);

  const committed = useMemo(
    () =>
      domain && base && zoom
        ? clampChartWindow(zoom.start, zoom.end, domain.start, domain.end)
        : base,
    [domain, base, zoom],
  );
  const shown = live ?? committed;
  const canZoom = Boolean(
    zoomable && domain && domain.end - domain.start > MIN_CHART_WINDOW_MS && points.length > 1,
  );
  const zoomed = Boolean(canZoom && shown && base && !sameChartWindow(shown, base));

  // The value axis and records follow the settled view, and hold still while fingers move.
  const scale = useMemo(() => {
    if (!committed || !series.times.length) return null;
    let [first, last] = chartVisibleRange(series.times, committed.start, committed.end);
    if (last < first) [first, last] = chartIndexRange(series.times, committed.start, committed.end);
    const [backFirst, backLast] = chartVisibleRange(
      background.times,
      committed.start,
      committed.end,
    );
    const values = [
      ...series.values.slice(first, last + 1),
      ...background.values.slice(backFirst, backLast + 1),
    ];
    // Where the line crosses the window's edges, so a zoomed line stays inside the axis.
    for (const edge of [committed.start, committed.end]) {
      const value = chartValueAt(series.times, series.values, edge);
      if (value !== null) values.push(value);
    }
    if (goal !== null) values.push(goal);
    if (goalPath && goalStart !== null && goalEnd !== null) {
      const visible = goalInWindow(goalPath, goalStart, goalEnd, committed);
      if (visible) {
        values.push(visible.startValue, visible.endValue);
        if (goalPath.minValue != null && goalPath.maxValue != null) {
          values.push(goalPath.minValue, goalPath.maxValue);
        }
      }
    }
    const ticks = niceTicks(Math.min(...values), Math.max(...values), 4);
    const records = markRecords
      ? new Set(chartRecordIndexes(series.values, first, last, recordDirection))
      : new Set<number>();
    return { ticks, yMin: ticks[0], yMax: ticks[ticks.length - 1], records };
  }, [
    committed,
    series,
    background,
    goal,
    goalPath,
    goalStart,
    goalEnd,
    markRecords,
    recordDirection,
  ]);

  const layout = useMemo((): TrendLayout | null => {
    if (!shown || !scale) return null;
    const years = yearLines ? chartYears(shown.start, shown.end) : [];
    const top = years.length ? YEAR_PILL_SPACE : PAD.top;
    const plotWidth = Math.max(width - PAD.left - PAD.right, 10);
    const frame: ChartFrame = {
      left: PAD.left,
      width: plotWidth,
      top,
      height: height - top - PAD.bottom,
      start: shown.start,
      end: shown.end,
      yMin: scale.yMin,
      yMax: scale.yMax,
    };
    const x = (time: number) => chartX(frame, time);
    const y = (value: number) => chartY(frame, value);
    const [first, last] = chartIndexRange(series.times, shown.start, shown.end);
    const line = chartLinePath(series.times, series.values, first, last, frame);
    const baseline = y(scale.yMin);
    const [backFirst, backLast] = chartVisibleRange(background.times, shown.start, shown.end);
    const markers: TrendLayout['markers'] = [];
    for (let index = first; index <= last; index += 1) {
      const time = series.times[index];
      const marked = markRecords ? scale.records.has(index) : index === series.times.length - 1;
      if (marked && time >= shown.start && time <= shown.end) {
        markers.push({ index, x: x(time), y: y(series.values[index]) });
      }
    }
    // Month labels cover a long span even with one reading; a short single reading names its day.
    const monthTicks = (shown.end - shown.start) / CHART_DAY_MS > 45;
    const goalSegment =
      goalPath && goalStart !== null && goalEnd !== null
        ? goalInWindow(goalPath, goalStart, goalEnd, shown)
        : null;
    const markerX = markerTime === null ? null : x(markerTime);
    const goalCoords =
      goalPath && goalSegment
        ? {
            x1: x(goalSegment.start),
            y1: y(goalSegment.startValue),
            x2: x(goalSegment.end),
            y2: y(goalSegment.endValue),
            label: goalPath.label,
          }
        : null;
    const goalBand =
      goalPath && goalPath.minValue != null && goalPath.maxValue != null
        ? { top: y(goalPath.maxValue), bottom: y(goalPath.minValue) }
        : null;
    const [visibleFirst, visibleLast] = chartVisibleRange(series.times, shown.start, shown.end);
    const seriesCoords: { x: number; y: number }[] = [];
    if (goalCoords) {
      for (let index = visibleFirst; index <= visibleLast; index += 1) {
        seriesCoords.push({ x: x(series.times[index]), y: y(series.values[index]) });
      }
    }
    return {
      frame,
      top,
      baseline,
      ticks: scale.ticks.map((tick) => ({ value: tick, y: y(tick) })),
      line,
      area: area ? chartAreaPath(series.times, first, last, frame, line, baseline) : '',
      dots: chartDotsPath(background.times, background.values, backFirst, backLast, frame),
      markers,
      xTicks:
        points.length === 1 && !monthTicks
          ? [{ x: x(series.times[0]), label: shortDate(points[0].date) }]
          : chartDateTicks(shown.start, shown.end, plotWidth, x),
      goalY: goal === null ? null : y(goal),
      goalLine: goalCoords
        ? {
            ...goalCoords,
            band: goalBand,
            text: goalLabelPlacement(
              goalCoords,
              { width, height, plotRight: width - PAD.right, plotBottom: height - PAD.bottom },
              goalBand?.top ?? null,
              seriesCoords,
            ),
          }
        : null,
      years: years.map((item) => ({ year: item.year, x0: x(item.start), x1: x(item.end) })),
      markerLine:
        marker && markerX !== null && markerX >= PAD.left - 1 && markerX <= width - PAD.right + 1
          ? { x: markerX, label: marker.label }
          : null,
    };
  }, [
    shown,
    scale,
    yearLines,
    width,
    height,
    series,
    background,
    markRecords,
    area,
    points,
    goal,
    goalPath,
    goalStart,
    goalEnd,
    markerTime,
    marker,
  ]);

  // Changing the data or its range replays the draw-in; zooming and reading values do not.
  const baseKey = `${points.length}:${points[0]?.date}:${points.at(-1)?.date}:${points.at(-1)?.value}:${base?.start}:${base?.end}`;
  const drawKeyRef = useRef(baseKey);
  if (!zoom && !live) drawKeyRef.current = baseKey;
  const drawKey = drawKeyRef.current;

  // The latest values for the gesture listeners, which are attached once.
  const latest = useRef({ shown, base, domain, layout, controlled });
  latest.current = { shown, base, domain, layout, controlled };
  const onZoomChangeRef = useRef(onZoomChange);
  onZoomChangeRef.current = onZoomChange;
  // While fingers from a pinch stay down, they must not scrub the chart.
  const pinchTouchRef = useRef(false);
  // The chart's screen geometry, read once per touch or hover rather than on every move.
  const matrixRef = useRef<DOMMatrix | null>(null);
  const liveRef = useRef<ChartWindow | null>(null);
  const frameRef = useRef(0);
  const settleTimerRef = useRef<number | undefined>(undefined);
  const tapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const downRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const applyZoom = useCallback((next: ChartWindow | null) => {
    if (latest.current.controlled) onZoomChangeRef.current?.(next);
    else setOwnZoom(next);
  }, []);

  /** Shows a view at the next frame (several moves in one frame draw once). */
  const preview = useCallback((next: ChartWindow) => {
    liveRef.current = next;
    if (frameRef.current) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = 0;
      if (liveRef.current) setLive(liveRef.current);
    });
  }, []);

  /** Settles the view being previewed: back to the usual view when it matches it. */
  const settle = useCallback(() => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = undefined;
    const next = liveRef.current;
    liveRef.current = null;
    setLive(null);
    if (!next) return;
    const usual = latest.current.base;
    applyZoom(usual && sameChartWindow(next, usual) ? null : next);
  }, [applyZoom]);

  const resetZoom = useCallback(() => {
    liveRef.current = null;
    setLive(null);
    setActive(null);
    applyZoom(null);
  }, [applyZoom]);

  const readMatrix = useCallback(() => {
    matrixRef.current ??= svgRef.current?.getScreenCTM() ?? null;
    return matrixRef.current;
  }, []);

  /** Where a screen point falls across the plot: 0 at its left edge, 1 at its right. */
  const plotFraction = useCallback(
    (clientX: number, clientY: number) => {
      const matrix = readMatrix();
      const frame = latest.current.layout?.frame;
      if (!matrix || !frame) return 0.5;
      const chartXAt = chartPointerX(clientX, clientY, matrix);
      if (chartXAt === null) return 0.5;
      return (chartXAt - frame.left) / frame.width;
    },
    [readMatrix],
  );

  useEffect(() => {
    setActive(null);
  }, [points]);

  useEffect(() => {
    setPickedYear(null);
  }, [yearLines]);

  // A new range or data shows the usual view again.
  useEffect(() => {
    if (!controlled) setOwnZoom(null);
  }, [controlled, base?.start, base?.end]);

  useEffect(() => {
    const container = ref.current;
    if (!container || !canZoom) return;
    let pinch: {
      from: ChartWindow;
      startDistance: number;
      startAnchor: number;
      ids: [number, number] | null;
    } | null = null;
    let wheelFrom: ChartWindow | null = null;
    const trackedIds = (touches: TouchList): [number, number] | null => {
      if (touches.length < 2) return null;
      const first = touches[0].identifier;
      const second = touches[1].identifier;
      return typeof first === 'number' && typeof second === 'number' && first !== second
        ? [first, second]
        : null;
    };
    const pair = (touches: TouchList, ids: [number, number] | null): [Touch, Touch] | null => {
      if (touches.length < 2) return null;
      if (ids === null) return [touches[0], touches[1]];
      let first: Touch | null = null;
      let second: Touch | null = null;
      for (let i = 0; i < touches.length; i += 1) {
        if (touches[i].identifier === ids[0]) first = touches[i];
        else if (touches[i].identifier === ids[1]) second = touches[i];
      }
      return first && second ? [first, second] : null;
    };
    const distance = ([first, second]: [Touch, Touch]) =>
      Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
    const anchor = ([first, second]: [Touch, Touch]) =>
      plotFraction((first.clientX + second.clientX) / 2, (first.clientY + second.clientY) / 2);
    const startPinch = (touches: TouchList) => {
      const ids = trackedIds(touches);
      const fingers = pair(touches, ids);
      const from = liveRef.current ?? latest.current.shown;
      pinchTouchRef.current = true;
      setActive(null);
      if (!fingers || !from) return;
      const startDistance = distance(fingers);
      if (startDistance <= 0) return;
      matrixRef.current = null;
      pinch = { from, startDistance, startAnchor: anchor(fingers), ids };
    };
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 2) return;
      event.preventDefault();
      startPinch(event.touches);
    };
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length < 2) return;
      // Rescue a pinch if finger 2 landed just outside the container or on a sibling overlay.
      if (pinch === null) {
        if (event.touches.length !== 2) return;
        event.preventDefault();
        startPinch(event.touches);
        return;
      }
      const fingers = pair(event.touches, pinch.ids);
      const whole = latest.current.domain;
      if (!fingers || !whole) {
        pinch = null;
        settle();
        return;
      }
      event.preventDefault();
      preview(
        pinchChartWindow(
          pinch.from,
          distance(fingers) / pinch.startDistance,
          pinch.startAnchor,
          anchor(fingers),
          whole.start,
          whole.end,
        ),
      );
    };
    const onTouchEnd = (event: TouchEvent) => {
      if (pinch !== null && (event.touches.length < 2 || !pair(event.touches, pinch.ids))) {
        pinch = null;
        settle();
      }
      if (event.touches.length === 0) pinchTouchRef.current = false;
    };
    // Trackpads report a pinch as a wheel event with ctrlKey set; a sideways scroll pans.
    const onWheel = (event: WheelEvent) => {
      const { domain: whole, shown: now, base: usual } = latest.current;
      if (!whole || !now || !usual) return;
      const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const zoomedIn = !sameChartWindow(liveRef.current ?? now, usual);
      if (!event.ctrlKey && !(sideways && zoomedIn)) return;
      event.preventDefault();
      if (settleTimerRef.current === undefined) {
        matrixRef.current = null;
        wheelFrom = liveRef.current ?? now;
        setActive(null);
      }
      window.clearTimeout(settleTimerRef.current);
      const from = liveRef.current ?? wheelFrom ?? now;
      const plotWidth = latest.current.layout?.frame.width ?? 1;
      if (event.ctrlKey) {
        const at = plotFraction(event.clientX, event.clientY);
        preview(
          pinchChartWindow(from, Math.exp(-event.deltaY / 100), at, at, whole.start, whole.end),
        );
      } else {
        preview(panChartWindow(from, event.deltaX / plotWidth, whole.start, whole.end));
      }
      settleTimerRef.current = window.setTimeout(() => {
        wheelFrom = null;
        settle();
      }, WHEEL_SETTLE_MS);
    };
    // Safari's own pinch gesture would zoom the page instead of the chart.
    const onGesture = (event: Event) => event.preventDefault();
    container.addEventListener('touchstart', onTouchStart, { passive: false });
    container.addEventListener('touchmove', onTouchMove, { passive: false });
    container.addEventListener('touchend', onTouchEnd);
    container.addEventListener('touchcancel', onTouchEnd);
    container.addEventListener('wheel', onWheel, { passive: false });
    container.addEventListener('gesturestart', onGesture);
    container.addEventListener('gesturechange', onGesture);
    container.addEventListener('gestureend', onGesture);
    return () => {
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', onTouchEnd);
      container.removeEventListener('touchcancel', onTouchEnd);
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('gesturestart', onGesture);
      container.removeEventListener('gesturechange', onGesture);
      container.removeEventListener('gestureend', onGesture);
      if (pinch !== null || settleTimerRef.current !== undefined) settle();
      pinchTouchRef.current = false;
    };
  }, [canZoom, ref, plotFraction, preview, settle]);

  // A hover's geometry goes stale when the page scrolls or resizes under the pointer.
  useEffect(() => {
    const forget = () => {
      matrixRef.current = null;
    };
    window.addEventListener('scroll', forget, { passive: true, capture: true });
    window.addEventListener('resize', forget);
    return () => {
      window.removeEventListener('scroll', forget, { capture: true });
      window.removeEventListener('resize', forget);
    };
  }, []);

  useEffect(
    () => () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      window.clearTimeout(settleTimerRef.current);
    },
    [],
  );

  // A point zoomed out of view no longer shows its popup.
  useEffect(() => {
    if (!committed) return;
    setActive((current) =>
      current !== null &&
      (series.times[current] < committed.start || series.times[current] > committed.end)
        ? null
        : current,
    );
  }, [committed, series]);

  if (!layout || !shown) {
    return (
      <div className="pulse-chart pulse-chart-empty" ref={ref}>
        No values in this range yet.
      </div>
    );
  }

  const { frame, top, baseline, years } = layout;
  const [visibleFirst, visibleLast] = chartVisibleRange(series.times, shown.start, shown.end);
  const activePoint = active === null || live ? null : (points[active] ?? null);
  const activeCoord =
    activePoint && active !== null
      ? { x: chartX(frame, series.times[active]), y: chartY(frame, series.values[active]) }
      : null;

  function selectAt(clientX: number, clientY: number) {
    if (pinchTouchRef.current || liveRef.current) return;
    const matrix = readMatrix();
    if (!matrix || visibleLast < visibleFirst) return;
    const chartXAt = chartPointerX(clientX, clientY, matrix);
    if (chartXAt === null) return;
    setActive(
      nearestChartIndex(series.times, chartTimeAt(frame, chartXAt), visibleFirst, visibleLast),
    );
  }

  function zoomBy(factor: number) {
    const whole = latest.current.domain;
    if (!canZoom || !whole || !shown) return;
    const at = activeCoord ? (activeCoord.x - frame.left) / frame.width : 0.5;
    const next = pinchChartWindow(shown, factor, at, at, whole.start, whole.end);
    applyZoom(base && sameChartWindow(next, base) ? null : next);
  }

  function onKeyDown(event: ReactKeyboardEvent<SVGSVGElement>) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      if (visibleLast < visibleFirst) return;
      setActive((current) => {
        const start =
          current === null || current < visibleFirst || current > visibleLast
            ? visibleLast
            : current;
        return Math.min(
          visibleLast,
          Math.max(visibleFirst, start + (event.key === 'ArrowLeft' ? -1 : 1)),
        );
      });
    } else if ((event.key === '+' || event.key === '=') && canZoom) {
      event.preventDefault();
      zoomBy(KEY_ZOOM);
    } else if ((event.key === '-' || event.key === '_') && canZoom) {
      event.preventDefault();
      zoomBy(1 / KEY_ZOOM);
    } else if (event.key === 'Enter' && activePoint && onSelect) {
      onSelect(activePoint);
    } else if (event.key === 'Escape') {
      setActive(null);
    }
  }

  const tooltipLeft = activeCoord
    ? Math.min(Math.max(activeCoord.x - 70, 4), Math.max(width - 144, 4))
    : 0;
  // A picked year is shaded, with where it started and ended in a label near the bottom.
  const picked = years.find((item) => item.year === pickedYear) ?? null;
  const pickedChange = picked ? chartYearChange(points, picked.year) : null;
  const yearSummary = pickedChange ? chartYearSummary(pickedChange, formatValue, unit) : null;
  const zoomLabel = zoomed ? chartWindowLabel(shown) : null;
  const isRecord = active !== null && Boolean(scale?.records.has(active));

  return (
    <div className={`pulse-chart${zoomed ? ' is-zoomed' : ''}`} ref={ref}>
      <svg
        ref={svgRef}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${label}. Drag across the chart or use the arrow keys to read each value.${canZoom ? ' Pinch, or press plus or minus, to zoom.' : ''}`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          // Leave touches in the left edge zone to the swipe-back gesture (touch input is
          // implicitly captured by the element it lands on, so release that too).
          if (
            event.clientX <= EDGE_SWIPE_START_PX &&
            !event.currentTarget.closest('.landscape-chart-expanded')
          ) {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
            return;
          }
          matrixRef.current = null;
          if (event.pointerType === 'touch' && event.isPrimary) {
            const tap = tapRef.current;
            tapRef.current = null;
            if (
              tap &&
              zoomed &&
              event.timeStamp - tap.time < DOUBLE_TAP_MS &&
              Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < DOUBLE_TAP_PX
            ) {
              downRef.current = null;
              resetZoom();
              return;
            }
            downRef.current = { x: event.clientX, y: event.clientY, moved: false };
          }
          event.currentTarget.setPointerCapture(event.pointerId);
          selectAt(event.clientX, event.clientY);
        }}
        onPointerMove={(event) => {
          const down = downRef.current;
          if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 10) {
            down.moved = true;
          }
          if (
            event.pointerType === 'mouse' ||
            event.currentTarget.hasPointerCapture(event.pointerId)
          ) {
            selectAt(event.clientX, event.clientY);
          }
        }}
        onPointerUp={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
          const down = downRef.current;
          downRef.current = null;
          tapRef.current =
            down && !down.moved && !pinchTouchRef.current
              ? { time: event.timeStamp, x: event.clientX, y: event.clientY }
              : null;
          if (event.pointerType !== 'mouse') matrixRef.current = null;
        }}
        onPointerCancel={() => {
          downRef.current = null;
          tapRef.current = null;
          matrixRef.current = null;
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') {
            matrixRef.current = null;
            setActive(null);
          }
        }}
        onDoubleClick={() => {
          if (zoomed) resetZoom();
        }}
      >
        <TrendBase
          layout={layout}
          clipId={clipId}
          width={width}
          height={height}
          picked={picked}
          goalText={goal === null ? null : (goalLabel ?? `Goal ${formatValue(goal)} ${unit}`)}
          hasDots={backgroundPoints.length > 0}
        />
      </svg>
      {/* A new range or data replays the wipe; zooming and reading values do not. */}
      <div
        className="pulse-chart-series"
        key={drawKey}
        aria-hidden="true"
        style={{ left: SERIES_LEFT, width: Math.max(width - SERIES_LEFT, 0), height }}
      >
        <div className="pulse-chart-series-wipe">
          <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            style={{ marginLeft: -SERIES_LEFT }}
          >
            <TrendSeries layout={layout} clipId={`${clipId}-series`} />
            {activeCoord && (
              <g className="pulse-chart-cursor">
                <line x1={activeCoord.x} x2={activeCoord.x} y1={top} y2={baseline} />
                <circle cx={activeCoord.x} cy={activeCoord.y} r="5" />
              </g>
            )}
          </svg>
        </div>
      </div>
      {years.map((item) => {
        const text = chartYearLabel(item.year, item.x1 - item.x0);
        if (!text) return null;
        return (
          <button
            type="button"
            className="pulse-chart-year"
            key={item.year}
            aria-label={String(item.year)}
            aria-pressed={item.year === pickedYear}
            style={{ left: (item.x0 + item.x1) / 2, top: 6 }}
            onClick={() => setPickedYear((current) => (current === item.year ? null : item.year))}
          >
            {text}
          </button>
        );
      })}
      {zoomLabel && (
        <button
          type="button"
          className="pulse-chart-zoom"
          style={{ top: top + 2, left: frame.left + 4 }}
          aria-label={`Showing ${zoomLabel}. Zoom out to the whole range`}
          onClick={() => {
            resetZoom();
            svgRef.current?.focus({ preventScroll: true });
          }}
        >
          <span aria-hidden="true">{zoomLabel}</span>
          <Icon name="close" />
        </button>
      )}
      {picked && yearSummary && (
        <p
          className="pulse-chart-year-summary"
          aria-hidden="true"
          style={{
            left: Math.min(Math.max((picked.x0 + picked.x1) / 2, 110), Math.max(width - 110, 110)),
            top: Math.max(baseline - 40, top),
          }}
        >
          {yearSummary}
        </p>
      )}
      {activePoint && activeCoord && (
        <div
          className="pulse-chart-tooltip"
          style={{ left: tooltipLeft, top: Math.max(activeCoord.y - 66, 0) }}
        >
          <button
            type="button"
            className="pulse-chart-tooltip-close"
            aria-label={`Close ${shortDate(activePoint.date)} details`}
            onClick={() => {
              setActive(null);
              // Keep keyboard focus on the chart rather than losing it with the popup.
              svgRef.current?.focus({ preventScroll: true });
            }}
          >
            <Icon name="close" />
          </button>
          <span aria-hidden="true">{shortDate(activePoint.date)}</span>
          <strong aria-hidden="true">
            {formatValue(activePoint.value)} {unit}
          </strong>
          <small aria-hidden="true">
            {seriesLabel}
            {isRecord ? ' · record' : ''}
            {activePoint.detail ? ` · ${activePoint.detail}` : ''}
          </small>
          {onSelect && (
            <button
              type="button"
              className="pulse-chart-tooltip-open"
              onClick={() => onSelect(activePoint)}
            >
              Open workout
            </button>
          )}
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {activePoint
          ? `${shortDate(activePoint.date)}: ${seriesLabel} ${formatValue(activePoint.value)} ${unit}${activePoint.detail ? `, ${activePoint.detail}` : ''}`
          : (yearSummary ?? (zoomLabel && !live ? `Showing ${zoomLabel}` : ''))}
      </p>
    </div>
  );
}

/**
 * The plot itself: gridlines, axes, goal, year lines, dots, area, line and markers. It redraws
 * when the view changes, not when the readout moves, so scrubbing touches only the cursor.
 */
/** The chart's backdrop: axes, grid, goal, year bands and background dots. */
const TrendBase = memo(function TrendBase({
  layout,
  clipId,
  width,
  height,
  picked,
  goalText,
  hasDots,
}: {
  layout: TrendLayout;
  clipId: string;
  width: number;
  height: number;
  picked: { x0: number; x1: number } | null;
  goalText: string | null;
  hasDots: boolean;
}) {
  const { frame, top, baseline, ticks, xTicks, goalLine, goalY, years, markerLine } = layout;
  const plotRight = width - PAD.right;
  return (
    <>
      <defs>
        <clipPath id={clipId}>
          <rect
            x={frame.left - PLOT_BLEED}
            y={top - PLOT_BLEED}
            width={frame.width + PLOT_BLEED * 2}
            height={Math.max(baseline - top, 0) + PLOT_BLEED * 2}
          />
        </clipPath>
      </defs>
      {ticks.map((tick, index) => (
        <g key={tick.value}>
          <line
            className={index === 0 ? 'pulse-chart-baseline' : 'pulse-chart-grid'}
            x1={PAD.left}
            x2={plotRight}
            y1={tick.y}
            y2={tick.y}
          />
          <text className="pulse-chart-tick" x={PAD.left - 7} y={tick.y + 3.5} textAnchor="end">
            {tick.value.toLocaleString('en-GB')}
          </text>
        </g>
      ))}
      {xTicks.map((tick) => (
        <text
          className="pulse-chart-tick"
          key={`${tick.label}-${tick.x}`}
          x={tick.x}
          y={height - 7}
          textAnchor="middle"
        >
          {tick.label}
        </text>
      ))}
      <g clipPath={`url(#${clipId})`}>
        {picked && (
          <rect
            className="pulse-chart-year-band"
            x={picked.x0}
            y={top}
            width={Math.max(picked.x1 - picked.x0, 1)}
            height={Math.max(baseline - top, 0)}
          />
        )}
        {years.slice(1).map((item) => (
          <line
            className="pulse-chart-year-line"
            key={item.year}
            x1={item.x0}
            x2={item.x0}
            y1={top - 4}
            y2={baseline}
          />
        ))}
      </g>
      {markerLine && (
        <g className="pulse-chart-event">
          <line x1={markerLine.x} x2={markerLine.x} y1={top} y2={baseline} />
          <text
            x={markerLine.x > width / 2 ? markerLine.x - 5 : markerLine.x + 5}
            y={top + 10}
            textAnchor={markerLine.x > width / 2 ? 'end' : 'start'}
          >
            {markerLine.label}
          </text>
        </g>
      )}
      {goalY !== null && goalText !== null && (
        <g className="pulse-chart-goal">
          <line x1={PAD.left} x2={plotRight} y1={goalY} y2={goalY} />
          <text x={PAD.left + 6} y={goalY - 6}>
            {goalText}
          </text>
        </g>
      )}
      {goalLine && (
        <g className="pulse-chart-goal pulse-chart-goal-path">
          {goalLine.band ? (
            <>
              <rect
                className="pulse-chart-goal-band"
                x={goalLine.x1}
                y={goalLine.band.top}
                width={Math.max(1, goalLine.x2 - goalLine.x1)}
                height={goalLine.band.bottom - goalLine.band.top}
              />
              <line
                x1={goalLine.x1}
                y1={goalLine.band.bottom}
                x2={goalLine.x2}
                y2={goalLine.band.bottom}
              />
              <line
                x1={goalLine.x1}
                y1={goalLine.band.top}
                x2={goalLine.x2}
                y2={goalLine.band.top}
              />
            </>
          ) : (
            <line x1={goalLine.x1} y1={goalLine.y1} x2={goalLine.x2} y2={goalLine.y2} />
          )}
          <text x={goalLine.text.x} y={goalLine.text.y} textAnchor={goalLine.text.anchor}>
            {goalLine.label}
          </text>
        </g>
      )}
      {hasDots && (
        <g clipPath={`url(#${clipId})`}>
          <path className="pulse-chart-bg-dot" d={layout.dots} />
        </g>
      )}
    </>
  );
});

/** The series itself, on a layer of its own so its draw-in wipe runs on the compositor. */
const TrendSeries = memo(function TrendSeries({
  layout,
  clipId,
}: {
  layout: TrendLayout;
  clipId: string;
}) {
  const { frame, top, baseline } = layout;
  return (
    <>
      <defs>
        {/* The line stops at the plot's sides (it runs on to the points beyond them). */}
        <clipPath id={clipId}>
          <rect
            x={frame.left - 1}
            y={top - PLOT_BLEED}
            width={frame.width + 2}
            height={Math.max(baseline - top, 0) + PLOT_BLEED * 2}
          />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {layout.area && <path className="pulse-chart-area" d={layout.area} />}
        <path className="pulse-chart-line" d={layout.line} />
      </g>
      <g>
        {layout.markers.map((point) => (
          <circle
            className="pulse-chart-marker"
            key={point.index}
            cx={point.x}
            cy={point.y}
            r="4"
          />
        ))}
      </g>
    </>
  );
});

/** Weekly mini columns: history de-emphasised, the current period in the accent. */
export function SparkBars({ values, label }: { values: number[]; label: string }) {
  const max = Math.max(...values, 1);
  return (
    <div className="pulse-sparkbars" role="img" aria-label={label}>
      {values.map((value, index) => (
        <i
          key={index}
          style={
            {
              height: `${Math.max(8, (value / max) * 100)}%`,
              '--d': `${index * 28}ms`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

export function Sparkline({
  values,
  label,
  height = 34,
  yAxis = false,
}: {
  values: number[];
  label: string;
  height?: number;
  yAxis?: boolean;
}) {
  const { ref, width } = useElementSize<HTMLDivElement>(140, height);
  if (values.length < 2) return <div className="pulse-sparkline" ref={ref} />;
  const dataMin = Math.min(...values);
  const dataMax = Math.max(...values);
  // Keep tiny changes legible without duplicate rounded labels, including a flat series.
  const bounds = yAxis
    ? niceTicks(dataMin, Math.max(dataMax, dataMin + 0.2), 2)
    : [dataMin, dataMax];
  const min = bounds[0];
  const max = bounds.at(-1)!;
  const ticks = yAxis ? [min, (min + max) / 2, max] : [];
  const tickLabel = (value: number) => Number(value.toFixed(2)).toLocaleString('en-GB');
  const left = yAxis ? Math.max(...ticks.map((tick) => tickLabel(tick).length)) * 6 + 8 : 4;
  const top = yAxis ? 8 : 5;
  const x = (index: number) => left + (index / (values.length - 1)) * (width - left - 5);
  const y = (value: number) => top + (1 - (value - min) / (max - min || 1)) * (height - top * 2);
  const path = values
    .map((value, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(value).toFixed(1)}`)
    .join('');
  return (
    <div className="pulse-sparkline" ref={ref} style={yAxis ? { height } : undefined}>
      <svg width={width} height={height} role="img" aria-label={label}>
        {ticks.map((tick) => (
          <g className="pulse-sparkline-axis" key={tick}>
            <line x1={left} x2={width - 5} y1={y(tick)} y2={y(tick)} />
            <text x={left - 7} y={y(tick)} textAnchor="end" dominantBaseline="middle">
              {tickLabel(tick)}
            </text>
          </g>
        ))}
        <path d={path} pathLength={1} />
        <circle cx={x(values.length - 1)} cy={y(values.at(-1)!)} r="3.5" />
      </svg>
    </div>
  );
}

export function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      className="pulse-meter"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <i style={{ width: `${percent}%` }} />
    </div>
  );
}
