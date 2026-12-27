import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { authErrorMessage } from './authForm';
import { borderPace } from './awardPace';
import { AwardPaceNote } from './AwardPaceNote';
import { BorderProgressBar } from './BorderProgressBar';
import {
  cachedCollection,
  refreshCollection,
  savedCollection,
  subscribeCollection,
  updateCollection,
} from './collectionStore';
import { CollectionScroll } from './CollectionScroll';
import { CollectionTiers } from './CollectionTiers';
import { Icon } from './Icon';
import { collectedCount, firstReward, nextLevel } from './nextReward';
import { PopupDialog } from './PopupDialog';
import { useToast } from './Toast';
import { ProfileAvatar } from './ProfileAvatar';
import { ProfileBadgeCollection } from './ProfileBadgeCollection';
import { pinnedBadges } from './profileBadges';
import { RARITY_LABELS, borderUnlockedLabel, holdUnits } from './profileBorderLabels';
import {
  borderProgressLabel,
  borderProgressPercent,
  borderSets,
  borderTimeBadge,
  borderTimeLabel,
  shownTier,
  tileName,
} from './profileBorderProgress';
import { streakLines } from './profileBorderStreak';
import { requestSavedWorkout } from './savedWorkoutRequest';
import { isoLocalDate } from './trainingSummary';
import type { ProfileBadges, ProfileBorders, ProfileCollection, User } from './types';
import { UnlockDate, UnlockWorkoutButton } from './UnlockWorkoutButton';

export type CollectionTab = 'borders' | 'badges';

/** One border or badge in the Collection, to open it at. */
export interface CollectionPlace {
  tab: CollectionTab;
  key: string;
}

/**
 * The border to preview: the one shown already, else the worn one, else the first earned, else
 * First Steps, the first to earn.
 */
