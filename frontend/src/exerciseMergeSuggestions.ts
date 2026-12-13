import { equipmentSearchTerms, exerciseEquipment } from './exerciseEquipment';
import { canMergeExercises, mergeChanges, muscles } from './exerciseMergeCompatibility';
import { searchTokens } from './exerciseSearch';
import { standardWord, standardWording } from './exerciseNameSynonyms';
import type { Exercise } from './types';

/** Words that describe the usual way of doing an exercise, so they never tell two apart. */
const FILLER = new Set([
  ...['flat', 'the', 'a', 'an', 'and', 'with', 'on', 'of', 'exercise'],
  ...['grip', 'wide', 'underhand', 'overhand', 'neutral', 'bar'],
]);

/**
 * Words that make a name another exercise, whichever of the two names has them: a decline bench
 * press is not the bench press, and a goblet squat is not any squat.
 */
const VARIANT_WORDS = new Set([
  ...['sumo', 'deficit', 'decline', 'incline', 'assisted', 'kipping', 'negative', 'ring'],
  ...['diamond', 'knee', 'kneeling', 'handstand', 'spider', 'concentration', 'zottman'],
  ...['waiter', 'pinwheel', 'reverse', 'upright', 'meadow', 'seal', 'renegade', 'curtsy'],
  ...['21s', 'suspension', 'floor', 'adduction', 'adductor', 'abduction', 'abductor'],
  ...['bulgarian', 'goblet', 'hanging', 'box', 'pin', 'pause', 'paused', 'landmine', 'jump'],
  ...['jumping', 'close', 'romanian', 'stiff', 'snatch', 'hyperextension', 'front', 'split'],
  ...['squat', 'hammer', 'singleleg', 'high', 'tbar', 'zercher', 'safety', 'pistol', 'sissy'],
  ...['cossack', 'scapular', 'clap', 'plyo', 'plyometric', 'archer', 'pike'],
]);

/**
 * Words that make the custom exercise's name another exercise, but that a standard exercise's
 * name may add when it is the only one that fits: "Bicep Curl (Machine)" is the Machine Bicep
 * Preacher Curl, while "Squat (Machine)" could be the hack squat or the Smith machine squat.
 */
const QUALIFIER_WORDS = new Set(['overhead', 'preacher', 'hack', 'singlearm']);

/**
 * Variant words that change nothing beside these: a reverse lunge is a lunge, and a cable lateral
 * raise or fly is usually done one arm at a time anyway.
 */
const SAME_BESIDE: Record<string, string[]> = {
  reverse: ['lunge', 'pulldown', 'row'],
  close: ['pulldown', 'row', 'pull', 'chin'],
  singlearm: ['fly', 'lateral'],
};

/** Words written as one, and the name words they stand for, for highlighting. */
const JOINED_WORDS: Record<string, string[]> = {
  singlearm: ['single', 'arm'],
  singleleg: ['single', 'leg'],
};

/** Equipment preferred among equally good matches: the free-weight lift a name usually means. */
const EQUIPMENT_ORDER = ['Barbell', 'Dumbbell', 'EZ bar', 'Cable', 'Machine', 'Smith machine'];

/** How alike two names are, from 0 to 1, for listing a custom exercise's likely duplicates. */
export const SUGGESTED_MATCH = 0.6;
/** Close enough to point out on the custom exercise's own page. */
export const STRONG_MATCH = 0.8;
/** The most a name with another exercise's variant words scores: listed, never pointed out. */
const VARIANT_MATCH = 0.75;

interface NameWords {
  /** Name words other than equipment, singular, in order. */
  words: string[];
  /** Equipment the name itself mentions, such as Dumbbell for "DB". */
  equipment: Set<string>;
}

function singular(word: string): string {
  return word.length > 3 && word.endsWith('s') && !/(ss|us)$/.test(word) ? word.slice(0, -1) : word;
}

function nameWords(name: string): NameWords {
  const words: string[] = [];
  const equipment = new Set<string>();
  for (const token of searchTokens(standardWording(name))) {
    if (equipmentSearchTerms[token]) equipment.add(equipmentSearchTerms[token]);
    else if (!FILLER.has(token)) words.push(singular(token));
  }
  return {
    words: words.filter((word) => !SAME_BESIDE[word]?.some((other) => words.includes(other))),
    equipment,
  };
}

/** One edit apart: a typo, a missing or extra letter, or two swapped letters. */
function oneEditApart(first: string, second: string): boolean {
  if (Math.abs(first.length - second.length) > 1) return false;
  let start = 0;
  while (start < first.length && first[start] === second[start]) start += 1;
  const rest = (a: number, b: number) => first.slice(start + a) === second.slice(start + b);
  return (
    rest(1, 1) ||
    rest(1, 0) ||
    rest(0, 1) ||
    (first[start] === second[start + 1] && first[start + 1] === second[start] && rest(2, 2))
  );
}

