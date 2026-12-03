import { StyleSheet, Text, View } from 'react-native';
import { trainedWithFaces, trainedWithLabel } from '../../../../frontend/src/trainTogether';
import type { TrackedWorkout } from '../../../../frontend/src/types';
import * as sessionModule from '../../session/SessionProvider';
import { useTheme } from '../../ui/theme';
import { PartnerAvatar } from './PartnerAvatar';

// Screen tests often mock the session module with only the hooks they need, as the toast notes.
type Status = NonNullable<ReturnType<typeof sessionModule.useOptionalSession>>['status'];
const useStatus: () => Status | undefined =
  typeof sessionModule.useOptionalSession === 'function'
    ? () => sessionModule.useOptionalSession()?.status
    : () => undefined;

/**
 * "with Sam" on a saved workout trained together: up to three overlapping avatars and the
 * label. A partner the viewer may not see is counted, not named. Nothing for a workout trained
 * alone, or from a server that doesn't say.
 */
export function TrainedWithPill({
  workout,
}: {
  workout: Pick<TrackedWorkout, 'trained_with' | 'trained_with_count'>;
}) {
  const { colors } = useTheme();
  const status = useStatus();
  const viewerId = status?.kind === 'signed-in' ? status.user.id : null;
  const label = trainedWithLabel(workout.trained_with, workout.trained_with_count, viewerId);
  if (!label) return null;
  const faces = (workout.trained_with ?? []).slice(0, 3);
  return (
    <View
      accessibilityLabel={`Trained ${label}`}
      style={[styles.pill, { backgroundColor: colors.surface2, borderColor: colors.line }]}
    >
      {faces.length > 0 && (
        <View style={styles.faces}>
          {faces.map((person, index) => (
            <View
              key={person.user_id}
              style={[
                styles.face,
                { marginLeft: index ? -5 : 0, borderColor: colors.surface2, zIndex: 3 - index },
              ]}
            >
              <PartnerAvatar member={person} size={18} />
            </View>
          ))}
        </View>
      )}
      <Text style={[styles.text, { color: colors.secondary }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const FACE = 24;

/**
 * Just the faces of who a workout was trained with, for Social feed cards: up to three plain
 * profile pictures overlapping, and "+2" for anyone the viewer can't see. Read out as "Trained
 * with Maya". Nothing for a workout trained alone.
 */
export function TrainedWithFaces({
  workout,
}: {
  workout: Pick<TrackedWorkout, 'trained_with' | 'trained_with_count'>;
}) {
  const { colors } = useTheme();
  const status = useStatus();
  const viewerId = status?.kind === 'signed-in' ? status.user.id : null;
  const faces = trainedWithFaces(workout.trained_with, workout.trained_with_count, viewerId);
  if (!faces) return null;
  // Overlapping faces stay apart with a cut-out in the card's colour.
  const ring = (index: number) =>
    index ? { marginLeft: -8, borderWidth: 2, borderColor: colors.surface } : null;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={faces.label}
      style={styles.faceRow}
    >
      {faces.people.map((person, index) => (
        <View key={person.user_id} style={[styles.faceSlot, ring(index)]}>
          <PartnerAvatar member={person} size={FACE} />
        </View>
      ))}
      {faces.more > 0 && (
        <View style={[styles.faceSlot, ring(faces.people.length)]}>
          <View style={[styles.more, { backgroundColor: colors.surface2 }]}>
            <Text style={[styles.moreText, { color: colors.secondary }]}>+{faces.more}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  faceRow: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center' },
  faceSlot: { borderRadius: 999, overflow: 'hidden' },
  more: {
    width: FACE,
    height: FACE,
    borderRadius: FACE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: { fontSize: 10, fontWeight: '700' },
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingLeft: 3,
    paddingRight: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '100%',
  },
  faces: { flexDirection: 'row' },
  face: { borderWidth: 1.5, borderRadius: 999 },
  text: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
});
