import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { authErrorMessage } from './authForm';
import { Icon } from './Icon';
import { PopupDialog } from './PopupDialog';
import { useToast } from './Toast';
import { ProfileAvatar } from './ProfileAvatar';
import { ProfileBadgeCollection } from './ProfileBadgeCollection';
import { pinnedBadges } from './profileBadges';
import { RARITY_LABELS, borderUnlockedLabel } from './profileBorderLabels';
import {
  borderProgressLabel,
  borderProgressPercent,
  borderSets,
  borderTimeBadge,
  borderTimeLabel,
  shownTier,
} from './profileBorderProgress';
import { streakLines } from './profileBorderStreak';
import { requestSavedWorkout } from './savedWorkoutRequest';
import type { ProfileBadges, ProfileBorders, User } from './types';
import { UnlockWorkoutButton } from './UnlockWorkoutButton';

export type CollectionTab = 'borders' | 'badges';

const NUMERALS = ['I', 'II', 'III', 'IV', 'V'];
const numeral = (tier: number) => NUMERALS[tier - 1] ?? String(tier);

/**
 * The account's collection: every border with its progress (earned ones can be worn), and every
 * badge (earned ones can be pinned under the name, and challenges started).
 */
export function ProfileBorderPicker({
  user,
  onSaved,
  onClose,
  onSetSex,
  initialTab = 'borders',
  initialBadge = null,
}: {
  user: User;
  onSaved: (user: User) => void;
  onClose: () => void;
  /** Opens the profile editor at the sex choice, which the strength borders wait on. */
  onSetSex: () => void;
  initialTab?: CollectionTab;
  /** The badge to show first on the Badges tab. */
  initialBadge?: string | null;
}) {
  const [tab, setTab] = useState<CollectionTab>(initialTab);
  const [badges, setBadges] = useState<ProfileBadges | null>(null);
  const [badgesError, setBadgesError] = useState<string | null>(null);
  const [data, setData] = useState<ProfileBorders | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [previewKey, setPreviewKey] = useState<string | null>(user.profile_border ?? null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const toast = useToast();

  useEffect(() => {
    let current = true;
    setLoadError(null);
    api.profileBorders().then(
      (loaded) => {
        if (!current) return;
        setData(loaded);
        // Start on the worn border, or on the first one earned (its best tier) to try on.
        const listed = (key: string | null) =>
          loaded.borders.some((border) => border.key === key) ? key : null;
        const sets = borderSets(loaded.borders).flatMap(([, groupSets]) => groupSets);
        const earned = sets.find((set) => set.some((border) => border.unlocked)) ?? sets[0];
        setPreviewKey(
          (previous) =>
            listed(previous) ??
            listed(loaded.selected) ??
            (earned ? shownTier(earned, null).key : null),
        );
      },
      (reason) => {
        if (current) setLoadError(authErrorMessage(reason));
      },
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  useEffect(() => {
    let current = true;
    setBadgesError(null);
    api.profileBadges().then(
      (loaded) => {
        if (current) setBadges(loaded);
      },
      (reason) => {
        if (current) setBadgesError(authErrorMessage(reason));
      },
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  function badgesChanged(next: ProfileBadges) {
    setBadges(next);
    onSaved({ ...user, profile_badges: pinnedBadges(next) });
  }

  /** Opens the workout that unlocked a border or earned a badge, in History. */
  function openWorkout(workoutId: string, workoutDate: string) {
    requestSavedWorkout({ workoutId, workoutDate });
    onClose();
  }

  const groups = useMemo(() => borderSets(data?.borders ?? []), [data]);
  const unlocked = data?.borders.filter((border) => border.unlocked).length ?? 0;
  const earnedBadges = badges?.badges.filter((badge) => badge.earned_on).length ?? 0;
  const collected = data && badges ? unlocked + earnedBadges : null;
  const tabs: [CollectionTab, string][] = [
    ['borders', data ? `Borders ${unlocked}/${data.borders.length}` : 'Borders'],
    ['badges', badges ? `Badges ${earnedBadges}/${badges.badges.length}` : 'Badges'],
  ];
  const preview = data?.borders.find((border) => border.key === previewKey) ?? null;
  const unlockWorkout =
    preview?.unlocked && preview.unlocked_workout_id && preview.unlocked_on
      ? { id: preview.unlocked_workout_id, day: preview.unlocked_on }
      : null;
  const previewTiers = preview?.family
    ? (data?.borders ?? [])
        .filter((border) => border.family === preview.family)
        .sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0))
    : [];
  const worn = data?.selected ?? null;

  async function wear(key: string | null) {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      onSaved(await api.chooseProfileBorder(key));
      setData((current) => (current ? { ...current, selected: key } : current));
      toast.show(key ? 'Border updated' : 'Border removed');
    } catch (reason) {
      setSaveError(authErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <PopupDialog
      title="Collection"
      className="border-picker"
      kicker={
        collected !== null && data && badges
          ? `${collected} of ${data.borders.length + badges.badges.length} collected`
          : undefined
      }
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
      {tab === 'badges' ? (
        badges ? (
          <ProfileBadgeCollection
            data={badges}
            initialKey={initialBadge}
            onChange={badgesChanged}
            onOpenWorkout={openWorkout}
          />
        ) : (
          <div className="border-picker-loading">
            {badgesError ? (
              <>
                <p className="inline-error" role="alert">
                  {badgesError}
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
              <p role="status">Loading badges…</p>
            )}
          </div>
        )
      ) : !data ? (
        <div className="border-picker-loading">
          {loadError ? (
            <>
              <p className="inline-error" role="alert">
                {loadError}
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
            <p role="status">Loading borders…</p>
          )}
        </div>
      ) : (
        <>
          <section className="border-preview" aria-label="Selected border">
            <ProfileAvatar
              className={`profile-avatar border-preview-avatar${
                preview && !preview.unlocked ? ' is-locked' : ''
              }`}
              user={{ ...user, profile_border: preview?.key ?? null }}
              viewable
              animated
            />
            {preview && (
              <div className="border-preview-copy" aria-live="polite">
                <p className="border-preview-name">
                  <strong>{preview.name}</strong>
                  <span className={`border-rarity ${preview.rarity}`}>
                    {RARITY_LABELS[preview.rarity]}
                  </span>
                </p>
                {previewTiers.length > 1 && (
                  <div className="border-tiers" role="group" aria-label="Tiers">
                    {previewTiers.map((tier) => (
                      <button
                        key={tier.key}
                        type="button"
                        className={tier.unlocked ? 'is-earned' : undefined}
                        aria-pressed={tier.key === preview.key}
                        aria-label={`Tier ${tier.tier}, ${tier.unlocked ? 'unlocked' : 'locked'}`}
                        onClick={() => {
                          setPreviewKey(tier.key);
                          setSaveError(null);
                        }}
                      >
                        {numeral(tier.tier ?? 1)}
                        {!tier.unlocked && <Icon name="lock" />}
                      </button>
                    ))}
                  </div>
                )}
                <p className="border-preview-requirement">{preview.requirement}</p>
                {borderTimeLabel(preview) && (
                  <p className={`border-preview-timer ${preview.status ?? ''}`}>
                    <Icon name="timer" />
                    {borderTimeLabel(preview)}
                  </p>
                )}
                {preview.unlocked && borderUnlockedLabel(preview.unlocked_on) && (
                  <p className="border-preview-unlocked">
                    {borderUnlockedLabel(preview.unlocked_on)}
                    {unlockWorkout && (
                      <UnlockWorkoutButton
                        label={`Open the workout that unlocked ${preview.name}`}
                        onOpen={() => openWorkout(unlockWorkout.id, unlockWorkout.day)}
                      />
                    )}
                  </p>
                )}
                {preview.needs_sex ? (
                  <button type="button" className="text-link" onClick={onSetSex}>
                    Set your sex to unlock
                  </button>
                ) : !preview.unlocked && preview.progress ? (
                  <div className="border-progress">
                    <span
                      className="border-progress-track"
                      role="progressbar"
                      aria-label={`${preview.name} progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={borderProgressPercent(preview.progress)}
                      aria-valuetext={borderProgressLabel(preview.progress)}
                    >
                      <span style={{ width: `${borderProgressPercent(preview.progress)}%` }} />
                    </span>
                    <small className="num">{borderProgressLabel(preview.progress)}</small>
                    {preview.streak && (
                      <ul className="border-streak num">
                        {streakLines(preview.streak).map((line) => (
                          <li key={line.label}>
                            <strong>{line.label}</strong>
                            {line.length && ` ${line.length}`}
                            {line.dates && (
                              <>
                                {line.length ? ' · ' : ' '}
                                <span>{line.dates}</span>
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : worn === preview.key ? (
                  <div className="border-preview-actions">
                    <span className="border-wearing">
                      <Icon name="check" />
                      Wearing
                    </span>
                    <button
                      type="button"
                      className="text-link"
                      disabled={saving}
                      onClick={() => void wear(null)}
                    >
                      Take off
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="profile-primary border-wear"
                    disabled={saving}
                    onClick={() => void wear(preview.key)}
                  >
                    {saving ? 'Saving…' : 'Wear border'}
                  </button>
                )}
                {saveError && (
                  <p className="inline-error" role="alert">
                    {saveError}
                  </p>
                )}
              </div>
            )}
          </section>
          <div className="border-groups">
            {groups.map(([group, sets]) => (
              <section key={group} className="border-group" aria-label={group}>
                <h3>{group}</h3>
                <ul>
                  {sets.map((set) => {
                    const border = shownTier(set, worn);
                    const earned = set.filter((tier) => tier.unlocked).length;
                    const state =
                      worn === border.key ? 'wearing' : border.unlocked ? 'unlocked' : 'locked';
                    return (
                      <li key={border.family ?? border.key}>
                        <button
                          type="button"
                          className={`border-tile${border.unlocked ? '' : ' is-locked'}`}
                          aria-pressed={set.some((tier) => tier.key === previewKey)}
                          aria-label={
                            set.length > 1
                              ? `${border.name}, ${state}, ${earned} of ${set.length} tiers earned`
                              : `${border.name}, ${state}`
                          }
                          onClick={() => {
                            setPreviewKey(border.key);
                            setSaveError(null);
                          }}
                        >
                          <span className="border-tile-art">
                            <ProfileAvatar
                              className="profile-avatar border-tile-avatar"
                              user={{ ...user, profile_border: border.key }}
                            />
                            {borderTimeBadge(border) && (
                              <span className="border-tile-timer">{borderTimeBadge(border)}</span>
                            )}
                            {worn === border.key ? (
                              <span className="border-tile-badge is-worn">
                                <Icon name="check" />
                              </span>
                            ) : (
                              !border.unlocked && (
                                <span className="border-tile-badge">
                                  <Icon name="lock" />
                                </span>
                              )
                            )}
                          </span>
                          <span className="border-tile-name">{border.name}</span>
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
                          {!border.unlocked && border.progress && (
                            <span className="border-tile-progress" aria-hidden="true">
                              <span
                                style={{ width: `${borderProgressPercent(border.progress)}%` }}
                              />
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </PopupDialog>
  );
}
