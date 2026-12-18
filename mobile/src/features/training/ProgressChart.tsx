import { memo, useCallback, useId, useMemo, useState, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import {
  chartAreaPath,
  chartIndexRange,
  chartLinePath,
  chartRecordIndexes,
  chartViews,
  chartVisibleRange,
  chartWindowValues,
  chartX,
  chartY,
  type ChartFrame,
  type ChartWindow,
} from '../../../../frontend/src/chartViewport';
import { niceTicks, parseLocalDate, shortDate } from '../../../../frontend/src/trainingSummary';
import { useTheme } from '../../ui/theme';
import {
  chartYearMarks,
  usePickedYear,
  YEAR_PILL_SPACE,
  YearLinesSvg,
  YearPills,
  type YearMark,
} from '../body/ChartYearMarks';
import {
  ChartGestureArea,
  ChartMovingLabels,
  ChartMovingLayer,
  useChartZoom,
  useDrawAhead,
  type ChartLabel,
  type ChartZoomProps,
} from '../charts/ChartGestures';
import { chartMotionDates, chartMotionExtent, type ChartDateLabel } from '../charts/chartMotion';

export interface ChartPoint {
  date: string;
  value: number;
  id: string;
  /** The set behind the value, such as "100 kg × 5 @ RPE 8". */
  detail: string;
}

const PAD = { top: 12, right: 12, bottom: 24, left: 40 };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A dated event marked with a dotted vertical line and a label, e.g. the latest fresh start. */
export interface ChartMarker {
  date: string;
  label: string;
}

/** The chart's points as times and values, oldest first. */
function seriesOf(points: ChartPoint[]) {
  return {
    times: points.map((point) => parseLocalDate(point.date).getTime()),
    values: points.map((point) => point.value),
  };
}

/** The value axis and records for the window settled on. */
function scaleFor(
  series: { times: number[]; values: number[] },
  window: ChartWindow,
  markRecords: boolean,
) {
  const { values, first, last } = chartWindowValues(series.times, series.values, [], [], window);
  const ticks = niceTicks(Math.min(...values), Math.max(...values), 4);
  // A record is a session that beat every earlier one in view.
  const records = new Set(markRecords ? chartRecordIndexes(series.values, first, last, 'up') : []);
  return { ticks, yMin: ticks[0], yMax: ticks[ticks.length - 1], records };
}

/**
 * Where each point, gridline and date label sits in a chart of the given size, for a window of
 * time (`shown`, with its axis from `settled`); both default to every point and the marker.
 */
export function chartModel(
  points: ChartPoint[],
  width: number,
  height: number,
  yearLines = false,
  marker: ChartMarker | null = null,
  shown?: ChartWindow | null,
  settled?: ChartWindow | null,
) {
  if (!points.length || width <= 0) return null;
  const series = seriesOf(points);
  const markerTime = marker ? parseLocalDate(marker.date).getTime() : null;
  const whole = chartViews(series.times, [], null, markerTime, null).domain!;
  const view = shown ?? whole;
  const scale = scaleFor(series, settled ?? view, true);
  return layoutFor(series, points, scale, view, width, height, yearLines, marker, markerTime);
}

/**
 * Where everything sits for the window drawn now. A moving layer (`extent`, with the settled
 * view's `frameTop`) draws the series across that wider span instead.
 */
function layoutFor(
  series: { times: number[]; values: number[] },
  points: ChartPoint[],
  scale: ReturnType<typeof scaleFor>,
  view: ChartWindow,
  width: number,
  height: number,
  yearLines: boolean,
  marker: ChartMarker | null,
  markerTime: number | null,
  extent: ChartWindow | null = null,
  frameTop: number | null = null,
) {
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
  const top = frameTop ?? (years.length ? YEAR_PILL_SPACE : PAD.top);
  const frame: ChartFrame = {
    left: PAD.left,
    width: plotWidth,
    top,
    height: height - top - PAD.bottom,
    start: view.start,
    end: view.end,
    yMin: scale.yMin,
    yMax: scale.yMax,
  };
  const y = (value: number) => chartY(frame, value);
  // The span the series are drawn across: the view, or a moving layer's wider one.
  const drawn = extent ?? view;
  const [first, last] = chartIndexRange(series.times, drawn.start, drawn.end);
  const line = chartLinePath(series.times, series.values, first, last, frame);
  const baseline = y(scale.yMin);
  const [visibleFirst, visibleLast] = chartVisibleRange(series.times, drawn.start, drawn.end);
  const dots: { index: number; x: number; y: number; record: boolean }[] = [];
  for (let index = visibleFirst; index <= visibleLast; index += 1) {
    const record = scale.records.has(index);
    if (record || index === points.length - 1) {
      dots.push({ index, x: x(series.times[index]), y: y(series.values[index]), record });
    }
  }
  const count = Math.min(4, Math.max(2, Math.floor(plotWidth / 80)));
  const dayTicks = (window: ChartWindow) => {
    const span = Math.max(window.end - window.start, 1);
    return Array.from({ length: count }, (_, index) => {
      const time = window.start + (span * index) / (count - 1);
      const date = new Date(time);
      return { x: x(time), label: `${date.getDate()} ${MONTHS[date.getMonth()]}` };
    });
  };
  const single = points.length === 1 && markerTime === null;
  const dates = single
    ? [{ x: x(series.times[0]), label: shortDate(points[0].date) }]
    : dayTicks(view);
  const markerX = markerTime === null ? null : x(markerTime);
  // A moving layer reaches a little past its span, for the dots' rings.
  const from = x(drawn.start) - 6;
  const to = x(drawn.end) + 6;
  // The end labels sit inside the plot's sides.
  const anchored = dates.map((date, index): ChartDateLabel => ({
    ...date,
    anchor: index === 0 ? 'start' : index === dates.length - 1 ? 'end' : 'middle',
  }));
  return {
    frame,
    from,
    to,
    line,
    area: chartAreaPath(series.times, first, last, frame, line, baseline),
    dots,
    /** Every point's position (for tests and readers). */
    coords: series.times.map((time, index) => ({ x: x(time), y: y(series.values[index]) })),
    records: scale.records,
    gridlines: scale.ticks.map((value) => ({ y: y(value), value })),
    dates: anchored,
    /** The date labels another window would show, placed for this view (none for one session). */
    ticks: (window: ChartWindow) => (single ? [] : dayTicks(window)),
    baseline,
    top,
    years,
    /** The years whose lines are drawn (a moving layer's span can hold more than the view). */
    yearLines: extent ? chartYearMarks(yearLines, drawn.start, drawn.end, x) : years,
    marker:
      marker && markerX !== null && markerX >= from + 5 && markerX <= to - 5
        ? { x: markerX, label: marker.label }
        : null,
  };
}

type ProgressModel = ReturnType<typeof layoutFor>;

/** The session picked on a graph, for the points it was picked from. */
interface Pick {
  points: ChartPoint[];
  index: number;
}

/** Holds the picked session outside React state, so a pick redraws only the readout. */
function pickStore() {
  let picked: Pick | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => picked,
    set: (next: Pick | null) => {
      if (next?.points === picked?.points && next?.index === picked?.index) return;
      picked = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

type PickStore = ReturnType<typeof pickStore>;

/** The session picked on the graph, for these points and still in view; null otherwise. */
function pickedIn(
  picked: Pick | null,
  points: ChartPoint[],
  times: number[],
  window: ChartWindow | null,
) {
  if (picked?.points !== points || picked.index >= points.length || !window) return null;
  const time = times[picked.index];
  return time >= window.start && time <= window.end ? picked.index : null;
}

/** A session-by-session line chart; touching it shows the session under the finger. */
export function ProgressChart({
  points,
  label,
  unit,
  height = 200,
  markRecords,
  formatValue,
  yearLines = false,
  marker = null,
  viewStart,
  zoomable,
  zoom,
  onZoomChange,
  onPinchActiveChange,
}: {
  points: ChartPoint[];
  label: string;
  unit: string;
  height?: number;
  markRecords: boolean;
  formatValue: (value: number) => string;
  /** A dotted line at each 1 January and a pill per year, as on the web's landscape chart. */
  yearLines?: boolean;
  marker?: ChartMarker | null;
  /** The first date of the usual view (the range chip's); earlier points are a pinch away. */
  viewStart?: string;
  onPinchActiveChange?: (active: boolean) => void;
} & ChartZoomProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  // The session picked on the graph, for these points; new points start with none. Picking one
  // redraws only the readout; the graph reads the pick when it redraws for other reasons.
  const [picks] = useState(pickStore);
  const setSelected = useCallback(
    (index: number | null) => picks.set(index === null ? null : { points, index }),
    [picks, points],
  );
  const [pickedYear, setPickedYear] = usePickedYear(yearLines);
  const series = useMemo(() => seriesOf(points), [points]);
  const markerTime = marker ? parseLocalDate(marker.date).getTime() : null;
  const { domain, base } = useMemo(
    () =>
      chartViews(
        series.times,
        [],
        null,
        markerTime,
        viewStart ? parseLocalDate(viewStart).getTime() : null,
      ),
    [series, markerTime, viewStart],
  );
  const chartZoom = useChartZoom(domain, base, { zoomable, zoom, onZoomChange }, points.length);
  const { committed, moving } = chartZoom;
  const scale = useMemo(
    () => (committed && points.length ? scaleFor(series, committed, markRecords) : null),
    [series, committed, markRecords, points.length],
  );
  const model = useMemo(
    () =>
      committed && scale && width > 0
        ? layoutFor(series, points, scale, committed, width, height, yearLines, marker, markerTime)
        : null,
    [series, points, scale, committed, width, height, yearLines, marker, markerTime],
  );
  // While fingers move: the series drawn once around the view, for the UI thread to move.
  const motion = useMemo(
    () =>
      moving && model && scale
        ? layoutFor(
            series,
            points,
            scale,
            moving,
            width,
            height,
            yearLines,
            marker,
            markerTime,
            chartMotionExtent(moving, domain),
            model.top,
          )
        : null,
    [moving, model, scale, series, points, width, height, yearLines, marker, markerTime, domain],
  );
  // The series are also kept drawn a view's width either side of the settled view, in a layer shown
  // only while fingers move, so a gesture moves that far without redrawing anything.
  const drawsAhead = useDrawAhead(model !== null, chartZoom.canZoom);
  const ahead = useMemo(
    () =>
      drawsAhead && committed && model && scale
        ? layoutFor(
            series,
            points,
            scale,
            committed,
            width,
            height,
            yearLines,
            marker,
            markerTime,
            chartMotionExtent(committed, domain),
            model.top,
          )
        : null,
    [
      drawsAhead,
      committed,
      model,
      scale,
      series,
      points,
      width,
      height,
      yearLines,
      marker,
      markerTime,
      domain,
    ],
  );
  // The date labels slide with the drawing from the settled view's places. The dates beside the
  // view are labelled as far as the drawing kept beside it reaches (around the moving view, once
  // it has left that), shown only while fingers move.
  const dates = useMemo<ChartDateLabel[]>(() => {
    if (!model) return [];
    const around = motion && moving ? moving : ahead ? committed : null;
    if (!around) return model.dates;
    const { frame } = model;
    const extent = chartMotionExtent(around, domain);
    return chartMotionDates(
      { start: frame.start, end: frame.end },
      model.dates,
      model.ticks,
      chartX(frame, extent.start) - 6,
      chartX(frame, extent.end) + 6,
      extent,
      (frame.end - frame.start) / Math.max(around.end - around.start, 1),
    );
  }, [model, motion, moving, ahead, committed, domain]);
  const active = pickedIn(picks.get(), points, series.times, committed);
  const cursor = useMemo(
    () => ({ line: colors.lineStrong, dot: colors.accent, ring: colors.surface, radius: 5.5 }),
    [colors],
  );
  const accessibility = useMemo(
    () => ({ accessibilityRole: 'image' as const, accessibilityLabel: label }),
    [label],
  );
  const pickedMark = model?.years.find((item) => item.year === pickedYear) ?? null;
  const pickedMotion =
    (motion ?? ahead)?.yearLines.find((item) => item.year === pickedYear) ?? null;
  return (
    <View style={{ gap: 6 }}>
      <ProgressReadout
        picks={picks}
        points={points}
        times={series.times}
        window={committed}
        formatValue={formatValue}
        unit={unit}
      />
      <ChartGestureArea
        frame={model?.frame ?? null}
        times={series.times}
        values={series.values}
        selected={active}
        onSelect={setSelected}
        zoom={chartZoom}
        onPinchActiveChange={onPinchActiveChange}
        cursor={cursor}
        height={height}
        onWidth={setWidth}
        accessibility={accessibility}
        drawsAhead={ahead !== null}
        overlay={
          model && model.years.length > 0 ? (
            <YearPills
              years={model.years}
              pickedYear={pickedYear}
              onPick={setPickedYear}
              points={points}
              format={formatValue}
              unit={unit}
              width={width}
              summaryTop={Math.max(model.baseline - 40, model.top)}
            />
          ) : null
        }
      >
        {model && (
          <ProgressPlot
            model={model}
            wide={motion ?? ahead}
            dates={dates}
            width={width}
            height={height}
            picked={pickedMark}
            pickedMotion={pickedMotion}
            formatValue={formatValue}
          />
        )}
      </ChartGestureArea>
    </View>
  );
}

/** The picked session, or the latest one in view, above the graph. */
const ProgressReadout = memo(function ProgressReadout({
  picks,
  points,
  times,
  window,
  formatValue,
  unit,
}: {
  picks: PickStore;
  points: ChartPoint[];
  times: number[];
  window: ChartWindow | null;
  formatValue: (value: number) => string;
  unit: string;
}) {
  const { colors, type } = useTheme();
  const picked = useSyncExternalStore(picks.subscribe, picks.get);
  const active = pickedIn(picked, points, times, window);
  const [, lastInView] = window ? chartVisibleRange(times, window.start, window.end) : [0, -1];
  const reading = active !== null ? points[active] : lastInView >= 0 ? points[lastInView] : null;
  return (
    <Text style={[type.footnote, type.number, { color: colors.secondary }]} numberOfLines={1}>
      {reading
        ? `${shortDate(reading.date)} · ${formatValue(reading.value)} ${unit} · ${reading.detail}`
        : ' '}
    </Text>
  );
});

/**
 * The drawing, redrawn only when the view or data change (not while a finger reads values). The
 * gridlines and value labels hold still; the series and their labels sit in layers the UI thread
 * moves while fingers move, mounted at rest too, so a gesture starts without redrawing anything.
 * `wide` is the series drawn a view's width either side of the view (kept around the settled view,
 * or drawn around a moving view that left that), shown instead while fingers move.
 */
const ProgressPlot = memo(function ProgressPlot({
  model,
  wide,
  dates,
  width,
  height,
  picked,
  pickedMotion,
  formatValue,
}: {
  model: ProgressModel;
  wide: ProgressModel | null;
  dates: ChartDateLabel[];
  width: number;
  height: number;
  picked: YearMark | null;
  pickedMotion: YearMark | null;
  formatValue: (value: number) => string;
}) {
  const { colors } = useTheme();
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const { frame } = model;
  // The layers reach a little past the plot's top and bottom, for the dots' rings; the date
  // labels below them are drawn apart.
  const top = Math.max(model.top - 6, 0);
  const bottom = Math.min(model.baseline + 6, height);
  const clip = { left: frame.left - 5, right: frame.left + frame.width + 5 };
  // The labels sit where the settled view puts them and slide with the drawing.
  const labels: ChartLabel[] = [
    ...dates.map((date) => ({
      key: `date-${date.x.toFixed(1)}-${date.label}`,
      x: date.x,
      y: height - 6,
      anchor: date.anchor,
      text: date.label,
      fontSize: 10,
      fill: colors.muted,
      beside: date.beside,
    })),
    ...(model.marker
      ? [
          {
            key: 'marker',
            ...markerLabelPlacement(model.marker, model.top, width),
            fill: colors.accentText,
          },
        ]
      : []),
  ];
  return (
    <View pointerEvents="none" style={{ width, height }}>
      <Svg width={width} height={height}>
        {model.gridlines.map((grid) => (
          <Line
            key={grid.value}
            x1={PAD.left}
            x2={width - PAD.right}
            y1={grid.y}
            y2={grid.y}
            stroke={colors.grid}
            strokeWidth={1}
          />
        ))}
        {model.gridlines.map((grid) => (
          <SvgText
            key={`label-${grid.value}`}
            x={PAD.left - 6}
            y={grid.y + 4}
            fontSize={10}
            fill={colors.muted}
            textAnchor="end"
          >
            {formatValue(grid.value)}
          </SvgText>
        ))}
      </Svg>
      {/* The settled view: the line stops at the plot's sides. */}
      <ChartMovingLayer
        key={`layer-${frame.start}:${frame.end}`}
        frame={frame}
        from={model.from}
        to={model.to}
        top={top}
        bottom={bottom}
        clip={clip}
        shows={wide ? 'still' : 'always'}
      >
        <Svg width={Math.max(model.to - model.from, 0)} height={Math.max(bottom - top, 0)}>
          <G x={-model.from} y={-top}>
            <ProgressSeries
              model={model}
              clipId={`progress-clip-${id}`}
              clip={{ left: frame.left - 1, right: frame.left + frame.width + 1 }}
              clipDots={false}
              width={width}
              picked={picked}
            />
          </G>
        </Svg>
      </ChartMovingLayer>
      {/* The wider drawing, shown while fingers move: the line runs on past the plot's sides. */}
      {wide && (
        <ChartMovingLayer
          key={`wide-${wide.frame.start}:${wide.frame.end}`}
          frame={wide.frame}
          from={wide.from}
          to={wide.to}
          top={top}
          bottom={bottom}
          clip={clip}
          shows="moving"
        >
          <Svg width={Math.max(wide.to - wide.from, 0)} height={Math.max(bottom - top, 0)}>
            <G x={-wide.from} y={-top}>
              <ProgressSeries
                model={wide}
                clipId={`progress-wide-clip-${id}`}
                clip={{ left: wide.from, right: wide.to }}
                clipDots
                width={width}
                picked={pickedMotion}
              />
            </G>
          </Svg>
        </ChartMovingLayer>
      )}
      <ChartMovingLabels
        key={`labels-${frame.start}:${frame.end}`}
        frame={frame}
        labels={labels}
        clip={{ left: 0, top: 0, right: width, bottom: height }}
      />
    </View>
  );
});

/**
 * The year lines, marker, filled line and record dots (their labels are drawn apart, in
 * ChartMovingLabels). A wider moving layer clips the dots to the plot's height (`clipDots`: its
 * span can hold sessions outside the value axis).
 */
function ProgressSeries({
  model,
  clipId,
  clip,
  clipDots,
  width,
  picked,
}: {
  model: ProgressModel;
  clipId: string;
  clip: { left: number; right: number };
  clipDots: boolean;
  width: number;
  picked: YearMark | null;
}) {
  const { colors } = useTheme();
  const { frame } = model;
  const dots = model.dots.map((dot) => (
    <Circle
      key={dot.index}
      cx={dot.x}
      cy={dot.y}
      r={dot.record ? 3.5 : 4}
      fill={dot.record ? colors.gold : colors.accent}
      stroke={colors.surface}
      strokeWidth={1.5}
    />
  ));
  return (
    <>
      <Defs>
        <LinearGradient id="progress-fill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.accent} stopOpacity={0.28} />
          <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
        </LinearGradient>
        {/* The line stops at the plot's sides; it runs on to the sessions beyond them. */}
        <ClipPath id={clipId}>
          <Rect
            x={clip.left}
            y={frame.top - 5}
            width={clip.right - clip.left}
            height={Math.max(model.baseline - frame.top, 0) + 10}
          />
        </ClipPath>
      </Defs>
      <YearLinesSvg
        years={model.yearLines}
        picked={picked}
        top={model.top}
        baseline={model.baseline}
      />
      {model.marker && (
        <MarkerLineSvg
          marker={model.marker}
          top={model.top}
          baseline={model.baseline}
          width={width}
          label={false}
        />
      )}
      <G clipPath={`url(#${clipId})`}>
        {model.area ? <Path d={model.area} fill="url(#progress-fill)" /> : null}
        {model.line ? (
          <Path
            d={model.line}
            fill="none"
            stroke={colors.accent}
            strokeWidth={2.2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ) : null}
      </G>
      {clipDots ? <G clipPath={`url(#${clipId})`}>{dots}</G> : dots}
    </>
  );
}

/** Where a marker's label sits beside its line. */
export function markerLabelPlacement(
  marker: { x: number; label: string },
  top: number,
  width: number,
) {
  const right = marker.x > width / 2;
  return {
    x: right ? marker.x - 5 : marker.x + 5,
    y: top + 10,
    anchor: (right ? 'end' : 'start') as 'start' | 'end',
    text: marker.label,
    fontSize: 10.5,
    fontWeight: '600' as const,
  };
}

/** A dated event's dotted accent line and label, as on the web's charts. */
export function MarkerLineSvg({
  marker,
  top,
  baseline,
  width,
  label = true,
}: {
  marker: { x: number; label: string };
  top: number;
  baseline: number;
  width: number;
  /** Off where the label moves on its own (ChartMovingLabels). */
  label?: boolean;
}) {
  const { colors } = useTheme();
  const placed = markerLabelPlacement(marker, top, width);
  return (
    <>
      <Line
        x1={marker.x}
        x2={marker.x}
        y1={top}
        y2={baseline}
        stroke={colors.accent}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeDasharray="0.1 5"
      />
      {label && (
        <SvgText
          x={placed.x}
          y={placed.y}
          fontSize={placed.fontSize}
          fontWeight={placed.fontWeight}
          fill={colors.accentText}
          textAnchor={placed.anchor}
        >
          {marker.label}
        </SvgText>
      )}
    </>
  );
}
