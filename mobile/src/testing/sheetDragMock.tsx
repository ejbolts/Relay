// A stand-in for ui/SheetDrag in screen tests: the sheet's drag runs on Reanimated, whose native
// runtime doesn't load in Jest. It draws the sheet in place, without the drag.
// Use: jest.mock('../../ui/SheetDrag', () => jest.requireActual('../../testing/sheetDragMock'));
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

export function DraggableSheet({
  style,
  testID,
  children,
}: {
  onClose: () => void;
  instant?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: ReactNode;
}) {
  return (
    <View style={style} testID={testID}>
      {children}
    </View>
  );
}

export function dragCloses() {
  return false;
}
