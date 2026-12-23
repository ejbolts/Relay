import { onlineManager, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  reactionChoice,
  reactionEmoji,
  reactionPile,
  reactionTotal,
} from '../../../../frontend/src/friendFeedData';
import { pendingReactionLabel } from '../../../../frontend/src/pendingReactionQueue';
import type { WorkoutReactionKind, WorkoutReactions } from '../../../../frontend/src/types';
import { useUser } from '../../session/SessionProvider';
import { Button, errorMessage } from '../../ui/components';
import { haptics } from '../../ui/haptics';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { useTheme } from '../../ui/theme';
import { isToastAccountCurrent, toastAccount } from '../../ui/Toast';
import { Avatar } from './Avatar';
import { EmojiReactionSheet } from './EmojiReactionSheet';
import { socialIcons } from './icons';
import { queueReaction, usePendingReaction } from './pendingReactions';
import { ReactionPile, reactionPileWidth } from './ReactionPile';
import { connectionFailed, socialApi } from './socialApi';
import { showReactions, useReactionPeople } from './socialQueries';

/** The room before the pile and between it and the total. */
const PILE_START = 8;
const PILE_GAP = 5;

export interface ReactionControlOptions {
  workoutId: string;
  subject: string;
  reactions: WorkoutReactions;
  ownWorkout?: boolean;
  /** Controlled picker state, e.g. so Feed can dim sibling cards while picking. */
  picking?: boolean;
  onPickingChange?: (open: boolean) => void;
}

/** Shared state and mutation for reacting to a workout, used by ReactionBar and FeedCard. */
export function useReactionControl({
  workoutId,
  subject,
  reactions,
  ownWorkout = false,
  picking: controlledPicking,
  onPickingChange,
}: ReactionControlOptions) {
  const client = useQueryClient();
  const account = useUser().id;
  const [localPicking, setLocalPicking] = useState(false);
  const [people, setPeople] = useState(false);
  const picking = controlledPicking ?? localPicking;
  const setPicking = (next: boolean) => {
    if (controlledPicking === undefined) setLocalPicking(next);
    onPickingChange?.(next);
  };
  const total = reactionTotal(reactions.counts);
  const comments = reactions.comment_count ?? 0;
  // The reaction endpoints leave out the comment count, which hasn't changed.
  const show = (updated: WorkoutReactions) =>
    showReactions(client, workoutId, { comment_count: comments, ...updated });
  const pending = usePendingReaction(account, workoutId, show);
  const waiting = !ownWorkout && pending !== undefined;
  const selected = ownWorkout ? undefined : reactionChoice(reactions.yours);
  /** Your reaction as it looks now: one waiting to be sent, or the saved one. */
  const mine = waiting ? pending : (selected?.kind ?? null);
  const reactionCount = `${total} ${total === 1 ? 'reaction' : 'reactions'}`;
  const react = useMutation({
    /** Saves a reaction, or removes yours when `next` is null. */
    mutationFn: async (next: WorkoutReactionKind | null) => {
      const wait = () => {
        queueReaction(account, workoutId, next);
        return null;
      };
      if (!onlineManager.isOnline()) return wait();
      try {
        return next
          ? await socialApi.react(workoutId, next)
          : await socialApi.removeReaction(workoutId);
      } catch (reason) {
        if (connectionFailed(reason)) return wait();
        throw reason;
      }
    },
    // Offline, the choice still goes to the queue rather than waiting for a connection.
    networkMode: 'always',
    // The session the reaction started in: a late answer mustn't show in another account.
    onMutate: () => ({ account: toastAccount() }),
    onSuccess: (updated, _kind, context) => {
      if (!context || !isToastAccountCurrent(context.account)) return;
      if (updated) show(updated);
      setPicking(false);
    },
    onError: () => haptics.error(),
  });

  const reactLabel = waiting
    ? pendingReactionLabel(subject, pending)
    : selected
      ? `Your reaction to ${subject}: ${selected.label}. Change reaction`
      : `React to ${subject}`;

  return {
    picking,
    setPicking,
    people,
    setPeople,
    pile: reactionPile(reactions, mine),
    total,
    comments,
    waiting,
    mine,
    selected,
    reactionCount,
    react,
    reactLabel,
  };
}

export type ReactionControlState = ReturnType<typeof useReactionControl>;

