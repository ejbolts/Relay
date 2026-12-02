import { describe, expect, it, vi } from 'vitest';
import { onSavedWorkoutRequested, requestSavedWorkout } from './savedWorkoutRequest';

describe('saved workout requests', () => {
  it('reach each listener until it stops listening', () => {
    const listener = vi.fn();
    const stop = onSavedWorkoutRequested(listener);

    requestSavedWorkout({ workoutId: 'w1', workoutDate: '2026-09-12' });
    expect(listener).toHaveBeenCalledExactlyOnceWith({
      workoutId: 'w1',
      workoutDate: '2026-09-12',
    });

    stop();
    requestSavedWorkout({ workoutId: 'w2', workoutDate: '2026-09-13' });
    expect(listener).toHaveBeenCalledOnce();
  });

  it('does nothing while nobody listens', () => {
    expect(() => requestSavedWorkout({ workoutId: 'w1', workoutDate: '2026-09-12' })).not.toThrow();
  });
});
