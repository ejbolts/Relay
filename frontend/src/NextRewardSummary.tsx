import { ProfileAvatar, type AvatarUser } from './ProfileAvatar';
import type { NextReward } from './nextReward';
import { borderProgressLabel, borderProgressPercent } from './profileBorderProgress';

/**
 * The next reward in three short rows that never wrap: its name, a bar, and how far it is. Beside
 * them the account's own photo in the border it would be.
 */
export function NextRewardSummary({
  user,
  next,
  collected,
}: {
  user: AvatarUser;
  next: NextReward;
  /** Rewards the account has, said at the end of the last row. */
  collected?: number;
}) {
  return (
    <>
      <ProfileAvatar
        className="profile-avatar small next-reward-avatar"
        size={2.5}
        user={{ ...user, profile_border: next.key }}
      />
      <span className="next-reward-copy">
        <span className="next-reward-name">
          Next: <strong>{next.name}</strong>
        </span>
        <span className="border-progress-track" aria-hidden="true">
          <span style={{ width: `${borderProgressPercent(next.progress)}%` }} />
        </span>
        <span className="next-reward-amounts num">
          <span>{borderProgressLabel(next.progress)}</span>
          {!!collected && <span>{collected} collected</span>}
        </span>
      </span>
    </>
  );
}
