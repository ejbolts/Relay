// Plain functions with no React or browser APIs, like workoutFocusRequest.ts: a screen that
// can't reach the app's navigation asks for one of the account's saved workouts here, and the app
// opens it in History.

/** One of your saved workouts to open, such as the one that unlocked a border. */
export interface SavedWorkoutRequest {
  workoutId: string;
  /** Its day, to load it when it is older than the history loaded so far. */
  workoutDate: string;
}

const listeners = new Set<(request: SavedWorkoutRequest) => void>();

/** Opens the workout in History. Nothing happens while no app is listening. */
export function requestSavedWorkout(request: SavedWorkoutRequest): void {
  listeners.forEach((listener) => listener(request));
}

/** Runs for each request, for the app to open the workout. */
export function onSavedWorkoutRequested(
  listener: (request: SavedWorkoutRequest) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
