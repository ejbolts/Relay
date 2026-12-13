import { useCallback, useMemo, useRef, useState } from 'react';
import type { TimeRange } from './dateRanges';
import {
  dateBounds,
  finishRangePinch,
  spanStartDate,
  startRangePinch,
  stepRangePinch,
  timeRangeSpans,
  type RangePinchSession,
} from './rangePinchSpans';

export {
  finishRangePinch,
  nearestTimeRange,
  pinchedSpan,
  spanAtPosition,
  spanStartDate,
  startRangePinch,
  stepRangePinch,
  timeRangeSpans,
} from './rangePinchSpans';

/**
 * Pinch zoom for a chart with range chips. While a pinch is in progress the chart shows
 * `pinchStart` onwards and switches chips smoothly with uniform step travel and hysteresis;
 * releasing settles on the chosen chip without snapping back from lift-off finger recoil.
 */
export function useRangePinchZoom(
  dates: string[],
  range: TimeRange,
  setRange: (range: TimeRange) => void,
) {
  const [spanDays, setSpanDays] = useState<number | null>(null);
  const sessionRef = useRef<RangePinchSession | null>(null);
  const { earliest, latest } = dateBounds(dates);
  const spans = useMemo(() => timeRangeSpans(earliest, latest), [earliest, latest]);
  const latestRef = useRef({ range, setRange, spans });
  latestRef.current = { range, setRange, spans };

  const pinchZoom = useMemo(
    () => ({
      onChange: (scale: number) => {
        const now = Date.now();
        const current = latestRef.current;
        const session = (sessionRef.current ??= startRangePinch(current.range, current.spans, now));
        const step = stepRangePinch(session, scale, now);
        setSpanDays(step.spanDays);
        if (step.range !== current.range) current.setRange(step.range);
      },
      onEnd: () => {
        const session = sessionRef.current;
        sessionRef.current = null;
        setSpanDays(null);
        if (session) {
          const settled = finishRangePinch(session, Date.now());
          if (settled !== latestRef.current.range) latestRef.current.setRange(settled);
        }
      },
    }),
    [],
  );
  const selectRange = useCallback((next: TimeRange) => {
    sessionRef.current = null;
    setSpanDays(null);
    latestRef.current.setRange(next);
  }, []);
  const pinching = spanDays !== null && latest !== '';
  return {
    pinchZoom,
    pinching,
    /** The first date shown while pinching; undefined when not pinching. */
    pinchStart: pinching ? spanStartDate(latest, spanDays) : undefined,
    /** Select a chip directly, ending any pinch view. */
    selectRange,
  };
}
