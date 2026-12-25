import { browserAccountStorage } from './deviceAccount';
import { changesOwnData, isFromBeforeSave } from './savedCopyAge';

/** Kept across openings, so a copy from before the save is still known as one after closing. */
const LAST_SAVE_KEY = 'relay-last-save';

/** Notes that the server just confirmed a change made on this device with a request to `path`. */
export function noteSave(path: string): void {
  if (!changesOwnData(path)) return;
  try {
    browserAccountStorage()?.setItem(LAST_SAVE_KEY, String(Date.now()));
  } catch {
    // Storage can be full. A slow read may then show the copy from before the save, as it used to.
  }
}

/** Whether a copy read at `readAt` is from before this device's last confirmed change. */
export function isFromBeforeLastSave(readAt: number): boolean {
  let savedAt: string | null | undefined;
  try {
    savedAt = browserAccountStorage()?.getItem(LAST_SAVE_KEY);
  } catch {
    savedAt = null;
  }
  return isFromBeforeSave(readAt, Number(savedAt), Date.now());
}
