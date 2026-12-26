import {
  addDays,
  formatVolume,
  parseLocalDate,
  shortDate,
  strengthSets,
  workoutVolumeKg,
} from './trainingSummary';
import type {
  FriendFeedItem,
  TrackedMovement,
  TrackedWorkout,
  WorkoutReactionKind,
  WorkoutReactions,
} from './types';
import { formatMinutesDuration } from './utils';
import type { WeightUnit } from './weightUnits';

/**
 * The seven reactions offered before any emoji could be chosen. They keep their names as the
 * saved key, so older releases still show them; every other emoji is saved as itself.
 */
export interface ReactionChoice {
  kind: WorkoutReactionKind;
  emoji: string;
  label: string;
}

export const REACTIONS: readonly ReactionChoice[] = [
  { kind: 'like', emoji: '👍', label: 'Like' },
  { kind: 'love', emoji: '❤️', label: 'Love' },
  { kind: 'strong', emoji: '💪', label: 'Strong' },
  { kind: 'fire', emoji: '🔥', label: 'Fire' },
  { kind: 'clap', emoji: '👏', label: 'Applause' },
  { kind: 'run', emoji: '🏃', label: 'Run' },
  { kind: 'trophy', emoji: '🏆', label: 'Trophy' },
];

/** The emoji a saved reaction shows: an original reaction's emoji, or the emoji itself. */
export function reactionEmoji(kind: WorkoutReactionKind): string {
  return REACTIONS.find((item) => item.kind === kind)?.emoji ?? kind;
}

/** A reaction's emoji and spoken name; screen readers name any other emoji themselves. */
export function reactionChoice(
  kind: WorkoutReactionKind | null | undefined,
): ReactionChoice | undefined {
  if (!kind) return undefined;
  const original = REACTIONS.find((item) => item.kind === kind);
  return original ?? { kind, emoji: kind, label: kind };
}

/** The key to save for a chosen emoji: an original reaction's name, or the emoji. */
export function reactionKey(emoji: string): WorkoutReactionKind {
  const plain = emoji.replace(/\uFE0F/g, '');
  return REACTIONS.find((item) => item.emoji.replace(/\uFE0F/g, '') === plain)?.kind ?? emoji;
}

export interface FriendSession {
  cardio: boolean;
  /** Workout name alone. */
  name: string;
  /** Workout name and logged duration. */
  title: string;
  /** Working sets for strength, or distance for cardio. */
  detail: string | null;
}

/** A one-row summary of a friend's latest workout or cardio session. */
export function friendSession(workout: FriendFeedItem['workout']): FriendSession {
  const cardio =
    workout.category === 'cardio' ||
    (workout.movements.length > 0 &&
      workout.movements.every((movement) => movement.exercise.kind === 'cardio'));
  const sets = strengthSets(workout).length;
  const distance = workout.movements
    .flatMap((movement) => movement.sets.filter((item) => item.completed))
    .reduce((total, item) => total + (item.distance_km ?? 0), 0);
  // Sessions from the Cardio screen are named "<exercise> cardio"; the Cardio label already says so.
  const name = cardio ? workout.name.replace(/ cardio$/i, '') : workout.name;
  return {
    cardio,
    name,
    title: [name, workout.duration_minutes ? formatMinutesDuration(workout.duration_minutes) : null]
      .filter(Boolean)
      .join(' · '),
    detail: cardio
      ? distance > 0
        ? `${Number(distance.toFixed(1))} km`
        : null
      : sets
        ? `${sets} ${sets === 1 ? 'set' : 'sets'}`
        : null,
  };
}

/** Today, Yesterday, a weekday within the last week, or a short date. */
export function relativeDay(value: string, today: string): string {
  const days = Math.round(
    (parseLocalDate(today).getTime() - parseLocalDate(value).getTime()) / 86_400_000,
  );
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7)
    return parseLocalDate(value).toLocaleDateString('en-GB', { weekday: 'short' });
  return shortDate(value);
}