/** The emoji sheet for reacting to a workout, as the web's EmojiReactionSheet. */
export function ReactionPicker({
  subject,
  yours,
  control,
}: {
  subject: string;
  yours: WorkoutReactionKind | null;
  control: ReactionControlState;
}) {
  const { react, setPicking } = control;
  return (
    <EmojiReactionSheet
      title={`React to ${subject}`}
      yours={yours}
      busy={react.isPending}
      error={react.error}
      onChoose={(next) => react.mutate(next)}
      onClose={() => setPicking(false)}
    />
  );
}

/**
 * The reaction and comment buttons, matching the web's WorkoutReactionControl: an outline face
 * until you react, everyone's emojis tucked in a pile with yours in front, and the total.
 */
export function ReactionActions({
  subject,
  ownWorkout = false,
  compact = false,
  control,
  onOpenComments,
  children,
}: {
  subject: string;
  ownWorkout?: boolean;
  /** Keeps to one line, for a card header. */
  compact?: boolean;
  control: ReactionControlState;
  onOpenComments?: () => void;
  children?: ReactNode;
}) {
  const { colors, type } = useTheme();
  const {
    picking,
    setPicking,
    setPeople,
    pile,
    total,
    comments,
    waiting,
    mine,
    selected,
    reactionCount,
    reactLabel,
  } = control;
  const [wasEmpty, setWasEmpty] = useState(false);
  if (pile.length === 0 && !wasEmpty) setWasEmpty(true);
  const [pressed, setPressed] = useState<'mine' | 'people' | null>(null);
  const pressing = (part: 'mine' | 'people') => ({
    onPressIn: () => setPressed(part),
    onPressOut: () => setPressed(null),
  });

  const reactProps = {
    accessibilityRole: 'button',
    accessibilityLabel: reactLabel,
    accessibilityState: { expanded: picking, disabled: waiting },
    disabled: waiting,
    onPress: () => {
      haptics.selection();
      setPicking(!picking);
    },
  } as const;
  const waitingIcon = waiting && <Icon name={socialIcons.waiting} size={13} color={colors.muted} />;

  // The pile stays put as you react, while the buttons laid over it change: yours is the way to
  // your reaction, and the total, or all of it until you react, to everyone's.
  const mineWidth = PILE_START + reactionPileWidth(pile.length) + PILE_GAP;
  const reactions = pile.length > 0 && (
    <View style={styles.reactions}>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.drawn}
      >
        <View
          style={(waiting && mine && styles.waiting) || (pressed && { opacity: 0.6 }) || undefined}
        >
          <ReactionPile reactions={pile} dropIn={wasEmpty} />
        </View>
        {mine && waitingIcon}
        {total > 0 && (
          <Text
            style={[
              type.footnote,
              type.number,
              styles.total,
              { color: selected ? colors.accentText : colors.secondary },
              pressed === 'people' && { opacity: 0.6 },
            ]}
          >
            {total}
          </Text>
        )}
      </View>
      {mine && (
        <Pressable
          {...reactProps}
          {...pressing('mine')}
          style={[styles.over, total > 0 ? { width: mineWidth } : { right: 0 }]}
        />
      )}
      {total > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View ${reactionCount} on ${subject}`}
          onPress={() => {
            haptics.tap();
            setPeople(true);
          }}
          {...pressing('people')}
          style={[styles.over, { right: 0 }, mine && { left: mineWidth }]}
        />
      )}
    </View>
  );

  return (
    <View style={[styles.row, compact && styles.compactRow]}>
      {children}
      {!ownWorkout && !mine && (
        <Pressable
          {...reactProps}
          style={({ pressed: held }) => [
            styles.iconButton,
            waiting && styles.waiting,
            held && { opacity: 0.6 },
          ]}
        >
          <Icon name={socialIcons.react} size={20} color={colors.secondary} />
          {waitingIcon}
        </Pressable>
      )}
      {reactions}
      {onOpenComments && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${comments} ${comments === 1 ? 'comment' : 'comments'} on ${subject}`}
          onPress={() => {
            haptics.tap();
            onOpenComments();
          }}
          style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.6 }]}
        >
          <Icon name={socialIcons.comment} size={19} color={colors.secondary} />
          {comments > 0 && (
            <Text
              style={[type.footnote, type.number, { color: colors.secondary, fontWeight: '600' }]}
            >
              {comments}
            </Text>
          )}
        </Pressable>
      )}
    </View>
  );
}

