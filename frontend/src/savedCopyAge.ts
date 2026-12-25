// When this device's saved copy of an answer may stand in for the server. Plain TypeScript.

/**
 * Requests that change nothing the account's own reads show: the live workout's draft, other
 * members' things, sign-in, this device's notifications, which tips were seen, and looking
 * something over before it is saved. The app sends some of these by itself, at every opening or all
 * through a workout; counting them would make every saved copy look old.
 */
const NOT_OWN_DATA =
  /^\/api\/(active-workout|admin|app-notices|auth|feedback|notifications|sessions|sharing|tips|train-together|youtube)\b|\/(preview|scan|seen)$/;

/** Whether a confirmed change sent to `path` can make the account's saved copies outdated. */
export function changesOwnData(path: string): boolean {
  return !NOT_OWN_DATA.test(path);
}

/**
 * Whether a copy the server was asked for at `readAt` can lack a change it confirmed at
 * `savedAt`, both in epoch milliseconds. A save in the future means that the device's clock was
 * put back, so it says nothing.
 */
export function isFromBeforeSave(readAt: number, savedAt: number, now: number): boolean {
  return readAt < savedAt && savedAt <= now;
}
