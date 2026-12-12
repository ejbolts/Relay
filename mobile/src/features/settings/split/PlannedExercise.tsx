import type { ComponentRef, Ref } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  REP_RANGE_PRESETS,
  repRangeKey,
  repRangeLabel,
} from '../../../../../frontend/src/repProgression';
import {
  atPlannedMinimum,
  canPlanMore,
  planFewer,
  planMore,
  plannedMinutes,
} from '../../../../../frontend/src/splitEditing';
import type { RepRange, RoutineMovement } from '../../../../../frontend/src/types';
import { cardSurface } from '../../../ui/components';
import { ExerciseIcon } from '../../../ui/ExerciseIcon';
import { haptics } from '../../../ui/haptics';
import { Icon, type IconPair } from '../../../ui/Icon';
import { showMenu, type MenuOption } from '../../../ui/prompts';
import { useTheme } from '../../../ui/theme';
import { CoachTarget } from '../../guides/GuideCoach';
import { StepButton } from './SplitParts';

const MORE_VERTICAL: IconPair = { sf: 'ellipsis', md: 'more-vert' };

/**
 * A planned exercise, drawn like the logger's exercise card: its icon and number, its name in the
 * accent colour and a ⋮ menu to swap, move or remove it. Its rep range and sets sit underneath.
 */
