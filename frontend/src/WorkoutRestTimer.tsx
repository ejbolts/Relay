import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { OutlineRipple } from './OutlineRipple';
import { restOvertimeLabel, type RestNextSet } from './restComplete';
import { restTimerProgress } from './restProgress';
import { useRestSecondsShown } from './restTimer';
import { formatSeconds } from './utils';
import { activeElapsedSeconds, type WorkoutPause } from './workoutPause';

/** Live workout clock inputs kept in leaf components so 1 s ticks never re-render the logger. */
export interface LiveWorkoutClock {
  startedAt: number;
  pause: WorkoutPause;
  previousDurationMinutes: number;
  durationOverrideMinutes: number | null;
}

function liveClockSeconds(clock: LiveWorkoutClock): number {
  if (clock.durationOverrideMinutes !== null) return clock.durationOverrideMinutes * 60;
  return clock.previousDurationMinutes * 60 + activeElapsedSeconds(clock.startedAt, clock.pause);
}

/** Ticks every second only while the live clock is unpaused and not manually overridden. */
function useLiveClockSeconds(clock: LiveWorkoutClock | undefined): number {
  const [seconds, setSeconds] = useState(() => (clock ? liveClockSeconds(clock) : 0));
  useEffect(() => {
    if (!clock) return;
    const update = () => setSeconds(liveClockSeconds(clock));
    update();
    if (clock.durationOverrideMinutes !== null || clock.pause.pausedAt !== null) return;
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [clock]);
  return seconds;
}

/** Isolated live duration text (`HH:MM:SS` or `M:SS`) for summary metric cells. */
export function LiveWorkoutDuration({ clock }: { clock: LiveWorkoutClock }) {
  const seconds = useLiveClockSeconds(clock);
  return <>{formatSeconds(seconds)}</>;
}

/**
 * The live time under the workout title, marked while the workout is paused. A live workout gets a
 * pause or resume button beside its time.
 */
export function WorkoutHeaderMeta({
  durationLabel,
  liveClock,
  paused = false,
  onTogglePause,
  onEditTime,
}: {
  /** A fixed time. Without it or a live clock, a time can still be added. */
  durationLabel?: string;
  liveClock?: LiveWorkoutClock;
  paused?: boolean;
  onTogglePause?: () => void;
  /** Opens the correction for a live clock that was started late or left running. */
  onEditTime?: () => void;
}) {
  const liveSeconds = useLiveClockSeconds(liveClock);
  const resolvedLabel = liveClock
    ? paused
      ? formatSeconds(liveSeconds)
      : `Live ${formatSeconds(liveSeconds)}`
    : (durationLabel ?? (onEditTime ? 'Add time' : ''));
  const label = `${paused ? 'Resume' : 'Pause'} workout`;
  return (
    <span
      className={`workout-header-meta${paused ? ' is-paused' : liveClock ? '' : ' is-untimed'}`}
    >
      {onEditTime ? (
        <button
          type="button"
          className="workout-header-duration workout-header-time-button"
          aria-label={
            liveClock || durationLabel ? `Correct workout time, ${resolvedLabel}` : undefined
          }
          onClick={onEditTime}
        >
          {resolvedLabel}
        </button>
      ) : (
        <span className="workout-header-duration">{resolvedLabel}</span>
      )}
      {paused && (
        <>
          <span className="workout-header-separator" aria-hidden="true">
            •
          </span>
          <span className="workout-header-paused">Paused</span>
        </>
      )}
      {onTogglePause && (
        <button
          type="button"
          className="workout-header-pause"
          aria-label={label}
          title={label}
          onClick={onTogglePause}
        >
          <Icon name={paused ? 'play' : 'pause'} />
        </button>
      )}
    </span>
  );
}

/** How much each skip button takes off or adds to the rest. */
export const REST_ADJUST_SECONDS = 30;

/** A circular arrow around "30", drawn with the same strokes as the app's icons. */
function SkipIcon({ direction }: { direction: 'back' | 'forward' }) {
  return (
    <svg className="rest-skip-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={direction === 'back' ? 'M5.07 8A8 8 0 1 0 12 4' : 'M18.93 8A8 8 0 1 1 12 4'} />
      <path d={direction === 'back' ? 'M14.4 1.6 12 4l2.4 2.4' : 'M9.6 1.6 12 4 9.6 6.4'} />
      <text x="12" y="15.2" textAnchor="middle">
        {REST_ADJUST_SECONDS}
      </text>
    </svg>
  );
}

/**
 * The rest timer at the bottom of the logger: a slim pill with pause or play, the countdown, end,
 * -30/+30 and hide. A hidden rest tucks into a notch on the bottom edge. Pausing freezes the rest
 * and the live workout time together. Taking off all the rest left ends it.
 */
export function WorkoutTimerDock({
  restSeconds,
  restEndsAt = null,
  restTotal,
  restHidden,
  paused,
  onTogglePause,
  onAdjust,
  onHide,
  onShow,
  onEnd,
  joined = false,
}: {
  /** The rest left; above zero while there is one, and the seconds frozen by a pause. */
  restSeconds: number;
  /** When a running rest ends. The pill counts down to it itself, a second at a time. */
  restEndsAt?: number | null;
  restTotal: number;
  restHidden: boolean;
  paused: boolean;
  onTogglePause: () => void;
  /** Adds (positive) or takes off (negative) seconds. */
  onAdjust: (seconds: number) => void;
  onHide: () => void;
  onShow: () => void;
  onEnd: () => void;
  /** The weekly sets shelf sits on top, so the pill squares its top corners to join it. */
  joined?: boolean;
}) {
  const notchRef = useRef<HTMLButtonElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  // Keep keyboard focus on the control that replaces the one just used, once it has rendered.
  const focusNext = useRef<typeof notchRef | null>(null);
  useEffect(() => {
    focusNext.current?.current?.focus({ preventScroll: true });
    focusNext.current = null;
  });
  const counting = useRestSecondsShown(restSeconds > 0 ? restEndsAt : null);
  // The workout ends the rest and shows what comes next, so the pill never reads 0:00 first.
  const seconds = counting === null ? restSeconds : Math.max(1, counting);
  const time = formatSeconds(seconds);
  const verb = paused ? 'Resume' : 'Pause';
  const progress = `scaleX(${restTimerProgress(seconds, restTotal)})`;
  const state = paused ? ' is-paused' : '';
  // The fill glides through each second, but snaps quickly to a jump such as -30 or +30.
  const [shownSeconds, setShownSeconds] = useState(seconds);
  const [jumped, setJumped] = useState(false);
  if (seconds !== shownSeconds) {
    setShownSeconds(seconds);
    setJumped(Math.abs(seconds - shownSeconds) > 1);
  }

  if (restSeconds <= 0) return null;
  if (!restHidden) {
    return (
      <div
        className={`workout-timer-dock rest-pill${state}${joined ? ' has-weekly-shelf' : ''}`}
        role="group"
        aria-label="Rest timer"
      >
        <span
          className={`rest-pill-fill${jumped ? ' is-jump' : ''}`}
          aria-hidden="true"
          style={{ transform: progress }}
        />
        <button
          ref={toggleRef}
          type="button"
          className="rest-pill-toggle"
          aria-label={`${verb} workout and rest timer`}
          title={`${verb} workout and rest timer`}
          onClick={onTogglePause}
        >
          <Icon name={paused ? 'play' : 'pause'} />
        </button>
        <strong
          className="rest-pill-time"
          role="timer"
          aria-label={`Rest timer ${time}${paused ? ', paused' : ''}`}
        >
          {time}
        </strong>
        <button
          type="button"
          className="rest-pill-end"
          aria-label="End rest timer"
          title="End rest timer"
          onClick={onEnd}
        >
          <Icon name="close" />
        </button>
        <button
          type="button"
          className="rest-pill-adjust"
          aria-label={`Take ${REST_ADJUST_SECONDS} seconds off the rest`}
          title={`Take ${REST_ADJUST_SECONDS} seconds off the rest`}
          onClick={() => onAdjust(-REST_ADJUST_SECONDS)}
        >
          <SkipIcon direction="back" />
        </button>
        <button
          type="button"
          aria-label={`Add ${REST_ADJUST_SECONDS} seconds to the rest`}
          title={`Add ${REST_ADJUST_SECONDS} seconds to the rest`}
          onClick={() => onAdjust(REST_ADJUST_SECONDS)}
        >
          <SkipIcon direction="forward" />
        </button>
        <button
          type="button"
          className="rest-pill-hide"
          aria-label="Hide rest timer"
          title="Hide rest timer"
          onClick={() => {
            focusNext.current = notchRef;
            onHide();
          }}
        >
          <Icon name="chevron-down" />
        </button>
      </div>
    );
  }

  const label = `Show ${paused ? 'paused ' : ''}rest timer, ${time} left`;
  return (
    <button
      ref={notchRef}
      type="button"
      className={`workout-timer-dock rest-notch${state}`}
      aria-label={label}
      title={label}
      onClick={() => {
        focusNext.current = toggleRef;
        onShow();
      }}
    >
      <Icon name={paused ? 'pause' : 'timer'} />
      <strong role="timer" aria-label={`Rest timer ${time}`}>
        {time}
      </strong>
    </button>
  );
}

/**
 * The bell icon, ringing in short bursts, and a pulse from the edge of the button that holds it
 * (both still when motion is reduced).
 */
export function RingingBell() {
  return (
    <>
      <OutlineRipple />
      <span className="ringing-bell" aria-hidden="true">
        <Icon name="bell" />
      </span>
    </>
  );
}

/** Time since the rest ended, such as "+0:12", updated every second. */
export function RestOvertime({ endedAt, className }: { endedAt: number; className?: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <strong className={className}>{restOvertimeLabel(endedAt, now)}</strong>;
}

/**
 * Shown on the workout when a rest runs out: the bottom-edge notch rings with a bell and counts the
 * time since the rest ended. Tapping it brings the next set into view and stops the bell. While
 * the workout is minimised, the tab bar's Start button rings instead.
 */
export function RestDoneBell({
  endedAt,
  next,
  onGo,
}: {
  endedAt: number;
  next: RestNextSet | null;
  onGo: () => void;
}) {
  const setName = next?.set.toLowerCase();
  const label = next ? `Rest complete. Go to ${next.exercise}, ${setName}` : 'Rest complete';
  return (
    <>
      <span className="sr-only" role="status">
        {next ? `Rest complete. Next: ${next.exercise}, ${setName}.` : 'Rest complete.'}
      </span>
      <button
        type="button"
        className="workout-timer-dock rest-notch rest-done-bell"
        aria-label={label}
        title={label}
        onClick={onGo}
      >
        <RingingBell />
        <RestOvertime endedAt={endedAt} className="rest-done-over" />
      </button>
    </>
  );
}