function wordMatch(word: string, other: string): number {
  if (word === other) return 1;
  // An abbreviation, such as "ext" for "extension".
  if (word.length >= 3 && other.startsWith(word)) return 0.85;
  if (word.length >= 5 && other.length >= 5 && oneEditApart(word, other)) return 0.8;
  return 0;
}

/** Joins neighbouring words the other name writes as one, such as "pull down" for "pulldown". */
function joinAgainst(words: string[], other: string[]): { word: string; parts: string[] }[] {
  const joined: { word: string; parts: string[] }[] = [];
  for (let index = 0; index < words.length; index += 1) {
    const pair = words[index] + (words[index + 1] ?? '');
    if (index + 1 < words.length && other.includes(pair)) {
      joined.push({ word: pair, parts: [words[index], words[index + 1]] });
      index += 1;
    } else {
      joined.push({ word: words[index], parts: [words[index]] });
    }
  }
  return joined;
}

/**
 * How alike two names' words are, from 0 to 1, and which of the second name's words matched.
 * Extra words on either side lower the score rather than ruling the pair out.
 */
function wordSimilarity(mine: string[], theirs: string[]): { score: number; matched: string[] } {
  const own = joinAgainst(mine, theirs);
  const other = joinAgainst(
    theirs,
    own.map((item) => item.word),
  );
  if (!own.length || !other.length) return { score: 0, matched: [] };
  const used = new Set<number>();
  let total = 0;
  for (const { word } of own) {
    let best = 0;
    let bestIndex = -1;
    other.forEach((item, index) => {
      const value = used.has(index) ? 0 : wordMatch(word, item.word);
      if (value > best) [best, bestIndex] = [value, index];
    });
    if (bestIndex >= 0) {
      used.add(bestIndex);
      total += best;
    }
  }
  return {
    score: (2 * total) / (own.length + other.length),
    matched: [...used].flatMap((index) => other[index].parts),
  };
}

const sameGroup = (first: string, second: string) =>
  !!first.trim() && first.trim().toLocaleLowerCase() === second.trim().toLocaleLowerCase();

/** The same words in any order: "Bench Press Barbell" is the Barbell Bench Press. */
const sameName = (first: string, second: string) =>
  searchTokens(first).sort().join(' ') === searchTokens(second).sort().join(' ');

/** Whether a list has the word, or an abbreviation or misspelling of it. */
const hasWord = (words: string[], word: string) =>
  words.some((other) => wordMatch(other, word) > 0 || wordMatch(word, other) > 0);

/** Equipment a name gives that the exercise's own equipment fits. */
function equipmentFits(named: Set<string>, equipment: string): 'same' | 'near' | null {
  if (named.has(equipment) || (named.has('Machine') && equipment === 'Smith machine'))
    return 'same';
  // Strong and Hevy call the EZ bar a barbell: "Skullcrusher (Barbell)".
  if (
    (named.has('Barbell') && equipment === 'EZ bar') ||
    (named.has('EZ bar') && equipment === 'Barbell')
  )
    return 'near';
  return null;
}

/** Whether the names differ by a word that makes one of them another exercise. */
function variantClash(mine: string[], theirs: string[], onlyFit: boolean): boolean {
  const mineOnly = mine.filter((word) => !hasWord(theirs, word));
  const theirsOnly = theirs.filter((word) => !hasWord(mine, word));
  return (
    mineOnly.some((word) => VARIANT_WORDS.has(word) || QUALIFIER_WORDS.has(word)) ||
    theirsOnly.some((word) => VARIANT_WORDS.has(word)) ||
    (!onlyFit && theirsOnly.some((word) => QUALIFIER_WORDS.has(word)))
  );
}

/** The equipment a custom exercise's name gives, or else its own setting. */
function sourceEquipment(source: Exercise, named: Set<string>): string[] {
  return named.size
    ? [...named]
    : [exerciseEquipment(source.equipment)].filter((item) => item !== 'Unspecified');
}

export interface MergeSuggestion {
  exercise: Exercise;
  /** From 0 to 1. */
  score: number;
  /** Merging needs no changes to the custom exercise first. */
  ready: boolean;
  /** Words of the standard exercise's name that match, for highlighting. */
  matchedWords: string[];
}

/**
 * How closely a custom exercise's name matches a standard exercise, or null when it cannot.
 * `onlyFit` says the standard exercise is the only one of its equipment whose name has all the
 * custom name's words, so the words its name adds still describe the same exercise.
 */
