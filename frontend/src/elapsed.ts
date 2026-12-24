import { useEffect, useState } from 'react';
import { readActiveWorkoutDraft } from './workoutDraft';
import { activeElapsedSeconds, draftPause } from './workoutPause';
import { usesLiveClock } from './workoutResume';

export function formatElapsed(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${minutes}:${String(seconds).padStart(2, '0')}`;
}

interface LiveWorkoutClock {
  elapsed: number;
  paused: boolean;
  /** False for a workout being logged after its day, which the clock doesn't time. */
  timed: boolean;
}

/** The live workout's training time, leaving out time paused in its saved draft. */
function readLiveWorkoutClock(startedAt: number | null): LiveWorkoutClock {
  if (startedAt === null) return { elapsed: 0, paused: false, timed: true };
  const stored = readActiveWorkoutDraft();
  const draft = stored?.startedAt === startedAt ? stored : null;
  const pause = draftPause(draft);
  return {
    elapsed: activeElapsedSeconds(startedAt, pause),
    paused: pause.pausedAt !== null,
    timed:
      !draft ||
      usesLiveClock({
        resumedWorkoutId: draft.resumingWorkoutId ?? null,
        startedAt,
        workoutDate: draft.workoutDate,
        durationOverrideMinutes: draft.durationOverrideMinutes ?? null,
        pause,
      }),
  };
}

/** Training time for the live workout, frozen while it is paused. */
export function useLiveWorkoutClock(startedAt: number | null): LiveWorkoutClock {
  const [clock, setClock] = useState(() => readLiveWorkoutClock(startedAt));
  useEffect(() => {
    if (startedAt === null) return;
    const update = () =>
      setClock((current) => {
        const next = readLiveWorkoutClock(startedAt);
        return next.elapsed === current.elapsed &&
          next.paused === current.paused &&
          next.timed === current.timed
          ? current
          : next;
      });
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [startedAt]);
  return clock;
}

export function useElapsedSeconds(startedAt: number | null): number {
  return useLiveWorkoutClock(startedAt).elapsed;
}
