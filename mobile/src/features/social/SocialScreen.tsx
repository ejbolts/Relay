import { useIsFocused } from 'expo-router';
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { relayUnreachable } from '../../data/api';
import { OFFLINE_MESSAGE, waitingForNetwork } from '../../data/offline';
import type { FriendActivity, TimelineItem } from '../../../../frontend/src/types';
import { profileBadgeText } from '../../../../frontend/src/profileButton';
import { localDate } from '../../../../frontend/src/utils';
import { workoutFocusStep } from '../../../../frontend/src/workoutFocusRequest';
import { expireConfirmedSharedImages } from '../../data/sharedImages';
import { useUser } from '../../session/SessionProvider';
import { AccountHeaderActions } from '../../ui/AccountHeaderActions';
import {
  Button,
  EmptyState,
  ErrorState,
  errorMessage,
  ListScreen,
  Loading,
} from '../../ui/components';
import { Segmented } from '../../ui/controls';
import { useTheme } from '../../ui/theme';
import { CheckInSyncCard } from '../body/BodyNotices';
import { CommentsSheet } from './Comments';
import { FeedCard } from './FeedCard';
import { FriendQrSheet } from './FriendQrSheet';
import { FriendsRail } from './FriendsRail';
import { BlockedGroup, FriendsSection } from './FriendsSection';
import { socialIcons } from './icons';
import { useSocialNavigation } from './navigation';
import { NotificationsBell } from './NotificationsBell';
import { SharingLocked } from './parts';
import { usePrefetchFriendProfiles } from './profilePrefetch';
import { ReactionPeopleSheet } from './ReactionBar';
import { sharingRequired } from './socialApi';
import { useFriendConnections, useTimeline } from './socialQueries';
import {
  clearWorkoutFocus,
  dismissWorkoutFocus,
  onWorkoutFocusRequested,
  showWorkoutFocus,
  useShownWorkoutFocus,
  useWorkoutFocus,
  type WorkoutFocus,
} from './workoutFocus';

type Section = 'feed' | 'friends';

const NO_ITEMS: TimelineItem[] = [];

/**
 * Social, as the web's: the Feed of your and your friends' workouts, and Friends, with requests,
 * search, suggestions and blocks. The notifications bell, your profile and Settings sit in the
 * header, matching every other tab. A workout opened from a notification is revealed in the feed.
 */
