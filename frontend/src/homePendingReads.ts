import type { TrainingRead } from './trainingRefreshRetry';

/**
 * What the app knows of the reads its screens are drawn from. Home can show before every read has
 * arrived (the dashboard often comes first), and a read can fail. A count worked out from a list
 * that never arrived would read as a real zero ("PRs 0", "Your log is empty"), so each screen
 * asks here first: until a read is shown, its figures are on their way or could not be loaded.
 */

/**
 * `waiting`: no answer yet. `shown`: an answer, the server's or this device's saved copy, is on
 * screen. `failed`: it could not be read and there is nothing to show for it.
 */
export type HomeReadState = 'waiting' | 'shown' | 'failed';
export type HomeReads = Readonly<Record<TrainingRead, HomeReadState>>;
/** Why a read has nothing on screen. */
export type MissingRead = Exclude<HomeReadState, 'shown'>;

const everyRead = (state: HomeReadState): HomeReads => ({
  dashboard: state,
  exercises: state,
  workouts: state,
  checkIns: state,
  records: state,
});
export const HOME_READS_WAITING = everyRead('waiting');
export const HOME_READS_SHOWN = everyRead('shown');

/** What each screen (by its address) draws from. Its problem card speaks for these only. */
export const SCREEN_READS = {
  dashboard: ['dashboard', 'workouts', 'checkIns', 'records'],
  history: ['dashboard', 'workouts'],
  progress: ['exercises'],
  body: ['checkIns'],
} as const satisfies Record<string, readonly TrainingRead[]>;

/** The reads the card of the screen open speaks for; none on a screen without one. */
export function readsOnScreen(screen: string): readonly TrainingRead[] {
  return screen in SCREEN_READS ? SCREEN_READS[screen as keyof typeof SCREEN_READS] : [];
}

/**
 * An answer always wins: once shown, a read stays shown, whatever fails later. Only a read still
 * waited for can fail, and only a failed one is waited for again.
 */
const REPLACES: Record<HomeReadState, readonly HomeReadState[]> = {
  shown: ['waiting', 'failed'],
  failed: ['waiting'],
  waiting: ['failed'],
};

/** `reads` with `names` moved to `state` where the rule allows; the same object if none move. */
export function withHomeReads(
  reads: HomeReads,
  state: HomeReadState,
  ...names: readonly TrainingRead[]
): HomeReads {
  const moving = names.filter((name) => REPLACES[state].includes(reads[name]));
  if (!moving.length) return reads;
  const next = { ...reads };
  for (const name of moving) next[name] = state;
  return next;
}

/** How long a load runs before the app says it is still loading and offers to try again. */
export const STILL_LOADING_AFTER_MS = 10_000;

/** The load a person is waiting on: the opening's, one they asked for again, or a slow one. */
export type HomeWait = 'opening' | 'again' | 'slow';

export interface HomeReadNotice {
  /**
   * `waiting` is an opening still within its time, which placeholders or a loading line cover.
   * The others are said on a card with Try again, which `again` has just been pressed on.
   */
  kind: 'waiting' | 'failed' | 'again' | 'slow';
  message: string;
}

const READ_NAMES: Record<TrainingRead, string> = {
  dashboard: 'training',
  exercises: 'exercises',
  workouts: 'workouts',
  records: 'records',
  checkIns: 'check-ins',
};

/**
 * What a screen drawn from `names` says about the ones it cannot show, as one message however
 * many are missing. Null once all of them are on screen.
 */
export function homeReadNotice(
  reads: HomeReads,
  names: readonly TrainingRead[],
  wait: HomeWait,
): HomeReadNotice | null {
  const missing = names.filter((name) => reads[name] !== 'shown');
  if (!missing.length) return null;
  const failed = missing.filter((name) => reads[name] === 'failed');
  const what = (list: readonly TrainingRead[]) =>
    list.length === 1 ? READ_NAMES[list[0]] : 'training data';
  if (failed.length) return { kind: 'failed', message: `Could not load your ${what(failed)}.` };
  if (wait === 'opening') return { kind: 'waiting', message: `Loading your ${what(missing)}…` };
  if (wait === 'again') return { kind: 'again', message: `Loading your ${what(missing)} again…` };
  return { kind: 'slow', message: `Still loading your ${what(missing)}…` };
}

/** Why `name` is missing, or null once it is shown. */
export function missingRead(reads: HomeReads, name: TrainingRead): MissingRead | null {
  const state = reads[name];
  return state === 'shown' ? null : state;
}

/** What a card says in place of its figures; `name` is what it shows, such as "sets". */
export function missingFigures(state: MissingRead, name: string): string {
  return state === 'failed' ? `Your ${name} could not be loaded.` : `Loading your ${name}…`;
}
