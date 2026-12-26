// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RestDoneBell, WorkoutHeaderMeta, WorkoutTimerDock } from './WorkoutRestTimer';

describe('workout header time', () => {
  it('shows only the live time while running', () => {
    const markup = renderToStaticMarkup(<WorkoutHeaderMeta durationLabel="Live 3:55:32" />);
    expect(markup).toContain('<span class="workout-header-duration">Live 3:55:32</span>');
    expect(markup).not.toContain('Paused');
    expect(markup).not.toContain('role="timer"');
    expect(markup).not.toContain('<button');
  });

  it('puts a pause button beside the live time, which turns to resume while paused', () => {
    const running = renderToStaticMarkup(
      <WorkoutHeaderMeta durationLabel="Live 3:55" onTogglePause={() => {}} />,
    );
    expect(running).toMatch(
      /<span class="workout-header-duration">Live 3:55<\/span><button type="button" class="workout-header-pause" aria-label="Pause workout"/,
    );
    const paused = renderToStaticMarkup(
      <WorkoutHeaderMeta durationLabel="3:55" paused onTogglePause={() => {}} />,
    );
    expect(paused).toContain('<span class="workout-header-paused">Paused</span><button');
    expect(paused).toContain('aria-label="Resume workout"');
  });

  it('makes the live time a button that opens its correction when one is offered', () => {
    const markup = renderToStaticMarkup(
      <WorkoutHeaderMeta
        durationLabel="Live 12:04"
        onTogglePause={() => {}}
        onEditTime={() => {}}
      />,
    );
    expect(markup).toContain(
      '<button type="button" class="workout-header-duration workout-header-time-button" aria-label="Correct workout time, Live 12:04">Live 12:04</button>',
    );
    expect(markup).toContain('aria-label="Pause workout"');
  });

  it('marks a paused workout beside its frozen time', () => {
    const markup = renderToStaticMarkup(<WorkoutHeaderMeta durationLabel="28:14" paused />);
    expect(markup).toContain('class="workout-header-meta is-paused"');
    expect(markup).toContain(
      '<span class="workout-header-duration">28:14</span><span class="workout-header-separator" aria-hidden="true">•</span><span class="workout-header-paused">Paused</span>',
    );
  });
});