export function SocialScreen() {
  const { colors } = useTheme();
  const user = useUser();
  const nav = useSocialNavigation();
  const focused = useIsFocused();
  const [section, setSection] = useState<Section>('feed');
  const [qrOpen, setQrOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const friends = useFriendConnections();
  const timeline = useTimeline();
  const connections = friends.data;
  const locked =
    !!connections?.locked || sharingRequired(friends.error) || sharingRequired(timeline.error);
  const requests = connections?.requests.length ?? 0;
  const count = connections?.friends.length;
  const list = useRef<FlatList<TimelineItem>>(null);
  const showFeed = section === 'feed' && !locked;
  const feedItems = showFeed ? (timeline.data ?? NO_ITEMS) : NO_ITEMS;
  const reveal = useFeedReveal(list, feedItems);
  const shown = useShownWorkoutFocus();
  const today = localDate();
  // The card whose emoji picker is open sits above its neighbours; the others dim.
  const [pickingId, setPickingId] = useState<string | null>(null);
  const onPicking = useCallback(
    (workoutId: string, open: boolean) =>
      setPickingId((current) => (open ? workoutId : current === workoutId ? null : current)),
    [],
  );
  // The first card with photos near the top loads its photo first; those far down wait.
  const firstPhotoCard = feedItems.slice(0, 3).findIndex((item) => item.workout.photos?.length);
  const renderItem = useCallback(
    ({ item, index }: { item: TimelineItem; index: number }) => (
      <FeedRow
        item={item}
        today={today}
        picking={pickingId === item.workout.id}
        dimmed={pickingId !== null && pickingId !== item.workout.id}
        photoPriority={index === firstPhotoCard ? 'high' : index < 4 ? 'normal' : 'low'}
        onPicking={onPicking}
      />
    ),
    [today, pickingId, onPicking, firstPhotoCard],
  );

  // A workout opened from a notification is shown in the feed.
  useEffect(() => onWorkoutFocusRequested(() => setSection('feed')), []);
  useFeedFocus({
    items: timeline.data,
    hasMore: timeline.hasNextPage,
    loadingMore: timeline.isFetchingNextPage,
    loadMore: timeline.fetchNextPage,
    locked,
    active: focused,
    onReveal: reveal.reveal,
  });
  usePrefetchFriendProfiles(connections?.friends ?? null, focused && section === 'feed' && !locked);

  async function refresh() {
    setRefreshing(true);
    expireConfirmedSharedImages();
    try {
      await Promise.all([friends.refetch(), timeline.refetch()]);
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <PickingContext value={pickingId}>
      <ListScreen
        title="Social"
        eyebrow={count === undefined ? undefined : `${count} ${count === 1 ? 'friend' : 'friends'}`}
        refreshing={refreshing}
        onRefresh={() => void refresh()}
        listRef={list}
        actions={
          <AccountHeaderActions
            notifications={<NotificationsBell />}
            // As the web's Social header: the Friends segment carries the request count.
            profile={{ user, onPress: () => nav.openProfile(user) }}
          />
        }
        data={feedItems}
        keyExtractor={feedKey}
        renderItem={renderItem}
        extraData={pickingId}
        CellRendererComponent={FeedCell}
        onScrollToIndexFailed={reveal.onScrollToIndexFailed}
        header={
          <>
            <CheckInSyncCard />
            <View style={styles.segmentWrap}>
              <Segmented
                accessibilityLabel={
                  requests > 0
                    ? `Social sections, ${requests} friend ${requests === 1 ? 'request' : 'requests'}`
                    : 'Social sections'
                }
                values={['Feed', 'Friends']}
                selectedIndex={section === 'feed' ? 0 : 1}
                onChange={(index) => setSection(index === 0 ? 'feed' : 'friends')}
              />
              {requests > 0 && (
                <View
                  pointerEvents="none"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={[
                    styles.requestBadge,
                    { backgroundColor: colors.dangerFill, borderColor: colors.page },
                  ]}
                >
                  <Text style={styles.requestBadgeText}>{profileBadgeText(requests)}</Text>
                </View>
              )}
            </View>
            {locked ? (
              <>
                <SharingLocked onChooseSharing={nav.openSharing} />
                {section === 'friends' && !!connections?.blocked.length && (
                  <BlockedGroup blocked={connections.blocked} />
                )}
              </>
            ) : section === 'feed' ? (
              <FeedTop
                items={timeline.data}
                friends={connections?.friends ?? null}
                today={today}
                pending={timeline.isPending}
                offline={waitingForNetwork(timeline)}
                error={timeline.error}
                onRetry={() => void timeline.refetch()}
                onFindFriends={() => setSection('friends')}
              />
            ) : connections ? (
              <FriendsSection connections={connections} onOpenQr={() => setQrOpen(true)} />
            ) : friends.error || waitingForNetwork(friends) ? (
              <ErrorState
                message={friends.error ? errorMessage(friends.error) : OFFLINE_MESSAGE}
                onRetry={() => void friends.refetch()}
              />
            ) : (
              <Loading label="Loading your friends" />
            )}
          </>
        }
        footer={
          feedItems.length > 0 && (timeline.error || timeline.hasNextPage) ? (
            <FeedEnd
              error={timeline.error}
              pageError={timeline.isFetchNextPageError}
              hasMore={timeline.hasNextPage}
              loadingMore={timeline.isFetchingNextPage}
              onLoadMore={() => void timeline.fetchNextPage()}
            />
          ) : null
        }
      />
      <FriendQrSheet
        visible={qrOpen}
        onClose={() => setQrOpen(false)}
        onChooseSharing={nav.openSharing}
        onScanned={nav.openInvite}
      />
      {shown?.mode === 'detached' && shown.panel === 'people' && (
        <ReactionPeopleSheet
          workoutId={shown.workoutId}
          highlightPersonId={shown.personId}
          onClose={() => dismissWorkoutFocus(shown.key)}
          onOpenPerson={(person) => {
            dismissWorkoutFocus(shown.key);
            nav.openProfile(person);
          }}
        />
      )}
      {shown?.mode === 'detached' && shown.panel === 'comments' && (
        <CommentsSheet
          workoutId={shown.workoutId}
          title={shown.workoutName}
          highlightId={shown.commentId}
          onClose={() => dismissWorkoutFocus(shown.key)}
          onOpenPerson={(person) => {
            dismissWorkoutFocus(shown.key);
            nav.openProfile(person);
          }}
        />
      )}
    </PickingContext>
  );
}

const feedKey = (item: TimelineItem) => item.workout.id;

const PickingContext = createContext<string | null>(null);

/** A feed row's cell: the one whose emoji picker is open is drawn over the rows below it. */
function FeedCell({
  item,
  style,
  onLayout,
  onFocusCapture,
  children,
}: {
  item: TimelineItem;
  style?: StyleProp<ViewStyle>;
  onLayout?: ViewProps['onLayout'];
  onFocusCapture?: ViewProps['onFocusCapture'];
  children?: ReactNode;
}) {
  const pickingId = useContext(PickingContext);
  return (
    <View
      style={[style, pickingId === item.workout.id && styles.raised]}
      onLayout={onLayout}
      onFocusCapture={onFocusCapture}
    >
      {children}
    </View>
  );
}

/** A feed card that only redraws when its own workout, or whether it is picking, changes. */
const FeedRow = memo(function FeedRow({
  item,
  today,
  picking,
  dimmed,
  photoPriority,
  onPicking,
}: {
  item: TimelineItem;
  today: string;
  picking: boolean;
  dimmed: boolean;
  photoPriority: 'high' | 'normal' | 'low';
  onPicking: (workoutId: string, open: boolean) => void;
}) {
  const workoutId = item.workout.id;
  const onPickingChange = useCallback(
    (open: boolean) => onPicking(workoutId, open),
    [onPicking, workoutId],
  );
  return (
    <FeedCard
      item={item}
      today={today}
      picking={picking}
      dimmed={dimmed}
      photoPriority={photoPriority}
      onPickingChange={onPickingChange}
    />
  );
});

/**
 * Finds a workout opened from a notification in the feed, loading older pages as the web does,
 * then reveals its card or, when it's further back, opens its reactions or comments on their own.
 */
function useFeedFocus({
  items,
  hasMore,
  loadingMore,
  loadMore,
  locked,
  active,
  onReveal,
}: {
  items: TimelineItem[] | undefined;
  hasMore: boolean;
  loadingMore: boolean;
  loadMore: () => unknown;
  locked: boolean;
  active: boolean;
  onReveal: (focus: WorkoutFocus, item: TimelineItem) => void;
}) {
  const focus = useWorkoutFocus();
  const searched = useRef({ key: 0, pages: 0 });
  useEffect(() => {
    if (!focus || !active) return;
    if (locked) return clearWorkoutFocus(focus.key);
    if (!items || loadingMore) return;
    if (searched.current.key !== focus.key) searched.current = { key: focus.key, pages: 0 };
    const step = workoutFocusStep(focus, {
      workoutIds: items.map((item) => item.workout.id),
      hasMore,
      pagesSearched: searched.current.pages,
    });
    if (step === 'load-more') {
      searched.current.pages += 1;
      void loadMore();
      return;
    }
    clearWorkoutFocus(focus.key);
    const item = items.find((entry) => entry.workout.id === focus.workoutId);
    if (step === 'reveal' && item) onReveal(focus, item);
    else showWorkoutFocus(focus, 'detached');
  }, [focus, active, locked, items, hasMore, loadingMore, loadMore, onReveal]);
}

/**
 * Scrolls the feed to a revealed card and opens what the notification is about: its reactions on
 * the card, or its comments on the workout's own screen.
 */
function useFeedReveal(
  list: RefObject<FlatList<TimelineItem> | null>,
  items: readonly TimelineItem[],
) {
  const nav = useSocialNavigation();
  const top = useSafeAreaInsets().top;
  const itemsRef = useRef(items);
  useLayoutEffect(() => {
    itemsRef.current = items;
  });
  const retried = useRef<number | null>(null);
  // Clear of the status bar, which Android draws over the page.
  const scrollToIndex = useCallback(
    (index: number) => list.current?.scrollToIndex({ index, viewOffset: top + 16, animated: true }),
    [list, top],
  );
  const reveal = useCallback(
    (focus: WorkoutFocus, item: TimelineItem) => {
      const index = itemsRef.current.findIndex((entry) => entry.workout.id === focus.workoutId);
      retried.current = null;
      if (index >= 0) scrollToIndex(index);
      showWorkoutFocus(focus, 'reveal');
      if (focus.panel === 'comments')
        nav.openWorkout({
          id: item.workout.id,
          memberId: item.member.id,
          date: item.workout.workout_date,
          comments: true,
          commentId: focus.commentId,
        });
    },
    [nav, scrollToIndex],
  );
  // A card not drawn yet has no measured place: go near it, then try again once it is drawn.
  const onScrollToIndexFailed = useCallback(
    ({ index, averageItemLength }: { index: number; averageItemLength: number }) => {
      list.current?.scrollToOffset({ offset: averageItemLength * index, animated: false });
      if (retried.current === index) return;
      retried.current = index;
      setTimeout(() => scrollToIndex(index), 100);
    },
    [list, scrollToIndex],
  );
  return { reveal, onScrollToIndexFailed };
}

/** Above the feed's cards: friends' activity, or why there are no cards to show. */
function FeedTop({
  items,
  friends,
  today,
  pending,
  offline,
  error,
  onRetry,
  onFindFriends,
}: {
  items: TimelineItem[] | undefined;
  friends: FriendActivity[] | null;
  today: string;
  pending: boolean;
  /** Offline with no saved feed: nothing will load until the phone is back online. */
  offline: boolean;
  error: Error | null;
  onRetry: () => void;
  onFindFriends: () => void;
}) {
  const nav = useSocialNavigation();
  if (!items) {
    return offline ? (
      <ErrorState message={OFFLINE_MESSAGE} onRetry={onRetry} />
    ) : pending ? (
      <Loading label="Loading the feed" />
    ) : (
      <ErrorState message={errorMessage(error)} onRetry={onRetry} />
    );
  }
  return (
    <>
      <FriendsRail friends={friends ?? []} today={today} onOpenFriend={nav.openProfile} />
      {items.length === 0 && (
        <EmptyState
          icon={socialIcons.people}
          title={
            friends && friends.length > 0
              ? 'No workouts here yet. Sessions you and your friends log appear in this feed.'
              : 'Add friends to see their workouts and photos here.'
          }
          action={
            friends?.length === 0
              ? { label: 'Find friends', icon: 'search', onPress: onFindFriends }
              : undefined
          }
        />
      )}
    </>
  );
}

/** Below the feed's cards: a failed refresh, and older workouts. */
function FeedEnd({
  error,
  pageError,
  hasMore,
  loadingMore,
  onLoadMore,
}: {
  error: Error | null;
  /** Loading older workouts failed, rather than refreshing the newest. */
  pageError: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
}) {
  const { colors, type } = useTheme();
  // A refresh that could not reach Relay keeps the saved feed on screen without an error: the
  // offline notice already says so. A failed "Show older workouts" and Relay's refusals still show.
  const shownError = error && (pageError || !relayUnreachable(error)) ? error : null;
  if (!shownError && !hasMore) return null;
  return (
    <>
      {shownError && (
        <Text accessibilityRole="alert" style={[type.callout, { color: colors.danger }]}>
          {errorMessage(shownError)}
        </Text>
      )}
      {hasMore && (
        <Button
          label={loadingMore ? 'Loading…' : 'Show older workouts'}
          variant="secondary"
          loading={loadingMore}
          onPress={onLoadMore}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  segmentWrap: { position: 'relative' },
  raised: { zIndex: 10 },
  requestBadge: {
    position: 'absolute',
    top: -6,
    right: 6,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
});
