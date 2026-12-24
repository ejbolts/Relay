import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { authErrorMessage } from './authForm';
import { challengePace, challengeRestart } from './awardPace';
import { AwardPaceNote } from './AwardPaceNote';
import { CollectionScroll } from './CollectionScroll';
import { CollectionTiers } from './CollectionTiers';
import { Icon } from './Icon';
import { InlineConfirmButton } from './InlineConfirmButton';
import { ProfileBadge } from './ProfileBadge';
import {
  startingKey,
  setRun,
  BADGE_GROUPS,
  MAX_PINNED_BADGES,
  badgeEarnedLabel,
  badgeGoals,
  badgeProgressTier,
  badgeGoalLabel,
  badgeGoalPercent,
  badgeKindLabel,
  badgeSets,
  challengeRunLabel,
  challengeRunShort,
  pinnedCountLabel,
  pinnedInSet,
  pinnedSlots,
  shownBadgeTier,
  togglePinned,
} from './profileBadges';
import { holdUnits } from './profileBorderLabels';
import { useToast } from './Toast';
import { isoLocalDate } from './trainingSummary';
import type { ProfileBadge as Badge, ProfileBadges } from './types';
import { UnlockWorkoutButton } from './UnlockWorkoutButton';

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
  // Which run action is asking to confirm; the other one waits hidden meanwhile.
  const [confirmingRun, setConfirmingRun] = useState<'restart' | 'stop' | null>(null);
  const toast = useToast();
  const sets = useMemo(() => badgeSets(data.badges), [data.badges]);
  const selectedSet = sets.find((set) => set.some((badge) => badge.key === selectedKey)) ?? null;
  const selected = selectedSet?.find((badge) => badge.key === selectedKey) ?? null;
  const pinnedFull = data.pinned.length >= MAX_PINNED_BADGES;
  useEffect(() => setConfirmingRun(null), [selectedKey]);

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
  const target = selected && selectedSet ? badgeProgressTier(selectedSet, selected) : undefined;
  const progress = target?.progress;
  const goals = progress ? [] : badgeGoals(target);
  const today = isoLocalDate(new Date());
  const paces = goals.map((goal) => (run ? challengePace(run, goal, today) : null));
  // Offered once for the run, when starting over beats carrying on.
  const restart = challengeRestart(paces);
  // A refresh can take away the action being confirmed; then the other one shows again.
  useEffect(() => {
    if (!stoppable) setConfirmingRun(null);
    else if (!restart) setConfirmingRun((open) => (open === 'restart' ? null : open));
  }, [restart, stoppable]);
  const slots = pinnedSlots(data);
  const pinnedCount = pinnedCountLabel(data.pinned);

  /** Ends the run and starts a fresh one from today. */
  async function restartChallenge(key: string) {
    const stopped = await api.stopChallenge(key);
    try {
      return await api.startChallenge(key);
    } catch (reason) {
      // The run did stop, so show it stopped, with Start challenge to try again.
      onChange(stopped);
      throw new Error(`The run stopped, but a new one didn't start. ${authErrorMessage(reason)}`);
    }
  }

  return (
    <CollectionScroll
      above={
        <div className="badge-pins" role="group" aria-label={`Pinned badges, ${pinnedCount}`}>
          <span className="badge-pins-label">
            Pinned <b className="num">{pinnedCount}</b>
          </span>
          <ul>
            {slots.map((badge, index) =>
              badge ? (
                <li key={badge.key}>
                  <button
                    type="button"
                    aria-label={badge.name}
                    aria-pressed={badge.key === selectedKey}
                    onClick={() => {
                      setSelectedKey(badge.key);
                      setError(null);
                    }}
                  >
                    <ProfileBadge badge={badge} className="badge-pins-art" />
                  </button>
                </li>
              ) : (
                <li key={`empty-${index}`} className="badge-pins-empty" aria-hidden="true" />
              ),
            )}
          </ul>
        </div>
      }
      details={
        selected &&
        selectedSet && (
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
              <CollectionTiers
                tiers={selectedSet}
                selected={selected.key}
                onSelect={(key) => {
                  setSelectedKey(key);
                  setError(null);
                }}
              />
              <p className="border-preview-requirement">{holdUnits(selected.requirement)}</p>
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
              {selected.earned_on && target && (progress || goals.length > 0) && (
                <p className="border-preview-requirement">Next · {target.name}</p>
              )}
              {goals.length > 0 && (
                <div className="border-progress badge-goals">
                  {goals.map((goal, index) => (
                    <div key={goal.label} className="badge-goal">
                      <small className="num">
                        {goal.label} · {badgeGoalLabel(goal)}
                      </small>
                      <span
                        className="border-progress-track"
                        role="progressbar"
                        aria-label={`${target?.name}: ${goal.label}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={badgeGoalPercent(goal)}
                        aria-valuetext={badgeGoalLabel(goal)}
                      >
                        <span style={{ width: `${badgeGoalPercent(goal)}%` }} />
                      </span>
                      {paces[index] && <AwardPaceNote pace={paces[index]} restart={false} />}
                    </div>
                  ))}
                  {restart && <small className="award-pace-restart">{restart}</small>}
                </div>
              )}
              {progress && (
                <div className="border-progress">
                  <span
                    className="border-progress-track"
                    role="progressbar"
                    aria-label={`${target?.name} progress`}
                    aria-valuemin={0}
                    aria-valuemax={progress.target}
                    aria-valuenow={Math.min(progress.current, progress.target)}
                    aria-valuetext={badgeGoalLabel(progress)}
                  >
                    <span style={{ width: `${badgeGoalPercent(progress)}%` }} />
                  </span>
                  <small className="num">{badgeGoalLabel(progress)}</small>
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
                      <div key={selected.key} className="badge-run-actions">
                        {restart && confirmingRun !== 'stop' && (
                          <InlineConfirmButton
                            label="Restart challenge"
                            confirmLabel="Restart"
                            workingLabel="Restarting…"
                            confirmationMessage="This run's progress is lost and a new run starts today."
                            className="profile-secondary border-wear"
                            disabled={saving}
                            onConfirmingChange={(open) => setConfirmingRun(open ? 'restart' : null)}
                            onConfirm={() =>
                              save(() => restartChallenge(selected.key), 'Challenge restarted')
                            }
                          />
                        )}
                        {confirmingRun !== 'restart' && (
                          <InlineConfirmButton
                            label="Stop challenge"
                            confirmLabel="Stop"
                            workingLabel="Stopping…"
                            confirmationMessage="This run's progress is lost."
                            className="text-link"
                            disabled={saving}
                            onConfirmingChange={(open) => setConfirmingRun(open ? 'stop' : null)}
                            onConfirm={() =>
                              save(() => api.stopChallenge(selected.key), 'Challenge stopped')
                            }
                          />
                        )}
                      </div>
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
        )
      }
    >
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
                const tileGoals = badgeGoals(badgeProgressTier(set, badge));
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
                      {tileGoals.length === 1 && (
                        <span className="border-tile-progress" aria-hidden="true">
                          <span style={{ width: `${badgeGoalPercent(tileGoals[0])}%` }} />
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
    </CollectionScroll>
  );
}
