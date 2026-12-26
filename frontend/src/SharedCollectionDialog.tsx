import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { authErrorMessage } from './authForm';
import { CollectionScroll } from './CollectionScroll';
import { CollectionTiers } from './CollectionTiers';
import { Icon } from './Icon';
import { PopupDialog } from './PopupDialog';
import { ProfileAvatar, type AvatarUser } from './ProfileAvatar';
import { ProfileBadge } from './ProfileBadge';
import {
  BADGE_GROUPS,
  badgeEarnedLabel,
  badgeKindLabel,
  badgeSets,
  shownBadgeTier,
} from './profileBadges';
import { RARITY_LABELS, borderUnlockedLabel, holdUnits } from './profileBorderLabels';
import { borderSets, shownTier, tileName } from './profileBorderProgress';
import type { CollectionTab } from './ProfileBorderPicker';
import type { ProfileBorder, SharedCollection } from './types';
import { UnlockDate } from './UnlockWorkoutButton';

/** A member's borders and badges, as a friend sees them: what they earned, and when. */
export function SharedCollectionDialog({
  memberId,
  member,
  initialTab,
  initialBadge,
  onClose,
}: {
  memberId: string;
  member: AvatarUser;
  initialTab: CollectionTab;
  initialBadge?: string | null;
  onClose: () => void;
}) {
  const [data, setData] = useState<SharedCollection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<CollectionTab>(initialTab);
  const [borderKey, setBorderKey] = useState<string | null>(member.profile_border ?? null);
  const [badgeKey, setBadgeKey] = useState<string | null>(initialBadge ?? null);

  useEffect(() => {
    let current = true;
    setError(null);
    api.sharing.collection(memberId).then(
      (loaded) => {
        if (!current) return;
        setData(loaded);
        setBorderKey(
          (previous) =>
            loaded.borders.find((border) => border.key === previous)?.key ??
            loaded.borders.find((border) => border.unlocked)?.key ??
            loaded.borders[0]?.key ??
            null,
        );
        const earnedSet = badgeSets(loaded.badges).find((set) =>
          set.some((badge) => badge.earned_on),
        );
        setBadgeKey(
          (previous) =>
            loaded.badges.find((badge) => badge.key === previous)?.key ??
            (earnedSet ? shownBadgeTier(earnedSet).key : null) ??
            loaded.badges[0]?.key ??
            null,
        );
      },
      (reason) => {
        if (current) setError(authErrorMessage(reason));
      },
    );
    return () => {
      current = false;
    };
  }, [memberId, attempt]);

  // The borders as the account's own list reads them, so families share one tile.
  const borders: ProfileBorder[] = useMemo(
    () =>
      (data?.borders ?? []).map((border) => ({
        ...border,
        requirement: border.requirement ?? '',
        progress: null,
        needs_sex: false,
      })),
    [data],
  );
  const groups = useMemo(() => borderSets(borders), [borders]);
  const badgeFamilies = useMemo(() => badgeSets(data?.badges ?? []), [data]);
  const unlocked = borders.filter((border) => border.unlocked).length;
  const earned = data?.badges.filter((badge) => badge.earned_on).length ?? 0;
  const border = borders.find((item) => item.key === borderKey) ?? null;
  const badge = data?.badges.find((item) => item.key === badgeKey) ?? null;
  const tabs: [CollectionTab, string][] = [
    ['borders', data ? `Borders ${unlocked}/${borders.length}` : 'Borders'],
    ['badges', data ? `Badges ${earned}/${data.badges.length}` : 'Badges'],
  ];

  return (
    <PopupDialog
      title="Collection"
      kicker={member.display_name}
      className="border-picker shared-collection"
      onClose={onClose}
    >
      <div className="segmented-control collection-tabs" role="tablist" aria-label="Collection">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? 'active' : ''}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      {!data ? (
        <div className="border-picker-loading">
          {error ? (
            <>
              <p className="inline-error" role="alert">
                {error}
              </p>
              <button
                type="button"
                className="profile-secondary"
                onClick={() => setAttempt((count) => count + 1)}
              >
                Try again
              </button>
            </>
          ) : (
            <p role="status">Loading collection…</p>
          )}
        </div>
      ) : tab === 'borders' ? (
        <CollectionScroll
          key="borders"
          details={
            border && (
              <section className="border-preview" aria-label="Selected border">
                <ProfileAvatar
                  className={`profile-avatar border-preview-avatar${
                    border.unlocked ? '' : ' is-locked'
                  }`}
                  user={{ ...member, profile_border: border.key }}
                  animated
                />
                <div className="border-preview-copy" aria-live="polite">
                  <p className="border-preview-name">
                    <strong>{border.name}</strong>
                    <span className={`border-rarity ${border.rarity}`}>
                      {RARITY_LABELS[border.rarity]}
                    </span>
                  </p>
                  <CollectionTiers
                    tiers={
                      groups.flatMap(([, sets]) => sets).find((set) => set.includes(border)) ?? []
                    }
                    selected={border.key}
                    onSelect={setBorderKey}
                  />
                  {border.requirement && (
                    <p className="border-preview-requirement">{holdUnits(border.requirement)}</p>
                  )}
                  <UnlockDate
                    label={
                      border.unlocked
                        ? (borderUnlockedLabel(border.unlocked_on) ?? 'Unlocked')
                        : 'Not unlocked yet'
                    }
                  />
                </div>
              </section>
            )
          }
        >
          {groups.map(([group, sets]) => (
            <section key={group} className="border-group" aria-label={group}>
              <h3>{group}</h3>
              <ul>
                {sets.map((set) => {
                  const shown = shownTier(set, member.profile_border ?? null);
                  return (
                    <li key={shown.family ?? shown.key}>
                      <button
                        type="button"
                        className={`border-tile${shown.unlocked ? '' : ' is-locked'}`}
                        aria-pressed={set.some((tier) => tier.key === borderKey)}
                        aria-label={`${shown.name}, ${shown.unlocked ? 'unlocked' : 'locked'}`}
                        onClick={() => setBorderKey(shown.key)}
                      >
                        <span className="border-tile-art">
                          <ProfileAvatar
                            className="profile-avatar border-tile-avatar"
                            user={{ ...member, profile_border: shown.key }}
                          />
                          {!shown.unlocked && (
                            <span className="border-tile-badge">
                              <Icon name="lock" />
                            </span>
                          )}
                        </span>
                        <span className="border-tile-name">{tileName(shown.name)}</span>
                        {set.length > 1 && (
                          <span className="border-tile-pips" aria-hidden="true">
                            {set.map((tier) => (
                              <i
                                key={tier.key}
                                className={tier.unlocked ? 'is-earned' : undefined}
                              />
                            ))}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </CollectionScroll>
      ) : (
        <CollectionScroll
          key="badges"
          details={
            badge && (
              <section className="border-preview badge-preview" aria-label="Selected badge">
                <ProfileBadge
                  badge={badge}
                  locked={!badge.earned_on}
                  className="badge-preview-art"
                />
                <div className="border-preview-copy" aria-live="polite">
                  <p className="border-preview-name">
                    <strong>{badge.name}</strong>
                    <span className="badge-kind">{badgeKindLabel(badge)}</span>
                  </p>
                  <CollectionTiers
                    tiers={badgeFamilies.find((set) => set.includes(badge)) ?? []}
                    selected={badge.key}
                    onSelect={setBadgeKey}
                  />
                  <p className="border-preview-requirement">{holdUnits(badge.requirement)}</p>
                  <UnlockDate label={badgeEarnedLabel(badge.earned_on) ?? 'Not earned yet'} />
                </div>
              </section>
            )
          }
        >
          {BADGE_GROUPS.map(
            ([group, belongs]) =>
              [group, badgeFamilies.filter((set) => belongs(set[0].kind))] as const,
          )
            .filter(([, sets]) => sets.length > 0)
            .map(([group, sets]) => (
              <section key={group} className="border-group" aria-label={group}>
                <h3>{group}</h3>
                <ul>
                  {sets.map((set) => {
                    const item = shownBadgeTier(set);
                    return (
                      <li key={item.family ?? item.key}>
                        <button
                          type="button"
                          className={`border-tile badge-tile${item.earned_on ? '' : ' is-locked'}`}
                          aria-pressed={set.some((tier) => tier.key === badgeKey)}
                          aria-label={`${item.name}, ${item.earned_on ? 'earned' : 'locked'}`}
                          onClick={() => setBadgeKey(item.key)}
                        >
                          <span className="border-tile-art">
                            <ProfileBadge
                              badge={item}
                              locked={!item.earned_on}
                              className="badge-tile-art"
                            />
                            {!item.earned_on && (
                              <span className="border-tile-badge">
                                <Icon name="lock" />
                              </span>
                            )}
                          </span>
                          <span className="border-tile-name">{item.name}</span>
                          {set.length > 1 && (
                            <span className="border-tile-pips" aria-hidden="true">
                              {set.map((tier) => (
                                <i
                                  key={tier.key}
                                  className={tier.earned_on ? 'is-earned' : undefined}
                                />
                              ))}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
        </CollectionScroll>
      )}
    </PopupDialog>
  );
}
