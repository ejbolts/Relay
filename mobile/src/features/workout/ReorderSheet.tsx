import { Animated, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { useTheme } from '../../ui/theme';
import { SetDragGesture, useSetDrag } from './SetDrag';

/** A row picks up sooner than a set in the logger: the sheet is only for reordering. */
export const REORDER_HOLD_MS = 200;

interface ReorderRow {
  key: string;
  exercise: { name: string };
}

/**
 * The workout's exercises, one compact row each, to rearrange in one go, as the web's reorder
 * sheet: hold a row and drag it, and it drops where the line shows. Each drop reorders the workout
 * straight away; screen readers move a row a place at a time with Move up and Move down.
 * `focusKey` marks the exercise whose menu opened it.
 */
export function ReorderSheet({
  visible,
  movements,
  focusKey,
  onMove,
  onClose,
}: {
  visible: boolean;
  movements: ReorderRow[];
  focusKey: string | null;
  onMove: (movementKey: string, targetKey: string) => void;
  onClose: () => void;
}) {
  const { colors, radius, type } = useTheme();
  const keys = movements.map((movement) => movement.key);
  const drag = useSetDrag(keys, onMove);
  const dragFrom = drag.drag ? keys.indexOf(drag.drag.key) : -1;
  return (
    <Sheet visible={visible} onClose={onClose} title="Reorder exercises" fit>
      {/* Gestures inside a modal need their own root on Android. */}
      <GestureHandlerRootView>
        <View style={styles.list}>
          {movements.map((movement, index) => {
            const dragging = drag.drag?.key === movement.key;
            const dropTarget = !!drag.drag && !dragging && drag.drag.target === index;
            const neighbour = (offset: number) => movements[index + offset];
            return (
              <Animated.View
                key={movement.key}
                testID={`reorder-row-${index + 1}`}
                onLayout={(event) =>
                  drag.measure(movement.key, {
                    y: event.nativeEvent.layout.y,
                    height: event.nativeEvent.layout.height,
                  })
                }
                style={
                  dragging && [
                    styles.dragging,
                    {
                      shadowColor: colors.shadow,
                      transform: [{ translateY: drag.offset }, { scale: 1.02 }],
                    },
                  ]
                }
              >
                {dropTarget && (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.dropTarget,
                      dragFrom > index ? styles.dropAbove : styles.dropBelow,
                      { backgroundColor: colors.accent },
                    ]}
                  />
                )}
                <SetDragGesture
                  enabled={movements.length > 1}
                  holdMs={REORDER_HOLD_MS}
                  onStart={() => drag.start(movement.key)}
                  onMove={(dy) => drag.move(movement.key, dy)}
                  onEnd={(canceled) => drag.end(movement.key, canceled)}
                >
                  <View
                    accessible
                    accessibilityLabel={`${movement.exercise.name}, place ${index + 1} of ${
                      movements.length
                    }`}
                    accessibilityActions={[
                      ...(neighbour(-1) ? [{ name: 'moveUp', label: 'Move up' }] : []),
                      ...(neighbour(1) ? [{ name: 'moveDown', label: 'Move down' }] : []),
                    ]}
                    onAccessibilityAction={(event) => {
                      const target = neighbour(event.nativeEvent.actionName === 'moveUp' ? -1 : 1);
                      if (target) onMove(movement.key, target.key);
                    }}
                    style={[
                      styles.row,
                      {
                        borderRadius: radius.md,
                        backgroundColor: dragging ? colors.surfaceRaised : colors.surface2,
                        borderColor:
                          movement.key === focusKey ? `${colors.accent}8C` : colors.lineStrong,
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[type.callout, styles.name, { color: colors.text }]}
                    >
                      {movement.exercise.name}
                    </Text>
                    <Icon name="grip" size={20} color={dragging ? colors.text : colors.muted} />
                  </View>
                </SetDragGesture>
              </Animated.View>
            );
          })}
        </View>
      </GestureHandlerRootView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: 6, marginTop: 12 },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 14,
    paddingRight: 12,
    borderWidth: 1,
  },
  name: { flex: 1, fontWeight: '600' },
  dragging: {
    zIndex: 2,
    elevation: 8,
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  dropTarget: { position: 'absolute', left: 4, right: 4, height: 3, borderRadius: 2, zIndex: 1 },
  dropAbove: { top: -5 },
  dropBelow: { bottom: -5 },
});
