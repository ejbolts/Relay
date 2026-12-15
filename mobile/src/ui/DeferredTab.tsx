import { useIsFocused } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useOpeningSettled } from '../data/openingPhase';
import { useTheme } from './theme';

/** How far apart the other tabs are drawn after opening, so they don't all land in one frame. */
const TAB_STAGGER_MS = 350;

/**
 * A tab other than Home. The tab bar keeps every tab mounted, so each would draw and read its
 * data while the app opens; this draws the tab, and starts its reads, once opening has settled
 * (`order` tabs apart), or at once when it's opened first.
 */
export function DeferredTab({ order, children }: { order: number; children: ReactNode }) {
  const focused = useIsFocused();
  const settled = useOpeningSettled();
  const { colors } = useTheme();
  const [shown, setShown] = useState(focused || settled);
  if (!shown && focused) setShown(true);
  useEffect(() => {
    if (shown || !settled) return;
    const timer = setTimeout(() => setShown(true), order * TAB_STAGGER_MS);
    return () => clearTimeout(timer);
  }, [shown, settled, order]);
  if (shown) return children;
  return <View style={{ flex: 1, backgroundColor: colors.page }} />;
}
