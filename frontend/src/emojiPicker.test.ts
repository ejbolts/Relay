import { describe, expect, it } from 'vitest';
import { EMOJI_GROUPS } from './emojiCatalog';
import {
  emojiResultRows,
  isSingleEmoji,
  parseRecentEmojis,
  quickEmojis,
  searchEmojis,
  withRecentEmoji,
} from './emojiPicker';
import { nextReaction, reactionChoice, reactionEmoji, reactionKey } from './friendFeedData';

describe('isSingleEmoji', () => {
  it.each(['🫡', '😮‍💨', '👍🏽', '🧑🏻‍🦰', '👩🏻‍❤️‍💋‍👨🏼', '👨‍👩‍👧‍👦', '🏳️‍🌈', '🇦🇺', '🏴󠁧󠁢󠁳󠁣󠁴󠁿', '1️⃣', '#️⃣', '☀️', '❤️‍🔥'])(
    'accepts %s',
    (emoji) => {
      expect(isSingleEmoji(emoji)).toBe(true);
    },
  );

  it.each(['', ' ', 'a', '1', 'hi', '👍👍', '🔥 🔥', '👍a', '🇦', '🇦🇺🇳🇿', '\u200d', '🏽'])(
    'refuses %j',
    (value) => {
      expect(isSingleEmoji(value)).toBe(false);
    },
  );

  it('accepts every emoji the picker offers', () => {
    const refused = EMOJI_GROUPS.flatMap((group) => group.emojis).filter(
      ([emoji]) => !isSingleEmoji(emoji),
    );
    expect(refused).toEqual([]);
  });
});

describe('searchEmojis', () => {
  it('matches the start of words in emoji names', () => {
    expect(searchEmojis('thumbs up').map(([emoji]) => emoji)).toEqual(['👍']);
    expect(searchEmojis('Flag aus').map(([emoji]) => emoji)).toEqual(['🇦🇹', '🇦🇺']);
    expect(searchEmojis('salut').map(([emoji]) => emoji)).toContain('🫡');
    expect(searchEmojis('   ')).toEqual([]);
    expect(searchEmojis('zzqx')).toEqual([]);
  });

  it('offers an emoji typed from the keyboard, including ones the catalogue leaves out', () => {
    expect(searchEmojis('🔥')).toEqual([['🔥', 'fire']]);
    expect(searchEmojis(' 👍🏽 ')).toEqual([['👍🏽', '👍🏽']]);
  });
});

describe('recently used emojis', () => {
  const shown = (recent: string[]) => quickEmojis(recent).emojis.map(([emoji]) => emoji);

  it('puts the newest first, once each, and forgets the oldest', () => {
    let recent: string[] = [];
    for (const emoji of ['😂', '🔥', '😂', '👍🏽']) recent = withRecentEmoji(recent, emoji);
    expect(recent).toEqual(['👍🏽', '😂', '🔥']);
    // The same heart, with and without its colour mark, is one emoji.
    expect(withRecentEmoji(['❤️', '🔥'], '❤')).toEqual(['❤', '🔥']);
    for (const [emoji] of EMOJI_GROUPS[0].emojis.slice(0, 30))
      recent = withRecentEmoji(recent, emoji);
    expect(recent).toHaveLength(16);
    expect(recent[0]).toBe(EMOJI_GROUPS[0].emojis[29][0]);
  });

  it('fills a short row with the app’s own reactions, without repeats', () => {
    expect(quickEmojis([]).title).toBe('Quick reactions');
    expect(shown([])).toEqual(['👍', '❤️', '💪', '🔥', '👏', '🏃', '🏆']);
    expect(quickEmojis(['😂', '🔥']).title).toBe('Recently used');
    expect(shown(['😂', '🔥'])).toEqual(['😂', '🔥', '👍', '❤️', '💪', '👏', '🏃', '🏆']);
    const many = EMOJI_GROUPS[0].emojis.slice(0, 10).map(([emoji]) => emoji);
    expect(shown(many)).toEqual(many);
    // Named for screen readers, except one the catalogue leaves out.
    expect(quickEmojis(['😂', '👍🏽']).emojis.slice(0, 2)).toEqual([
      ['😂', 'face with tears of joy'],
      ['👍🏽', '👍🏽'],
    ]);
  });

  it('reads only emojis from storage', () => {
    expect(parseRecentEmojis(['🔥', 'fire', 3, null, '🔥', '👏'])).toEqual(['🔥', '👏']);
    expect(parseRecentEmojis('🔥')).toEqual([]);
    expect(parseRecentEmojis(null)).toEqual([]);
  });

  it('lays results out left to right until they need more rows, and never past five', () => {
    expect([1, 8, 9, 40, 41, 400].map((count) => emojiResultRows(count, 8))).toEqual([
      1, 1, 2, 5, 5, 5,
    ]);
  });
});

describe('reactions', () => {
  it('saves the original emojis by name so older releases still show them', () => {
    expect(reactionKey('🔥')).toBe('fire');
    expect(reactionKey('❤')).toBe('love');
    expect(reactionKey('❤️')).toBe('love');
    expect(reactionKey('🫡')).toBe('🫡');
    expect(reactionEmoji('fire')).toBe('🔥');
    expect(reactionEmoji('🫡')).toBe('🫡');
    expect(reactionChoice('clap')).toEqual({ kind: 'clap', emoji: '👏', label: 'Applause' });
    expect(reactionChoice('🫡')).toEqual({ kind: '🫡', emoji: '🫡', label: '🫡' });
    expect(reactionChoice(null)).toBeUndefined();
  });

  it('removes your reaction when you choose it again', () => {
    expect(nextReaction('🫡', '🫡')).toBeNull();
    expect(nextReaction('fire', '🫡')).toBe('🫡');
    expect(nextReaction(null, 'fire')).toBe('fire');
  });
});
