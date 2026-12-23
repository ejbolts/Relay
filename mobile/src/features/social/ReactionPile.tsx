import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text } from 'react-native';
import {
  drawnReactionPile,
  reactionsLeaving,
  type PiledReaction,
  type ReactionChoice,
} from '../../../../frontend/src/friendFeedData';
import { useTheme } from '../../ui/theme';
import { useReduceMotion } from '../settings/devicePreferences';

/** An emoji's own room, and how far along the next one behind it sits. */
const SIZE = 25;
const STEP = 15;
/** The web's timings: an emoji drops in with a small bounce, and lifts away faster. */
const DROP_MS = 360;
const LEAVE_MS = 200;
const BOUNCE = Easing.bezier(0.2, 1.5, 0.4, 1);

export function reactionPileWidth(count: number) {
  return count > 0 ? SIZE + (count - 1) * STEP : 0;
}

/**
 * Reactions tucked behind one another in a row, the first in front, as the web's ReactionPile.
 * One that joins drops in and the rest slide along; one that leaves lifts away. Decorative: the
 * buttons over it say what it shows.
 */
export function ReactionPile({
  reactions,
  dropIn = false,
}: {
  reactions: readonly ReactionChoice[];
  /** Whether the pile itself has just appeared, so its first emoji drops in too. */
  dropIn?: boolean;
}) {
  const reduced = useReduceMotion();
  const key = reactions.map((item) => item.kind).join(' ');
  // Still until the pile changes, so a feed opens with its reactions at rest.
  const [changed, setChanged] = useState(dropIn);
  const [shown, setShown] = useState({ key, reactions });
  const [leaving, setLeaving] = useState<PiledReaction[]>([]);
  if (shown.key !== key) {
    setShown({ key, reactions });
    setChanged(true);
    setLeaving(reduced ? [] : reactionsLeaving(shown.reactions, reactions, leaving));
  }
  useEffect(() => {
    if (leaving.length === 0) return;
    const timer = setTimeout(() => setLeaving([]), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  const moves = !reduced && changed;
  const target = reactionPileWidth(reactions.length);
  const [width] = useState(() => new Animated.Value(target));
  useEffect(() => {
    if (!moves) {
      width.setValue(target);
      return;
    }
    const slide = Animated.timing(width, {
      toValue: target,
      duration: 260,
      easing: Easing.bezier(0.2, 0.8, 0.2, 1),
      useNativeDriver: false,
    });
    slide.start();
    return () => slide.stop();
  }, [width, target, moves]);

  return (
    <Animated.View testID="reaction-pile" style={{ width, height: SIZE }}>
      {drawnReactionPile(reactions, leaving).map((item) => (
        <PiledEmoji key={item.kind} item={item} moves={moves} />
      ))}
    </Animated.View>
  );
}

function PiledEmoji({ item, moves }: { item: PiledReaction; moves: boolean }) {
  const { colors } = useTheme();
  const x = item.place * STEP;
  const [along] = useState(() => new Animated.Value(x));
  const [landed] = useState(() => new Animated.Value(moves ? 0 : 1));
  useEffect(() => {
    if (!moves) {
      along.setValue(x);
      return;
    }
    const slide = Animated.timing(along, {
      toValue: x,
      duration: 320,
      easing: BOUNCE,
      useNativeDriver: true,
    });
    slide.start();
    return () => slide.stop();
  }, [along, x, moves]);
  useEffect(() => {
    if (!moves) {
      landed.setValue(1);
      return;
    }
    const move = Animated.timing(landed, {
      toValue: item.leaving ? 0 : 1,
      duration: item.leaving ? LEAVE_MS : DROP_MS,
      easing: item.leaving ? Easing.in(Easing.ease) : BOUNCE,
      useNativeDriver: true,
    });
    move.start();
    return () => move.stop();
  }, [landed, item.leaving, moves]);
  return (
    <Animated.View
      testID="piled-emoji"
      style={[
        styles.emoji,
        {
          // A disc in the card's colour cuts each emoji out from the one behind it.
          backgroundColor: colors.surface,
          zIndex: 9 - item.place,
          opacity: landed.interpolate({
            inputRange: [0, 0.4],
            outputRange: [0, 1],
            extrapolate: 'clamp',
          }),
          transform: [
            { translateX: along },
            { translateY: landed.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) },
            { scale: landed.interpolate({ inputRange: [0, 1], outputRange: [1.5, 1] }) },
          ],
        },
      ]}
    >
      <Text allowFontScaling={false} style={styles.glyph}>
        {item.emoji}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  emoji: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: { fontSize: 18, lineHeight: 23, textAlign: 'center' },
});
