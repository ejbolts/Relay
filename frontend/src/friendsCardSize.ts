import { SAVED_FRIEND_FEED_ITEMS } from './socialSavedCopy';

// The height Home's friends card last had on this device with the sessions a saved copy shows, per
// account and window width. On the app's opening the card keeps that height while its sessions are
// drawn just after Home's first frame, so their first layout (avatars, reaction emoji) is not part
// of that frame and the card still does not grow when they appear.

const KEY_PREFIX = 'gym-logger-friends-card-size:';

interface CardSize {
  width: number;
  height: number;
}

export function friendsCardSizeKey(owner: string): string {
  return `${KEY_PREFIX}${encodeURIComponent(owner)}`;
}

/** The remembered height when it was measured at this width; otherwise null. */
export function parseFriendsCardSize(raw: string | null, width: number): number | null {
  if (!raw) return null;
  try {
    const size = JSON.parse(raw) as Partial<CardSize> | null;
    if (
      typeof size?.width !== 'number' ||
      typeof size.height !== 'number' ||
      size.width !== width ||
      !(size.height > 0 && size.height < 10000)
    )
      return null;
    return size.height;
  } catch {
    return null;
  }
}

/**
 * Whether the card shows what a saved copy would: its first sessions, none of them live, with no
 * panel open. Only then is its height the one to hold on the next opening.
 */
export function friendsCardShowsSavedShape(
  sessions: number,
  live: boolean,
  panelOpen: boolean,
): boolean {
  return sessions > 0 && sessions <= SAVED_FRIEND_FEED_ITEMS && !live && !panelOpen;
}

const windowWidth = () => (typeof window === 'undefined' ? 0 : Math.round(window.innerWidth));

/** The height to hold for this account at the current width, if this device measured one. */
export function rememberedFriendsCardHeight(owner: string | null | undefined): number | null {
  if (!owner) return null;
  try {
    return parseFriendsCardSize(
      window.localStorage.getItem(friendsCardSizeKey(owner)),
      windowWidth(),
    );
  } catch {
    return null;
  }
}

export function rememberFriendsCardHeight(owner: string | null | undefined, height: number): void {
  const rounded = Math.round(height);
  if (!owner || !(rounded > 0)) return;
  const width = windowWidth();
  const key = friendsCardSizeKey(owner);
  try {
    if (parseFriendsCardSize(window.localStorage.getItem(key), width) === rounded) return;
    window.localStorage.setItem(key, JSON.stringify({ width, height: rounded } satisfies CardSize));
  } catch {
    // Without storage the card opens as before: from the copy, drawn with Home.
  }
}
