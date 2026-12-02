import { useMemo, useState } from 'react';
import { api } from './api';
import { authErrorMessage } from './authForm';
import { Icon } from './Icon';
import { InlineConfirmButton } from './InlineConfirmButton';
import { ProfileBadge } from './ProfileBadge';
import {
  BADGE_GROUPS,
  MAX_PINNED_BADGES,
  badgeEarnedLabel,
  badgeGoalLabel,
  badgeGoalPercent,
  badgeKindLabel,
  badgeSets,
  challengeRunLabel,
  challengeRunShort,
  pinnedInSet,
  shownBadgeTier,
  togglePinned,
} from './profileBadges';
import { useToast } from './Toast';
import type { ProfileBadge as Badge, ProfileBadges } from './types';
import { UnlockWorkoutButton } from './UnlockWorkoutButton';

const NUMERALS = ['I', 'II', 'III'];
const numeral = (tier: number) => NUMERALS[tier - 1] ?? String(tier);

/** The pick to start on: the asked-for badge, else a pinned one, an earned one or the first. */
function startingKey(data: ProfileBadges, wanted?: string | null): string | null {
  const keys = data.badges.map((badge) => badge.key);
  if (wanted && keys.includes(wanted)) return wanted;
  const earned = badgeSets(data.badges).find((set) => set.some((badge) => badge.earned_on));
  return (
    data.pinned.find((key) => keys.includes(key)) ??
    (earned ? shownBadgeTier(earned).key : null) ??
    keys[0] ??
    null
  );
}

/** A family's challenge run, while one of its tiers is still to earn. */
function setRun(set: Badge[]) {
  return set.find((badge) => !badge.earned_on && badge.run)?.run ?? null;
}

function tileState(set: Badge[], pinned: readonly string[]): string {
  if (set.some((badge) => badge.earned_on)) return pinnedInSet(set, pinned) ? 'pinned' : 'earned';
  return setRun(set)?.status === 'active' ? 'running' : 'locked';
}

