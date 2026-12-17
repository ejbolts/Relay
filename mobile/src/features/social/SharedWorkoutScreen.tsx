import { useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useContext, useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  feedStats,
  friendSession,
  loggedTime,
  relativeDay,
} from '../../../../frontend/src/friendFeedData';
import { recordCountsByWorkout } from '../../../../frontend/src/trainingSummary';
import { localDate } from '../../../../frontend/src/utils';
import { useWeightUnit } from '../../data/queries';
import { Card, CardHeader, ErrorState, errorMessage, Loading } from '../../ui/components';
import { Icon } from '../../ui/Icon';
import { pushedScreenOptions } from '../../ui/navigation';
import { useTheme } from '../../ui/theme';
import { machineWorkoutsRoute } from '../training/MachinePhotos';
import { WorkoutDetails } from '../training/WorkoutCard';
import { Avatar } from './Avatar';
import { CommentComposer, CommentList, useCommentThread } from './Comments';
import { useLinkedScroll } from './linkedScroll';
import { useSocialNavigation } from './navigation';
import { ReactionBar } from './ReactionBar';
import { useScrollToComment } from './scrollToComment';
import { cachedMember, useSharedProfile, useSharedWorkout } from './socialQueries';
import { WorkoutPhotoActions } from './WorkoutPhotoActions';
import { WorkoutPhotos } from './WorkoutPhotos';
import { TrainedWithPill } from '../train/TrainedWithPill';

/**
 * A shared workout opened from the feed or Home: who logged it, its summary, exercises and sets,
 * then its reactions and comments, with a composer kept above the keyboard.
 */
