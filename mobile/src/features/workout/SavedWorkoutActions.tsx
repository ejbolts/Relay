import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { borderImpactWarning, hasLoss, workoutLoss } from '../../../../frontend/src/borderImpact';
import type { TrackedWorkout, WorkoutBorderImpact } from '../../../../frontend/src/types';
import { apiGet } from '../../data/api';
import { Button } from '../../ui/components';
import { isToastAccountCurrent, toastAccount } from '../../ui/Toast';
import { useTheme } from '../../ui/theme';
import { usePendingWorkoutDeletions, useWorkoutDeletion } from '../training/workoutDeletion';
import { useWorkout } from './WorkoutProvider';

const icons = {
  edit: 'edit',
  resume: { sf: 'play.circle', md: 'play-circle-outline' },
} as const;

/**
 * What a saved workout offers, as on the web: edit it, resume it to log more (it saves over the
 * same workout), or delete it. `children` (such as Repeat) go between them and Delete.
 */
export function SavedWorkoutActions({
  workout,
  children,
}: {
  workout: TrackedWorkout;
  children?: ReactNode;
}) {
  const live = useWorkout();
  const router = useRouter();
  const deletion = useWorkoutDeletion();
  // Already deleted and waiting for its Undo to pass (a screen opened again meanwhile).
  const deleting = usePendingWorkoutDeletions().includes(workout.id);
  const { colors, type } = useTheme();
  const resumedHere = live.live?.resumedWorkoutId === workout.id;

  const [checking, setChecking] = useState(false);
  async function deleteWorkout() {
    if (checking || deleting) return;
    const account = toastAccount();
    const proceed = () => {
      if (isToastAccountCurrent(account) && deletion.request(workout)) router.back();
    };
    setChecking(true);
    try {
      const impact = await apiGet<WorkoutBorderImpact>(
        '/api/workouts/' + encodeURIComponent(workout.id) + '/border-impact',
      );
      if (!isToastAccountCurrent(account)) return;
      const loss = workoutLoss(impact);
      if (!hasLoss(loss)) {
        proceed();
        return;
      }
      Alert.alert(
        'Delete this workout?',
        [
          borderImpactWarning(loss),
          ...loss.borders.map((b) => b.name + (b.worn ? ' (wearing)' : '')),
          ...loss.badges.map((b) => b.name + (b.pinned ? ' (pinned)' : '')),
        ].join('\n'),
        [
          { text: 'Keep workout', style: 'cancel' },
          { text: 'Delete workout', style: 'destructive', onPress: proceed },
        ],
      );
    } catch {
      if (isToastAccountCurrent(account))
        Alert.alert('Could not check awards', 'Try again before deleting this workout.', [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Retry',
            onPress: () => {
              if (isToastAccountCurrent(account)) void deleteWorkout();
            },
          },
        ]);
    } finally {
      setChecking(false);
    }
  }

  return (
    <View style={styles.actions}>
      <View style={styles.row}>
        <Button
          label="Edit"
          accessibilityLabel={`Edit ${workout.name}`}
          icon={icons.edit}
          variant="secondary"
          // Waiting on its Undo, it is about to be deleted: a change now would be deleted with it.
          disabled={deleting}
          onPress={() =>
            router.push({ pathname: '/edit-workout/[id]', params: { id: workout.id } })
          }
          style={{ flex: 1 }}
        />
        <Button
          label={resumedHere ? 'Open' : 'Resume'}
          accessibilityLabel={resumedHere ? 'Open the resumed workout' : `Resume ${workout.name}`}
          icon={icons.resume}
          variant="secondary"
          disabled={deleting}
          onPress={() => live.resume(workout)}
          style={{ flex: 1 }}
        />
      </View>
      {children}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: deleting || checking }}
        disabled={deleting || checking}
        onPress={deleteWorkout}
        style={({ pressed }) => [styles.delete, pressed && { opacity: 0.6 }]}
      >
        <Text style={[type.callout, { color: colors.danger, fontWeight: '600' }]}>
          {checking ? 'Checking awards\u2026' : deleting ? 'Deleted' : 'Delete workout'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  delete: { alignItems: 'center', paddingVertical: 12 },
});
