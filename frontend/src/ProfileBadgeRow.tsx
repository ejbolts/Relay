import { useRef, useState } from 'react';
import { Icon } from './Icon';
import { PopupDialog } from './PopupDialog';
import { ProfileBadge } from './ProfileBadge';
import {
  badgeEarnedLabel,
  badgeKindLabel,
  profileBadgeSlots,
  EMPTY_BADGE_PATH,
} from './profileBadges';
import type { PinnedBadge } from './types';

/**
 * A profile's pinned badges and its Collection button, under the name. A badge opens larger,
 * with its challenge and the day it was earned. Without `onOpen` there is no Collection button,
 * for a profile whose collection the viewer can't open.
 */
export function ProfileBadgeRow({
  badges,
  onOpen,
}: {
  badges: PinnedBadge[];
  /** Opens the collection. */
  onOpen?: (opener: HTMLElement) => void;
}) {
  const [shown, setShown] = useState<PinnedBadge | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  if (!badges.length && !onOpen) return null;
  const earned = badgeEarnedLabel(shown?.earned_on);
  return (
    <div className="profile-badge-row" role="group" aria-label="Badges">
      {profileBadgeSlots(badges).map((badge, index) =>
        badge ? (
          <button
            key={badge.key}
            type="button"
            className="profile-badge-pin"
            aria-haspopup="dialog"
            aria-label={`${badge.name} badge`}
            onClick={(event) => {
              opener.current = event.currentTarget;
              setShown(badge);
            }}
          >
            <ProfileBadge badge={badge} />
          </button>
        ) : (
          onOpen && (
            <svg
              className="badge-medal profile-badge-empty"
              key={index}
              viewBox="-6 -6 52 52"
              aria-hidden="true"
            >
              <path d={EMPTY_BADGE_PATH} />
            </svg>
          )
        ),
      )}
      {onOpen && (
        <button
          type="button"
          className="profile-collection-button"
          aria-haspopup="dialog"
          onClick={(event) => onOpen(event.currentTarget)}
        >
          Collection
          <Icon name="chevron-right" />
        </button>
      )}
      {shown && (
        <PopupDialog
          title={shown.name}
          titleBadge={<span className="badge-kind">{badgeKindLabel(shown)}</span>}
          className="border-info-dialog badge-info-dialog"
          onClose={() => {
            setShown(null);
            requestAnimationFrame(() => opener.current?.focus());
          }}
        >
          <div className="border-info">
            <ProfileBadge badge={shown} className="badge-info-art" />
            {shown.requirement && <p className="border-info-requirement">{shown.requirement}</p>}
            {earned && <p className="border-info-unlocked">{earned}</p>}
          </div>
        </PopupDialog>
      )}
    </div>
  );
}
