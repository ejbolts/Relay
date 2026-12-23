import { describe, expect, it } from 'vitest';
import { validateUsername } from './authRules';
import { suggestUsername } from './usernameSuggestion';

describe('suggestUsername', () => {
  it.each([
    ['Sam Sample', 'sam.sample'],
    ['  Sam   Sample  ', 'sam.sample'],
    ['SAM', 'sam'],
    ['Sam90', 'sam90'],
    ['J.R. Sample', 'j.r.sample'],
    ['Anne-Marie Sample', 'anne-marie.sample'],
    ['big_sam', 'big_sam'],
    ['Al B', 'al.b'],
    ['007', '007'],
  ])('joins the words of %s with dots', (name, username) => {
    expect(suggestUsername(name)).toBe(username);
  });

  it.each([
    ['José Álvarez', 'jose.alvarez'],
    ['Zoë Müller-Lüdenscheidt', 'zoe.muller-ludenscheidt'],
    ['Nguyễn Đức', 'nguyen.duc'],
    ['Łukasz Żółć', 'lukasz.zolc'],
    ['Søren Kjær', 'soren.kjaer'],
    ['Weiß', 'weiss'],
    ['WEIẞ', 'weiss'],
    ['Işıl İnan', 'isil.inan'],
    ['Þór Æsir', 'thor.aesir'],
    // The same name typed with separate accents.
    ['Jose\u0301', 'jose'],
  ])('writes %s without accents', (name, username) => {
    expect(suggestUsername(name)).toBe(username);
  });

  it.each([
    ["Sean O'Brien", 'sean.obrien'],
    ['Sean O’Brien', 'sean.obrien'],
    ['Kaʻiulani', 'kaiulani'],
    ['Sam 🔥 Sample 🏋🏽‍♀️', 'sam.sample'],
    ['🔥Sam🔥', 'sam'],
    ['Sam™ Sample®', 'sam.sample'],
    ['Sam (Gym) Sample', 'sam.gym.sample'],
    ['sam@example.com', 'sam.example.com'],
    ['Sam/Sample', 'sam.sample'],
    ['--Sam-- _Sample_', 'sam.sample'],
    ['...Sam...', 'sam'],
    ['Sam\nSample', 'sam.sample'],
    // Full-width and styled letters are the same letters.
    ['Ｓａｍ', 'sam'],
    ['𝓢𝓪𝓶 𝓢𝓪𝓶𝓹𝓵𝓮', 'sam.sample'],
  ])('drops the symbols from %s', (name, username) => {
    expect(suggestUsername(name)).toBe(username);
  });

  it.each([
    '',
    '   ',
    'Al',
    'A',
    '李',
    '李娜',
    'Анна Иванова',
    'محمد',
    'Ολγα',
    '🔥🔥',
    '...',
    '- _',
  ])('has nothing to suggest for "%s"', (name) => {
    expect(suggestUsername(name)).toBeNull();
  });

  it('leaves out words it cannot spell instead of guessing at them', () => {
    expect(suggestUsername('Sam 李')).toBe('sam');
    expect(suggestUsername('Анна Smith')).toBe('smith');
    // Never half a word: "Əliyev" must not turn into "liyev".
    expect(suggestUsername('Əliyev')).toBeNull();
    expect(suggestUsername('Sam李')).toBeNull();
  });

  it('keeps to 32 characters, ending on a whole word where it can', () => {
    expect(suggestUsername('Maximilian Alexander Featherstonehaugh')).toBe('maximilian.alexander');
    expect(suggestUsername('a'.repeat(80))).toBe('a'.repeat(32));
    expect(suggestUsername(`${'a'.repeat(32)} Sample`)).toBe('a'.repeat(32));
    expect(suggestUsername(`Al ${'b'.repeat(40)}`)).toBe(`al.${'b'.repeat(29)}`);
    expect(suggestUsername(`${'a'.repeat(31)}-sample`)).toBe('a'.repeat(31));
  });

  it('never suggests a username the rules refuse', () => {
    const pieces = [
      ...'aZ9.-_ \'"@é李🔥ßİﷺ½²ⅷ™\u0301\u200d',
      'Sam',
      'x'.repeat(30),
      '-'.repeat(33),
      '\ud83d',
    ];
    let seed = 7;
    const next = (limit: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % limit;
    };
    let suggested = 0;
    for (let round = 0; round < 4000; round += 1) {
      const name = Array.from({ length: next(9) }, () => pieces[next(pieces.length)]).join('');
      const username = suggestUsername(name);
      if (username === null) continue;
      suggested += 1;
      expect(validateUsername(username), JSON.stringify(name)).toBeNull();
      expect(username, JSON.stringify(name)).toMatch(/^[a-z0-9].*[a-z0-9]$/);
    }
    expect(suggested).toBeGreaterThan(1000);
  });
});
