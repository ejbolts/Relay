/**
 * Which of Home's opening reads are on screen yet. Home can show before every read has arrived
 * (the dashboard often comes first), and a count worked out from a list that has not arrived
 * would read as a real zero ("PRs 0", "8-wk avg 0.0") until it does. Figures that wait on a
 * read show a neutral placeholder instead.
 */

/** The reads whose figures Home works out itself, rather than taking from the dashboard. */
export const HOME_READS = ['workouts', 'records', 'checkIns'] as const;
export type HomeRead = (typeof HOME_READS)[number];

export type HomeReadsShown = Readonly<Record<HomeRead, boolean>>;

/** The reads still on their way; a missing or false entry means its figures can be shown. */
export type HomePendingReads = Partial<Readonly<Record<HomeRead, boolean>>>;

export const NO_HOME_READS_SHOWN: HomeReadsShown = {
  workouts: false,
  records: false,
  checkIns: false,
};

/** `shown` with `reads` marked as on screen; the same object when nothing changes. */
export function withHomeReadsShown(
  shown: HomeReadsShown,
  ...reads: readonly HomeRead[]
): HomeReadsShown {
  if (reads.every((read) => shown[read])) return shown;
  const next = { ...shown };
  for (const read of reads) next[read] = true;
  return next;
}

/**
 * The reads Home still waits on. A read counts as shown once its answer is on screen, or once the
 * opening load finished without it (a failed read keeps today's behaviour).
 */
export function pendingHomeReads(shown: HomeReadsShown): HomePendingReads | undefined {
  if (HOME_READS.every((read) => shown[read])) return undefined;
  return { workouts: !shown.workouts, records: !shown.records, checkIns: !shown.checkIns };
}
