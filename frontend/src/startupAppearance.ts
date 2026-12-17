import {
  applyColourMode,
  applyColourTheme,
  applyDarkStyle,
  applyGlass,
  applyLightStyle,
  colourModePreference,
  colourThemePreference,
  darkStylePreference,
  glassPreference,
  lightStylePreference,
  resetAppearanceOnce,
} from './colourThemes';
import { applyReduceMotion, reduceMotionPreference } from './motion';

/**
 * Puts this device's saved look (colours, glass, motion) on the page. A built page runs it before
 * it first draws (`startupShell.ts` copies it into index.html), and the app runs it again as it
 * starts, which is all the development server does.
 */
export function applySavedAppearance(): void {
  applyReduceMotion(reduceMotionPreference());
  resetAppearanceOnce();
  applyDarkStyle(darkStylePreference());
  applyLightStyle(lightStylePreference());
  applyGlass(glassPreference());
  applyColourMode(colourModePreference());
  applyColourTheme(colourThemePreference());
}
