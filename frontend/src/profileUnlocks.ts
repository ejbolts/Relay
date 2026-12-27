import type { BorderRarity, ProfileUnlock } from './types';

/**
 * How grand an unlock's celebration is, 1 to 5: a border's rarity (common to mythic), or a
 * badge's metal (bronze, silver, gold as 1 to 3). Shared with the native app.
 */
export type CelebrationGrade = 1 | 2 | 3 | 4 | 5;

const RARITY_GRADES: Record<BorderRarity, CelebrationGrade> = {
  common: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
  mythic: 5,
};

/** One celebration: an unlock, and the lower tiers of its family that came with it. */
export interface Celebration {
  unlock: ProfileUnlock;
  grade: CelebrationGrade;
  /** Lower tiers of the same family unlocked at the same time, easiest first. */
  also: ProfileUnlock[];
}

export interface CelebrationQueue {
  items: Celebration[];
  /** Celebrations left out past the limit; they wait in the Collection. */
  more: number;
  /** Every unlock in the queue, shown or left out, to mark seen. */
  seen: SeenUnlocks;
}

/**
 * An unlock already shown on this device, noted until the server knows. The day it was earned
 * tells it from the same one earned again after its training was deleted, which is news.
 */
export type ShownUnlock = Pick<ProfileUnlock, 'kind' | 'key' | 'unlocked_on'>;

const unlockId = ({ kind, key, unlocked_on }: ShownUnlock) => `${kind}:${key}:${unlocked_on}`;

/** The unlocks not in `shown`, in the same order. */
export function withoutUnlocks<T extends ShownUnlock>(unlocks: T[], shown: ShownUnlock[]): T[] {
  const ids = new Set(shown.map(unlockId));
  return unlocks.filter((unlock) => !ids.has(unlockId(unlock)));
}

/** Everything one celebration stands for: its unlock, and the lower tiers that came with it. */
export const celebrationUnlocks = (item: Celebration): ProfileUnlock[] => [
  item.unlock,
  ...item.also,
];

/** What the server is told about unlocks that were shown. */
export interface SeenUnlocks {
  /** Their keys alone, for a server from before `unlocks`. */
  borders: string[];
  badges: string[];
  /** Each with the day it was earned, so that one earned again since is still celebrated. */
  unlocks: ShownUnlock[];
}

export const seenUnlocks = (unlocks: ShownUnlock[]): SeenUnlocks => ({
  borders: unlocks.filter((unlock) => unlock.kind === 'border').map((unlock) => unlock.key),
  badges: unlocks.filter((unlock) => unlock.kind === 'badge').map((unlock) => unlock.key),
  unlocks: unlocks.map(({ kind, key, unlocked_on }) => ({ kind, key, unlocked_on })),
});

/**
 * What is said about celebrations that were not shown one by one. Its last words stay together,
 * so on a narrow screen it breaks after "rewards" rather than leaving "Collection" by itself.
 */
export const moreRewardsLabel = (count: number): string =>
  `${count} more ${count === 1 ? 'reward' : 'rewards'} in\u00a0your\u00a0Collection`;

/** At most this many celebrations in a row; a burst (such as setting your sex) sums up the rest. */
export const MAX_CELEBRATIONS = 5;

/**
 * The order to celebrate new unlocks in: rarest first, borders before badges of the same grade,
 * then the newest. A family, of borders or of badges, celebrates only its highest new tier
 * (Bench Club V stands for the four below it).
 */
export function celebrationQueue(
  unlocks: ProfileUnlock[],
  badgeGrade: (key: string) => CelebrationGrade,
  limit = MAX_CELEBRATIONS,
): CelebrationQueue {
  const gradeOf = (unlock: ProfileUnlock): CelebrationGrade =>
    unlock.kind === 'border'
      ? (unlock.rarity && RARITY_GRADES[unlock.rarity]) || 1
      : badgeGrade(unlock.key);
  const families = new Map<string, ProfileUnlock[]>();
  const items: Celebration[] = [];
  for (const unlock of unlocks) {
    if (unlock.family) {
      const id = `${unlock.kind}:${unlock.family}`;
      const tiers = families.get(id) ?? [];
      tiers.push(unlock);
      families.set(id, tiers);
    } else {
      items.push({ unlock, grade: gradeOf(unlock), also: [] });
    }
  }
  for (const tiers of families.values()) {
    tiers.sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0));
    const lead = tiers[tiers.length - 1];
    items.push({ unlock: lead, grade: gradeOf(lead), also: tiers.slice(0, -1) });
  }
  const kindOrder = (item: Celebration) => (item.unlock.kind === 'border' ? 0 : 1);
  items.sort(
    (a, b) =>
      b.grade - a.grade ||
      kindOrder(a) - kindOrder(b) ||
      b.unlock.unlocked_on.localeCompare(a.unlock.unlocked_on) ||
      a.unlock.name.localeCompare(b.unlock.name),
  );
  const shown = items.slice(0, Math.max(0, limit));
  return {
    items: shown,
    more: items.length - shown.length,
    seen: seenUnlocks(unlocks),
  };
}

const NUMERAL = / (I|II|III|IV|V)$/;

/**
 * "Also unlocked: Bench Club I–IV" for the lower tiers that came with a celebration, or their
 * names when the family's tiers are named on their own; null when there are none.
 */
export function alsoUnlockedLabel(item: Celebration): string | null {
  if (!item.also.length) return null;
  const base = item.unlock.name.replace(NUMERAL, '');
  const numbered =
    NUMERAL.test(item.unlock.name) &&
    item.also.every(
      (unlock) => NUMERAL.test(unlock.name) && unlock.name.replace(NUMERAL, '') === base,
    );
  if (numbered) {
    const first = NUMERAL.exec(item.also[0].name)![1];
    const last = NUMERAL.exec(item.also[item.also.length - 1].name)![1];
    return `Also unlocked: ${base} ${first === last ? first : `${first}–${last}`}`;
  }
  return `Also unlocked: ${item.also.map((unlock) => unlock.name).join(', ')}`;
}
