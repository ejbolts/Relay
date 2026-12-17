import { memo, useCallback, useId, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  Line,
  Path,
  Rect,
  Text as SvgText,
} from 'react-native-svg';
import { RANGE_LABELS } from '../../../../frontend/src/appShared';
import { bodyGoalTarget, maintenanceRange } from '../../../../frontend/src/bodyMeasurementHistory';
import {
  clipBodyWeightGoalPath,
  trailingWeekAveragesKg,
  type BodyTrendRange,
} from '../../../../frontend/src/bodyTrend';
import {
  chartDateTicks,
  chartLabelWidth,
  goalLabelPlacement,
} from '../../../../frontend/src/chartLayout';
import {
  CHART_DAY_MS,
  chartDotsPath,
  chartGoalInWindow,
  chartIndexRange,
  chartLinePath,
  chartViews,
  chartVisibleRange,
  chartWindowHas,
  chartWindowRange,
  chartWindowValues,
  chartX,
  chartY,
  type ChartFrame,
  type ChartGoalLine,
  type ChartWindow,
} from '../../../../frontend/src/chartViewport';
import { crossesNewYear } from '../../../../frontend/src/chartYears';
import { dateRangeForDates, TIME_RANGE_OPTIONS } from '../../../../frontend/src/dateRanges';
import {
  FRESH_START_MARKER_LABEL,
  freshStartMarker,
  freshStartOpeningDate,
} from '../../../../frontend/src/freshStartView';
import { niceTicks, parseLocalDate, shortDate } from '../../../../frontend/src/trainingSummary';
import type { BodyMeasurement, BodyWeightGoal } from '../../../../frontend/src/types';
import { formatWeight, weightFromKg, type WeightUnit } from '../../../../frontend/src/weightUnits';
import { useWeightUnit } from '../../data/queries';
import { Card, CardHeader } from '../../ui/components';
import { Segmented } from '../../ui/controls';
import { haptics } from '../../ui/haptics';
import { Icon } from '../../ui/Icon';
import { useTheme } from '../../ui/theme';
import { ChartGestureArea, useChartZoom, type ChartZoomProps } from '../charts/ChartGestures';
import {
  chartYearMarks,
  usePickedYear,
  YEAR_PILL_SPACE,
  YearLinesSvg,
  YearPills,
  type YearMark,
} from './ChartYearMarks';
import { LandscapeButton, LandscapeChartView } from './LandscapeChart';
import { useLatestFreshStart } from '../blocks/blockQueries';
import { MarkerLineSvg, type ChartMarker } from '../training/ProgressChart';

export interface TrendPoint {
  date: string;
  value: number;
  detail?: string;
  /** The day's own weigh-in in kg, read out as "weighed …" only when the reading is shown. */
  weighedKg?: number;
}

export interface TrendGoal {
  startDate: string;
  startValue: number;
  endDate: string;
  endValue: number;
  label: string;
  minValue?: number;
  maxValue?: number;
}

type Point = TrendPoint;
type Goal = TrendGoal;
const EMPTY_POINTS: Point[] = [];

const PAD = { top: 12, right: 12, bottom: 26, left: 40 };
const HEIGHT = 200;
const READOUT_WIDTH = 176;

interface Series {
  times: number[];
  values: number[];
}

const timeOf = (date: string) => parseLocalDate(date).getTime();

/** Points as times and values, oldest first. */
function seriesOf(points: Point[]): Series {
  return { times: points.map((point) => timeOf(point.date)), values: points.map((p) => p.value) };
}

/** The weigh-in dots' series, reusing the line's times when both list the same days (Body's). */
function dotsSeriesOf(dots: Point[], points: Point[], line: Series): Series {
  const sameDays =
    dots.length === points.length && dots.every((dot, index) => dot.date === points[index].date);
  return sameDays ? { times: line.times, values: dots.map((dot) => dot.value) } : seriesOf(dots);
}

/** The card's inner width: the page gutter, the card's 1 pt border and its padding on each side. */
function cardChartWidth(windowWidth: number, gutter: number, padding: number) {
  return Math.max(windowWidth - 2 * (gutter + 1 + padding), 0);
}

