import { Icon } from './Icon';
import { ProfileBadge } from './ProfileBadge';
import type { PinnedBadge } from './types';

/**
 * A profile's pinned badges and its Collection button, under the name. Without `onOpen` the
 * badges are shown only, for a profile whose collection the viewer can't open.
 */
export function ProfileBadgeRow({
  badges,
  onOpen,
}: {
  badges: PinnedBadge[];
  /** Opens the collection, at a badge when one was tapped. */
  onOpen?: (badge: string | null, opener: HTMLElement) => void;
}) {
  if (!badges.length && !onOpen) return null;
  return (
    <div className="profile-badge-row" role="group" aria-label="Badges">
      {badges.map((badge) =>
        onOpen ? (
          <button
            key={badge.key}
            type="button"
            className="profile-badge-pin"
            aria-haspopup="dialog"
            aria-label={`${badge.name} badge`}
            onClick={(event) => onOpen(badge.key, event.currentTarget)}
          >
            <ProfileBadge badge={badge} />
          </button>
        ) : (
          <span key={badge.key} className="profile-badge-pin" title={badge.name}>
            <ProfileBadge badge={badge} />
            <span className="sr-only">{badge.name} badge</span>
          </span>
        ),
      )}
      {onOpen && (
        <button
          type="button"
          className="profile-collection-button"
          aria-haspopup="dialog"
          onClick={(event) => onOpen(null, event.currentTarget)}
        >
          Collection
          <Icon name="chevron-right" />
        </button>
      )}
    </div>
  );
}