/**
 * A workout's reactions and comments: React (or your reaction), the total, which lists who
 * reacted, and Comments. Your own workout shows its total without a React button. A reaction
 * chosen offline waits on the phone and sends once Relay can be reached, as on the web.
 */
export function ReactionBar({
  workoutId,
  subject,
  reactions,
  ownWorkout = false,
  onOpenComments,
  onOpenPerson,
  focus,
  onFocusDone,
  children,
}: {
  workoutId: string;
  /** "Alex’s Push day", for screen readers. */
  subject: string;
  reactions: WorkoutReactions;
  ownWorkout?: boolean;
  /** Leave out where the comments are already on screen. */
  onOpenComments?: () => void;
  onOpenPerson: (person: { id: string; display_name: string }) => void;
  /** Opens who reacted with this person highlighted, for a notification about their reaction. */
  focus?: { personId?: string } | null;
  /** Closing the reactions `focus` opened. */
  onFocusDone?: () => void;
  /** More buttons for the row, such as Add photo on your own workout. */
  children?: ReactNode;
}) {
  const control = useReactionControl({ workoutId, subject, reactions, ownWorkout });
  return (
    <View style={styles.wrap}>
      <ReactionActions
        subject={subject}
        ownWorkout={ownWorkout}
        control={control}
        onOpenComments={onOpenComments}
      >
        {children}
      </ReactionActions>
      {control.picking && (
        <ReactionPicker subject={subject} yours={reactions.yours} control={control} />
      )}
      {(control.people || !!focus) && (
        <ReactionPeopleSheet
          workoutId={workoutId}
          highlightPersonId={control.people ? undefined : focus?.personId}
          onClose={() => {
            control.setPeople(false);
            onFocusDone?.();
          }}
          onOpenPerson={(person) => {
            control.setPeople(false);
            onFocusDone?.();
            onOpenPerson(person);
          }}
        />
      )}
    </View>
  );
}

/** Who reacted to a workout, and with what; a notification's person is highlighted. */
export function ReactionPeopleSheet({
  workoutId,
  highlightPersonId,
  onClose,
  onOpenPerson,
}: {
  workoutId: string;
  highlightPersonId?: string;
  onClose: () => void;
  onOpenPerson: (person: { id: string; display_name: string }) => void;
}) {
  const { colors, type, radius } = useTheme();
  const query = useReactionPeople(workoutId);
  const people = query.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <Sheet visible onClose={onClose} title="Reactions">
      {query.isPending ? (
        <ActivityIndicator accessibilityLabel="Loading reactions" color={colors.accentText} />
      ) : query.error ? (
        <Text accessibilityRole="alert" style={[type.callout, { color: colors.secondary }]}>
          {errorMessage(query.error)}
        </Text>
      ) : (
        <View>
          {people.map((person, index) => (
            <View
              key={person.id}
              style={
                index > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.line,
                }
              }
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open ${person.display_name}'s profile`}
                onPress={() => onOpenPerson(person)}
                style={({ pressed }) => [
                  styles.person,
                  person.id === highlightPersonId && {
                    backgroundColor: colors.accentSoft,
                    borderRadius: radius.lg,
                  },
                  pressed && { opacity: 0.6 },
                ]}
              >
                <Avatar person={person} size={36} />
                <Text style={[type.body, { color: colors.text, flex: 1 }]} numberOfLines={1}>
                  {person.display_name}
                </Text>
                <Text style={styles.emoji}>{reactionEmoji(person.reaction)}</Text>
              </Pressable>
            </View>
          ))}
          {query.hasNextPage && (
            <Button
              label={query.isFetchingNextPage ? 'Loading…' : 'Show more'}
              variant="secondary"
              loading={query.isFetchingNextPage}
              onPress={() => void query.fetchNextPage()}
              style={{ marginTop: 12 }}
            />
          )}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  compactRow: { flexWrap: 'nowrap', gap: 0 },
  iconButton: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  reactions: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  drawn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PILE_GAP,
    paddingLeft: PILE_START,
    paddingRight: 8,
  },
  total: { fontWeight: '700', minWidth: 20 },
  over: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  emoji: { fontSize: 18 },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  waiting: { opacity: 0.7 },
});
