import { useId } from 'react';
import { badgeLevel, badgeShapes } from './profileBadgeShapes';
import './profileBadges.css';

export function ProfileBadge({
  badge,
  locked = false,
  className = '',
}: {
  badge: { key: string; kind: string };
  /** Dims the badge: it is listed but not earned yet. */
  locked?: boolean;
  className?: string;
}) {
  const id = `bd${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg
      className={`badge-medal${locked ? ' is-locked' : ''} ${className}`.trim()}
      viewBox="0 0 52 52"
      data-level={badgeLevel(badge.key)}
      aria-hidden="true"
      focusable="false"
    >
      {badgeShapes(badge, id)}
    </svg>
  );
}
