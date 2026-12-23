import { describe, expect, it } from 'vitest';
import { friendsCardShowsSavedShape, parseFriendsCardSize } from './friendsCardSize';
import { SAVED_FRIEND_FEED_ITEMS } from './socialSavedCopy';

describe("Home's friends card size", () => {
  it('is used only at the width it was measured at', () => {
    const raw = JSON.stringify({ width: 390, height: 663 });
    expect(parseFriendsCardSize(raw, 390)).toBe(663);
    expect(parseFriendsCardSize(raw, 412)).toBeNull();
  });

  it('ignores missing, unreadable and implausible sizes', () => {
    expect(parseFriendsCardSize(null, 390)).toBeNull();
    expect(parseFriendsCardSize('{', 390)).toBeNull();
    expect(parseFriendsCardSize('null', 390)).toBeNull();
    expect(parseFriendsCardSize(JSON.stringify({ width: 390, height: 0 }), 390)).toBeNull();
    expect(parseFriendsCardSize(JSON.stringify({ width: 390, height: '663' }), 390)).toBeNull();
  });

  it('is kept only while the card shows what a saved copy would', () => {
    expect(friendsCardShowsSavedShape(SAVED_FRIEND_FEED_ITEMS, false, false)).toBe(true);
    expect(friendsCardShowsSavedShape(2, false, false)).toBe(true);
    // No sessions, more than a copy keeps, a friend working out now, or a picker open.
    expect(friendsCardShowsSavedShape(0, false, false)).toBe(false);
    expect(friendsCardShowsSavedShape(SAVED_FRIEND_FEED_ITEMS + 3, false, false)).toBe(false);
    expect(friendsCardShowsSavedShape(3, true, false)).toBe(false);
    expect(friendsCardShowsSavedShape(3, false, true)).toBe(false);
  });
});