export function PlannedExercise({
  movement,
  muscles,
  target,
  disabled,
  order,
  onMove,
  coachReps = false,
  highlight = null,
  containerRef,
  onChange,
  onReplace,
}: {
  movement: RoutineMovement;
  /** Its muscle line, with the chosen weekly volume row's muscle leading when it trains it. */
  muscles: { lead: string | null; rest: string };
  /** With a weekly volume row chosen: whether it trains that row (`hit`) or not (`faded`). */
  highlight?: 'hit' | 'faded' | null;
  containerRef?: Ref<ComponentRef<typeof View>>;
  target: string;
  disabled: boolean;
  /** Its place in the list: its number, and whether it can move earlier or later. */
  order: { index: number; count: number };
  /** Moves it one place earlier (-1) or later (1), as the logger's Move up and Move down do. */
  onMove: (direction: -1 | 1) => void;
  /** The splits guide's rep range step points at this exercise's Reps. */
  coachReps?: boolean;
  onChange: (movement: RoutineMovement | null) => void;
  onReplace: () => void;
}) {
  const { colors, type, radius, space } = useTheme();
  const name = movement.exercise.name;
  const cardio = movement.exercise.kind === 'cardio';
  const atMinimum = atPlannedMinimum(movement);
  const ranges: RepRange[] = [
    ...REP_RANGE_PRESETS,
    // A range saved elsewhere that is not one of the usual choices.
    ...(movement.rep_range &&
    !REP_RANGE_PRESETS.some((range) => repRangeKey(range) === repRangeKey(movement.rep_range))
      ? [movement.rep_range]
      : []),
  ];
  const current = repRangeKey(movement.rep_range);
  const chooseReps = () =>
    showMenu(`Rep range for ${name}`, [
      {
        label: current ? 'Any' : 'Any ✓',
        onPress: () => onChange({ ...movement, rep_range: null }),
      },
      ...ranges.map((range) => ({
        label: `${repRangeLabel(range)}${repRangeKey(range) === current ? ' ✓' : ''}`,
        onPress: () => onChange({ ...movement, rep_range: range }),
      })),
    ]);
  // The logger's menu, with only the moves that are possible.
  const openActions = () => {
    haptics.press();
    const options: MenuOption[] = [{ label: 'Swap exercise', onPress: onReplace }];
    if (order.index > 0) options.push({ label: 'Move up', onPress: () => onMove(-1) });
    if (order.index < order.count - 1)
      options.push({ label: 'Move down', onPress: () => onMove(1) });
    options.push({ label: 'Remove exercise', destructive: true, onPress: () => onChange(null) });
    showMenu(name, options);
  };
  return (
    <View
      ref={containerRef}
      collapsable={containerRef ? false : undefined}
      style={[
        cardSurface(colors),
        styles.card,
        highlight === 'hit' && {
          backgroundColor: colors.accentSoft,
          borderColor: colors.accent,
          borderLeftWidth: 3,
        },
        highlight === 'faded' && { opacity: 0.45 },
      ]}
    >
      <View style={[styles.header, { paddingHorizontal: space.lg }]}>
        <View>
          <ExerciseIcon exercise={movement.exercise} size={44} />
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.order, { backgroundColor: colors.accent, borderColor: colors.surface }]}
          >
            <Text style={[styles.orderText, { color: colors.onAccent }]}>{order.index + 1}</Text>
          </View>
        </View>
        {/* Tapping the name opens the same menu as ⋮, which screen readers reach instead. */}
        <Pressable
          accessible={false}
          disabled={disabled}
          onPress={openActions}
          style={styles.title}
        >
          <Text style={[styles.name, { color: colors.accentText }]} numberOfLines={2}>
            {name}
          </Text>
          {!!(muscles.lead || muscles.rest) && (
            <Text style={[type.footnote, { color: colors.secondary }]} numberOfLines={1}>
              {!!muscles.lead && (
                <Text style={{ color: colors.accentText, fontWeight: '700' }}>{muscles.lead}</Text>
              )}
              {muscles.lead && muscles.rest ? ' · ' : ''}
              {muscles.rest}
            </Text>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Actions for ${name} on ${target}`}
          disabled={disabled}
          onPress={openActions}
          style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]}
        >
          <Icon name={MORE_VERTICAL} size={20} color={colors.accentText} />
        </Pressable>
      </View>
      <View
        style={[
          styles.plan,
          { borderTopColor: colors.line, paddingHorizontal: space.lg },
          cardio && styles.planEnd,
        ]}
      >
        {!cardio && (
          <CoachTarget id={coachReps && 'split.reps'} radius={8}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Rep range for ${name} on ${target}: ${movement.rep_range ? repRangeLabel(movement.rep_range) : 'Any'}`}
              disabled={disabled}
              hitSlop={6}
              onPress={chooseReps}
              style={[styles.reps, { backgroundColor: colors.surface2, borderRadius: radius.md }]}
            >
              <Text style={[type.footnote, { color: colors.secondary, fontWeight: '600' }]}>
                Reps
              </Text>
              <Text style={[type.callout, type.number, { color: colors.text, fontWeight: '600' }]}>
                {movement.rep_range ? repRangeLabel(movement.rep_range) : 'Any'}
              </Text>
              <Icon name="chevronDown" size={10} color={colors.muted} />
            </Pressable>
          </CoachTarget>
        )}
        <View style={styles.stepper}>
          <StepButton
            icon={atMinimum ? 'close' : 'minus'}
            label={
              atMinimum
                ? `Remove ${name} from ${target}`
                : cardio
                  ? `5 fewer minutes of ${name} on ${target}`
                  : `One fewer set of ${name} on ${target}`
            }
            disabled={disabled}
            onPress={() => onChange(planFewer(movement))}
          />
          <Text
            accessibilityLabel={
              cardio ? `${plannedMinutes(movement)} minutes` : `${movement.sets.length} sets`
            }
            style={[type.callout, type.number, styles.count, { color: colors.text }]}
          >
            {cardio
              ? `${plannedMinutes(movement)} min`
              : `${movement.sets.length} ${movement.sets.length === 1 ? 'set' : 'sets'}`}
          </Text>
          <StepButton
            icon="plus"
            label={
              cardio
                ? `5 more minutes of ${name} on ${target}`
                : `One more set of ${name} on ${target}`
            }
            disabled={disabled || !canPlanMore(movement)}
            onPress={() => onChange(planMore(movement))}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  // The logger's number badge on the exercise's icon.
  order: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderText: { fontSize: 11, fontWeight: '800' },
  title: { flex: 1, gap: 2 },
  // The logger's exercise name: accent, 17 pt, bold.
  name: { fontSize: 17, lineHeight: 22, fontWeight: '700', letterSpacing: -0.3 },
  moreButton: {
    width: 44,
    height: 44,
    marginRight: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  planEnd: { justifyContent: 'flex-end' },
  reps: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 34,
    paddingHorizontal: 10,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  count: { minWidth: 56, textAlign: 'center', fontWeight: '700' },
});
