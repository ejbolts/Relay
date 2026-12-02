import { useState } from 'react';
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
  challengeRunLabel,
  togglePinned,
} from './profileBadges';
import { useToast } from './Toast';
import type { ProfileBadge as Badge, ProfileBadges } from './types';
import { UnlockWorkoutButton } from './UnlockWorkoutButton';

/** The pick to start on: the asked-for badge, else a pinned one, an earned one or the first. */
function startingKey(data: ProfileBadges, wanted?: string | null): string | null {
  const keys = data.badges.map((badge) => badge.key);
  if (wanted && keys.includes(wanted)) return wanted;
  return (
    data.pinned.find((key) => keys.includes(key)) ??
    data.badges.find((badge) => badge.earned_on)?.key ??
    keys[0] ??
    null
  );
}

function badgeState(badge: Badge): string {
  if (badge.earned_on) return badge.pinned ? 'pinned' : 'earned';
  return badge.run?.status === 'active' ? 'running' : 'locked';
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
  const selected = data.badges.find((badge) => badge.key === selectedKey) ?? null;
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

  function togglePin(badge: Badge) {
    const next = togglePinned(data.pinned, badge.key);
    if (!next) return;
    void save(
      () => api.pinProfileBadges(next),
      next.includes(badge.key) ? 'Badge pinned' : 'Badge unpinned',
    );
  }

  const run = selected?.run ?? null;
  const running = run?.status === 'active';
  const earnedWorkoutId = selected?.earned_workout_id;
  const earnedOn = selected?.earned_on;
  const earnedWorkout =
    onOpenWorkout && earnedWorkoutId && earnedOn
      ? () => onOpenWorkout(earnedWorkoutId, earnedOn)
      : null;

  return (
    <>
      {selected && (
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
            {run && (
              <p className={`border-preview-timer${running ? '' : ' ended'}`}>
                <Icon name="timer" />
                {challengeRunLabel(run)}
              </p>
            )}
            {running && run.goals.length > 0 && (
              <div className="border-progress badge-goals">
                {run.goals.map((goal) => (
                  <div key={goal.label} className="badge-goal">
                    <small className="num">
                      {goal.label} · {badgeGoalLabel(goal)}
                    </small>
                    <span
                      className="border-progress-track"
                      role="progressbar"
                      aria-label={`${selected.name}: ${goal.label}`}
                      aria-valuemin={0}
                      aria-valuemax={goal.target}
                      aria-valuenow={Math.min(goal.current, goal.target)}
                      aria-valuetext={badgeGoalLabel(goal)}
                    >
                      <span style={{ width: `${badgeGoalPercent(goal)}%` }} />
                    </span>
                  </div>
                ))}
              </div>
            )}
            {running && run.note && <p className="badge-run-note">{run.note}</p>}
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
            {selected.earned_on ? (
              selected.pinned ? (
                <div className="border-preview-actions">
                  <span className="border-wearing">
                    <Icon name="check" />
                    Pinned
                  </span>
                  <button
                    type="button"
                    className="text-link"
                    disabled={saving}
                    onClick={() => togglePin(selected)}
                  >
                    Unpin
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="profile-primary border-wear"
                  disabled={saving || pinnedFull}
                  onClick={() => togglePin(selected)}
                >
                  {pinnedFull
                    ? `${MAX_PINNED_BADGES} of ${MAX_PINNED_BADGES} pinned`
                    : saving
                      ? 'Saving…'
                      : 'Pin to profile'}
                </button>
              )
            ) : selected.kind === 'challenge' ? (
              running ? (
                <InlineConfirmButton
                  label="Stop challenge"
                  confirmLabel="Stop"
                  workingLabel="Stopping…"
                  confirmationMessage="This run's progress is lost."
                  className="text-link"
                  disabled={saving}
                  onConfirm={() => save(() => api.stopChallenge(selected.key), 'Challenge stopped')}
                />
              ) : (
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
              )
            ) : null}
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
          const badges = data.badges.filter((badge) => belongs(badge.kind));
          if (!badges.length) return null;
          return (
            <section key={group} className="border-group" aria-label={group}>
              <h3>{group}</h3>
              <ul>
                {badges.map((badge) => (
                  <li key={badge.key}>
                    <button
                      type="button"
                      className={`border-tile badge-tile${badge.earned_on ? '' : ' is-locked'}`}
                      aria-pressed={badge.key === selectedKey}
                      aria-label={`${badge.name}, ${badgeState(badge)}`}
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
                        {badge.run?.status === 'active' && (
                          <span className="border-tile-timer">{badge.run.days_left}d</span>
                        )}
                        {badge.pinned && (
                          <span className="badge-tile-pin" aria-hidden="true">
                            <Icon name="pin" />
                          </span>
                        )}
                        {!badge.earned_on && (
                          <span className="border-tile-badge">
                            <Icon name="lock" />
                          </span>
                        )}
                      </span>
                      <span className="border-tile-name">{badge.name}</span>
                      {!badge.earned_on && badge.progress && (
                        <span className="border-tile-progress" aria-hidden="true">
                          <span style={{ width: `${badgeGoalPercent(badge.progress)}%` }} />
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
