import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { TimeRange } from '../../../../frontend/src/dateRanges';
import {
  dateBounds,
  finishRangePinch,
  spanStartDate,
  startRangePinch,
  stepRangePinch,
  timeRangeSpans,
  type RangePinchSession,
} from '../../../../frontend/src/rangePinchSpans';

export interface ChartPinchHandlers {
  onPinchStart?: () => void;
  onPinch: (scale: number) => void;
  onPinchEnd: () => void;
}

/**
 * Pinch zoom for a chart with range chips, sharing the web's rules in rangePinchSpans: while
 * pinching the chart shows `pinchStart` onwards and switches chips smoothly with uniform step
 * travel and hysteresis; letting go settles without snapping back from finger-lift recoil.
 */
export function useRangePinch(
  dates: string[],
  range: TimeRange,
  setRange: (range: TimeRange) => void,
) {
  const [spanDays, setSpanDays] = useState<number | null>(null);
  // The gesture session captured when the pinch begins, so refreshes mid-gesture can't move it.
  const sessionRef = useRef<RangePinchSession | null>(null);
  const { earliest, latest } = dateBounds(dates);
  const spans = useMemo(() => timeRangeSpans(earliest, latest), [earliest, latest]);
  const latestRef = useRef({ range, setRange, spans });
  useLayoutEffect(() => {
    latestRef.current = { range, setRange, spans };
  });

  const onPinch = useCallback((scale: number) => {
    const now = Date.now();
    const current = latestRef.current;
    const session = (sessionRef.current ??= startRangePinch(current.range, current.spans, now));
    const step = stepRangePinch(session, scale, now);
    setSpanDays(step.spanDays);
    if (step.range !== current.range) current.setRange(step.range);
  }, []);

  const onPinchEnd = useCallback(() => {
    const session = sessionRef.current;
    sessionRef.current = null;
    setSpanDays(null);
    if (session) {
      const settled = finishRangePinch(session, Date.now());
      if (settled !== latestRef.current.range) latestRef.current.setRange(settled);
    }
  }, []);

  const selectRange = useCallback((next: TimeRange) => {
    sessionRef.current = null;
    setSpanDays(null);
    latestRef.current.setRange(next);
  }, []);

  const pinching = spanDays !== null && latest !== '';
  return {
    onPinch,
    onPinchEnd,
    selectRange,
    pinching,
    /** The first date shown while pinching; undefined otherwise. */
    pinchStart: pinching ? spanStartDate(latest, spanDays) : undefined,
  };
}
