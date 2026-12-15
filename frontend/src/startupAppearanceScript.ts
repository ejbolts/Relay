// The script a built index.html runs before it first draws (see `startupShell.ts`).
import { applySavedAppearance } from './startupAppearance';

try {
  applySavedAppearance();
} catch {
  // The app applies the look again when it starts.
}
