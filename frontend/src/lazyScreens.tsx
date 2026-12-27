/**
 * Screens, panels and dialogs that are not part of Home, each in a file of its own. Home and the
 * tab bar arrive first; these download in the order below once the first screen is showing
 * (`screenPrefetch.ts`), or straight away when one is opened before then. The offline worker
 * keeps every file, so a returning device has them all.
 *
 * Each waits for the complete stylesheet in `appStyles.ts` order before rendering.
 */
import type { ComponentProps } from 'react';
import { CardioWeekStripCard } from './CardioWeekStripCard';
import { lazyComponent, type LazyOptions } from './lazyComponent';
import { DialogLoadFailed, LoadFailed, ScreenSkeleton } from './lazyFallbacks';
import { readFriendConnectionsAhead, readTimelineAhead } from './socialReadAhead';

/** A tab or full screen: its outline while it downloads. */
const screen = { placeholder: () => <ScreenSkeleton />, failed: () => <LoadFailed /> };
/** A part of a screen: nothing until it is in. */
const panel = { failed: () => <LoadFailed /> };
/** A dialog: nothing until it is in; if it cannot download, it closes and says why. */
function dialog<P extends { onClose?: () => void }>(): LazyOptions<P> {
  return { failed: (props) => <DialogLoadFailed onClose={props.onClose} /> };
}
/**
 * A tab that stays mounted in the background and reads its data ahead of being opened, once its
 * file is in. Unless it is open, the file downloads as soon as the first screen shows.
 */
const backgroundTab = {
  ...screen,
  needed: ({ active }: { active: boolean }) => active,
  soon: true,
};

// Home's calendar.
export const CalendarDayDetail = lazyComponent(
  () => import('./CalendarDayDetail').then((module) => module.CalendarDayDetail),
  dialog(),
);
export const PlannedDaySheet = lazyComponent(
  () => import('./PlannedDaySheet').then((module) => module.PlannedDaySheet),
  dialog(),
);

// Opened from Home's friend activity: a workout's comments and who reacted.
export const WorkoutComments = lazyComponent(
  () => import('./WorkoutComments').then((module) => module.WorkoutComments),
  panel,
);
export const WorkoutReactionPeople = lazyComponent(
  () => import('./WorkoutReactionPeople').then((module) => module.WorkoutReactionPeople),
  dialog(),
);

