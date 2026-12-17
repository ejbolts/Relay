import { TipsSettings } from './Tips';
import { SetupGuidesSettings } from './SetupGuide';
import { WorkoutAutoSaveSetting } from './WorkoutAutoSaveSetting';
import { FreshStartSetting } from './FreshStartSetting';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { TrainingPreferencesPanel } from './TrainingPreferencesPanel';
import { DefaultRestSetting } from './DefaultRestSetting';
import { useWorkoutTypes } from './workoutTypesContext';
import { WorkoutTypesSettings } from './WorkoutTypesSettings';
import type {
  BodyMeasurement,
  Exercise,
  TrackedWorkout,
  User,
  WorkoutHistorySummary,
  WorkoutImportOptions,
} from './types';
import { BODY_TREND_DURATION_OPTIONS } from './bodyTrend';
import type { BodyTrendDuration, BodyTrendStatistic } from './bodyTrend';
import { type BodyTrendPreference } from './bodyTrendPreference';
import { InlineConfirmButton } from './InlineConfirmButton';
import { HomeScreenShortcut } from './lazyScreens';
import { runningAsInstalledApp } from './homeScreenGuideState';
import { CONTRIBUTING_URL, PROJECT_URL } from './appGuideSteps';
import {
  disablePhonePushNotifications,
  enablePhonePushNotifications,
  existingPhonePushSubscription,
  PHONE_PUSH_PREFERENCE_EVENT,
  pushNotificationsSupported,
} from './push';
import { systemPrefersReducedMotion } from './motion';
import { Icon } from './Icon';
import { FeedbackForm } from './lazyScreens';
import { WorkoutCsvImport } from './lazyScreens';
import { exportWorkoutDates } from './dataExport';
import { DataExportDialog } from './lazyScreens';
import { WorkoutShareReminderSetting } from './WorkoutShareReminderSetting';
import { YouTubeConnectionPanel } from './lazyScreens';
import { AccountArchivePanel } from './lazyScreens';
import { AccountSettings, AccountSessionSettings } from './AccountSettings';
import { ProfileAccountId } from './ProfileAccountId';
import { SettingsHub } from './lazyScreens';
import { ColourThemePanel } from './lazyScreens';
import { useSettingsPageJump, type SettingsGroupId } from './settingsNavigation';
import { canUploadVideos } from './userContext';
import { useToast } from './Toast';

type RestAlertStatus =
  'checking' | 'available' | 'enabling' | 'enabled' | 'blocked' | 'unsupported';

