import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { createSplitMoves, type SplitMovesOptions } from './splitMoves';
import type { SplitPlace } from './splitSkip';

/**
 * Skip and its Undo on the web: `place` is where Home shows the split until the save is answered,
 * null the rest of the time. The rule is `splitMoves.ts`, which the native app shares.
 */
export function useSplitMoves(options: Pick<SplitMovesOptions, 'saved' | 'settled' | 'failed'>) {
  const [place, show] = useState<SplitPlace | null>(null);
  const latest = useRef(options);
  latest.current = options;
  // The app is drawn anew for each account.
  const signedIn = useRef(true);
  useEffect(() => {
    signedIn.current = true;
    return () => {
      signedIn.current = false;
    };
  }, []);
  const [moveSplit] = useState(() =>
    createSplitMoves({
      // Older servers save a rest with the move.
      save: ({ step, place: { training_split } }) =>
        api.moveTrainingSplit(step, { rest_saved: training_split?.rest_saved === true }),
      show,
      saved: (saved) => latest.current.saved(saved),
      settled: () => latest.current.settled(),
      failed: (reason, move) => latest.current.failed(reason, move),
      signedIn: () => signedIn.current,
    }),
  );
  return { place, moveSplit };
}
