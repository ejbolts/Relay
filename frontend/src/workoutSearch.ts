import { workoutDisplayName } from './trainingSummary';
import type { TrackedWorkout, WorkoutCategory } from './types';

/**
 * Finding past sessions by their name, an exercise or a word in their notes. The server searches
 * every session (`backend/app/workout_search.py`); the same rule runs here over the sessions
 * already loaded when it cannot be reached, and marks the words in what is shown.
 */

export const MIN_SEARCH_LETTERS = 2;
export const MAX_SEARCH_LENGTH = 100;

/** A place in a session where the words were found. */
export interface SessionSearchMatch {
  /** The exercise it is about; all null for the session's own name or notes. */
  movement_id: string | null;
  exercise_id: string | null;
  exercise_name: string | null;
  /** The exercise's other name that has the words, such as Military Press for Overhead Press. */
  other_name: string | null;
  /** The note that has them. */
  note: string | null;
}

export interface SessionSearchResult {
  id: string;
  name: string;
  workout_date: string;
  category: WorkoutCategory;
  workout_type_id: string | null;
  duration_minutes: number | null;
  is_sample: boolean;
  /** Its exercises in order, as a session with strength and cardio is named after both. */
  exercise_ids: string[];
  /** Empty when only the session's name has the words. */
  matches: SessionSearchMatch[];
}

export interface SessionSearchAnswer {
  total: number;
  page: number;
  page_size: number;
  results: SessionSearchResult[];
}

/**
 * Accents, as the server removes them. Marks that spell the sounds of other scripts, such as
 * Hindi's vowels, stay.
 */
const ACCENTS = /[\u0300-\u036f]/g;

function foldedCharacter(character: string): string {
  return character
    .normalize('NFKD')
    .replace(ACCENTS, '')
    .toLowerCase()
    .replace('ß', 'ss')
    .replace('ς', 'σ');
}

/** Text without case or accents, so "ruckentag" finds "Rückentag". */
export function foldedText(text: string): string {
  if (/^[\x20-\x7e]*$/.test(text)) return text.toLowerCase();
  return Array.from(text, foldedCharacter).join('');
}

/** The words to look for, or none when there is too little to search with. */
export function searchWords(query: string): string[] {
  const words = [...new Set(foldedText(query).split(/\s+/).filter(Boolean))];
  return Array.from(words.join('')).length >= MIN_SEARCH_LETTERS ? words : [];
}

const hasEvery = (words: string[], ...texts: string[]) =>
  words.every((word) => texts.some((text) => text.includes(word)));
const hasAny = (words: string[], text: string) => words.some((word) => text.includes(word));

/**
 * Where the words are in the text as it is written, in order and without overlaps. An accent
 * belongs to its letter, and "ss" finds the whole of "ß".
 */
export function wordRanges(text: string, words: string[]): [start: number, end: number][] {
  let folded = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let at = 0;
  for (const character of text) {
    const plain = foldedCharacter(character);
    for (let index = 0; index < plain.length; index += 1) {
      starts.push(at);
      ends.push(at + character.length);
    }
    folded += plain;
    at += character.length;
    // A separate accent mark leaves nothing behind and is marked with the letter before it.
    if (!plain && ends.length) ends[ends.length - 1] = at;
  }
  const found: [number, number][] = [];
  for (const word of words)
    for (let index = folded.indexOf(word); index >= 0; index = folded.indexOf(word, index + 1))
      found.push([starts[index], ends[index + word.length - 1]]);
  found.sort((first, second) => first[0] - second[0]);
  const merged: [number, number][] = [];
  for (const range of found) {
    const last = merged.at(-1);
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push(range);
  }
  return merged;
}

/** The longest piece of a note shown with a result, and how much of it may come before the word. */
const PIECE_LENGTH = 90;
const BEFORE_WORD = 30;

/** The part of a note around the first of the words, on one line, with … where text is left out. */
export function notePiece(note: string, words: string[]): string {
  const text = note.trim().replace(/\s+/g, ' ');
  if (text.length <= PIECE_LENGTH) return text;
  const first = wordRanges(text, words)[0]?.[0] ?? 0;
  let start = Math.max(0, Math.min(first - BEFORE_WORD, text.length - PIECE_LENGTH));
  let end = Math.min(text.length, start + PIECE_LENGTH);
  // Cut between words, unless that would cut into the word that was found or lose half the piece.
  const spaceBefore = start > 0 ? text.indexOf(' ', start - 1) : -1;
  if (spaceBefore >= 0 && spaceBefore < first) start = spaceBefore + 1;
  const spaceAfter = end < text.length ? text.lastIndexOf(' ', end) : -1;
  if (spaceAfter > Math.max(first, start + PIECE_LENGTH / 2)) end = spaceAfter;
  // Never half of a character that takes two units, such as an emoji.
  if (/[\udc00-\udfff]/.test(text[start] ?? '')) start += 1;
  if (/[\ud800-\udbff]/.test(text[end - 1] ?? '')) end -= 1;
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
}

/** The places in a session that have the words, or null when it does not match. */
function sessionMatches(workout: TrackedWorkout, words: string[]): SessionSearchMatch[] | null {
  // An unnamed import shows its type, so that is its name here too.
  const name = foldedText(workoutDisplayName({ ...workout, movements: [] }));
  const notes = foldedText(workout.notes ?? '');
  const own = hasEvery(words, name, notes);
  const matches: SessionSearchMatch[] = [];
  if (own && hasAny(words, notes))
    matches.push({
      movement_id: null,
      exercise_id: null,
      exercise_name: null,
      other_name: null,
      note: workout.notes,
    });
  for (const { id, exercise, notes: movementNote, sets } of workout.movements) {
    const exerciseName = foldedText(exercise.name);
    const named = [exercise.name, ...(exercise.alternative_names ?? [])].find((item) =>
      hasEvery(words, foldedText(item)),
    );
    const note = [movementNote, ...sets.map((item) => item.notes)].find((item) => {
      if (!item) return false;
      const folded = foldedText(item);
      return hasAny(words, folded) && hasEvery(words, exerciseName, folded);
    });
    if (named || note)
      matches.push({
        movement_id: id,
        exercise_id: exercise.id,
        exercise_name: exercise.name,
        other_name: named && named !== exercise.name ? named : null,
        note: note ?? null,
      });
  }
  return own || matches.length ? matches : null;
}

/**
 * The loaded sessions with every word, newest first. The words belong together, as on the server:
 * they are in a session's own name and notes, or in one exercise's name and one of its notes.
 */
export function searchLoadedSessions(
  workouts: TrackedWorkout[],
  words: string[],
): SessionSearchResult[] {
  if (!words.length) return [];
  return workouts.flatMap((workout) => {
    const matches = sessionMatches(workout, words);
    if (!matches) return [];
    return {
      id: workout.id,
      name: workout.name,
      workout_date: workout.workout_date,
      category: workout.category,
      workout_type_id: workout.workout_type_id ?? null,
      duration_minutes: workout.duration_minutes,
      is_sample: workout.is_sample,
      exercise_ids: workout.movements.map((movement) => movement.exercise.id),
      matches,
    };
  });
}

/** What the search says above its results, spoken as it changes. */
export function searchCount(total: number): string {
  return `${total.toLocaleString('en-GB')} ${total === 1 ? 'session' : 'sessions'}`;
}
