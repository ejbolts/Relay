import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useReduceMotion } from '../features/settings/devicePreferences';

/** The web's fold for cards and sections (`useCollapseAnimation`): 340 ms on an iOS curve. */
export const COLLAPSE_DURATION = 340;
const COLLAPSE_EASING = Easing.bezier(0.32, 0.72, 0, 1);

/**
 * Content that slides open and shut, pushing what follows along, instead of appearing at once.
 * It is mounted while open or closing. While it moves, its natural height is measured off to one
 * side and the visible box grows or shrinks to it; at rest the box takes the content's own
 * height, so a note that grows while open never waits a frame for room.
 *
 * Pass `progress` (0 shut, 1 open) to drive something else with the same motion, such as a
 * chevron.
 */
export function Collapsible({
  open,
  progress: shared,
  style,
  children,
}: {
  open: boolean;
  progress?: Animated.Value;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduced = useReduceMotion();
  const [own] = useState(() => new Animated.Value(open ? 1 : 0));
  const progress = shared ?? own;
  const [target, setTarget] = useState(open);
  const [mounted, setMounted] = useState(open);
  const [moving, setMoving] = useState(false);
  const [height, setHeight] = useState(0);

  if (target !== open) {
    setTarget(open);
    if (open) setMounted(true);
    if (reduced) {
      setMoving(false);
      if (!open) setMounted(false);
    } else {
      setMoving(true);
    }
  }

  useEffect(() => {
    if (!moving) {
      progress.setValue(target ? 1 : 0);
      return;
    }
    // Reversing halfway carries on from where the content is now.
    const animation = Animated.timing(progress, {
      toValue: target ? 1 : 0,
      duration: COLLAPSE_DURATION,
      easing: COLLAPSE_EASING,
      useNativeDriver: false,
    });
    animation.start(({ finished }) => {
      if (!finished) return;
      setMoving(false);
      if (!target) setMounted(false);
    });
    return () => animation.stop();
  }, [moving, target, progress]);

  if (!mounted) return null;
  // One tree whether moving or not, so the content (and a focused field) is never remounted.
  return (
    <Animated.View
      testID={moving ? 'collapsible-moving' : undefined}
      style={
        moving && [
          styles.clip,
          !target && styles.inert,
          { height: progress.interpolate({ inputRange: [0, 1], outputRange: [0, height] }) },
        ]
      }
    >
      <Animated.View
        onLayout={(event: LayoutChangeEvent) => setHeight(event.nativeEvent.layout.height)}
        style={[style, moving && [styles.measured, { opacity: progress }]]}
      >
        {children}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  inert: { pointerEvents: 'none' },
  measured: { position: 'absolute', top: 0, left: 0, right: 0 },
});
