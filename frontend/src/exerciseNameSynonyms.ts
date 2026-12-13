/**
 * The other words people use for an exercise, for matching a name that may mean a standard
 * exercise: the merge suggestions and an import's mapping choices both read these. Names that
 * can only mean one standard exercise, such as Military Press, are the server's
 * `EXERCISE_ALIAS_GROUPS` instead, which file them under that exercise without asking.
 */

/** Short forms people use for a whole exercise name. */
const ACRONYMS: Record<string, string> = {
  rdl: 'romanian deadlift',
  rdls: 'romanian deadlift',
  sldl: 'stiff leg deadlift',
  ohp: 'overhead press',
};

/** Other names for the same movement, and the words they use in place of the standard ones. */
const PHRASES: { pattern: RegExp; standard: string; words?: Record<string, string> }[] = [
  { pattern: /\bhamstrings? curls?\b/g, standard: 'leg curl' },
  { pattern: /\bpec(?:toral)? fl(?:y|ys|ies|yes)\b/g, standard: 'pec deck' },
  { pattern: /\bskull[ -]+crushers?\b/g, standard: 'skullcrusher' },
  // A crossover is a cable fly, and a chest fly is a fly.
  { pattern: /\bcable(?: fl(?:y|ys|ies|yes))?[ -]+cross[ -]?overs?\b/g, standard: 'cable fly' },
  { pattern: /\bchest fl(?:y|ys|ies|yes)\b/g, standard: 'fly' },
  { pattern: /\bpress[ -]?downs?\b/g, standard: 'pushdown' },
  { pattern: /\bplate[ -]+loaded\b/g, standard: 'machine' },
  { pattern: /\b(?:cross[ -]?body hammer|pinwheel) curls?\b/g, standard: 'hammer curl' },
  { pattern: /\bhik(?:e|es|ing)\b/g, standard: 'walking' },
  { pattern: /\bnarrow\b/g, standard: 'close' },
  { pattern: /\bt[ -]?bar\b/g, standard: 'tbar' },
  // Words for how a move is set up that leave it the same exercise.
  { pattern: /\biso[ -]?lateral\b/g, standard: '' },
  { pattern: /\bbent[ -]+over\b/g, standard: '' },
  { pattern: /\bv[ -]+(?:bar|grip|handle)\b/g, standard: '' },
  { pattern: /\bchest[ -]+supported (?=(?:reverse|rear delt) fl)/g, standard: '' },
  // One side at a time, written as one word so the two never read as separate matches.
  { pattern: /\b(?:single|one)[ -]+arm(?:ed)?\b/g, standard: 'singlearm' },
  { pattern: /\b(?:single|one)[ -]+leg(?:ged)?\b/g, standard: 'singleleg' },
  // A shoulder press is an overhead press with any equipment: "Shoulder Press" may be the
  // barbell Overhead Press or a dumbbell or machine press, which its equipment tells apart.
  {
    pattern: /\b(?:shoulder|military)[ -]+press(?:es)?\b/g,
    standard: 'overhead press',
    words: { shoulder: 'overhead', military: 'overhead' },
  },
];

const WORDS: Record<string, string> = Object.assign(
  {},
  ...PHRASES.map((phrase) => phrase.words ?? {}),
);

/**
 * An exercise name in lower case with shorthand and synonyms written the standard way:
 * "OHP" and "Shoulder press" both read "overhead press".
 */
export function standardWording(name: string): string {
  return PHRASES.reduce(
    (text, { pattern, standard }) => text.replace(pattern, standard),
    name
      .toLocaleLowerCase()
      .split(/([^\p{L}\p{N}]+)/u)
      .map((part) => ACRONYMS[part] ?? part)
      .join(''),
  );
}

/** The standard word a synonym's word stands for, such as "overhead" for "shoulder". */
export function standardWord(word: string): string | undefined {
  return WORDS[word.toLocaleLowerCase()];
}
