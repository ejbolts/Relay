// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { goalLabelY } from './chartLayout';
import { TrendChart, type TrendPoint } from './PulseCharts';

describe('TrendChart value axis', () => {
  const axis = (values: number[]) =>
    [
      ...renderToStaticMarkup(
        <TrendChart
          points={values.map((value, index) => ({ date: `2026-11-0${index + 1}`, value }))}
          label="Volume"
          seriesLabel="Volume"
          unit="lb"
        />,
      ).matchAll(/<text class="pulse-chart-tick" x="33"[^>]*>([^<]*)</g),
    ].map((match) => match[1]);

  it('writes values out up to a million and shortens larger ones, so they stay in the chart', () => {
    expect(axis([98_000, 104_000])).toContain('100,000');
    const millions = axis([3_120_000, 3_480_000]);
    expect(millions).toContain('3.2M');
    expect(millions.every((label) => /^3(\.\d+)?M$/.test(label))).toBe(true);
    expect(new Set(millions).size).toBe(millions.length);
  });
});

describe('TrendChart goal path', () => {
  it('shows both maintenance boundaries and a shaded band within the dated goal', () => {
    const markup = renderToStaticMarkup(
      <TrendChart
        points={[{ date: '2026-11-08', value: 84 }]}
        label="Bodyweight"
        seriesLabel="Weight"
        unit="kg"
        goalPath={{
          startDate: '2026-11-08',
          endDate: '2026-12-31',
          startValue: 84,
          endValue: 84,
          minValue: 82,
          maxValue: 86,
          label: 'Goal 82–86 kg',
        }}
      />,
    );
    expect(markup).toContain('pulse-chart-goal-band');
    expect(markup).toContain('Goal 82–86 kg');
    const band = markup.match(/<rect class="pulse-chart-goal-band"[^>]*height="([\d.]+)"/);
    expect(Number(band?.[1])).toBeGreaterThan(0);
    expect(markup.match(/<line x1="40"/g)).toHaveLength(2);
  });
  it('extends the x-axis to a future goal date and draws the dotted goal line to it', () => {
    const markup = renderToStaticMarkup(
      <TrendChart
        points={[
          { date: '2026-08-01', value: 86.5 },
          { date: '2026-09-15', value: 83.5 },
          { date: '2026-11-01', value: 84 },
        ]}
        label="Bodyweight"
        seriesLabel="7-day average"
        unit="kg"
        goalPath={{
          startDate: '2026-10-20',
          startValue: 83.7,
          endDate: '2026-12-31',
          endValue: 85,
          label: 'Goal 85 kg',
        }}
      />,
    );

    // The axis now runs past the last check-in to the December target.
    expect(markup).toContain('>Dec</text>');
    // Fallback width 340 minus the 12px right padding: the line ends at the plot's right edge.
    expect(markup).toMatch(
      /<g class="pulse-chart-goal pulse-chart-goal-path"><line x1="[\d.]+" y1="[\d.]+" x2="328"/,
    );
    expect(markup).toContain('Goal 85 kg');
  });

  it('ends the last date inside the chart instead of running past it', () => {
    const markup = renderToStaticMarkup(
      <TrendChart
        points={[
          { date: '2026-11-25', value: 80 },
          { date: '2026-12-23', value: 79 },
        ]}
        label="Bodyweight"
        seriesLabel="Bodyweight"
        unit="kg"
      />,
    );
    const width = Number(markup.match(/viewBox="0 0 (\d+)/)![1]);
    const last = markup.match(/x="([\d.]+)"[^>]*text-anchor="(\w+)">23 Dec/)!;
    expect(last[2]).toBe('end');
    expect(Number(last[1])).toBeLessThanOrEqual(width);
    expect(markup).toMatch(/text-anchor="middle">25 Nov/);
  });

  it('moves the goal label to the other side of its line when the trend runs through it', () => {
    const goal = (points: TrendPoint[]) => {
      const markup = renderToStaticMarkup(
        <TrendChart
          points={points}
          label="Bodyweight"
          seriesLabel="7-day average"
          unit="kg"
          goalPath={{
            startDate: '2026-10-20',
            startValue: 84,
            endDate: '2026-12-31',
            endValue: 80,
            label: 'Goal 80 kg',
          }}
        />,
      );
      const end = markup.match(
        /<g class="pulse-chart-goal pulse-chart-goal-path"><line[^>]*y2="([\d.]+)"/,
      );
      const text = markup.match(/<text x="[\d.]+" y="([\d.]+)" text-anchor="end">Goal 80 kg/);
      return { lineEnd: Number(end?.[1]), label: Number(text?.[1]) };
    };
    const start = [
      { date: '2026-09-01', value: 76 },
      { date: '2026-10-01', value: 86 },
      { date: '2026-11-15', value: 83 },
    ];

    // Away from the trend, a falling goal's label sits under the end of its line.
    const clear = goal([...start, { date: '2026-12-25', value: 82.5 }]);
    expect(clear.label).toBeGreaterThan(clear.lineEnd);
    // The trend ending just under the goal would run through that label, so it goes above.
    const crossed = goal([...start, { date: '2026-12-25', value: 79.4 }]);
    expect(crossed.label).toBeLessThan(crossed.lineEnd);
  });
});

describe('TrendChart marker', () => {
  const points = [
    { date: '2026-10-08', value: 80 },
    { date: '2026-11-20', value: 84 },
  ];

  it('draws a dotted line and label at the marked date, starting the axis there', () => {
    const markup = renderToStaticMarkup(
      <TrendChart
        points={points}
        label="Est. 1RM"
        seriesLabel="Est. 1RM"
        unit="kg"
        marker={{ date: '2026-10-01', label: 'Fresh start' }}
      />,
    );
    // The fresh start comes before the first session, so the axis starts at the plot's left edge.
    expect(markup).toMatch(/<g class="pulse-chart-event"><line x1="40" x2="40"/);
    expect(markup).toContain('>Fresh start</text>');
  });

  it('draws nothing without a marker', () => {
    const markup = renderToStaticMarkup(
      <TrendChart points={points} label="Est. 1RM" seriesLabel="Est. 1RM" unit="kg" />,
    );
    expect(markup).not.toContain('pulse-chart-event');
  });
});

describe('TrendChart day popup', () => {
  let root: Root;
  let host: HTMLDivElement;
  const points: TrendPoint[] = [
    { date: '2026-10-15', value: 84.9 },
    { date: '2026-10-16', value: 84.7 },
    { date: '2026-10-17', value: 84.5, detail: 'weighed 84.5 kg' },
  ];

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  const render = (onSelect?: (point: TrendPoint) => void) =>
    act(async () =>
      root.render(
        <TrendChart
          points={points}
          unit="kg"
          label="Bodyweight"
          seriesLabel="7-day average"
          onSelect={onSelect}
        />,
      ),
    );
  const chart = () => host.querySelector<SVGSVGElement>('svg')!;
  const tooltip = () => host.querySelector<HTMLElement>('.pulse-chart-tooltip');
  const press = (key: string) =>
    act(async () => {
      chart().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    });

  it('closes with its X, returns focus to the chart and reopens on the next day read', async () => {
    await render();
    await press('ArrowLeft');
    expect(tooltip()?.textContent).toContain('84.7 kg');
    const close = tooltip()!.querySelector<HTMLButtonElement>('.pulse-chart-tooltip-close')!;
    expect(close.getAttribute('aria-label')).toMatch(/^Close .*16.* details$/);

    await act(async () => close.click());
    expect(tooltip()).toBeNull();
    expect(host.querySelector('.pulse-chart-cursor')).toBeNull();
    expect(document.activeElement).toBe(chart());

    await press('ArrowRight');
    expect(tooltip()?.textContent).toContain('weighed 84.5 kg');
  });

  it('keeps Open workout alongside the close button', async () => {
    const onSelect = vi.fn();
    await render(onSelect);
    await press('ArrowLeft');
    const buttons = [...tooltip()!.querySelectorAll('button')].map((button) => button.className);
    expect(buttons).toEqual(['pulse-chart-tooltip-close', 'pulse-chart-tooltip-open']);
    await act(async () =>
      tooltip()!.querySelector<HTMLButtonElement>('.pulse-chart-tooltip-open')!.click(),
    );
    expect(onSelect).toHaveBeenCalledWith(points[1]);
  });
});

describe('TrendChart zoom', () => {
  const DAY = 86_400_000;
  let root: Root;
  let host: HTMLDivElement;
  let frames: FrameRequestCallback[];
  // Ten readings, ten days apart: 90 days in all.
  const points: TrendPoint[] = Array.from({ length: 10 }, (_, index) => ({
    date: new Date(2026, 6, 1 + index * 10).toLocaleDateString('en-CA'),
    value: 80 + index,
  }));
  // Readings sit at local noon on their day.
  const first = new Date(2026, 6, 1, 12).getTime();
  const last = new Date(2026, 6, 91, 12).getTime();

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    // The chart's screen geometry: one SVG unit per CSS pixel from the page's top left.
    Object.defineProperty(SVGSVGElement.prototype, 'getScreenCTM', {
      configurable: true,
      value: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    });
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
    delete (SVGSVGElement.prototype as { getScreenCTM?: unknown }).getScreenCTM;
  });

  const render = (props: Partial<Parameters<typeof TrendChart>[0]> = {}) =>
    act(async () =>
      root.render(
        <TrendChart
          points={points}
          unit="kg"
          label="Bodyweight"
          seriesLabel="7-day average"
          {...props}
        />,
      ),
    );
  const chart = () => host.querySelector<SVGSVGElement>('svg')!;
  const container = () => host.querySelector<HTMLElement>('.pulse-chart')!;
  const tooltip = () => host.querySelector<HTMLElement>('.pulse-chart-tooltip');
  const pill = () => host.querySelector<HTMLButtonElement>('.pulse-chart-zoom');
  const flushFrames = () =>
    act(async () => {
      for (const callback of frames.splice(0)) callback(0);
    });
  const touch = async (target: Element, type: string, xs: number[]) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'touches', {
      value: xs.map((clientX, identifier) => ({ identifier, clientX, clientY: 80 })),
    });
    await act(async () => {
      target.dispatchEvent(event);
    });
    return event;
  };
  const press = (key: string) =>
    act(async () => {
      chart().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    });
  /** The time at a plot fraction (the plot runs from x 40 to 328 in the 340px fallback). */
  const timeAt = (window: { start: number; end: number }, clientX: number) =>
    window.start + ((clientX - 40) / 288) * (window.end - window.start);

  it('zooms about the fingers, holding the popup closed, and shows the dates with a reset', async () => {
    await render();
    await press('ArrowLeft');
    expect(tooltip()).not.toBeNull();

    expect((await touch(chart(), 'touchstart', [100, 200])).defaultPrevented).toBe(true);
    expect(tooltip()).toBeNull();
    expect((await touch(chart(), 'touchmove', [50, 250])).defaultPrevented).toBe(true);
    await touch(chart(), 'touchmove', [0, 300]);
    // Several moves in one frame draw once, at the next frame.
    expect(frames).toHaveLength(1);
    await flushFrames();
    expect(container().className).toContain('is-zoomed');
    await touch(chart(), 'touchend', [0]);
    await touch(chart(), 'touchend', []);

    expect(pill()?.textContent).toMatch(/Jul.*–.*2026/);
    expect(host.querySelector('[aria-live]')?.textContent).toMatch(/^Showing /);
    // A tap on the reset shows the whole range again.
    await act(async () => pill()!.click());
    expect(pill()).toBeNull();
    expect(container().className).not.toContain('is-zoomed');
  });

  it('reports the settled window to a controlled parent, keeping the time under the fingers', async () => {
    const onZoomChange = vi.fn();
    await render({ zoom: null, onZoomChange });
    await touch(container(), 'touchstart', [100, 200]);
    await touch(container(), 'touchmove', [50, 250]);
    await flushFrames();
    expect(onZoomChange).not.toHaveBeenCalled();
    await touch(container(), 'touchend', []);

    expect(onZoomChange).toHaveBeenCalledTimes(1);
    const window = onZoomChange.mock.calls[0][0] as { start: number; end: number };
    expect((window.end - window.start) / DAY).toBeCloseTo(45, 5);
    // The day under the fingers' centre stays under it.
    expect(timeAt(window, 150)).toBeCloseTo(timeAt({ start: first, end: last }, 150), -3);

    // Pinching back out past the whole range settles on the usual view.
    await render({ zoom: window, onZoomChange });
    await touch(container(), 'touchstart', [50, 250]);
    await touch(container(), 'touchmove', [140, 160]);
    await touch(container(), 'touchend', []);
    expect(onZoomChange).toHaveBeenLastCalledWith(null);
  });

  it('starts a pinch when finger 2 lands on the popup, and when the touchstart was missed', async () => {
    const onZoomChange = vi.fn();
    await render({ zoom: null, onZoomChange });
    await press('ArrowLeft');
    expect((await touch(tooltip()!, 'touchstart', [100, 200])).defaultPrevented).toBe(true);
    expect(tooltip()).toBeNull();
    await touch(chart(), 'touchmove', [80, 220]);
    await touch(chart(), 'touchend', [80]);
    expect(onZoomChange).toHaveBeenCalledTimes(1);

    // Finger 2 landed outside the chart: the first two-finger move anchors the pinch.
    await touch(chart(), 'touchmove', [100, 200]);
    await touch(chart(), 'touchmove', [50, 250]);
    await touch(chart(), 'touchend', []);
    expect(onZoomChange).toHaveBeenCalledTimes(2);
  });

  it('finishes a pinch cleanly if the chart loses its points mid-gesture', async () => {
    await render();
    await touch(container(), 'touchstart', [100, 200]);
    await touch(container(), 'touchmove', [50, 250]);
    await render({ points: [] });
    expect(container().className).toContain('pulse-chart-empty');
    await touch(container(), 'touchend', []);
    await flushFrames();

    await render();
    expect(container().className).not.toContain('pulse-chart-empty');
  });

  it('zooms with plus and minus, and a double click resets it', async () => {
    await render();
    await press('+');
    expect(pill()).not.toBeNull();
    await press('-');
    expect(pill()).toBeNull();

    await press('=');
    await act(async () => {
      chart().dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });
    expect(pill()).toBeNull();
  });

  it('does not zoom a chart marked as fixed, or one spanning a week or less', async () => {
    await render({ zoomable: false });
    expect(chart().getAttribute('aria-label')).not.toContain('zoom');
    await press('+');
    expect(pill()).toBeNull();

    await render({ points: points.slice(0, 1).concat({ date: '2026-07-05', value: 81 }) });
    await press('+');
    expect(pill()).toBeNull();
  });
});

