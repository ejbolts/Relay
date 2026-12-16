import { memo, useCallback, useId, useMemo, useState } from 'react';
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
import { ChartGestureArea, useChartZoom, type ChartZoomProps } from '../charts/ChartGestures';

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
  const top = years.length ? YEAR_PILL_SPACE : PAD.top;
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
  const [first, last] = chartIndexRange(series.times, view.start, view.end);
  const line = chartLinePath(series.times, series.values, first, last, frame);
  const baseline = y(scale.yMin);
  const [visibleFirst, visibleLast] = chartVisibleRange(series.times, view.start, view.end);
  const dots: { index: number; x: number; y: number; record: boolean }[] = [];
  for (let index = visibleFirst; index <= visibleLast; index += 1) {
    const record = scale.records.has(index);
    if (record || index === points.length - 1) {
      dots.push({ index, x: x(series.times[index]), y: y(series.values[index]), record });
    }
  }
  const span = Math.max(view.end - view.start, 1);
  const count = Math.min(4, Math.max(2, Math.floor(plotWidth / 80)));
  const single = points.length === 1 && markerTime === null;
  const dates = single
    ? [{ x: x(series.times[0]), label: shortDate(points[0].date) }]
    : Array.from({ length: count }, (_, index) => {
        const time = view.start + (span * index) / (count - 1);
        const date = new Date(time);
        return { x: x(time), label: `${date.getDate()} ${MONTHS[date.getMonth()]}` };
      });
  const markerX = markerTime === null ? null : x(markerTime);
  return {
    frame,
    line,
    area: chartAreaPath(series.times, first, last, frame, line, baseline),
    dots,
    /** Every point's position (for tests and readers). */
    coords: series.times.map((time, index) => ({ x: x(time), y: y(series.values[index]) })),
    records: scale.records,
    gridlines: scale.ticks.map((value) => ({ y: y(value), value })),
    dates,
    baseline,
    top,
    years,
    marker:
      marker && markerX !== null && markerX >= PAD.left - 1 && markerX <= width - PAD.right + 1
        ? { x: markerX, label: marker.label }
        : null,
  };
}

type ProgressModel = ReturnType<typeof layoutFor>;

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
  const { colors, type } = useTheme();
  const [width, setWidth] = useState(0);
  // The session picked on the graph, for these points; new points start with none.
  const [picked, setPicked] = useState<{ points: ChartPoint[]; index: number } | null>(null);
  const selected = picked?.points === points ? picked.index : null;
  const setSelected = useCallback(
    (index: number | null) => setPicked(index === null ? null : { points, index }),
    [points],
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
  const { committed, shown } = chartZoom;
  const scale = useMemo(
    () => (committed && points.length ? scaleFor(series, committed, markRecords) : null),
    [series, committed, markRecords, points.length],
  );
  const model = useMemo(
    () =>
      shown && scale && width > 0
        ? layoutFor(series, points, scale, shown, width, height, yearLines, marker, markerTime)
        : null,
    [series, points, scale, shown, width, height, yearLines, marker, markerTime],
  );
  const inView = (index: number) =>
    committed !== null &&
    series.times[index] >= committed.start &&
    series.times[index] <= committed.end;
  const active =
    selected !== null && selected < points.length && inView(selected) ? selected : null;
  const [, lastInView] = committed
    ? chartVisibleRange(series.times, committed.start, committed.end)
    : [0, -1];
  const reading = active !== null ? points[active] : lastInView >= 0 ? points[lastInView] : null;
  const pickedMark = model?.years.find((item) => item.year === pickedYear) ?? null;
  return (
    <View style={{ gap: 6 }}>
      <Text style={[type.footnote, type.number, { color: colors.secondary }]} numberOfLines={1}>
        {reading
          ? `${shortDate(reading.date)} · ${formatValue(reading.value)} ${unit} · ${reading.detail}`
          : ' '}
      </Text>
      <ChartGestureArea
        frame={model?.frame ?? null}
        times={series.times}
        values={series.values}
        selected={active}
        onSelect={setSelected}
        zoom={chartZoom}
        onPinchActiveChange={onPinchActiveChange}
        cursor={{ line: colors.lineStrong, dot: colors.accent, ring: colors.surface, radius: 5.5 }}
        height={height}
        onWidth={setWidth}
        accessibility={{ accessibilityRole: 'image', accessibilityLabel: label }}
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
            width={width}
            height={height}
            picked={pickedMark}
            formatValue={formatValue}
          />
        )}
      </ChartGestureArea>
    </View>
  );
}

/** The drawing, redrawn only when the view or data change (not while a finger reads values). */
const ProgressPlot = memo(function ProgressPlot({
  model,
  width,
  height,
  picked,
  formatValue,
}: {
  model: ProgressModel;
  width: number;
  height: number;
  picked: YearMark | null;
  formatValue: (value: number) => string;
}) {
  const { colors } = useTheme();
  const clipId = `progress-clip-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const { frame } = model;
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="progress-fill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.accent} stopOpacity={0.28} />
          <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
        </LinearGradient>
        {/* The line stops at the plot's sides; it runs on to the sessions beyond them. */}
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
      {model.dates.map((date, index) => (
        <SvgText
          key={`date-${index}`}
          x={date.x}
          y={height - 6}
          fontSize={10}
          fill={colors.muted}
          textAnchor={index === 0 ? 'start' : index === model.dates.length - 1 ? 'end' : 'middle'}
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
      {model.dots.map((dot) => (
        <Circle
          key={dot.index}
          cx={dot.x}
          cy={dot.y}
          r={dot.record ? 3.5 : 4}
          fill={dot.record ? colors.gold : colors.accent}
          stroke={colors.surface}
          strokeWidth={1.5}
        />
      ))}
    </Svg>
  );
});

/** A dated event's dotted accent line and label, as on the web's charts. */
export function MarkerLineSvg({
  marker,
  top,
  baseline,
  width,
}: {
  marker: { x: number; label: string };
  top: number;
  baseline: number;
  width: number;
}) {
  const { colors } = useTheme();
  const right = marker.x > width / 2;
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
      <SvgText
        x={right ? marker.x - 5 : marker.x + 5}
        y={top + 10}
        fontSize={10.5}
        fontWeight="600"
        fill={colors.accentText}
        textAnchor={right ? 'end' : 'start'}
      >
        {marker.label}
      </SvgText>
    </>
  );
}