export function SharedWorkoutScreen({
  workoutId,
  memberId,
  date,
  showComments = false,
  highlightCommentId,
  highlightMovementId,
}: {
  workoutId: string;
  memberId: string;
  date: string;
  showComments?: boolean;
  /** A comment opened from a notification. */
  highlightCommentId?: string;
  /** An exercise tapped on its feed card: scrolled to and outlined. */
  highlightMovementId?: string;
}) {
  const { colors, space, type } = useTheme();
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const nav = useSocialNavigation();
  const unit = useWeightUnit();
  const client = useQueryClient();
  const query = useSharedWorkout(workoutId, memberId, date);
  // Who logged it shows at once from the feed, Home's card or the friends list, until their
  // profile arrives.
  const [listed] = useState(() => cachedMember(client, memberId));
  const member = useSharedProfile(memberId).data ?? listed;
  const data = query.data;
  const thread = useCommentThread(workoutId, data?.reactions ?? null);
  // Keeps a tapped exercise in view while the photos and comments around it load.
  const {
    scrollRef: scroll,
    targetRef,
    reveal,
    onScrollBeginDrag,
    onContentSizeChange,
    onLayout,
  } = useLinkedScroll();
  const composer = useRef<ComponentRef<typeof TextInput>>(null);
  const toComment = useScrollToComment({
    enabled: showComments,
    commentId: highlightCommentId,
    scroll,
  });
  const header = <Stack.Screen options={pushedScreenOptions(colors, 'Workout')} />;

  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.page }}>
        {header}
        {query.error ? (
          <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
        ) : (
          <Loading label="Loading workout" />
        )}
      </View>
    );
  }

  const { workout, reactions } = data;
  const comments = reactions.comment_count ?? 0;
  const session = friendSession(workout);
  const own = memberId === nav.me;
  const name = own ? 'You' : (member?.display_name ?? '');
  const subject = `${own ? 'Your' : `${member?.display_name ?? ''}’s`} ${workout.name}`;
  const records = data.records.length
    ? (recordCountsByWorkout(data.records).get(workout.id) ?? 0)
    : (data.recordCount ?? 0);
  const stats = feedStats(workout, unit);
  const when = [relativeDay(workout.workout_date, localDate()), loggedTime(workout.created_at)]
    .filter(Boolean)
    .join(' · ');

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.page }}
      // iOS pads by the keyboard, offset by the native header above. Android resizes the window
      // for the keyboard itself, so adding height or padding there pushed the composer off screen.
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 0}
    >
      {header}
      <ScrollView
        ref={scroll}
        onScrollBeginDrag={onScrollBeginDrag}
        onContentSizeChange={onContentSizeChange}
        onLayout={onLayout}
        contentContainerStyle={{
          padding: space.gutter,
          gap: space.stack,
          paddingBottom: space.xl,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Card>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={own ? 'Open your profile' : `Open ${name}’s profile`}
            // Their profile opens at this workout in its history, as the web's session links do.
            onPress={() => nav.openProfileAt({ id: memberId }, workout)}
            style={({ pressed }) => [styles.person, pressed && { opacity: 0.6 }]}
          >
            {member && <Avatar person={member} size={42} />}
            <View style={{ flex: 1, gap: 1 }}>
              <Text style={[type.callout, { color: colors.text, fontWeight: '600' }]}>{name}</Text>
              <Text style={[type.footnote, { color: colors.muted }]}>{when}</Text>
            </View>
            <Icon name="chevronRight" size={14} color={colors.muted} />
          </Pressable>
          <View style={{ gap: 4 }}>
            <Text accessibilityRole="header" style={[type.title, { color: colors.text }]}>
              {session.name}
            </Text>
            {/* Train together: who it was trained with. */}
            <TrainedWithPill workout={workout} />
            {(stats.length > 0 || records > 0) && (
              <View style={styles.statsRow}>
                {stats.length > 0 && (
                  <Text style={[type.callout, type.number, { color: colors.secondary }]}>
                    {stats.join(' · ')}
                  </Text>
                )}
                {stats.length > 0 && records > 0 && (
                  <Text style={[type.callout, { color: colors.muted }]}>·</Text>
                )}
                {records > 0 && (
                  <View style={styles.records}>
                    <Icon name="trophy" size={14} color={colors.gold} />
                    <Text style={[type.callout, { color: colors.gold, fontWeight: '700' }]}>
                      {records} {records === 1 ? 'PR' : 'PRs'}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>
          {own ? (
            <WorkoutPhotoActions
              workoutId={workout.id}
              photos={workout.photos ?? []}
              subject={subject}
              inset={(space.gutter + space.lg) * 2}
            />
          ) : (
            <WorkoutPhotos
              photos={workout.photos ?? []}
              subject={subject}
              inset={(space.gutter + space.lg) * 2}
              full
            />
          )}
          <ReactionBar
            workoutId={workout.id}
            subject={subject}
            reactions={reactions}
            ownWorkout={own}
            onOpenPerson={nav.openProfile}
          />
        </Card>
        {workout.movements.length > 0 && (
          <Card>
            <WorkoutDetails
              workout={workout}
              personalRecords={data.records}
              bodyweight={null}
              unit={unit}
              highlightMovementId={highlightMovementId}
              linkedRef={targetRef}
              onLinkedLayout={reveal}
              onFilterMachine={(filter) =>
                own
                  ? router.push(machineWorkoutsRoute(filter), { withAnchor: true })
                  : nav.openProfileMachine({ id: memberId }, filter.photo.id)
              }
            />
          </Card>
        )}
        <View testID="comments-box" onLayout={toComment.onBox}>
          <Card style={{ gap: space.md }}>
            <CardHeader title="Comments" detail={comments > 0 ? `${comments}` : undefined} />
            <View testID="comments-list" onLayout={toComment.onList}>
              <CommentList
                thread={thread}
                highlightId={highlightCommentId}
                onTarget={toComment.onTarget}
                onOpenPerson={nav.openProfile}
                onCompose={() => composer.current?.focus()}
              />
            </View>
          </Card>
        </View>
      </ScrollView>
      <View
        style={[
          styles.composer,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.line,
            paddingBottom: Math.max(insets.bottom, space.sm),
          },
        ]}
      >
        <CommentComposer thread={thread} ref={composer} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  records: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  composer: {
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
