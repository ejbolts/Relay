// The script a built index.html runs before it first draws (see `startupShell.ts`).
import { applySavedAppearance } from './startupAppearance';
import { askSessionEarly } from './startupSession';

try {
  applySavedAppearance();
} catch {
  // The app applies the look again when it starts.
}
try {
  // The build names the signed-in app's files on this script's tag.
  const files = document.currentScript?.dataset.appFiles;
  if (files) askSessionEarly(files.split(' '));
} catch {
  // The app asks for itself.
}
