import { Icon } from './Icon';

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'];
type Tier = { key: string; tier?: number | null } & (
  { unlocked: boolean } | { earned_on?: string | null }
);

/** The same tier picker for personal and read-only collection previews. */
export function CollectionTiers({
  tiers,
  selected,
  onSelect,
}: {
  tiers: readonly Tier[];
  selected: string;
  onSelect: (key: string) => void;
}) {
  if (tiers.length < 2) return null;
  return (
    <div className="border-tiers" role="group" aria-label="Tiers">
      {tiers.map((item) => {
        const status =
          'unlocked' in item ? item.unlocked && 'unlocked' : item.earned_on && 'earned';
        const tier = item.tier ?? 1;
        return (
          <button
            key={item.key}
            type="button"
            className={status ? 'is-earned' : undefined}
            aria-pressed={item.key === selected}
            aria-label={`Tier ${tier}, ${status || 'locked'}`}
            onClick={() => onSelect(item.key)}
          >
            {NUMERALS[tier - 1] ?? tier}
            {!status && <Icon name="lock" />}
          </button>
        );
      })}
    </div>
  );
}
