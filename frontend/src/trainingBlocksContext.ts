import { createContext, useContext } from 'react';
import { freshStartsOf, latestFreshStart, type FreshStartKind } from './freshStartView';
import type { TrainingBlock, TrainingBlocks } from './types';
import { localDate } from './utils';

export const TrainingBlocksContext = createContext<{
  config: TrainingBlocks;
  block: TrainingBlock | null;
  select: (id: string) => void;
  changed: (config: TrainingBlocks) => void;
  loading: boolean;
  error: string | null;
  retry: () => void;
}>({
  config: { blocks: [] },
  block: null,
  select: () => {},
  changed: () => {},
  loading: false,
  error: null,
  retry: () => {},
});
export const useTrainingBlocks = () => useContext(TrainingBlocksContext);

/** The account's latest fresh start of a kind on or before today, for graphs to open at and mark. */
export function useLatestFreshStart(kind: FreshStartKind = 'training'): string | null {
  const { config } = useTrainingBlocks();
  return latestFreshStart(freshStartsOf(config, kind), localDate());
}