function startingBorder(data: ProfileBorders | null, previous: string | null): string | null {
  if (!data) return previous;
  const listed = (key: string | null) =>
    data.borders.some((border) => border.key === key) ? key : null;
  const sets = borderSets(data.borders).flatMap(([, groupSets]) => groupSets);
  const earned = sets.find((set) => set.some((border) => border.unlocked));
  const start = earned
    ? shownTier(earned, null)
    : (firstReward(data.borders) ?? sets[0]?.[0] ?? null);
  return listed(previous) ?? listed(data.selected) ?? start?.key ?? null;
}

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
  initialBorder = null,
  initialBadge = null,
}: {
  user: User;
  onSaved: (user: User) => void;
  onClose: () => void;
  /** Opens the profile editor at the sex choice, which the strength borders wait on. */
  onSetSex: () => void;
  initialTab?: CollectionTab;
  /** The border to preview first on the Borders tab, instead of the worn one. */
  initialBorder?: string | null;
  /** The badge to show first on the Badges tab. */
  initialBadge?: string | null;
}) {
  const [tab, setTab] = useState<CollectionTab>(initialTab);
  // Opens on the copy kept from the last read, and swaps in the fresh one when it comes back.
  const [collection, setCollection] = useState<ProfileCollection | null>(cachedCollection);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [previewKey, setPreviewKey] = useState<string | null>(() =>
    startingBorder(
      cachedCollection()?.borders ?? null,
      initialBorder ?? user.profile_border ?? null,
    ),
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const toast = useToast();
  const data = collection?.borders ?? null;
  const badges = collection?.badges ?? null;

  useEffect(() => {
    let current = true;
    setLoadError(null);
    const unsubscribe = subscribeCollection((next) => {
      if (current) setCollection(next);
    });
    void savedCollection().then((saved) => {
      if (current && saved) setCollection((shown) => shown ?? saved);
    });
    refreshCollection().then(
      (loaded) => {
        if (current) setCollection(loaded);
      },
      (reason) => {
        // With a copy on screen a failed refresh just keeps it.
        if (current) setLoadError(authErrorMessage(reason));
      },
    );
    return () => {
      current = false;
      unsubscribe();
    };
  }, [attempt]);

  // Start on the worn border, or on the first one earned (its best tier) to try on.
  useEffect(() => {
    if (data) setPreviewKey((previous) => startingBorder(data, previous));
  }, [data]);

  function changeCollection(change: (current: ProfileCollection) => ProfileCollection) {
    setCollection((current) => current && change(current));
    updateCollection(change);
  }

  function badgesChanged(next: ProfileBadges) {
    changeCollection((current) => ({ ...current, badges: next }));
    onSaved({ ...user, profile_badges: pinnedBadges(next) });
  }

  /** Opens the workout that unlocked a border or earned a badge, in History. */
  function openWorkout(workoutId: string, workoutDate: string) {
    requestSavedWorkout({ workoutId, workoutDate });
    onClose();
  }

  const groups = useMemo(() => borderSets(data?.borders ?? []), [data]);
  // The first group that waits on the strength standard as a whole says so, above its tiles.
  const standardGroup = groups.find(([, sets]) => sets.every((set) => set[0].needs_sex))?.[0];
  const unlocked = data?.borders.filter((border) => border.unlocked).length ?? 0;
  const earnedBadges = badges?.badges.filter((badge) => badge.earned_on).length ?? 0;
  const collected = collection && collectedCount(collection);
  const tabs: [CollectionTab, string][] = [
    ['borders', data ? `Borders ${unlocked}/${data.borders.length}` : 'Borders'],
    ['badges', badges ? `Badges ${earnedBadges}/${badges.badges.length}` : 'Badges'],
  ];
  const preview = data?.borders.find((border) => border.key === previewKey) ?? null;
  const unlockedLabel = borderUnlockedLabel(preview?.unlocked_on);
  const unlockWorkout =
    preview?.unlocked && preview.unlocked_workout_id && preview.unlocked_on
      ? { id: preview.unlocked_workout_id, day: preview.unlocked_on }
      : null;
  const previewTiers = preview?.family
    ? (data?.borders ?? [])
        .filter((border) => border.family === preview.family)
        .sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0))
    : [];
  const levelAhead = preview && data ? nextLevel(data.borders, preview) : null;
  const worn = data?.selected ?? null;
  const pace = preview ? borderPace(preview, isoLocalDate(new Date())) : null;

  async function wear(key: string | null) {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      onSaved(await api.chooseProfileBorder(key));
      changeCollection((current) => ({
        ...current,
        borders: { ...current.borders, selected: key },
      }));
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
        <CollectionScroll
          details={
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
                  <CollectionTiers
                    tiers={previewTiers}
                    selected={preview.key}
                    onSelect={(key) => {
                      setPreviewKey(key);
                      setSaveError(null);
                    }}
                  />
                  <p className="border-preview-requirement">{holdUnits(preview.requirement)}</p>
                  {borderTimeLabel(preview) && (
                    <p className={`border-preview-timer ${preview.status ?? ''}`}>
                      <Icon name="timer" />
                      {borderTimeLabel(preview)}
                    </p>
                  )}
                  {preview.unlocked && unlockedLabel && (
                    <UnlockDate label={unlockedLabel}>
                      {unlockWorkout && (
                        <UnlockWorkoutButton
                          label={`Open the workout that unlocked ${preview.name}`}
                          onOpen={() => openWorkout(unlockWorkout.id, unlockWorkout.day)}
                        />
                      )}
                    </UnlockDate>
                  )}
                  {preview.needs_sex ? (
                    <>
                      <p className="border-preview-requirement">
                        Measured against a men’s or women’s standard.
                      </p>
                      <button type="button" className="text-link" onClick={onSetSex}>
                        Choose a standard
                      </button>
                    </>
                  ) : !preview.unlocked && preview.progress ? (
                    <div className="border-progress">
                      <BorderProgressBar name={preview.name} progress={preview.progress} />
                      <small className="num">{borderProgressLabel(preview.progress)}</small>
                      {pace && <AwardPaceNote pace={pace} />}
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
                  {levelAhead && (
                    <div className="border-progress border-next-level">
                      <small>Next: {levelAhead.name}</small>
                      <BorderProgressBar name={levelAhead.name} progress={levelAhead.progress} />
                      <small className="num">{borderProgressLabel(levelAhead.progress)}</small>
                    </div>
                  )}
                  {saveError && (
                    <p className="inline-error" role="alert">
                      {saveError}
                    </p>
                  )}
                </div>
              )}
            </section>
          }
        >
          {groups.map(([group, sets]) => (
            <section key={group} className="border-group" aria-label={group}>
              <h3>{group}</h3>
              {group === standardGroup && (
                <button type="button" className="text-link border-group-choice" onClick={onSetSex}>
                  Choose a strength standard to unlock
                </button>
              )}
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
                        <span className="border-tile-name">{tileName(border.name)}</span>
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
                            <span style={{ width: `${borderProgressPercent(border.progress)}%` }} />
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
