import type { ReactNode } from 'react';
import type { CollectionPlace } from './ProfileBorderPicker';
import { SharedProfileScreen, type SharedWorkoutListProps } from './SharedProfiles';
import { useSettingsPageJump } from './settingsNavigationContext';
import type { TrackedWorkout } from './types';
import { useUserSession } from './userContext';

export function ProfileScreen({
  onOpenSplits,
  dataRevision = null,
  workouts,
  active,
  preloadReady = true,
  renderWorkouts,
  onChooseSharing,
  openCollection = null,
  onCollectionClosed,
}: {
  onOpenSplits?: (routineId?: string) => void;
  dataRevision?: string | null;
  /** The account's loaded workouts, or null until they are. */
  workouts: TrackedWorkout[] | null;
  active: boolean;
  /** False while Home's own data is still loading, so the hidden profile waits its turn. */
  preloadReady?: boolean;
  renderWorkouts: (props: SharedWorkoutListProps) => ReactNode;
  onChooseSharing: () => void;
  /** Opens the Collection there, as a link from elsewhere in the app asks. */
  openCollection?: CollectionPlace | null;
  onCollectionClosed?: () => void;
}) {
  const { user, updateUser } = useUserSession();
  useSettingsPageJump('profile', active);
  if (!user) return null;

  return (
    <div className="profile-screen" data-settings-page="profile">
      <SharedProfileScreen
        onOpenSplits={onOpenSplits}
        dataRevision={dataRevision}
        active={active}
        preloadReady={preloadReady}
        profileId={user.id}
        ownProfile={{ user, workouts, onSaved: updateUser, openCollection, onCollectionClosed }}
        onChooseSharing={onChooseSharing}
        renderWorkouts={renderWorkouts}
      />
    </div>
  );
}
