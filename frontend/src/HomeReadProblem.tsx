import { homeReadNotice, type HomeReads, type HomeWait } from './homePendingReads';
import { LoadingState } from './LoadingState';
import { LoadProblem } from './LoadProblem';
import type { TrainingRead } from './trainingRefreshRetry';

/** Where the reads a screen draws from stand, and how it asks for them again. */
export interface HomeReadsView {
  reads: HomeReads;
  wait: HomeWait;
  onRetry: () => void;
}

/**
 * The one card a screen shows for the reads it is missing, however many there are. An opening
 * still within its time is left to the screen's own placeholders, or is a loading line where
 * `loadingLine` asks for one.
 */
export function HomeReadProblem({
  view: { reads, wait, onRetry },
  names,
  loadingLine = false,
}: {
  view: HomeReadsView;
  names: readonly TrainingRead[];
  loadingLine?: boolean;
}) {
  const notice = homeReadNotice(reads, names, wait);
  if (!notice) return null;
  if (notice.kind === 'waiting')
    return loadingLine ? <LoadingState message={notice.message} /> : null;
  return (
    <LoadProblem
      message={notice.message}
      onRetry={onRetry}
      waiting={notice.kind !== 'failed'}
      busy={notice.kind === 'again'}
    />
  );
}
