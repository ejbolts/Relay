import { StyleSheet, Text, View } from 'react-native';
import type { PrDetail } from '../../../../frontend/src/workoutPr';
import { Sheet } from '../../ui/Sheet';
import { useTheme } from '../../ui/theme';

/**
 * What a live set's PR badge opens, as the web's PrDetailDialog: the set's estimated 1RM and
 * bodyweight, and the best it beat.
 */
export function PrDetailSheet({
  detail,
  visible,
  onClose,
}: {
  /** Kept while the sheet closes, so it slides away with its content. */
  detail: PrDetail | null;
  visible: boolean;
  onClose: () => void;
}) {
  const { colors, type } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title={detail?.title ?? 'PR'} fit>
      {detail && (
        <View>
          <Text style={[type.body, type.number, { color: colors.secondary }]}>
            {detail.subtitle}
          </Text>
          <View style={styles.rows}>
            {detail.rows.map((row) => (
              <View key={row.label} accessible style={[styles.row, { borderColor: colors.line }]}>
                <Text style={[type.body, { color: colors.secondary, flexShrink: 1 }]}>
                  {row.label}
                </Text>
                {!!row.value && (
                  <View style={styles.value}>
                    <Text
                      style={[
                        type.body,
                        type.number,
                        {
                          color: colors.text,
                          fontWeight: '600',
                          textAlign: 'right',
                        },
                      ]}
                    >
                      {row.value}
                    </Text>
                    {[row.detail, row.when].filter(Boolean).map((line) => (
                      <Text
                        key={line}
                        style={[
                          type.footnote,
                          type.number,
                          { color: colors.secondary, textAlign: 'right' },
                        ]}
                      >
                        {line}
                      </Text>
                    ))}
                  </View>
                )}
              </View>
            ))}
          </View>
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  rows: { marginTop: 12 },
  value: { flexShrink: 1, alignItems: 'flex-end', gap: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    minHeight: 44,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