/** The saved timestamp is UTC, including older SQLite responses without an offset. */
export function loggedTime(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** The last seven days, oldest first, ending with `today`. */
export function lastWeek(today: string): string[] {
  return Array.from({ length: 7 }, (_, index) => addDays(today, index - 6));
}

/** How many people reacted. */
export function reactionTotal(counts: WorkoutReactions['counts']): number {
  return counts.reduce((total, item) => total + item.count, 0);
}

/** The most emojis piled beside a reaction total, so a long workout name keeps its room. */
export const PILED_REACTIONS = 3;

/**
 * The reactions piled beside the total, front to back: yours, then what most other people
 * chose. Each emoji shows once, however many people chose it. `mine` is your reaction as it
 * should look now, such as one still waiting to be sent, or null for none.
 */
export function reactionPile(
  { counts, yours }: Pick<WorkoutReactions, 'counts' | 'yours'>,
  mine: WorkoutReactionKind | null = yours,
): ReactionChoice[] {
  const others = counts
    .map((item) => (item.reaction === yours ? { ...item, count: item.count - 1 } : item))
    .filter((item) => item.count > 0 && item.reaction !== mine)
    .sort((left, right) => right.count - left.count)
    .map((item) => item.reaction);
  return (mine ? [mine, ...others] : others)
    .slice(0, PILED_REACTIONS)
    .map((kind) => reactionChoice(kind)!);
}

/** An emoji in a drawn pile: its place from the front, and whether it is on its way out. */
export interface PiledReaction extends ReactionChoice {
  place: number;
  leaving: boolean;
}

/** What is still leaving once a pile changes: emojis no longer in it, where they were. */
export function reactionsLeaving(
  before: readonly ReactionChoice[],
  now: readonly ReactionChoice[],
  leaving: readonly PiledReaction[],
): PiledReaction[] {
  const kept = new Set(now.map((item) => item.kind));
  return [...leaving, ...before.map((item, place) => ({ ...item, place, leaving: true }))].filter(
    (item) => !kept.has(item.kind),
  );
}

/** Everything to draw, in one steady order so an emoji keeps its element while it slides. */
export function drawnReactionPile(
  reactions: readonly ReactionChoice[],
  leaving: readonly PiledReaction[],
): PiledReaction[] {
  return [...reactions.map((item, place) => ({ ...item, place, leaving: false })), ...leaving].sort(
    (left, right) => (left.kind < right.kind ? -1 : 1),
  );
}

/** The reaction a tap should leave: choosing your current reaction again removes it. */
export function nextReaction(
  current: WorkoutReactionKind | null,
  chosen: WorkoutReactionKind,
): WorkoutReactionKind | null {
  return current === chosen ? null : chosen;
}

/**
 * A feed card's summary line: duration, then distance for cardio or sets and volume for
 * strength. Each value carries its own unit, so none needs a label.
 */
export function feedStats(workout: TrackedWorkout, weightUnit: WeightUnit): string[] {
  const session = friendSession(workout);
  const sets = strengthSets(workout).length;
  const volume = workoutVolumeKg(workout);
  const stats: string[] = [];
  if (workout.duration_minutes) stats.push(formatMinutesDuration(workout.duration_minutes));
  if (session.cardio) {
    if (session.detail) stats.push(session.detail);
  } else {
    if (sets) stats.push(`${sets} ${sets === 1 ? 'set' : 'sets'}`);
    if (volume > 0) stats.push(formatVolume(volume, weightUnit));
  }
  return stats;
}

/** Exercises listed on a feed card before the rest collapse behind a toggle. */
export const FEED_SHOWN_EXERCISES = 3;

/**
 * The exercises a feed card lists: those with a completed set. A session of one exercise named
 * after it (a run called "Running") lists none.
 */
export function feedExercises(workout: TrackedWorkout): TrackedMovement[] {
  const name = friendSession(workout).name.toLocaleLowerCase();
  const movements = workout.movements.filter((movement) =>
    movement.sets.some((item) => item.completed),
  );
  const listed =
    movements.length > 1 ||
    (movements.length === 1 && movements[0].exercise.name.toLocaleLowerCase() !== name);
  return listed ? movements : [];
}

export interface FeedExerciseView {
  /** Exercises shown on the card right now: the first three, or every exercise once expanded. */
  listed: TrackedMovement[];
  /** Exercises hidden while collapsed; zero when the workout already fits in the compact list. */
  extra: number;
  /** Whether the card can expand and collapse its exercise list inline. */
  canExpand: boolean;
  /** Visible text for the expand/collapse control, or null when every exercise already fits. */
  toggleText: string | null;
  /** Accessible label naming the workout so cards in the feed stay distinct. */
  toggleLabel: string | null;
}

/** Which exercises a feed card shows and its inline "+N exercises" / "Show less" toggle. */
export function feedExerciseView(
  movements: TrackedMovement[],
  expanded: boolean,
  subject: string,
): FeedExerciseView {
  const extra = Math.max(0, movements.length - FEED_SHOWN_EXERCISES);
  const canExpand = extra > 0;
  const listed = canExpand && !expanded ? movements.slice(0, FEED_SHOWN_EXERCISES) : movements;
  if (!canExpand) {
    return { listed, extra: 0, canExpand: false, toggleText: null, toggleLabel: null };
  }
  const noun = extra === 1 ? 'exercise' : 'exercises';
  return {
    listed,
    extra,
    canExpand: true,
    toggleText: expanded ? 'Show less' : `+${extra} ${noun}`,
    toggleLabel: expanded
      ? `Show fewer exercises in ${subject}`
      : `Show ${extra} more ${noun} in ${subject}`,
  };
}

/** "Alex" from "Alex Morgan", for the feed's row of friends. */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}