/** The value axis for the window settled on: readings, weigh-ins and the goal in view. */
function scaleFor(
  series: Series,
  background: Series,
  goal: Goal | null,
  goalLine: ChartGoalLine | null,
  window: ChartWindow,
) {
  const { values } = chartWindowValues(
    series.times,
    series.values,
    background.times,
    background.values,
    window,
  );
  const visibleGoal = goal && goalLine ? chartGoalInWindow(goalLine, window) : null;
  if (goal && visibleGoal) {
    values.push(visibleGoal.startValue, visibleGoal.endValue);
    if (goal.minValue != null && goal.maxValue != null) values.push(goal.minValue, goal.maxValue);
  }
  const ticks = niceTicks(Math.min(...values), Math.max(...values), 4);
  return { ticks, yMin: ticks[0], yMax: ticks[ticks.length - 1] };
}

/** Where the line, weigh-ins, goal and labels sit for the window drawn now. */
function layoutFor({
  series,
  background,
  points,
  goal,
  goalLine,
  scale,
  view,
  width,
  height,
  yearLines,
  marker,
  markerTime,
  avoidLineOverlap,
}: {
  series: Series;
  background: Series;
  points: Point[];
  goal: Goal | null;
  goalLine: ChartGoalLine | null;
  scale: ReturnType<typeof scaleFor>;
  view: ChartWindow;
  width: number;
  height: number;
  yearLines: boolean;
  marker: ChartMarker | null;
  markerTime: number | null;
  avoidLineOverlap: boolean;
}) {
  const plotWidth = Math.max(width - PAD.left - PAD.right, 10);
  const across: ChartFrame = {
    left: PAD.left,
    width: plotWidth,
    top: 0,
    height: 0,
    start: view.start,
    end: view.end,
    yMin: 0,
    yMax: 1,
  };
  const x = (time: number) => chartX(across, time);
  const years: YearMark[] = chartYearMarks(yearLines, view.start, view.end, x);
  // The year pills sit above the plot, so it starts lower while they show.
  const top = years.length ? YEAR_PILL_SPACE : PAD.top;
  const frame: ChartFrame = {
    ...across,
    top,
    height: height - top - PAD.bottom,
    yMin: scale.yMin,
    yMax: scale.yMax,
  };
  const y = (value: number) => chartY(frame, value);
  const [first, last] = chartIndexRange(series.times, view.start, view.end);
  const [visibleFirst, visibleLast] = chartVisibleRange(series.times, view.start, view.end);
  const [backFirst, backLast] = chartVisibleRange(background.times, view.start, view.end);
  // Shared with the web chart. A single short reading names its day; edge labels stay inside.
  const single = points.length === 1 && (view.end - view.start) / CHART_DAY_MS <= 45;
  const dates = (
    single
      ? [{ x: x(series.times[0]), label: shortDate(points[0].date) }]
      : chartDateTicks(view.start, view.end, plotWidth, x)
  ).map((tick) => ({
    ...tick,
    anchor: (tick.x - chartLabelWidth(tick.label) / 2 < 2
      ? 'start'
      : tick.x + chartLabelWidth(tick.label) / 2 > width - 2
        ? 'end'
        : 'middle') as 'start' | 'middle' | 'end',
  }));
  const baseline = y(scale.yMin);
  const segment = goal && goalLine ? chartGoalInWindow(goalLine, view) : null;
  const goalCoords =
    goal && segment
      ? {
          x1: x(segment.start),
          y1: y(segment.startValue),
          x2: x(segment.end),
          y2: y(segment.endValue),
          label: goal.label,
        }
      : null;
  const band =
    goal && goal.minValue != null && goal.maxValue != null
      ? { top: y(goal.maxValue), bottom: y(goal.minValue) }
      : null;
  const coords: { x: number; y: number }[] = [];
  if (goalCoords && avoidLineOverlap) {
    for (let index = visibleFirst; index <= visibleLast; index += 1) {
      coords.push({ x: x(series.times[index]), y: y(series.values[index]) });
    }
  }
  const lastIndex = series.times.length - 1;
  const markerX = markerTime === null ? null : x(markerTime);
  return {
    frame,
    top,
    baseline,
    line: chartLinePath(series.times, series.values, first, last, frame),
    dots: chartDotsPath(background.times, background.values, backFirst, backLast, frame),
    // The latest reading, marked while it is in view and no other is picked.
    last:
      lastIndex >= 0 && visibleLast === lastIndex
        ? { x: x(series.times[lastIndex]), y: y(series.values[lastIndex]) }
        : null,
    gridlines: scale.ticks.map((value, index) => ({
      y: y(value),
      value,
      baseline: index === 0,
    })),
    dates,
    years,
    goal: goalCoords
      ? {
          ...goalCoords,
          band,
          label: goalLabelPlacement(
            goalCoords,
            { width, height, plotRight: width - PAD.right, plotBottom: height - PAD.bottom },
            band?.top ?? null,
            avoidLineOverlap ? coords : undefined,
          ),
          text: goalCoords.label,
        }
      : null,
    marker:
      marker && markerX !== null && markerX >= PAD.left - 1 && markerX <= width - PAD.right + 1
        ? { x: markerX, label: marker.label }
        : null,
  };
}

