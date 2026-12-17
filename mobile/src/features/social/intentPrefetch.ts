import { onlineManager, type QueryClient } from '@tanstack/react-query';
import {
  commentsQuery,
  sharedProfileQuery,
  sharedWorkoutDetailQuery,
  sharedWorkoutsQuery,
} from './socialQueries';

// A screen's reads start when the press that opens it is held or lands, a moment before the
// screen itself mounts (see ui/pressIntent.ts). They are the screen's own queries, so a copy
// younger than their stale time is kept and nothing is read twice: the screen joins the read in
// flight or shows its answer.

/** Starts a member's profile and its first page of workouts, as their profile reads them. */
export function warmProfile(client: QueryClient, memberId: string) {
  if (!onlineManager.isOnline()) return;
  void client.prefetchQuery(sharedProfileQuery(memberId));
  void client.prefetchInfiniteQuery(sharedWorkoutsQuery(memberId));
}

/** Starts a shared workout's own read and its comments, as its screen reads them. */
export function warmSharedWorkout(
  client: QueryClient,
  workout: { id: string; memberId: string; date: string },
) {
  if (!onlineManager.isOnline()) return;
  void client.prefetchQuery(
    sharedWorkoutDetailQuery(client, workout.id, workout.memberId, workout.date),
  );
  void client.prefetchInfiniteQuery(commentsQuery(workout.id));
}
