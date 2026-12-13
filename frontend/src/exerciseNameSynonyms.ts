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
  { pattern: /\bpec(?:toral)? fl(?:y|ies)\b/g, standard: 'pec deck' },
  { pattern: /\bskull[ -]+crushers?\b/g, standard: 'skullcrusher' },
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
