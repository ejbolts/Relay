import type { Palette } from '../../ui/theme';

/**
 * A block's colour on the phone. The shared rule names the running block's automatic colour
 * as the web's accent variable, which is the accent text colour here.
 */
export const nativeBlockColor = (color: string, colors: Palette) =>
  color.startsWith('var(') ? colors.accentText : color;
