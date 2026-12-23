import { StyleSheet, Text, View } from 'react-native';
import type { WorkoutTypeOffer } from '../../../../frontend/src/workoutTypeSwap';
import { Button } from '../../ui/components';
import { Sheet } from '../../ui/Sheet';
import { useTheme } from '../../ui/theme';

/** Asks whether a live workout should also take on its new type's exercises, as the web does. */
export function TypeSwapSheet({
  offer,
  onSwap,
  onKeep,
}: {
  offer: WorkoutTypeOffer;
  onSwap: () => void;
  onKeep: () => void;
}) {
  const { colors, type } = useTheme();
  return (
    <Sheet visible onClose={onKeep} title={offer.title} fit>
      <View style={styles.lines}>
        {offer.note && <Text style={[type.footnote, { color: colors.muted }]}>{offer.note}</Text>}
        {offer.lines.map((line) => (
          <View key={line.label} style={styles.line}>
            <Text style={[type.footnote, { color: colors.muted }]}>{line.label}</Text>
            <Text style={[type.callout, { color: colors.text }]}>{line.text}</Text>
          </View>
        ))}
      </View>
      <View style={styles.actions}>
        <Button label={offer.confirmLabel} onPress={onSwap} block />
        <Button label={offer.keepLabel} variant="secondary" onPress={onKeep} block />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  lines: { gap: 14 },
  line: { gap: 2 },
  actions: { gap: 12, marginTop: 20 },
});
