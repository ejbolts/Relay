import { act, renderHook } from '@testing-library/react-native';
import { useState } from 'react';
import type { TimeRange } from '../../../../frontend/src/dateRanges';
import { useRangePinch } from './rangePinch';

test('a pinch keeps the span it started on when the dates change mid-gesture', async () => {
  const { result, rerender } = await renderHook(
    ({ dates }: { dates: string[] }) => {
      const [range, setRange] = useState<TimeRange>('all');
      return { ...useRangePinch(dates, range, setRange), range };
    },
    { initialProps: { dates: ['2023-01-01', '2026-11-16'] } },
  );
  await act(async () => result.current.onPinch(1.2));
  const start = result.current.pinchStart;
  expect(start).toBeDefined();
  // A refresh brings in older history while the fingers are still down.
  await rerender({ dates: ['2020-01-01', '2026-11-16'] });
  await act(async () => result.current.onPinch(1.2));
  expect(result.current.pinchStart).toBe(start);
  await act(async () => result.current.onPinchEnd());
  expect(result.current.pinchStart).toBeUndefined();
});

test('a moderate pinch switches ranges without snapping back, including from multi-year All', async () => {
  const { result } = await renderHook(() => {
    const [range, setRange] = useState<TimeRange>('all');
    return { ...useRangePinch(['2021-01-01', '2026-11-16'], range, setRange), range };
  });
  await act(async () => result.current.onPinch(1.18));
  expect(result.current.range).toBe('1y');
  await act(async () => result.current.onPinchEnd());
  expect(result.current.range).toBe('1y');

  // Slight wobble after stepping out stays on the new chip.
  await act(async () => result.current.onPinch(0.84));
  expect(result.current.range).toBe('all');
  await act(async () => result.current.onPinch(0.9));
  expect(result.current.range).toBe('all');
  await act(async () => result.current.onPinchEnd());
  expect(result.current.range).toBe('all');
});

test('finger-lift recoil in the final 100 ms does not snap the range back', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-16T12:00:00Z'));
  try {
    const { result } = await renderHook(() => {
      const [range, setRange] = useState<TimeRange>('3m');
      return { ...useRangePinch(['2024-01-01', '2026-11-16'], range, setRange), range };
    });
    await act(async () => result.current.onPinch(0.8));
    expect(result.current.range).toBe('9m');

    jest.advanceTimersByTime(300);
    // One finger rolls on lift-off 25 ms before release, momentarily pulling scale toward 1.
    await act(async () => result.current.onPinch(0.96));
    expect(result.current.range).toBe('3m');

    jest.advanceTimersByTime(25);
    await act(async () => result.current.onPinchEnd());
    expect(result.current.range).toBe('9m');
  } finally {
    jest.useRealTimers();
  }
});