export function SettingsScreen({
  exercises,
  active,
  selectedGroup,
  onSelectGroup,
  onOpenSplit,
  splitName,
  guideActive,
  workouts,
  historySummary,
  measurements,
  restTimerEnabled,
  onRestTimerEnabledChange,
  showRestTimes,
  onShowRestTimesChange,
  reduceMotion,
  onReduceMotionChange,
  bodyTrendPreference,
  onBodyTrendPreferenceChange,
  onImportWorkouts,
  onUndoImport,
  csvGuideOpen,
  onCsvGuideOpenChange,
  onDeleteSamples,
  onRestoreArchive,
  onDataChange,
  account,
  onOpenProfile,
  openFeedback,
  onOpenAdmin,
  releaseVersion,
  onOpenReleaseNotes,
  updateCheck,
  onOpenHomeScreenGuide,
  onOpenAppGuide,
}: {
  exercises: Exercise[];
  active: boolean;
  selectedGroup: SettingsGroupId | null;
  onSelectGroup: (group: SettingsGroupId | null) => void;
  onOpenSplit: () => void;
  splitName: string | null;
  guideActive: boolean;
  releaseVersion: string;
  onOpenReleaseNotes: () => void;
  updateCheck: ReactNode;
  onOpenHomeScreenGuide: () => void;
  onOpenAppGuide: () => void;
  account: User | null;
  onOpenProfile: () => void;
  openFeedback: number;
  /** Present only for administrators. */
  onOpenAdmin?: () => void;
  workouts: TrackedWorkout[];
  historySummary: WorkoutHistorySummary | null;
  measurements: BodyMeasurement[];
  restTimerEnabled: boolean;
  onRestTimerEnabledChange: (enabled: boolean) => void;
  showRestTimes: boolean;
  onShowRestTimesChange: (enabled: boolean) => void;
  reduceMotion: boolean;
  onReduceMotionChange: (reduced: boolean) => void;
  bodyTrendPreference: BodyTrendPreference;
  onBodyTrendPreferenceChange: (preference: BodyTrendPreference) => void;
  onImportWorkouts: (file: File, options?: WorkoutImportOptions) => Promise<void>;
  onUndoImport: (id: string) => Promise<void>;
  csvGuideOpen: boolean;
  onCsvGuideOpenChange: (open: boolean) => void;
  onDeleteSamples: () => Promise<void>;
  onRestoreArchive: (file: File) => Promise<void>;
  onDataChange: () => Promise<void>;
}) {
  useSettingsPageJump('settings', active);
  const workoutDataSection = useRef<HTMLElement>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [notificationStatus, setNotificationStatus] = useState<RestAlertStatus>(() =>
    pushNotificationsSupported() ? 'checking' : 'unsupported',
  );
  const [notificationError, setNotificationError] = useState<string | null>(null);
  const { show: showToast } = useToast();
  const workoutTypes = useWorkoutTypes();

  useEffect(() => {
    if (!csvGuideOpen) return;
    // After opening Settings resets the page scroll, show Workout data behind the guide.
    const frame = requestAnimationFrame(() => {
      const section = workoutDataSection.current;
      const top = section?.getBoundingClientRect().top ?? 0;
      if (top < 0 || top > window.innerHeight * 0.6) {
        section?.scrollIntoView({ behavior: 'instant', block: 'start' });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [csvGuideOpen]);

  useEffect(() => {
    if (!pushNotificationsSupported()) return;
    let active = true;
    const syncPushState = () => {
      void existingPhonePushSubscription()
        .then((subscription) => {
          if (!active) return;
          setNotificationStatus(
            subscription
              ? 'enabled'
              : Notification.permission === 'denied'
                ? 'blocked'
                : 'available',
          );
        })
        .catch(() => {
          if (active) setNotificationStatus('available');
        });
    };
    syncPushState();
    window.addEventListener(PHONE_PUSH_PREFERENCE_EVENT, syncPushState);
    return () => {
      active = false;
      window.removeEventListener(PHONE_PUSH_PREFERENCE_EVENT, syncPushState);
    };
  }, []);

  async function togglePhoneNotifications() {
    if (notificationStatus === 'checking' || notificationStatus === 'enabling') return;
    setNotificationError(null);
    if (notificationStatus === 'enabled') {
      setNotificationStatus('enabling');
      await disablePhonePushNotifications();
      setNotificationStatus('available');
      return;
    }

    setNotificationStatus('enabling');
    try {
      await enablePhonePushNotifications();
      setNotificationStatus('enabled');
    } catch (reason) {
      setNotificationStatus(Notification.permission === 'denied' ? 'blocked' : 'available');
      setNotificationError(
        reason instanceof Error ? reason.message : 'Could not enable phone notifications.',
      );
    }
  }

  // Only recent workouts may be loaded; export ranges count back from the latest one logged.
  const workoutDates = exportWorkoutDates(workouts, historySummary?.last_workout_date);

  return (
    <section className="settings-screen content-page" data-settings-page="settings">
      <SettingsHub
        active={active}
        includeAccount={account !== null}
        accountName={account?.display_name}
        onOpenProfile={onOpenProfile}
        revealData={csvGuideOpen}
        revealHelp={active && guideActive}
        selected={selectedGroup}
        onSelect={onSelectGroup}
        groups={[
          {
            id: 'training',
            icon: 'timer',
            description: 'Units, weekly goals, rest timers and workout types.',
            content: (
              <>
                <button
                  id="training-split-settings"
                  className="training-split-setting"
                  type="button"
                  onClick={onOpenSplit}
                >
                  <strong>Your split</strong>
                  <span>{splitName ?? 'Automatic'}</span>
                  <Icon name="chevron-right" />
                </button>
                <TrainingPreferencesPanel exercises={exercises} onDataChange={onDataChange} />

                <section className="settings-panel panel" aria-labelledby="rest-settings-title">
                  <header>
                    <h2 id="rest-settings-title">Between sets</h2>
                  </header>
                  <div className="notification-setting-row">
                    <div>
                      <strong>Rest timer</strong>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-label="Rest timer"
                      aria-checked={restTimerEnabled}
                      className={restTimerEnabled ? 'is-on' : ''}
                      onClick={() => onRestTimerEnabledChange(!restTimerEnabled)}
                    >
                      <span />
                      {restTimerEnabled ? 'On' : 'Off'}
                    </button>
                  </div>
                  <div className="notification-setting-row">
                    <div>
                      <strong>Show rest times</strong>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-label="Show rest times"
                      aria-checked={showRestTimes}
                      className={showRestTimes ? 'is-on' : ''}
                      onClick={() => onShowRestTimesChange(!showRestTimes)}
                    >
                      <span />
                      {showRestTimes ? 'On' : 'Off'}
                    </button>
                  </div>
                  <DefaultRestSetting />
                </section>
                {account && <WorkoutAutoSaveSetting userId={account.id} />}
                {account && <FreshStartSetting />}
                <WorkoutTypesSettings
                  collapsible
                  types={workoutTypes.types}
                  onTypesChange={workoutTypes.applySaved}
                  loading={workoutTypes.loading}
                  error={workoutTypes.error}
                  onRetry={() => void workoutTypes.reload()}
                />

                <section className="settings-panel panel" aria-labelledby="bodyweight-trend-title">
                  <header>
                    <div>
                      <p className="section-kicker">BODYWEIGHT</p>
                      <h2 id="bodyweight-trend-title">Bodyweight chart</h2>
                    </div>
                  </header>
                  <div className="body-trend-default-fields">
                    <label>
                      Default statistic
                      <select
                        aria-label="Default bodyweight trend statistic"
                        value={bodyTrendPreference.statistic}
                        onChange={(event) =>
                          onBodyTrendPreferenceChange({
                            ...bodyTrendPreference,
                            statistic: event.target.value as BodyTrendStatistic,
                          })
                        }
                      >
                        <option value="average">Average</option>
                        <option value="median">Median</option>
                      </select>
                    </label>
                    <label>
                      Default duration
                      <select
                        aria-label="Default bodyweight trend duration"
                        value={bodyTrendPreference.duration}
                        onChange={(event) =>
                          onBodyTrendPreferenceChange({
                            ...bodyTrendPreference,
                            duration: event.target.value as BodyTrendDuration,
                          })
                        }
                      >
                        {BODY_TREND_DURATION_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </section>
              </>
            ),
          },
          {
            id: 'appearance',
            icon: 'sun',
            description: 'Light or dark, accent colours and reduced motion.',
            content: (
              <>
                <ColourThemePanel />
                <section className="settings-panel panel" aria-labelledby="motion-settings-title">
                  <header>
                    <div>
                      <p className="section-kicker">MOTION</p>
                      <h2 id="motion-settings-title">Animations</h2>
                    </div>
                  </header>
                  <div className="notification-setting-row">
                    <div>
                      <strong>Reduce animations</strong>
                      {!reduceMotion && systemPrefersReducedMotion() && (
                        <small>
                          Your phone already asks for reduced motion, so the app follows it
                        </small>
                      )}
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-label="Reduce animations"
                      aria-checked={reduceMotion}
                      className={reduceMotion ? 'is-on' : ''}
                      onClick={() => onReduceMotionChange(!reduceMotion)}
                    >
                      <span />
                      {reduceMotion ? 'On' : 'Off'}
                    </button>
                  </div>
                </section>
              </>
            ),
          },
          {
            id: 'notifications',
            icon: 'bell',
            description: 'Rest alerts, workout reminders and video updates.',
            content: (
              <>
                <section
                  className="settings-panel panel"
                  aria-labelledby="workout-sharing-settings-title"
                >
                  <header>
                    <h2 id="workout-sharing-settings-title">Workout sharing</h2>
                  </header>
                  <WorkoutShareReminderSetting />
                </section>
                <section
                  className="settings-panel panel"
                  aria-labelledby="notification-settings-title"
                >
                  <header>
                    <div>
                      <p className="section-kicker">ALERTS</p>
                      <h2 id="notification-settings-title">Phone alerts</h2>
                    </div>
                  </header>
                  <div className="notification-setting-row">
                    <div>
                      <strong>Phone alerts</strong>
                      {notificationStatus === 'unsupported' && (
                        <small>
                          Use an installed app and a supported browser to enable notifications
                        </small>
                      )}
                      {notificationStatus === 'blocked' && <small>Blocked in phone settings</small>}
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-label="Phone alerts"
                      aria-checked={notificationStatus === 'enabled'}
                      className={notificationStatus === 'enabled' ? 'is-on' : ''}
                      disabled={
                        notificationStatus === 'checking' ||
                        notificationStatus === 'enabling' ||
                        notificationStatus === 'unsupported'
                      }
                      onClick={() => void togglePhoneNotifications()}
                    >
                      <span />
                      {notificationStatus === 'enabled' ? 'On' : 'Off'}
                    </button>
                  </div>
                  {notificationError && (
                    <p className="inline-error" role="alert">
                      {notificationError}
                    </p>
                  )}
                </section>

                <button type="button" className="profile-secondary" onClick={onOpenHomeScreenGuide}>
                  How to install the app
                </button>
              </>
            ),
          },
          ...(account
            ? [
                {
                  id: 'account' as const,
                  icon: 'user' as const,
                  description: 'Profile details, sharing, password and sign-in.',
                  content: (
                    <>
                      {account && (
                        <section
                          className="settings-panel panel"
                          aria-labelledby="account-settings-title"
                        >
                          <header>
                            <div>
                              <p className="section-kicker">ACCOUNT</p>
                              <h2 id="account-settings-title">{account.display_name}</h2>
                            </div>
                          </header>
                          <p>{account.username}</p>
                          <ProfileAccountId accountId={account.id} />
                          <button
                            type="button"
                            className="profile-secondary"
                            onClick={onOpenProfile}
                          >
                            View profile
                          </button>
                        </section>
                      )}
                      <AccountSettings />
                      <AccountSessionSettings />
                    </>
                  ),
                },
              ]
            : []),
          {
            id: 'data',
            icon: 'link',
            description: 'Import history, export your data and connect YouTube.',
            content: (
              <>
                <section
                  ref={workoutDataSection}
                  className="settings-panel panel workout-data-panel"
                  aria-labelledby="workout-data-title"
                >
                  <header>
                    <div>
                      <p className="section-kicker">DATA</p>
                      <h2 id="workout-data-title">Import &amp; export</h2>
                    </div>
                  </header>
                  <button
                    type="button"
                    className="pulse-button secondary block workout-data-guide-button"
                    onClick={() => onCsvGuideOpenChange(true)}
                  >
                    Show guide
                  </button>
                  <div className="settings-actions data-transfer-actions">
                    <WorkoutCsvImport
                      onImport={onImportWorkouts}
                      onUndoImport={onUndoImport}
                      guideOpen={csvGuideOpen}
                      onGuideOpenChange={onCsvGuideOpenChange}
                    />
                    <button
                      type="button"
                      className="pulse-button secondary"
                      onClick={() => setExportOpen(true)}
                    >
                      ↓ Export data
                    </button>
                    {(historySummary?.has_sample_workouts ??
                      workouts.some((workout) => workout.is_sample)) && (
                      <InlineConfirmButton
                        className="sample-clear pulse-button danger-soft block"
                        label="Remove sample workouts"
                        confirmLabel="Confirm removal"
                        size="default"
                        onConfirm={onDeleteSamples}
                      />
                    )}
                  </div>
                </section>

                {account && <AccountArchivePanel onRestore={onRestoreArchive} />}

                <YouTubeConnectionPanel canConnect={canUploadVideos(account)} />
              </>
            ),
          },
          {
            id: 'help',
            icon: 'help',
            description: 'App guides, installation, updates and feedback.',
            content: (
              <>
                <TipsSettings />
                <SetupGuidesSettings />
                <section
                  className="settings-panel panel"
                  aria-labelledby="home-screen-settings-title"
                  data-guide-target="installation"
                >
                  <header>
                    <div>
                      <p className="section-kicker">PHONE APP</p>
                      <h2 id="home-screen-settings-title">Add to Home Screen</h2>
                    </div>
                    <button
                      type="button"
                      className="profile-secondary release-settings-action"
                      onClick={onOpenHomeScreenGuide}
                    >
                      Show steps
                    </button>
                  </header>
                  <p>
                    {runningAsInstalledApp()
                      ? 'You are already using the installed app. View the steps to set up another browser or device.'
                      : 'Open Relay full screen from an icon on your phone, like an app.'}
                  </p>
                  <HomeScreenShortcut onUnavailable={onOpenHomeScreenGuide} />
                </section>
                <section
                  className="settings-panel panel"
                  aria-labelledby="app-guide-settings-title"
                >
                  <header>
                    <div>
                      <p className="section-kicker">GET STARTED</p>
                      <h2 id="app-guide-settings-title">App guide</h2>
                    </div>
                    <button
                      type="button"
                      className="profile-secondary release-settings-action"
                      onClick={onOpenAppGuide}
                    >
                      Replay guide
                    </button>
                  </header>
                  <div className="guide-contribute">
                    <a href={PROJECT_URL} target="_blank" rel="noopener noreferrer">
                      GitHub repository <Icon name="external" />
                    </a>
                    <a href={CONTRIBUTING_URL} target="_blank" rel="noopener noreferrer">
                      How to contribute <Icon name="external" />
                    </a>
                  </div>
                </section>
                <section className="settings-panel panel" aria-labelledby="release-settings-title">
                  <header>
                    <div>
                      <p className="section-kicker">VERSION {releaseVersion}</p>
                      <h2 id="release-settings-title">What's new</h2>
                    </div>
                    <button
                      type="button"
                      className="profile-secondary release-settings-action"
                      onClick={onOpenReleaseNotes}
                    >
                      View changes
                    </button>
                  </header>
                  <div className="release-update-check">{updateCheck}</div>
                </section>
                <section className="settings-panel panel" aria-labelledby="feedback-settings-title">
                  <header>
                    <div>
                      <p className="section-kicker">YOUR IDEAS</p>
                      <h2 id="feedback-settings-title">Feedback &amp; feature requests</h2>
                    </div>
                  </header>
                  <FeedbackForm allowAnother />
                </section>
                {onOpenAdmin && (
                  <section className="settings-panel panel" aria-labelledby="admin-settings-title">
                    <header>
                      <div>
                        <p className="section-kicker">ADMIN</p>
                        <h2 id="admin-settings-title">Admin console</h2>
                      </div>
                    </header>
                    <p>Manage accounts, video access, sign-ups and server health.</p>
                    {openFeedback > 0 && (
                      <p>
                        {openFeedback} feedback {openFeedback === 1 ? 'message' : 'messages'}{' '}
                        waiting for review.
                      </p>
                    )}
                    <button type="button" className="profile-secondary" onClick={onOpenAdmin}>
                      Open admin console
                    </button>
                  </section>
                )}
              </>
            ),
          },
        ]}
      />
      {exportOpen && (
        <DataExportDialog
          workoutDates={workoutDates}
          bodyweightDates={measurements.map((measurement) => measurement.measurement_date)}
          onClose={() => setExportOpen(false)}
          onExported={(message) => {
            setExportOpen(false);
            showToast(message);
          }}
        />
      )}
    </section>
  );
}