/** The Badges side of the collection: pin earned badges and start challenges. */
export function ProfileBadgeCollection({
  data,
  initialKey,
  onChange,
  onOpenWorkout,
}: {
  data: ProfileBadges;
  initialKey?: string | null;
  onChange: (data: ProfileBadges) => void;
  /** Opens the workout that earned a badge; given for your own collection. */
  onOpenWorkout?: (workoutId: string, workoutDate: string) => void;
}) {
  const [selectedKey, setSelectedKey] = useState(() => startingKey(data, initialKey));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const sets = useMemo(() => badgeSets(data.badges), [data.badges]);
  const selectedSet = sets.find((set) => set.some((badge) => badge.key === selectedKey)) ?? null;
  const selected = selectedSet?.find((badge) => badge.key === selectedKey) ?? null;
  const pinnedFull = data.pinned.length >= MAX_PINNED_BADGES;

  async function save(action: () => Promise<ProfileBadges>, done: string) {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      onChange(await action());
      toast.show(done);
    } catch (reason) {
      setError(authErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  /** Pins the family (it shows its best tier earned), or unpins whichever tier is pinned. */
  function togglePin(set: Badge[], badge: Badge) {
    const pinnedKey = pinnedInSet(set, data.pinned);
    const next = pinnedKey
      ? data.pinned.filter((key) => key !== pinnedKey)
      : togglePinned(data.pinned, badge.key);
    if (!next) return;
    void save(() => api.pinProfileBadges(next), pinnedKey ? 'Badge unpinned' : 'Badge pinned');
  }

  const run = selectedSet ? setRun(selectedSet) : null;
  const running = run?.status === 'active';
  // A run that reached a tier holds that tier up, so it runs to its end.
  const stoppable = running && !run?.tiers_reached;
  const setPinned = selectedSet ? pinnedInSet(selectedSet, data.pinned) !== null : false;
  const setDone = selectedSet?.every((badge) => badge.earned_on) ?? false;
  const earnedWorkoutId = selected?.earned_workout_id;
  const earnedOn = selected?.earned_on;
  const earnedWorkout =
    onOpenWorkout && earnedWorkoutId && earnedOn
      ? () => onOpenWorkout(earnedWorkoutId, earnedOn)
      : null;
  // The selected tier's own goals, while it is still to earn in a running challenge.
  const goals = running && selected && !selected.earned_on ? (selected.run?.goals ?? []) : [];

  return (
    <>
      {selected && selectedSet && (
        <section className="border-preview badge-preview" aria-label="Selected badge">
          <ProfileBadge
            badge={selected}
            locked={!selected.earned_on}
            className="badge-preview-art"
          />
          <div className="border-preview-copy" aria-live="polite">
            <p className="border-preview-name">
              <strong>{selected.name}</strong>
              <span className="badge-kind">{badgeKindLabel(selected)}</span>
            </p>
            {selectedSet.length > 1 && (
              <div className="border-tiers" role="group" aria-label="Tiers">
                {selectedSet.map((tier) => (
                  <button
                    key={tier.key}
                    type="button"
                    className={tier.earned_on ? 'is-earned' : undefined}
                    aria-pressed={tier.key === selected.key}
                    aria-label={`Tier ${tier.tier}, ${tier.earned_on ? 'earned' : 'locked'}`}
                    onClick={() => {
                      setSelectedKey(tier.key);
                      setError(null);
                    }}
                  >
                    {numeral(tier.tier ?? 1)}
                    {!tier.earned_on && <Icon name="lock" />}
                  </button>
                ))}
              </div>
            )}
            <p className="border-preview-requirement">{selected.requirement}</p>
            {selected.earned_on && (
              <p className="border-preview-unlocked">
                {badgeEarnedLabel(selected.earned_on)}
                {earnedWorkout && (
                  <UnlockWorkoutButton
                    label={`Open the workout that earned ${selected.name}`}
                    onOpen={earnedWorkout}
                  />
                )}
              </p>
            )}
            {run && !setDone && (
              <p className={`border-preview-timer${running ? '' : ' ended'}`}>
                <Icon name="timer" />
                {challengeRunLabel(run)}
              </p>
            )}
            {goals.length > 0 && (
              <div className="border-progress badge-goals">
                {goals.map((goal) => (
                  <div key={goal.label} className="badge-goal">
                    <small className="num">
                      {goal.label} · {badgeGoalLabel(goal)}
                    </small>
                    <span
                      className="border-progress-track"
                      role="progressbar"
                      aria-label={`${selected.name}: ${goal.label}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={badgeGoalPercent(goal)}
                      aria-valuetext={badgeGoalLabel(goal)}
                    >
                      <span style={{ width: `${badgeGoalPercent(goal)}%` }} />
                    </span>
                  </div>
                ))}
              </div>
            )}
            {!selected.earned_on && selected.progress && (
              <div className="border-progress">
                <span
                  className="border-progress-track"
                  role="progressbar"
                  aria-label={`${selected.name} progress`}
                  aria-valuemin={0}
                  aria-valuemax={selected.progress.target}
                  aria-valuenow={Math.min(selected.progress.current, selected.progress.target)}
                  aria-valuetext={badgeGoalLabel(selected.progress)}
                >
                  <span style={{ width: `${badgeGoalPercent(selected.progress)}%` }} />
                </span>
                <small className="num">{badgeGoalLabel(selected.progress)}</small>
              </div>
            )}
            {selected.earned_on &&
              (setPinned ? (
                <div className="border-preview-actions">
                  <span className="border-wearing">
                    <Icon name="check" />
                    Pinned
                  </span>
                  <button
                    type="button"
                    className="text-link"
                    disabled={saving}
                    onClick={() => togglePin(selectedSet, selected)}
                  >
                    Unpin
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="profile-primary border-wear"
                  disabled={saving || pinnedFull}
                  onClick={() => togglePin(selectedSet, selected)}
                >
                  {pinnedFull
                    ? `${MAX_PINNED_BADGES} of ${MAX_PINNED_BADGES} pinned`
                    : saving
                      ? 'Saving…'
                      : 'Pin to profile'}
                </button>
              ))}
            {selected.kind === 'challenge' &&
              !setDone &&
              (running
                ? stoppable && (
                    <InlineConfirmButton
                      label="Stop challenge"
                      confirmLabel="Stop"
                      workingLabel="Stopping…"
                      confirmationMessage="This run's progress is lost."
                      className="text-link"
                      disabled={saving}
                      onConfirm={() =>
                        save(() => api.stopChallenge(selected.key), 'Challenge stopped')
                      }
                    />
                  )
                : !selected.earned_on && (
                    <button
                      type="button"
                      className="profile-primary border-wear"
                      disabled={saving}
                      onClick={() =>
                        void save(() => api.startChallenge(selected.key), 'Challenge started')
                      }
                    >
                      {saving ? 'Starting…' : run ? 'Start again' : 'Start challenge'}
                    </button>
                  ))}
            {error && (
              <p className="inline-error" role="alert">
                {error}
              </p>
            )}
          </div>
        </section>
      )}
      <div className="border-groups">
        {BADGE_GROUPS.map(([group, belongs]) => {
          const groupSets = sets.filter((set) => belongs(set[0].kind));
          if (!groupSets.length) return null;
          return (
            <section key={group} className="border-group" aria-label={group}>
              <h3>{group}</h3>
              <ul>
                {groupSets.map((set) => {
                  const badge = shownBadgeTier(set);
                  const earned = set.filter((tier) => tier.earned_on).length;
                  const tierRun = setRun(set);
                  const state = tileState(set, data.pinned);
                  return (
                    <li key={badge.family ?? badge.key}>
                      <button
                        type="button"
                        className={`border-tile badge-tile${earned ? '' : ' is-locked'}`}
                        aria-pressed={set.some((tier) => tier.key === selectedKey)}
                        aria-label={
                          set.length > 1
                            ? `${badge.name}, ${state}, ${earned} of ${set.length} tiers earned`
                            : `${badge.name}, ${state}`
                        }
                        onClick={() => {
                          setSelectedKey(badge.key);
                          setError(null);
                        }}
                      >
                        <span className="border-tile-art">
                          <ProfileBadge
                            badge={badge}
                            locked={!badge.earned_on}
                            className="badge-tile-art"
                          />
                          {tierRun?.status === 'active' && (
                            <span className="border-tile-timer">{challengeRunShort(tierRun)}</span>
                          )}
                          {pinnedInSet(set, data.pinned) && (
                            <span className="badge-tile-pin" aria-hidden="true">
                              <Icon name="pin" />
                            </span>
                          )}
                          {!earned && (
                            <span className="border-tile-badge">
                              <Icon name="lock" />
                            </span>
                          )}
                        </span>
                        <span className="border-tile-name">{badge.name}</span>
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
                        {!earned && badge.progress && (
                          <span className="border-tile-progress" aria-hidden="true">
                            <span style={{ width: `${badgeGoalPercent(badge.progress)}%` }} />
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