// Tabs and screens.
export const LiveWorkoutSheet = lazyComponent(
  () => import('./LiveWorkoutSheet').then((module) => module.LiveWorkoutSheet),
  { ...screen, soon: true },
);
export const WorkoutBrowser = lazyComponent(
  () => import('./WorkoutBrowser').then((module) => module.WorkoutBrowser),
  { ...screen, soon: true },
);
export const FinishedWorkoutPopup = lazyComponent(
  () => import('./FinishedWorkoutPopup').then((module) => module.FinishedWorkoutPopup),
  dialog(),
);
export const WorkoutLogger = lazyComponent(
  () => import('./WorkoutLoggerScreen').then((module) => module.WorkoutLogger),
  { ...screen, soon: true },
);
export const WorkoutRecovery = lazyComponent(
  () => import('./WorkoutRecovery').then((module) => module.WorkoutRecovery),
  screen,
);
export const ProgressScreen = lazyComponent(
  () => import('./ProgressScreen').then((module) => module.ProgressScreen),
  { ...screen, soon: true },
);
export const SettingsScreen = lazyComponent(
  () => import('./SettingsScreen').then((module) => module.SettingsScreen),
  { ...screen, soon: true },
);
export const HistoryScreen = lazyComponent(
  () => import('./HistoryScreen').then((module) => module.HistoryScreen),
  { ...screen, placeholder: () => <ScreenSkeleton screen="training" />, soon: true },
);
export const SessionSearch = lazyComponent(
  () => import('./SessionSearch').then((module) => module.SessionSearch),
  dialog(),
);
export const SharedWorkoutHistory = lazyComponent(
  () => import('./HistoryScreen').then((module) => module.SharedWorkoutHistory),
  panel,
);
export const SocialScreen = lazyComponent(
  () => import('./SocialScreen').then((module) => module.SocialScreen),
  {
    ...backgroundTab,
    // Its feed and friends list are read in the background when the app opens, as before the
    // split, without waiting for its file.
    readAhead: () => {
      readTimelineAhead();
      readFriendConnectionsAhead();
    },
  },
);
export const BodyCompositionScreen = lazyComponent(
  () => import('./BodyCompositionScreen').then((module) => module.BodyCompositionScreen),
  { ...screen, placeholder: () => <ScreenSkeleton screen="body" /> },
);
export const ProfileScreen = lazyComponent(
  () => import('./ProfileScreen').then((module) => module.ProfileScreen),
  backgroundTab,
);
export const SharedProfileScreen = lazyComponent(
  () => import('./SharedProfiles').then((module) => module.SharedProfileScreen),
  screen,
);
export const SettingsHub = lazyComponent(
  () => import('./SettingsHub').then((module) => module.SettingsHub),
  panel,
);
export const CardioScreen = lazyComponent(
  () => import('./CardioScreen').then((module) => module.CardioScreen),
  screen,
);
/** Cardio's week at the top of Sessions: in its place at once for an account known to have one. */
export const CardioWeekStrip = lazyComponent(
  () => import('./CardioScreen').then((module) => module.CardioScreen),
  {
    ...panel,
    placeholder: ({ hasCardio, onLog, onTrend }) =>
      hasCardio && <CardioWeekStripCard strip={null} onLog={onLog} onTrend={onTrend} />,
    soon: true,
  },
);
export const LiftLeaderboardCard = lazyComponent(
  () => import('./LiftComparison').then((module) => module.LiftLeaderboardCard),
  panel,
);
export const TrainingSplitEditor = lazyComponent(
  () => import('./TrainingSplitEditor').then((module) => module.TrainingSplitEditor),
  screen,
);

// The workout logger's sheets and dialogs.
export const ExerciseSwapSheet = lazyComponent(
  () => import('./ExerciseSwapSheet').then((module) => module.ExerciseSwapSheet),
  dialog(),
);
export const ExerciseReorderSheet = lazyComponent(
  () => import('./ExerciseReorderSheet').then((module) => module.ExerciseReorderSheet),
  dialog(),
);
export const PrDetailDialog = lazyComponent(
  () => import('./PrDetailDialog').then((module) => module.PrDetailDialog),
  dialog(),
);
export const WorkoutTimeEditor = lazyComponent(
  () => import('./WorkoutTimeEditor').then((module) => module.WorkoutTimeEditor),
  dialog(),
);
export const InactiveWorkoutDialog = lazyComponent(
  () => import('./InactiveWorkoutDialog').then((module) => module.InactiveWorkoutDialog),
  dialog(),
);
export const PlateCalculatorDialog = lazyComponent(
  () => import('./PlateCalculator').then((module) => module.PlateCalculatorDialog),
  dialog(),
);
export const MachineWeightsDialog = lazyComponent(
  () => import('./MachineWeightsDialog').then((module) => module.MachineWeightsDialog),
  dialog(),
);
export const CreateExerciseDialog = lazyComponent(
  () => import('./CreateExerciseDialog').then((module) => module.CreateExerciseDialog),
  dialog(),
);
export const TrainTogetherSheet = lazyComponent(
  () => import('./TrainTogetherSheet').then((module) => module.TrainTogetherSheet),
  dialog(),
);
export const TrainTogetherStartSheet = lazyComponent(
  () => import('./TrainTogetherStartSheet').then((module) => module.TrainTogetherStartSheet),
  dialog(),
);
export const TrainTogetherPartnerView = lazyComponent(
  () => import('./TrainTogetherPartnerView').then((module) => module.TrainTogetherPartnerView),
  panel,
);

// Asked when saving changes to a workout would cost a border or badge.
export const BorderLossDialog = lazyComponent(
  () => import('./BorderLossDialog').then((module) => module.BorderLossDialog),
  { failed: (props) => <DialogLoadFailed onClose={props.onCancel} /> },
);