type TrendModel = ReturnType<typeof layoutFor>;

/**
 * Body's Trend card, as on the web: a 7-day average ink line over daily weigh-in dots with a
 * dotted muted goal path and inline goal label, or body fat readings, over a chosen range.
 * A finger reads the day under it; two fingers zoom and pan through every reading.
 */
export function BodyTrendChart({
  measurements,
  goals,
  onPinchActiveChange,
}: {
  measurements: BodyMeasurement[];
  goals: BodyWeightGoal[];
  /** Lets the enclosing scroll view pause while a two-finger chart pinch is in progress. */
  onPinchActiveChange?: (active: boolean) => void;
}) {
  const { colors, space } = useTheme();
  const unit = useWeightUnit();
  // Known before layout, so the first frame already draws the chart.
  const plotWidth = cardChartWidth(useWindowDimensions().width, space.gutter, space.lg);
  const [range, setRange] = useState<BodyTrendRange>('3m');
  const [openingView, setOpeningView] = useState(true);
  const freshStart = useLatestFreshStart('body');
  const [series, setSeries] = useState<'weight' | 'fat'>('weight');
  const [selected, setSelected] = useState<number | null>(null);
  const hasBodyFat = measurements.some((item) => item.body_fat_pct !== null);
  const showFat = series === 'fat' && hasBodyFat;
  const seriesKey = showFat ? 'fat' : 'weight';
  const activeGoal = goals.find((goal) => goal.active) ?? null;
  const [landscape, setLandscape] = useState(false);
  const dates = useMemo(() => measurements.map((item) => item.measurement_date), [measurements]);
  // A range change (chip tap or pinch) leaves the fresh-start opening view and clears the readout.
  const chooseRange = useCallback((next: BodyTrendRange) => {
    setOpeningView(false);
    setRange(next);
    setSelected(null);
  }, []);
  // A pinched or panned chart, kept for the measure it was zoomed on.
  const [savedZoom, setSavedZoom] = useState<{ series: string; zoom: ChartWindow } | null>(null);
  const chartZoom = savedZoom?.series === seriesKey ? savedZoom.zoom : null;
  const selectRange = (next: BodyTrendRange) => {
    setSavedZoom(null);
    chooseRange(next);
  };
  const changeChartZoom = useCallback(
    (next: ChartWindow | null) => {
      setSavedZoom(next ? { series: seriesKey, zoom: next } : null);
      // The range chips follow a pinch to the nearest range.
      if (next) chooseRange(chartWindowRange(next, dates));
    },
    [seriesKey, chooseRange, dates],
  );
  // Until a range is chosen, the chart opens at the latest fresh start when that is more recent.
  const rangeStart = dateRangeForDates(dates, range).start_date;
  const shownFrom = openingView ? freshStartOpeningDate(rangeStart, freshStart) : rangeStart;
  const inView = (date: string) =>
    chartZoom ? chartWindowHas(chartZoom, date) : !shownFrom || date >= shownFrom;
  // The chart holds every reading, so a pinch can reach earlier ones; it marks a fresh start
  // whenever its view reaches it.
  const freshStartLine = freshStartMarker(freshStart, undefined);
  const marker = useMemo(
    () => (freshStartLine ? { date: freshStartLine, label: FRESH_START_MARKER_LABEL } : null),
    [freshStartLine],
  );

  const { points, dots, goal } = useMemo(
    () => trendSeries(measurements, showFat, activeGoal, unit),
    [measurements, showFat, activeGoal, unit],
  );
  const title = showFat ? 'Body fat trend' : 'Bodyweight trend';
  const shownCount = points.filter((point) => inView(point.date)).length;
  // Muted at 75 % keeps the daily dots about 3:1 on the card in light and dark.
  const dotColor = colors.muted;
  const zoomProps = { viewStart: shownFrom, zoom: chartZoom, onZoomChange: changeChartZoom };

  return (
    <Card accessibilityLabel="Trend">
      <CardHeader title="Trend" />
      <View style={styles.controls}>
        <View style={styles.rangeRow}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.rangeScroll}
            contentContainerStyle={styles.rangeTabs}
          >
            {TIME_RANGE_OPTIONS.map((option) => (
              <RangeTab
                key={option.value}
                label={RANGE_LABELS[option.value]}
                accessibilityLabel={option.label}
                selected={range === option.value}
                onPress={() => selectRange(option.value)}
              />
            ))}
          </ScrollView>
          {!hasBodyFat && <LandscapeButton title={title} onPress={() => setLandscape(true)} />}
        </View>
        {hasBodyFat && (
          <View style={styles.seriesRow}>
            <Segmented
              accessibilityLabel="Body measure"
              values={['Weight', 'Body fat']}
              selectedIndex={showFat ? 1 : 0}
              onChange={(index) => {
                setSeries(index === 1 ? 'fat' : 'weight');
                setSelected(null);
              }}
              style={styles.seriesSegmented}
            />
            <LandscapeButton title={title} onPress={() => setLandscape(true)} />
          </View>
        )}
      </View>
      <TrendPlot
        points={points}
        dots={dots}
        goal={goal}
        showFat={showFat}
        unit={unit}
        height={HEIGHT}
        initialWidth={plotWidth}
        active={selected}
        onSelect={setSelected}
        marker={marker}
        onPinchActiveChange={onPinchActiveChange}
        {...zoomProps}
      />
      <LandscapeChartView
        title={title}
        visible={landscape}
        onClose={() => setLandscape(false)}
        yearLines={crossesNewYear([
          ...points.filter((point) => inView(point.date)).map((point) => point.date),
          ...dots.filter((point) => inView(point.date)).map((point) => point.date),
          ...(goal ? [goal.startDate, goal.endDate].filter(inView) : []),
        ])}
      >
        {(size, showYearLines) => (
          <TrendPlot
            points={points}
            dots={dots}
            goal={goal}
            showFat={showFat}
            unit={unit}
            height={size.height}
            initialWidth={size.width}
            active={selected}
            onSelect={setSelected}
            yearLines={showYearLines}
            marker={marker}
            {...zoomProps}
          />
        )}
      </LandscapeChartView>
      <View style={styles.legend} accessibilityLabel="Chart legend">
        {showFat ? (
          <Legend
            kind="line"
            color={colors.text}
            label={`Body fat · ${shownCount} ${shownCount === 1 ? 'reading' : 'readings'}`}
          />
        ) : (
          <>
            <Legend kind="dot" color={dotColor} label="Daily weigh-in" />
            <Legend kind="line" color={colors.text} label="7-day average" />
            {goal && <Legend kind="dotted" color={colors.secondary} label="Goal" />}
          </>
        )}
      </View>
    </Card>
  );
}