describe('TrendChart year lines', () => {
  let root: Root;
  let host: HTMLDivElement;
  const points: TrendPoint[] = [
    { date: '2024-11-01', value: 90 },
    { date: '2025-01-10', value: 88 },
    { date: '2025-06-01', value: 85.5 },
    { date: '2025-12-20', value: 84 },
    { date: '2026-03-15', value: 84.5 },
  ];

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  const render = (yearLines: boolean, shown = points) =>
    act(async () =>
      root.render(
        <TrendChart
          points={shown}
          unit="kg"
          label="Bodyweight"
          seriesLabel="7-day average"
          yearLines={yearLines}
        />,
      ),
    );
  const pills = () => [...host.querySelectorAll<HTMLButtonElement>('.pulse-chart-year')];
  const pill = (year: string) => host.querySelector<HTMLButtonElement>(`[aria-label="${year}"]`)!;
  const summary = () => host.querySelector('.pulse-chart-year-summary');

  it('draws a dotted line at each 1 January and a pill for each year', async () => {
    await render(false);
    expect(host.querySelector('.pulse-chart-year-line')).toBeNull();
    expect(pills()).toEqual([]);

    await render(true);
    expect(host.querySelectorAll('.pulse-chart-year-line')).toHaveLength(2);
    // The two short slices at the ends get the short form of their year.
    expect(pills().map((item) => item.textContent)).toEqual(['’24', '2025', '’26']);
    expect(pills().map((item) => item.getAttribute('aria-label'))).toEqual([
      '2024',
      '2025',
      '2026',
    ]);
    // The pills sit above the plot, so its top gridline moves down to make room.
    const gridTops = [...host.querySelectorAll('.pulse-chart-grid')].map((line) =>
      Number(line.getAttribute('y1')),
    );
    expect(Math.min(...gridTops)).toBe(40);
  });

  it("shows a picked year's start, end and change, and clears it on a second tap", async () => {
    await render(true);
    await act(async () => pill('2025').click());
    expect(pill('2025').getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('.pulse-chart-year-band')).not.toBeNull();
    expect(summary()?.textContent).toBe('2025 · 88 → 84 kg · −4 kg');
    expect(host.querySelector('[aria-live="polite"]')?.textContent).toBe(
      '2025 · 88 → 84 kg · −4 kg',
    );

    await act(async () => pill('2026').click());
    expect(pill('2025').getAttribute('aria-pressed')).toBe('false');
    expect(summary()?.textContent).toBe('2026 · 84.5 → 84.5 kg · 0 kg');

    await act(async () => pill('2026').click());
    expect(host.querySelector('.pulse-chart-year-band')).toBeNull();
    expect(summary()).toBeNull();
  });

  it('forgets the picked year when the lines are turned off', async () => {
    await render(true);
    await act(async () => pill('2025').click());
    await render(false);
    await render(true);
    expect(summary()).toBeNull();
    expect(pill('2025').getAttribute('aria-pressed')).toBe('false');
  });

  it('marks nothing while the chart stays inside one year', async () => {
    await render(true, points.slice(1, 4));
    expect(host.querySelector('.pulse-chart-year-line')).toBeNull();
    expect(pills()).toEqual([]);
    const gridTops = [...host.querySelectorAll('.pulse-chart-grid')].map((line) =>
      Number(line.getAttribute('y1')),
    );
    expect(Math.min(...gridTops)).toBe(12);
  });
});

describe('goalLabelY', () => {
  const line = { x1: 40, y1: 40, x2: 330, y2: 120, label: 'Goal 80 kg' };

  it('keeps a falling goal label under the line end when there is room', () => {
    expect(goalLabelY(line, 180)).toBe(134);
  });

  it('moves the label above the line, clear of the dates, when the end meets the axis', () => {
    const y = goalLabelY({ ...line, y2: 174 }, 180);
    expect(y).toBeLessThan(174 - 14);
    // Where the label starts (64px left of its end), the line is lower than the text.
    const lineYAtLabelStart = 174 - (174 - 40) * (64 / 290);
    expect(y).toBeLessThan(lineYAtLabelStart);
  });

  it('places a rising goal label above its end', () => {
    expect(goalLabelY({ ...line, y1: 120, y2: 40 }, 180)).toBe(34);
  });
});