// Exercises, training blocks and settings.
export const ExerciseEditDialog = lazyComponent(
  () => import('./ExerciseEditDialog').then((module) => module.ExerciseEditDialog),
  dialog(),
);
export const ExerciseMergeDialog = lazyComponent(
  () => import('./ExerciseMergeDialog').then((module) => module.ExerciseMergeDialog),
  dialog(),
);
export const TrainingBlockDialog = lazyComponent(
  () => import('./TrainingBlockDialog').then((module) => module.TrainingBlockDialog),
  dialog(),
);
export const ColourThemePanel = lazyComponent(
  () => import('./ColourThemePanel').then((module) => module.ColourThemePanel),
  panel,
);
export const HomeScreenShortcut = lazyComponent(
  () => import('./HomeScreenGuide').then((module) => module.HomeScreenShortcut),
  panel,
);
export const FeedbackForm = lazyComponent(
  () => import('./FeedbackForm').then((module) => module.FeedbackForm),
  panel,
);
export const WorkoutCsvImport = lazyComponent(
  () => import('./WorkoutCsvImport').then((module) => module.WorkoutCsvImport),
  panel,
);
export const AccountArchivePanel = lazyComponent(
  () => import('./AccountArchivePanel').then((module) => module.AccountArchivePanel),
  panel,
);
export const YouTubeConnectionPanel = lazyComponent(
  () => import('./YouTubeConnectionPanel').then((module) => module.YouTubeConnectionPanel),
  panel,
);
export const DataExportDialog = lazyComponent(
  () => import('./DataExportDialog').then((module) => module.DataExportDialog),
  dialog(),
);

// Prompts that open by themselves now and then.
export const RestAlertReminder = lazyComponent(
  () => import('./RestAlertReminder').then((module) => module.RestAlertReminder),
  dialog(),
);
export const ActiveWorkoutSyncDialog = lazyComponent(
  () => import('./ActiveWorkoutSyncDialog').then((module) => module.ActiveWorkoutSyncDialog),
  dialog(),
);
export const WeeklyReviewPrompt = lazyComponent(
  () => import('./WeeklyReviewPrompt').then((module) => module.WeeklyReviewPrompt),
  { needed: ({ enabled }) => enabled, soon: true },
);
export const UnlockCelebrations = lazyComponent(
  () => import('./UnlockSpotlight').then((module) => module.UnlockCelebrations),
  { needed: ({ ready }) => ready, soon: true },
);
// What's new brings its text with it: this release's notes and the earlier ones.
export const ReleaseAnnouncement = lazyComponent(
  () =>
    Promise.all([import('./ReleaseAnnouncement'), import('./bundledReleaseHistory')]).then(
      ([{ ReleaseAnnouncement: Announcement }, { bundledRelease, bundledHistory }]) =>
        function BundledReleaseAnnouncement(
          props: Omit<ComponentProps<typeof Announcement>, 'release' | 'history'>,
        ) {
          return <Announcement release={bundledRelease} history={bundledHistory} {...props} />;
        },
    ),
  dialog(),
);
export const AppGuide = lazyComponent(
  () => import('./AppGuide').then((module) => module.AppGuide),
  dialog(),
);
export const HomeScreenGuide = lazyComponent(
  () => import('./HomeScreenGuide').then((module) => module.HomeScreenGuide),
  dialog(),
);
export const ImportHistoryPrompt = lazyComponent(
  () => import('./ImportHistoryPrompt').then((module) => module.ImportHistoryPrompt),
  panel,
);

// Rarely opened, and the largest: last.
export const AdminScreen = lazyComponent(
  () => import('./AdminScreen').then((module) => module.AdminScreen),
  screen,
);
export const VideoUpload = lazyComponent(
  () => import('./VideoUpload').then((module) => module.VideoUpload),
  screen,
);
export const WorkoutShareCard = lazyComponent(
  () => import('./WorkoutShareCard').then((module) => module.WorkoutShareCard),
  dialog(),
);
