// Plain functions with no React or browser APIs, so the native app (mobile/) can use them too.
import { borderProgressLabel, borderProgressPercent } from './profileBorderProgress';
import type { CollectionProgress, CollectionProgressEarned, CollectionProgressItem } from './types';

/** One border in the weekly review that moved closer to its next tier. */
export interface CollectionProgressRow {
  key: string;
  name: string;
  item: CollectionProgressItem;
  /** "180 / 220 kg", or "25:30 / 22:00" for a time. */
  progress: string;
  /** How full its bar is, 0 to 100. */
  percent: number;
  /** What the range added: "+10 kg", "+3 days", "1:20 faster", "First 27:30". */
  change: string;
}

/** The weekly review's earned list: a border or a badge, by name. */
export interface CollectionEarnedRow {
  key: string;
  name: string;
  /** "Border" or "Badge"; an unknown type from a newer server reads as "Badge". */
  type: string;
  earned: CollectionProgressEarned;
}

const amount = (value: number) => value.toLocaleString('en-GB', { maximumFractionDigits: 2 });

const clock = (seconds: number) => {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

/** What changed between the two reads, in the progress unit. */
export function progressChangeLabel(item: CollectionProgressItem): string {
  if (item.kind === 'time') {
    if (item.before <= 0) return `First ${clock(item.current)}`;
    return `${clock(Math.max(0, item.before - item.current))} faster`;
  }
  // Shown no further than the target, like the bar.
  const gained = Math.min(item.current, item.target) - Math.min(item.before, item.target);
  const value = Math.max(0, Math.round(gained * 100) / 100);
  // "+1 workout", "+1 day"; units such as kg and km read the same either way.
  const unit = value === 1 && /[a-z]s$/i.test(item.unit) ? item.unit.slice(0, -1) : item.unit;
  return `+${amount(value)} ${unit}`;
}

/**
 * The borders that moved closer, closest to unlocking first (the server's order), at most
 * `limit`, and how many more there were.
 */
export function collectionProgressRows(
  progress: CollectionProgress | null | undefined,
  limit = 4,
): { rows: CollectionProgressRow[]; more: number } {
  const items = progress?.progressed ?? [];
  const rows = items.slice(0, Math.max(0, limit)).map((item) => {
    const bar = {
      current: item.current,
      target: item.target,
      unit: item.unit,
      ...(item.kind === 'time' ? { kind: 'time' as const } : {}),
    };
    return {
      key: item.key,
      name: item.name,
      item,
      progress: borderProgressLabel(bar),
      percent: borderProgressPercent(bar),
      change: progressChangeLabel(item),
    };
  });
  return { rows, more: Math.max(0, items.length - rows.length) };
}

/** What was earned in the range, oldest first. */
export function collectionEarnedRows(
  progress: CollectionProgress | null | undefined,
): CollectionEarnedRow[] {
  return [...(progress?.earned ?? [])]
    .sort((left, right) =>
      left.earned_on < right.earned_on ? -1 : left.earned_on > right.earned_on ? 1 : 0,
    )
    .map((earned) => ({
      key: earned.key,
      name: earned.name,
      type: earned.type === 'border' ? 'Border' : 'Badge',
      earned,
    }));
}

/** Whether the weekly review has a collection section to show. */
export function hasCollectionProgress(progress: CollectionProgress | null | undefined): boolean {
  return Boolean(progress?.progressed?.length || progress?.earned?.length);
}
