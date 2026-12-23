import { ScrollView, StyleSheet, View } from 'react-native';
import { machineButtonLabel, machineButtonShown } from '../../../../frontend/src/exerciseMachines';
import type { MachineView } from '../../../../frontend/src/machineWeights';
import type { MachineWeight, WeightMapping } from '../../../../frontend/src/types';
import { Icon } from '../../ui/Icon';
import { useTheme } from '../../ui/theme';
import { Chip } from '../training/parts';

/**
 * The exercise's machines: every machine together (in the reference machine's weights while
 * normalising, marked "≈"), or one machine as logged; and the exercise's Machine option, with
 * their photos, settings and normalising.
 */
export function MachineFilter({
  equipment,
  machines,
  mapping,
  view,
  onChange,
  onMachines,
}: {
  equipment: string | null | undefined;
  /** Saved machines with sessions in this progress, most used first. */
  machines: MachineWeight[];
  mapping: WeightMapping | null;
  view: MachineView;
  onChange: (view: MachineView) => void;
  onMachines: () => void;
}) {
  const saved = mapping?.machines.length ?? 0;
  const shown = machineButtonShown(equipment, saved);
  const { colors } = useTheme();
  if (!machines.length && !shown) return null;
  return (
    <View style={styles.row}>
      {machines.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel="Machine"
          style={{ flex: 1 }}
          contentContainerStyle={styles.chips}
        >
          <Chip
            label={mapping?.enabled ? 'All machines ≈' : 'All machines'}
            selected={view === 'all'}
            onPress={() => onChange('all')}
          />
          {machines.map((machine) => (
            <Chip
              key={machine.id}
              label={machine.caption}
              selected={view === machine.id}
              onPress={() => onChange(machine.id)}
            />
          ))}
        </ScrollView>
      )}
      {shown && (
        <Chip
          label={machineButtonLabel(saved)}
          accessibilityLabel={
            mapping?.enabled ? 'Machine, weights normalised' : machineButtonLabel(saved)
          }
          selected={!!mapping?.enabled}
          leading={
            <Icon name={{ sf: 'camera', md: 'photo-camera' }} size={14} color={colors.accentText} />
          }
          onPress={onMachines}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { gap: 8, paddingRight: 8 },
});