describe('workout timer dock', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  const button = (label: string) =>
    container.querySelector<HTMLButtonElement>(`button[aria-label^="${label}"]`);

  type DockState = Pick<
    Parameters<typeof WorkoutTimerDock>[0],
    'restSeconds' | 'restEndsAt' | 'restTotal' | 'restHidden' | 'paused'
  >;

  async function render(props: Partial<DockState> = {}) {
    const handlers = {
      onTogglePause: vi.fn(),
      onAdjust: vi.fn(),
      onHide: vi.fn(),
      onShow: vi.fn(),
      onEnd: vi.fn(),
    };
    await act(async () =>
      root.render(
        <WorkoutTimerDock
          restSeconds={45}
          restTotal={180}
          restHidden={false}
          paused={false}
          {...handlers}
          {...props}
        />,
      ),
    );
    return handlers;
  }

  it('shows a running rest as one pill: pause, countdown, end, -30, +30, hide and its progress', async () => {
    const handlers = await render();
    const pill = container.querySelector('.rest-pill')!;
    expect(pill.getAttribute('role')).toBe('group');
    expect(pill.querySelector('[role="timer"]')?.textContent).toBe('0:45');
    expect(pill.querySelector('[role="timer"]')?.getAttribute('aria-label')).toBe(
      'Rest timer 0:45',
    );
    expect(
      [...pill.querySelectorAll('button')].map((item) => item.getAttribute('aria-label')),
    ).toEqual([
      'Pause workout and rest timer',
      'End rest timer',
      'Take 30 seconds off the rest',
      'Add 30 seconds to the rest',
      'Hide rest timer',
    ]);
    // The only text is the countdown; the skip buttons are icons drawn around "30".
    expect(pill.textContent).toBe('0:453030');
    expect(pill.querySelector<HTMLElement>('.rest-pill-fill')?.style.transform).toBe(
      'scaleX(0.25)',
    );
    expect(container.querySelector('.rest-notch')).toBeNull();
    await act(async () => button('Take 30 seconds')!.click());
    await act(async () => button('Add 30 seconds')!.click());
    expect(handlers.onAdjust.mock.calls).toEqual([[-30], [30]]);
    await act(async () => button('Pause workout')!.click());
    expect(handlers.onTogglePause).toHaveBeenCalledTimes(1);
    await act(async () => button('End rest timer')!.click());
    expect(handlers.onEnd).toHaveBeenCalledTimes(1);
  });

  it('swaps pause for a gold play button while paused', async () => {
    await render({ paused: true });
    expect(container.querySelector('.rest-pill')?.classList.contains('is-paused')).toBe(true);
    expect(button('Resume workout and rest timer')).not.toBeNull();
    expect(container.querySelector('[role="timer"]')?.getAttribute('aria-label')).toBe(
      'Rest timer 0:45, paused',
    );
  });

  it('hides into the bottom-edge notch, which shows the time and reopens the pill', async () => {
    function Harness() {
      const [hidden, setHidden] = useState(false);
      return (
        <WorkoutTimerDock
          restSeconds={48}
          restTotal={90}
          restHidden={hidden}
          paused={false}
          onTogglePause={vi.fn()}
          onAdjust={vi.fn()}
          onHide={() => setHidden(true)}
          onShow={() => setHidden(false)}
          onEnd={vi.fn()}
        />
      );
    }
    await act(async () => root.render(<Harness />));
    await act(async () => button('Hide rest timer')!.click());
    const notch = container.querySelector<HTMLButtonElement>('.rest-notch')!;
    expect(container.querySelector('.rest-pill')).toBeNull();
    expect(notch.getAttribute('aria-label')).toBe('Show rest timer, 0:48 left');
    expect(notch.querySelector('[role="timer"]')?.textContent).toBe('0:48');
    expect(document.activeElement).toBe(notch);
    await act(async () => notch.click());
    expect(container.querySelector('.rest-pill')).not.toBeNull();
    expect(document.activeElement).toBe(button('Pause workout and rest timer'));
  });

  it('glides the fill through each second but snaps it to a jump', async () => {
    await render({ restSeconds: 45 });
    const fill = () => container.querySelector('.rest-pill-fill')!;
    expect(fill().classList.contains('is-jump')).toBe(false);
    await render({ restSeconds: 44 });
    expect(fill().classList.contains('is-jump')).toBe(false);
    await render({ restSeconds: 14 });
    expect(fill().classList.contains('is-jump')).toBe(true);
    await render({ restSeconds: 13 });
    expect(fill().classList.contains('is-jump')).toBe(false);
  });

  it('shows only the time on the hidden notch, without a progress bar', async () => {
    await render({ restHidden: true });
    const notch = container.querySelector('.rest-notch')!;
    expect(notch.querySelector('[role="timer"]')?.textContent).toBe('0:45');
    expect(notch.querySelector('span')).toBeNull();
  });

  it('says a hidden paused rest is paused', async () => {
    await render({ restHidden: true, paused: true });
    expect(button('Show paused rest timer, 0:45 left')).not.toBeNull();
  });

  it('counts a running rest down by itself, and leaves ending it to the workout', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    try {
      vi.setSystemTime(new Date('2026-12-16T09:00:00Z'));
      const endsAt = Date.now() + 45_000;
      await render({ restSeconds: 45, restEndsAt: endsAt });
      const time = () => container.querySelector('[role="timer"]')?.textContent;
      expect(time()).toBe('0:45');
      await act(async () => vi.advanceTimersByTime(5_000));
      expect(time()).toBe('0:40');
      // Past the end, the pill holds 0:01 until the workout marks the rest over.
      await act(async () => vi.advanceTimersByTime(45_000));
      expect(time()).toBe('0:01');
      await render({ restSeconds: 0, restEndsAt: null });
      expect(container.querySelector('.rest-pill')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('rings a finished rest with a bell and one pulse around the button, both only for the eye', async () => {
    const next = {
      movementKey: 'a',
      setKey: 'b',
      exercise: 'Back Squat',
      set: 'Set 2',
      target: null,
    };
    await act(async () =>
      root.render(<RestDoneBell endedAt={Date.now()} next={next} onGo={vi.fn()} />),
    );
    const bell = button('Rest complete. Go to Back Squat, set 2')!;
    expect(bell.querySelectorAll('.outline-ripple[aria-hidden="true"]')).toHaveLength(1);
    expect(bell.querySelectorAll('.ringing-bell[aria-hidden="true"]')).toHaveLength(1);
    expect(bell.textContent).toBe('+0:00');
  });

  it('shows nothing when no rest is running, paused or not', async () => {
    await render({ restSeconds: 0 });
    expect(container.innerHTML).toBe('');
    await render({ restSeconds: 0, paused: true, restHidden: true });
    expect(container.innerHTML).toBe('');
  });
});
