// Turns a profile name into a username to suggest at sign-up, shared by the web and the native
// app (mobile/). Keep this file free of packages and browser APIs: the app bundles it as it is.

import { validateUsername } from './authRules';

const MIN_LENGTH = 3;
const MAX_LENGTH = 32;

/** Latin letters that keep their stroke or shape when accents are taken off. */
const PLAIN_LETTERS: Record<string, string> = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ð: 'd',
  þ: 'th',
  ħ: 'h',
  ŧ: 't',
  ı: 'i',
};

/** One word in a to z, digits, hyphens and underscores, or '' when part of it has no such spelling. */
function plainWord(word: string): string {
  const plain = word
    .toLowerCase()
    .replace(/[^\0-\x7f]/gu, (letter) => PLAIN_LETTERS[letter] ?? letter)
    .replace(/^[-_]+|[-_]+$/g, '');
  return /^[a-z0-9_-]+$/.test(plain) ? plain : '';
}

/** Whole words that fit, or the start of a first word that is too long by itself. */
function fit(username: string): string {
  if (username.length <= MAX_LENGTH) return username;
  const lastWord = username.lastIndexOf('.', MAX_LENGTH);
  const end = lastWord >= MIN_LENGTH ? lastWord : MAX_LENGTH;
  return username.slice(0, end).replace(/[._-]+$/, '');
}

/**
 * A username made from a profile name, such as "sam.sample" for "Sam Sample", or null when the
 * name does not hold enough to make one. Accents come off and emoji and symbols go. A word with
 * letters outside the Latin alphabet is left out rather than guessed at.
 */
export function suggestUsername(profileName: string): string | null {
  const words = profileName
    // Before compatibility forms are taken apart, which would spell out signs such as ™.
    .replace(/['’‘ʼʻ`´\p{Cf}]/gu, '')
    .replace(/\p{S}/gu, ' ')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/(?![-_])[\p{P}\p{S}\p{Z}\p{C}]/gu, ' ')
    .split(' ')
    .map(plainWord)
    .filter(Boolean);
  const username = fit(words.join('.'));
  return validateUsername(username) === null ? username : null;
}