export function mergeSuggestion(
  source: Exercise,
  target: Exercise,
  { onlyFit = false }: { onlyFit?: boolean } = {},
): MergeSuggestion | null {
  if (target.is_custom || !mergeChanges(source, target)) return null;
  const ready = canMergeExercises(source, target);
  if (target.alternative_names?.some((name) => sameName(name, source.name))) {
    return { exercise: target, score: 1, ready, matchedWords: [] };
  }
  const mine = nameWords(source.name);
  const theirs = nameWords(target.name);
  const targetEquipment = exerciseEquipment(target.equipment);
  // Equipment named in the custom exercise rules out other variants: "DB press" is never the
  // barbell one.
  const fit = mine.equipment.size ? equipmentFits(mine.equipment, targetEquipment) : 'same';
  if (!fit && ![...theirs.equipment].some((item) => mine.equipment.has(item))) return null;
  // Equipment counts as one more word, from the name or else the custom exercise's setting.
  const equipment = sourceEquipment(source, mine.equipment);
  const equipmentWord = (items: string[]) => items.map((item) => `[${item}]`);
  const ownWords = [...mine.words, ...equipmentWord(equipment.slice(0, 1))];
  const targetWord = fit === 'near' ? equipment.slice(0, 1) : [targetEquipment];
  // A standard exercise is also known by its other names: "Full squat" is close to "Squat", one
  // of the Back Squat's.
  let best: { score: number; matched: string[] } | null = null;
  for (const name of [target.name, ...(target.alternative_names ?? [])]) {
    const words = name === target.name ? theirs.words : nameWords(name).words;
    const similarity = wordSimilarity(ownWords, [
      ...words,
      ...equipmentWord(equipment.length ? targetWord : []),
    ]);
    let score = similarity.score * (fit === 'near' ? 0.95 : 1);
    if (variantClash(mine.words, words, onlyFit && name === target.name))
      score = Math.min(score, VARIANT_MATCH);
    if (!best || score > best.score) best = { score, matched: similarity.matched };
  }
  if (!best) return null;
  // A name match that works different muscles is most likely another exercise. A custom
  // exercise credited only to a whole group, such as an imported "Shoulders", shares it.
  const targetMuscles = muscles(target);
  const sharesMuscle =
    muscles(source).some((muscle) => targetMuscles.includes(muscle)) ||
    sameGroup(source.muscle_group, target.muscle_group);
  const score = best.score * (sharesMuscle ? 1 : 0.75);
  const equipmentWords = searchTokens(target.name).filter(
    (token) => equipmentSearchTerms[token] && mine.equipment.has(equipmentSearchTerms[token]),
  );
  const matched = best.matched.flatMap((word) => [word, ...(JOINED_WORDS[word] ?? [])]);
  return { exercise: target, score, ready, matchedWords: [...matched, ...equipmentWords] };
}

/**
 * The one standard exercise whose own name has every word of the custom exercise's, with
 * equipment that fits, if only one does.
 */
function onlyFitId(source: Exercise, exercises: Exercise[]): string | null {
  const mine = nameWords(source.name);
  const equipment = new Set(sourceEquipment(source, mine.equipment));
  if (!mine.words.length) return null;
  const fits = exercises.filter((target) => {
    if (target.is_custom || !mergeChanges(source, target)) return false;
    if (equipment.size && !equipmentFits(equipment, exerciseEquipment(target.equipment)))
      return false;
    const words = nameWords(target.name).words;
    return mine.words.every((word) => hasWord(words, word));
  });
  return fits.length === 1 ? fits[0].id : null;
}

const equipmentRank = (exercise: Exercise) => {
  const index = EQUIPMENT_ORDER.indexOf(exerciseEquipment(exercise.equipment));
  return index < 0 ? EQUIPMENT_ORDER.length : index;
};

/**
 * Standard exercises a custom exercise most likely duplicates, best first: "Lateral raises"
 * suggests Lateral Raise, "Military press" suggests Overhead Press.
 */
export function mergeSuggestions(
  source: Exercise,
  exercises: Exercise[],
  { limit = 3, minimum = SUGGESTED_MATCH }: { limit?: number; minimum?: number } = {},
): MergeSuggestion[] {
  if (!source.is_custom) return [];
  const ownEquipment = exerciseEquipment(source.equipment);
  const fitId = onlyFitId(source, exercises);
  return exercises
    .flatMap((target) => {
      const suggestion = mergeSuggestion(source, target, { onlyFit: target.id === fitId });
      return suggestion && suggestion.score >= minimum ? [suggestion] : [];
    })
    .sort(
      (first, second) =>
        second.score - first.score ||
        Number(second.ready) - Number(first.ready) ||
        Number(exerciseEquipment(second.exercise.equipment) === ownEquipment) -
          Number(exerciseEquipment(first.exercise.equipment) === ownEquipment) ||
        equipmentRank(first.exercise) - equipmentRank(second.exercise) ||
        first.exercise.name.length - second.exercise.name.length ||
        first.exercise.name.localeCompare(second.exercise.name),
    )
    .slice(0, limit);
}

/** Whether a word of a suggested exercise's name matched the custom exercise's name. */
export function isMatchedWord(word: string, matchedWords: readonly string[]): boolean {
  const { words, equipment } = nameWords(word);
  const tokens = [
    ...words,
    ...searchTokens(word).filter((token) => equipmentSearchTerms[token] && equipment.size),
  ];
  // "Shoulder" in Dumbbell Shoulder Press matched as "overhead".
  const matched = (token: string) =>
    matchedWords.includes(token) || matchedWords.includes(standardWord(token) ?? '');
  return tokens.length > 0 && tokens.every(matched);
}