/** Borderless range tab matching web's `.range-chips button`. */
function RangeTab({
  label,
  accessibilityLabel,
  selected,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors, type } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => [styles.rangeTab, pressed && !selected && { opacity: 0.65 }]}
    >
      <View style={[styles.rangeFace, selected && { backgroundColor: colors.surface3 }]}>
        <Text
          style={[
            type.footnote,
            {
              color: selected ? colors.text : colors.muted,
              fontWeight: '600',
            },
          ]}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * The chart itself, at a height (the card's, or the landscape view's), touched to show a day
 * tooltip and optionally pinched to change the range.
 */
/**
 * The chart itself, at a height (the card's, or the landscape view's): a finger reads the day
 * under it, two fingers zoom and pan (see ChartGestures).
 */
export function TrendPlot({
  points,
  dots = EMPTY_POINTS,
  goal,
  showFat = false,
  unit,
  height,
  initialWidth = 0,
  active,
  onSelect,
  seriesLabel,
  accessibilityLabel,
  lineColor,
  formatValue,
  avoidLineOverlap = false,
  yearLines = false,
  marker = null,
  viewStart,
  zoomable,
  zoom,
  onZoomChange,
  onPinchActiveChange,
}: {
  points: Point[];
  dots?: Point[];
  goal: Goal | null;
  showFat?: boolean;
  unit: WeightUnit;
  height: number;
  /** The width the chart will lay out at, when the caller knows it, so it draws on mount. */
  initialWidth?: number;
  active: number | null;
  onSelect: (index: number | null) => void;
  /** Overrides the default tooltip/series label (e.g. "Body weight" on a shared profile). */
  seriesLabel?: string;
  /** Overrides the default screen-reader chart label. */
  accessibilityLabel?: string;
  /** Overrides the trend line colour (defaults to `colors.text`). */
  lineColor?: string;
  /** Optional point value formatter (defaults to fixed 1-decimal display for Body). */
  formatValue?: (value: number) => string;
  /** Opt in to flipping the goal label to the opposite side when the plotted line overlaps it. */
  avoidLineOverlap?: boolean;
  /** A dotted line at each 1 January and a pill per year, as on the web's landscape chart. */
  yearLines?: boolean;
  /** A dated event marked with a dotted vertical line, e.g. the latest fresh start. */
  marker?: ChartMarker | null;
  /** The first date of the usual view (the range chip's); earlier readings are a pinch away. */
  viewStart?: string;
  onPinchActiveChange?: (active: boolean) => void;
} & ChartZoomProps) {
  const { colors, type, radius } = useTheme();
  const [width, setWidth] = useState(initialWidth);
  // Layout rounds to the screen's pixels; a fraction off the expected width isn't worth a redraw.
  const layoutWidth = useCallback(
    (next: number) => setWidth((drawn) => (Math.abs(next - drawn) < 0.5 ? drawn : next)),
    [],
  );
  const [tipSize, setTipSize] = useState({ width: READOUT_WIDTH, height: 84 });
  const [pickedYear, setPickedYear] = usePickedYear(yearLines);
  const series = useMemo(() => seriesOf(points), [points]);
  const background = useMemo(() => dotsSeriesOf(dots, points, series), [dots, points, series]);
  const goalStart = goal ? timeOf(goal.startDate) : null;
  const goalEnd = goal ? timeOf(goal.endDate) : null;
  const goalLine = useMemo<ChartGoalLine | null>(
    () =>
      goal && goalStart !== null && goalEnd !== null
        ? { start: goalStart, end: goalEnd, startValue: goal.startValue, endValue: goal.endValue }
        : null,
    [goal, goalStart, goalEnd],
  );
  const markerTime = marker ? timeOf(marker.date) : null;
  const { domain, base } = useMemo(
    () =>
      chartViews(
        series.times,
        background.times,
        goalLine,
        markerTime,
        viewStart ? timeOf(viewStart) : null,
      ),
    [series, background, goalLine, markerTime, viewStart],
  );
  const chartZoom = useChartZoom(domain, base, { zoomable, zoom, onZoomChange }, points.length);
  const { committed, shown } = chartZoom;
  // The value axis follows the settled view, and holds still while fingers move.
  const scale = useMemo(
    () =>
      committed && points.length ? scaleFor(series, background, goal, goalLine, committed) : null,
    [series, background, goal, goalLine, committed, points.length],
  );
  const model = useMemo(
    () =>
      shown && scale && width > 0
        ? layoutFor({
            series,
            background,
            points,
            goal,
            goalLine,
            scale,
            view: shown,
            width,
            height,
            yearLines,
            marker,
            markerTime,
            avoidLineOverlap,
          })
        : null,
    [
      series,
      background,
      points,
      goal,
      goalLine,
      scale,
      shown,
      width,
      height,
      yearLines,
      marker,
      markerTime,
      avoidLineOverlap,
    ],
  );
  const pickedMark = model?.years.find((item) => item.year === pickedYear) ?? null;
  const [firstInView, lastInView] = committed
    ? chartVisibleRange(series.times, committed.start, committed.end)
    : [0, -1];
  const current =
    active !== null && active >= firstInView && active <= lastInView && !chartZoom.live
      ? active
      : null;
  const activePoint = current !== null ? points[current] : null;
  const activeCoord =
    current !== null && model
      ? {
          x: chartX(model.frame, series.times[current]),
          y: chartY(model.frame, series.values[current]),
        }
      : null;
  const tip = readoutPosition(activeCoord, tipSize, width, height);

  const label =
    accessibilityLabel ??
    (showFat ? 'Body fat percentage' : 'Bodyweight, 7-day average over daily weigh-ins');
  const reported = current ?? (lastInView >= firstInView ? lastInView : null);
  const formatPointValue = (value: number) =>
    formatValue
      ? formatValue(value)
      : showFat
        ? `${value.toFixed(1)}%`
        : `${value.toFixed(1)} ${unit}`;
  // Worked out for the reading shown only: formatting every reading's weigh-in up front is slow.
  const detailOf = (point: Point) =>
    point.detail ??
    (point.weighedKg !== undefined ? `weighed ${formatWeight(point.weighedKg, unit)}` : undefined);
  const reading = (index: number) => {
    const point = points[index];
    const value = formatPointValue(point.value);
    if (seriesLabel) return `${shortDate(point.date)}, ${value}`;
    const detail = detailOf(point);
    return showFat
      ? `${shortDate(point.date)}, ${value}`
      : `${shortDate(point.date)}, ${value} 7-day average${detail ? `, ${detail}` : ''}`;
  };
  const activeDetail = activePoint ? detailOf(activePoint) : undefined;
  const ink = lineColor ?? colors.text;

  return (
    <ChartGestureArea
      frame={model?.frame ?? null}
      times={series.times}
      values={series.values}
      selected={current}
      onSelect={onSelect}
      zoom={chartZoom}
      onPinchActiveChange={onPinchActiveChange}
      cursor={{
        line: colors.secondary,
        lineOpacity: 0.55,
        dot: ink,
        ring: colors.surface,
        radius: 5,
      }}
      height={height}
      onWidth={layoutWidth}
      // For screen readers the chart's value is the latest or chosen reading in view, and
      // swiping up or down moves a day.
      accessibility={{
        accessible: true,
        accessibilityRole: 'adjustable',
        accessibilityLabel: label,
        accessibilityValue: reported !== null ? { text: reading(reported) } : undefined,
        accessibilityActions: [
          { name: 'increment', label: 'Next reading' },
          { name: 'decrement', label: 'Previous reading' },
        ],
        onAccessibilityAction: (event) => {
          if (reported === null) return;
          const next =
            event.nativeEvent.actionName === 'increment'
              ? Math.min(reported + 1, lastInView)
              : Math.max(reported - 1, firstInView);
          if (next !== current) onSelect(next);
        },
      }}
      overlay={
        <>
          {model && model.years.length > 0 && (
            <YearPills
              years={model.years}
              pickedYear={pickedYear}
              onPick={setPickedYear}
              points={points}
              format={formatValue ?? ((value) => value.toFixed(1))}
              unit={formatValue ? '' : showFat ? '%' : unit}
              width={width}
              summaryTop={Math.max(model.baseline - 40, model.top)}
            />
          )}
          {activePoint && activeCoord && (
            <View
              pointerEvents="box-none"
              onLayout={(event) => {
                const { width: w, height: h } = event.nativeEvent.layout;
                if (w !== tipSize.width || h !== tipSize.height)
                  setTipSize({ width: w, height: h });
              }}
              style={[
                styles.tooltip,
                {
                  left: tip.left,
                  top: tip.top,
                  backgroundColor: colors.surface,
                  borderColor: colors.lineStrong,
                  borderRadius: radius.sm,
                  shadowColor: colors.shadow,
                },
              ]}
            >
              <View
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={styles.tooltipBody}
              >
                <Text style={[type.caption, { color: colors.secondary }]}>
                  {shortDate(activePoint.date)}
                </Text>
                <Text
                  style={[type.callout, type.number, { color: colors.text, fontWeight: '700' }]}
                >
                  {formatPointValue(activePoint.value)}
                </Text>
                <Text style={[type.caption, { color: colors.muted }]}>
                  {seriesLabel ?? (showFat ? 'Body fat' : '7-day average')}
                </Text>
                {!showFat && !!activeDetail && (
                  <Text style={[type.caption, { color: colors.muted }]}>{activeDetail}</Text>
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Close ${shortDate(activePoint.date)} details`}
                onPress={() => onSelect(null)}
                style={styles.tooltipClose}
              >
                <Icon name="close" size={12} color={colors.muted} />
              </Pressable>
            </View>
          )}
        </>
      }
    >
      {model && (
        <TrendDrawing
          model={model}
          width={width}
          height={height}
          picked={pickedMark}
          ink={ink}
          showLast={current === null}
        />
      )}
    </ChartGestureArea>
  );
}

/** The drawing, redrawn only when the view or data change (not while a finger reads values). */
const TrendDrawing = memo(function TrendDrawing({
  model,
  width,
  height,
  picked,
  ink,
  showLast,
}: {
  model: TrendModel;
  width: number;
  height: number;
  picked: YearMark | null;
  ink: string;
  showLast: boolean;
}) {
  const { colors } = useTheme();
  const clipId = `trend-clip-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const { frame, goal } = model;
  return (
    <Svg width={width} height={height} pointerEvents="none">
      <Defs>
        {/* The line stops at the plot's sides; it runs on to the readings beyond them. */}
        <ClipPath id={clipId}>
          <Rect
            x={frame.left - 1}
            y={frame.top - 5}
            width={frame.width + 2}
            height={Math.max(model.baseline - frame.top, 0) + 10}
          />
        </ClipPath>
      </Defs>
      {model.gridlines.map((grid) => (
        <Line
          key={grid.value}
          x1={PAD.left}
          x2={width - PAD.right}
          y1={grid.y}
          y2={grid.y}
          stroke={grid.baseline ? colors.axis : colors.grid}
          strokeWidth={1}
        />
      ))}
      {model.gridlines.map((grid) => (
        <SvgText
          key={`label-${grid.value}`}
          x={PAD.left - 7}
          y={grid.y + 3.5}
          fontSize={10.5}
          fill={colors.muted}
          textAnchor="end"
        >
          {Number(grid.value.toFixed(1))}
        </SvgText>
      ))}
      {model.dates.map((date, index) => (
        <SvgText
          key={`date-${index}`}
          x={date.x}
          y={height - 7}
          fontSize={10.5}
          fill={colors.muted}
          textAnchor={date.anchor}
        >
          {date.label}
        </SvgText>
      ))}
      <YearLinesSvg years={model.years} picked={picked} top={model.top} baseline={model.baseline} />
      {model.marker && (
        <MarkerLineSvg
          marker={model.marker}
          top={model.top}
          baseline={model.baseline}
          width={width}
        />
      )}
      {goal && (
        <>
          {goal.band ? (
            <>
              <Rect
                x={goal.x1}
                width={Math.max(goal.x2 - goal.x1, 1)}
                y={goal.band.top}
                height={Math.max(goal.band.bottom - goal.band.top, 1)}
                fill={colors.accent}
                opacity={0.12}
              />
              {[goal.band.bottom, goal.band.top].map((edge, index) => (
                <Line
                  key={index}
                  x1={goal.x1}
                  y1={edge}
                  x2={goal.x2}
                  y2={edge}
                  stroke={colors.secondary}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeDasharray="0.1 5.5"
                />
              ))}
            </>
          ) : (
            <Line
              x1={goal.x1}
              y1={goal.y1}
              x2={goal.x2}
              y2={goal.y2}
              stroke={colors.secondary}
              strokeWidth={2}
              strokeLinecap="round"
              strokeDasharray="0.1 5.5"
            />
          )}
          <SvgText
            accessibilityLabel={goal.text}
            x={goal.label.x}
            y={goal.label.y}
            fontSize={10.5}
            fontWeight="600"
            fill={colors.secondary}
            textAnchor={goal.label.anchor}
          >
            {goal.text}
          </SvgText>
        </>
      )}
      {/* Muted at 75 % keeps the daily dots about 3:1 on the card in light and dark. */}
      {model.dots ? (
        <Path
          d={model.dots}
          fill="none"
          stroke={colors.muted}
          strokeWidth={4.8}
          strokeLinecap="round"
          opacity={0.75}
        />
      ) : null}
      {model.line ? (
        <G clipPath={`url(#${clipId})`}>
          <Path
            d={model.line}
            fill="none"
            stroke={ink}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </G>
      ) : null}
      {showLast && model.last && (
        <Circle
          cx={model.last.x}
          cy={model.last.y}
          r={4}
          fill={ink}
          stroke={colors.surface}
          strokeWidth={2}
        />
      )}
    </Svg>
  );
});

/**
 * Where the day readout sits: centred on the point, inside the plot, above the point when its
 * measured height fits there, otherwise below it, otherwise on whichever side has more room.
 */
function readoutPosition(
  point: { x: number; y: number } | null,
  size: { width: number; height: number },
  width: number,
  height: number,
) {
  if (!point) return { left: 0, top: 0 };
  const left = Math.max(Math.min(point.x - size.width / 2, width - size.width - 4), 4);
  const above = point.y - size.height - 12;
  const below = point.y + 12;
  const top =
    above >= 0
      ? above
      : below + size.height <= height
        ? below
        : point.y > height / 2
          ? Math.max(above, 0)
          : Math.max(Math.min(below, height - size.height), 0);
  return { left, top };
}

/** The chart's series in the account's unit, oldest first: every reading, so a pinch reaches them. */
function trendSeries(
  measurements: BodyMeasurement[],
  showFat: boolean,
  activeGoal: BodyWeightGoal | null,
  unit: WeightUnit,
): { points: Point[]; dots: Point[]; goal: Goal | null } {
  const ordered = measurements.slice().reverse();
  if (showFat) {
    return {
      points: ordered
        .filter((item) => item.body_fat_pct !== null)
        .map((item) => ({
          date: item.measurement_date,
          value: item.body_fat_pct!,
        })),
      dots: [],
      goal: null,
    };
  }
  // The whole goal path; the chart shows the part in view, and a future target date extends it.
  const path = activeGoal ? clipBodyWeightGoalPath(activeGoal) : null;
  const band = activeGoal ? maintenanceRange(activeGoal) : null;
  const averages = trailingWeekAveragesKg(
    measurements,
    ordered.map((item) => item.measurement_date),
  );
  return {
    points: ordered.map((item, index) => ({
      date: item.measurement_date,
      value: weightFromKg(averages[index], unit),
      weighedKg: item.weight_kg,
    })),
    dots: ordered.map((item) => ({
      date: item.measurement_date,
      value: weightFromKg(item.weight_kg, unit),
    })),
    goal:
      path && activeGoal
        ? {
            startDate: path.start_date,
            startValue: weightFromKg(path.start_weight_kg, unit),
            endDate: path.target_date,
            endValue: weightFromKg(path.target_weight_kg, unit),
            label: `Goal ${bodyGoalTarget(activeGoal, unit)}`,
            ...(band
              ? {
                  minValue: weightFromKg(band[0], unit),
                  maxValue: weightFromKg(band[1], unit),
                }
              : {}),
          }
        : null,
  };
}

function Legend({
  kind,
  color,
  label,
}: {
  kind: 'dot' | 'line' | 'dotted';
  color: string;
  label: string;
}) {
  const { colors, type } = useTheme();
  return (
    <View style={styles.legendItem}>
      {kind === 'dot' ? (
        <View style={[styles.legendDot, { backgroundColor: color, opacity: 0.75 }]} />
      ) : kind === 'dotted' ? (
        <Svg width={16} height={4}>
          <Line
            x1={1.5}
            x2={14.5}
            y1={2}
            y2={2}
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeDasharray="0.1 4.2"
          />
        </Svg>
      ) : (
        <View style={[styles.legendLine, { backgroundColor: color }]} />
      )}
      <Text style={[type.caption, { color: colors.secondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { gap: 8 },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rangeScroll: { flexGrow: 0, flexShrink: 1 },
  rangeTabs: { alignItems: 'center' },
  // A 44 pt target around the web's compact 32 pt tab face.
  rangeTab: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rangeFace: {
    minWidth: 36,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seriesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  seriesSegmented: { width: 190 },
  tooltip: {
    position: 'absolute',
    width: READOUT_WIDTH,
    flexDirection: 'row',
    paddingLeft: 10,
    paddingVertical: 7,
    borderWidth: 1,
    elevation: 4,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
  },
  tooltipBody: { flex: 1, gap: 2 },
  // A 44 pt target in the readout's top corner, inside its bounds so touches reach it.
  tooltipClose: {
    width: 44,
    height: 44,
    marginTop: -7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 6, height: 6, borderRadius: 3 },
  legendLine: { width: 14, height: 2, borderRadius: 1 },
});
