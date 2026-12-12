// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import type { TimeRange } from './dateRanges';
import {
  finishRangePinch,
  nearestTimeRange,
  pinchedSpan,
  spanStartDate,
  startRangePinch,
  stepRangePinch,
  timeRangeSpans,
  useRangePinchZoom,
} from './rangePinchZoom';

describe('pinch zooming a ranged chart', () => {
  const spans = timeRangeSpans('2025-01-10', '2026-11-16');

  it('measures each chip back from the latest date', () => {
    expect(spans['1m']).toBe(31);
    expect(spans['3m']).toBe(92);
    expect(spans['1y']).toBe(365);
    expect(spans.all).toBe(675);
  });

  it('gives "All" room beyond a year when the history is short', () => {
    expect(timeRangeSpans('2026-11-13', '2026-11-16').all).toBe(365 * 1.5);
  });

  it('selects the chip nearest the pinched span', () => {
    expect(nearestTimeRange(25, spans)).toBe('1m');
    expect(nearestTimeRange(60, spans)).toBe('3m');
    expect(nearestTimeRange(200, spans)).toBe('9m');
    expect(nearestTimeRange(330, spans)).toBe('1y');
    expect(nearestTimeRange(600, spans)).toBe('all');
  });

  it('zooms in when the fingers spread and out when they close', () => {
    expect(pinchedSpan(92, 2, spans)).toBeCloseTo(32.5, 1);
    expect(pinchedSpan(92, 0.5, spans)).toBeCloseTo(260.2, 1);
    expect(pinchedSpan(92, 20, spans)).toBeCloseTo(31 * 0.7);
    expect(pinchedSpan(92, 0.01, spans)).toBe(675);
  });

  it('starts the live window the pinched number of days before the latest date', () => {
    expect(spanStartDate('2026-11-16', 46)).toBe('2026-10-01');
  });

  it('switches adjacent chips with a moderate pinch, including leaving multi-year All', () => {
    const longSpans = timeRangeSpans('2021-01-01', '2026-11-16');
    // Leaving a 5+ year All view takes the same comfortable spread as any other step.
    const fromAll = startRangePinch('all', longSpans, 1000);
    expect(stepRangePinch(fromAll, 1.18, 1050).range).toBe('1y');
    expect(finishRangePinch(fromAll, 1080)).toBe('1y');

    // Moderate squeeze from 3m reaches 9m instead of visibly resizing and snapping back to 3m.
    const fromThreeMonths = startRangePinch('3m', longSpans, 1000);
    expect(stepRangePinch(fromThreeMonths, 0.85, 1050).range).toBe('9m');
    expect(finishRangePinch(fromThreeMonths, 1080)).toBe('9m');

    // Moderate spread from 3m reaches 1m and holds.
    const zoomIn = startRangePinch('3m', longSpans, 1000);
    expect(stepRangePinch(zoomIn, 1.15, 1050).range).toBe('1m');
    expect(finishRangePinch(zoomIn, 1080)).toBe('1m');
  });

  it('uses hysteresis so small hand wobble does not bounce back to the previous chip', () => {
    const session = startRangePinch('3m', spans, 1000);
    expect(stepRangePinch(session, 0.85, 1050).range).toBe('9m');
    // Slight wobble back toward 1.0 stays on 9m.
    expect(stepRangePinch(session, 0.91, 1100).range).toBe('9m');
    // Deliberately pulling back near the starting spread returns to 3m.
    expect(stepRangePinch(session, 0.96, 1250).range).toBe('3m');
    // Stepping out again still uses the original threshold without drifting outward.
    expect(stepRangePinch(session, 0.85, 1400).range).toBe('9m');
  });

  it('ignores sudden finger-lift recoil in the final 100 ms but honours intentional reversal', () => {
    const recoil = startRangePinch('3m', spans, 1000);
    expect(stepRangePinch(recoil, 0.78, 1120).range).toBe('9m');
    // User holds 9m steady, then one finger rolls as it lifts 20 ms before release.
    expect(stepRangePinch(recoil, 0.96, 1620).range).toBe('3m');
    expect(finishRangePinch(recoil, 1640)).toBe('9m');

    const intentional = startRangePinch('3m', spans, 1000);
    expect(stepRangePinch(intentional, 0.78, 1120).range).toBe('9m');
    // User deliberately reverses to 3m and holds it for more than 100 ms before lifting.
    expect(stepRangePinch(intentional, 0.98, 1220).range).toBe('3m');
    expect(finishRangePinch(intentional, 1360)).toBe('3m');
  });
});

