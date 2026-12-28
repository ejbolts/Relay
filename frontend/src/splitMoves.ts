import { SECOND_TAP_MS } from './setTickGuard';
import { splitPlaceOn, type SplitPlace, type SplitSkipMove } from './splitSkip';
import type { DashboardData, SplitPosition, WorkoutType } from './types';

// Skip on Up next, and its Undo: Home shows the new day at once and the save follows. Plain
// functions with no React or browser APIs, so the web and the native app (mobile/) share them.

export interface SplitMove {
  /** The step the split moves to. */
  step: number;
  /** Home on that step, shown until the server has answered. */
  place: SplitPlace;
  /** Puts back a day that was just skipped. */
  undo: boolean;
}

/** The move for Skip and the one for its Undo, from Home as it is before the skip. */
export function splitSkipMoves(
  home: DashboardData,
  { split, from, to }: SplitSkipMove,
  types: WorkoutType[],
  today: string,
): { skip: SplitMove; undo: SplitMove } {
  const { training_split } = splitPlaceOn(home, split, from, types, today);
  return {
    skip: { step: to, place: splitPlaceOn(home, split, to, types, today), undo: false },
    undo: {
      step: from,
      place: { training_split, recommendation: home.recommendation },
      undo: true,
    },
  };
}

export interface SplitMovesOptions {
  save: (move: SplitMove) => Promise<SplitPosition>;
  /** Shows this place over what the server last sent; null shows the server's own again. */
  show: (place: SplitPlace | null) => void;
  /** The server stands here now: goes into what it last sent. */
  saved: (place: SplitPlace) => void;
  /** Every move is saved, so other reads can catch up. */
  settled: () => void;
  failed: (reason: unknown, move: SplitMove) => void;
  /** False once the account that moved the split is signed out: the rest is dropped unseen. */
  signedIn: () => boolean;
}

/** Where the server says the split stands. One before 1.5.0 leaves out the day that is up next. */
function placeSaved({ recommendation, ...split }: SplitPosition, move: SplitMove): SplitPlace {
  return {
    training_split: split,
    recommendation: recommendation ?? move.place.recommendation,
  };
}

/**
 * Moves the split at once and saves behind it, one request at a time so that they arrive in order.
 * Several quick moves save only the last one waiting: each names its step, not a number of days on.
 * When a save fails, Home goes back to where the server last said the split stands.
 */
export function createSplitMoves(options: SplitMovesOptions) {
  const { save, show, saved, settled, failed, signedIn } = options;
  let latest: SplitMove | null = null;
  let saving = false;
  let skippedAt = -Infinity;

  async function saveLatest() {
    saving = true;
    while (latest) {
      const move: SplitMove = latest;
      let answer: SplitPosition | null = null;
      let reason: unknown;
      try {
        answer = await save(move);
      } catch (error) {
        reason = error;
      }
      if (!signedIn()) return;
      if (answer) saved(placeSaved(answer, move));
      if (latest !== move) continue;
      latest = null;
      show(null);
      if (answer) settled();
      else failed(reason, move);
    }
    saving = false;
  }

  /**
   * False for a second tap of the same thumb: Skip stays under it with the next day already up,
   * so a double tap would skip two.
   */
  return function moveSplit(move: SplitMove, now = Date.now()): boolean {
    if (!move.undo) {
      if (now - skippedAt < SECOND_TAP_MS) return false;
      skippedAt = now;
    }
    latest = move;
    show(move.place);
    if (!saving) void saveLatest();
    return true;
  };
}

/** Why Home went back to the day before a move. */
export function splitMoveFailure({ undo }: Pick<SplitMove, 'undo'>, reason: unknown): string {
  const why = reason instanceof Error ? reason.message.trim() : '';
  return [undo ? "Undo wasn't saved." : "Your skip wasn't saved.", why].filter(Boolean).join(' ');
}
