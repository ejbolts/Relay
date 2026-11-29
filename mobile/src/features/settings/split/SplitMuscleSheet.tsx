import { StyleSheet, Text, View } from 'react-native';
import {
  atPlannedMinimum,
  canPlanMore,
  planFewer,
  planMore,
  plannedMinutes,
} from '../../../../../frontend/src/splitEditing';
import {
  contributorShare,
  splitRowContributors,
  volumeRowGap,
  volumeRowValue,
  type VolumeRow,
} from '../../../../../frontend/src/splitTargets';
import type { RoutineDay, RoutineMovement } from '../../../../../frontend/src/types';
import { Button } from '../../../ui/components';
import { Sheet } from '../../../ui/Sheet';
import { useTheme, type Palette } from '../../../ui/theme';
import { StepButton } from './SplitParts';

export function statusColour(colors: Palette, status: VolumeRow['status']) {
  return status === 'met'
    ? colors.good
    : status === 'close'
      ? colors.gold
      : status === 'under'
        ? colors.danger
        : colors.muted;
}

function statusSoft(colors: Palette, status: VolumeRow['status']) {
  return status === 'met'
    ? colors.goodSoft
    : status === 'close'
      ? colors.goldSoft
      : status === 'under'
        ? colors.dangerSoft
        : colors.surface2;
}

/**
 * A weekly volume row of the split editor, as the web's: its planned total against the weekly
 * goal, and the planned exercises that make it up, with steppers to change their sets (or cardio
 * minutes).
 */
export function SplitMuscleSheet({
  row,
  days,
  dayName,
  dayColour,
  onPlan,
  onShow,
  onClose,
}: {
  /** The row to show; null while closed. */
  row: VolumeRow | null;
  /** The split's days, with the library's latest muscle credits. */
  days: RoutineDay[];
  dayName: (day: number) => string;
  dayColour: (day: number) => string;
  /** Changes one planned exercise, such as `planMore` for one more set. */
  onPlan: (
    day: number,
    movement: number,
    change: (movement: RoutineMovement) => RoutineMovement | null,
  ) => void;
  /** Closes the sheet and shows the contributing exercises in the split. */
  onShow: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet visible={!!row} onClose={onClose} title={row?.name ?? ''} allowSwipeDismissal>
      {row && (
        <Body
          row={row}
          days={days}
          dayName={dayName}
          dayColour={dayColour}
          onPlan={onPlan}
          onShow={onShow}
        />
      )}
    </Sheet>
  );
}

function Body({
  row,
  days,
  dayName,
  dayColour,
  onPlan,
  onShow,
}: {
  row: VolumeRow;
  days: RoutineDay[];
  dayName: (day: number) => string;
  dayColour: (day: number) => string;
  onPlan: (
    day: number,
    movement: number,
    change: (movement: RoutineMovement) => RoutineMovement | null,
  ) => void;
  onShow: () => void;
}) {
  const { colors, type } = useTheme();
  const contributors = splitRowContributors(days, row.key);
  const gap = volumeRowGap(row);
  const cardio = row.unit === 'min';
  const unit = cardio ? 'min' : 'sets';
  const scale = (row.goal ?? row.value) * 1.6 || 1;
  const tint = statusColour(colors, row.status);
  return (
    <>
      <View style={styles.total}>
        <Text
          accessibilityLabel={`${volumeRowValue(row)}${row.goal != null ? ` of ${row.goal}` : ''} ${cardio ? 'minutes' : 'sets'} a week`}
          style={[type.largeTitle, type.number, { color: colors.text }]}
        >
          {volumeRowValue(row)}
        </Text>
        <Text
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[type.callout, { color: colors.secondary, flex: 1 }]}
        >
          {row.goal != null ? `/ ${row.goal} ${unit} a week` : `${unit} a week`}
        </Text>
        {gap && (
          <View style={[styles.gap, { backgroundColor: statusSoft(colors, row.status) }]}>
            <Text style={[type.footnote, { color: tint, fontWeight: '700' }]}>{gap}</Text>
          </View>
        )}
      </View>
      <View style={[styles.track, { backgroundColor: colors.surface3 }]}>
        <View
          style={[
            styles.fill,
            { width: `${Math.min(100, (row.value / scale) * 100)}%`, backgroundColor: tint },
          ]}
        />
        {row.goal != null && (
          <View
            style={[
              styles.goal,
              { left: `${(row.goal / scale) * 100}%`, backgroundColor: colors.text },
            ]}
          />
        )}
      </View>
      {contributors.length ? (
        <View>
          {contributors.map((contributor, at) => {
            const movement = days[contributor.day].movements[contributor.movement];
            const name = movement.exercise.name;
            const target = `day ${contributor.day + 1}`;
            const share = contributorShare(row, contributor.weekly);
            const change = (step: (item: RoutineMovement) => RoutineMovement | null) =>
              onPlan(contributor.day, contributor.movement, step);
            return (
              <View
                key={`${contributor.day}-${contributor.movement}`}
                style={[styles.item, at > 0 && { borderTopWidth: 1, borderColor: colors.line }]}
              >
                <View
                  accessible
                  accessibilityLabel={`${name}, day ${contributor.day + 1} · ${dayName(contributor.day)}, ${share.slice(1)}${cardio ? '' : ' sets'} a week`}
                  style={{ flex: 1, gap: 2 }}
                >
                  <Text
                    style={[type.callout, { color: colors.text, fontWeight: '600' }]}
                    numberOfLines={2}
                  >
                    {name}
                  </Text>
                  <View style={styles.day}>
                    <View style={[styles.dot, { backgroundColor: dayColour(contributor.day) }]} />
                    <Text style={[type.caption, { color: colors.muted, flexShrink: 1 }]}>
                      Day {contributor.day + 1} · {dayName(contributor.day)}
                    </Text>
                  </View>
                </View>
                <Text
                  importantForAccessibility="no-hide-descendants"
                  accessibilityElementsHidden
                  style={[
                    type.footnote,
                    type.number,
                    { color: colors.accentText, fontWeight: '700' },
                  ]}
                >
                  {share}
                </Text>
                <View style={styles.stepper}>
                  <StepButton
                    icon="minus"
                    label={
                      cardio
                        ? `5 fewer minutes of ${name} on ${target}`
                        : `One fewer set of ${name} on ${target}`
                    }
                    disabled={atPlannedMinimum(movement)}
                    onPress={() => change(planFewer)}
                  />
                  <Text
                    accessibilityLabel={
                      cardio
                        ? `${plannedMinutes(movement)} minutes`
                        : `${movement.sets.length} ${movement.sets.length === 1 ? 'set' : 'sets'}`
                    }
                    style={[type.callout, type.number, styles.count, { color: colors.text }]}
                  >
                    {cardio ? `${plannedMinutes(movement)} min` : movement.sets.length}
                  </Text>
                  <StepButton
                    icon="plus"
                    label={
                      cardio
                        ? `5 more minutes of ${name} on ${target}`
                        : `One more set of ${name} on ${target}`
                    }
                    disabled={!canPlanMore(movement)}
                    onPress={() => change(planMore)}
                  />
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={[type.callout, { color: colors.muted }]}>
          {cardio ? 'No cardio in this split yet.' : 'No exercises in this split train it yet.'}
        </Text>
      )}
      {contributors.length > 0 && <Button label="Show in split" block onPress={onShow} />}
    </>
  );
}

const styles = StyleSheet.create({
  total: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  gap: { alignSelf: 'center', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
  goal: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  day: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  count: { minWidth: 28, textAlign: 'center', fontWeight: '700' },
});