describe('useRangePinchZoom', () => {
  it('shows a live window while pinching and settles on the chosen chip on release', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    let latest: ReturnType<typeof useRangePinchZoom> & { range: TimeRange };
    function Harness() {
      const [range, setRange] = useState<TimeRange>('3m');
      const zoom = useRangePinchZoom(['2026-11-16', '2025-01-10', '2026-06-01'], range, setRange);
      latest = { ...zoom, range };
      return null;
    }
    const root = createRoot(document.createElement('div'));
    await act(async () => root.render(<Harness />));
    expect(latest!.pinching).toBe(false);
    expect(latest!.pinchStart).toBeUndefined();

    await act(async () => latest!.pinchZoom.onChange(1.16));
    expect(latest!.range).toBe('1m');
    expect(latest!.pinching).toBe(true);
    expect(latest!.pinchStart).toBeDefined();

    // Later moves keep measuring from the range the gesture started on.
    await act(async () => latest!.pinchZoom.onChange(0.75));
    expect(latest!.range).toBe('9m');

    await act(async () => latest!.pinchZoom.onEnd());
    expect(latest!.range).toBe('9m');
    expect(latest!.pinching).toBe(false);

    await act(async () => latest!.pinchZoom.onChange(0.75));
    await act(async () => latest!.selectRange('1m'));
    expect(latest!.range).toBe('1m');
    expect(latest!.pinching).toBe(false);
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it('restores the settled chip on release if lift-off recoil flipped it back', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-16T12:00:00Z'));
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    let latest: ReturnType<typeof useRangePinchZoom> & { range: TimeRange };
    function Harness() {
      const [range, setRange] = useState<TimeRange>('3m');
      const zoom = useRangePinchZoom(['2026-11-16', '2025-01-10', '2026-06-01'], range, setRange);
      latest = { ...zoom, range };
      return null;
    }
    const root = createRoot(document.createElement('div'));
    await act(async () => root.render(<Harness />));

    await act(async () => latest!.pinchZoom.onChange(0.8));
    expect(latest!.range).toBe('9m');

    vi.advanceTimersByTime(250);
    await act(async () => latest!.pinchZoom.onChange(0.96));
    expect(latest!.range).toBe('3m');

    vi.advanceTimersByTime(30);
    await act(async () => latest!.pinchZoom.onEnd());
    expect(latest!.range).toBe('9m');
    expect(latest!.pinching).toBe(false);

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('keeps the span the pinch started on when the dates change mid-gesture', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    let latest: ReturnType<typeof useRangePinchZoom> | undefined;
    function Harness({ dates }: { dates: string[] }) {
      const [range, setRange] = useState<TimeRange>('all');
      latest = useRangePinchZoom(dates, range, setRange);
      return null;
    }
    const root = createRoot(document.createElement('div'));
    await act(async () => root.render(<Harness dates={['2023-01-01', '2026-11-16']} />));
    await act(async () => latest!.pinchZoom.onChange(1.2));
    const start = latest!.pinchStart;
    // A refresh brings in older history while the fingers are still down.
    await act(async () => root.render(<Harness dates={['2020-01-01', '2026-11-16']} />));
    await act(async () => latest!.pinchZoom.onChange(1.2));
    expect(latest!.pinchStart).toBe(start);
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });
});
