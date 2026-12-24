import { describe, expect, it } from 'vitest';
import {
  foldedText,
  notePiece,
  searchCount,
  searchLoadedSessions,
  searchWords,
  wordRanges,
} from './workoutSearch';
import type { Exercise, TrackedMovement, TrackedWorkout } from './types';

const movement = (
  id: string,
  name: string,
  notes: string | null = null,
  setNotes: (string | null)[] = [],
  alternatives: string[] = [],
) =>
  ({
    id,
    order_index: 0,
    notes,
    exercise: { id: `exercise-${id}`, name, alternative_names: alternatives } as Exercise,
    sets: setNotes.map((note, index) => ({ id: `${id}-${index}`, notes: note })),
  }) as TrackedMovement;

const workout = (id: string, changes: Partial<TrackedWorkout> = {}) =>
  ({
    id,
    name: 'Session',
    workout_date: '2026-03-02',
    category: 'push',
    notes: null,
    duration_minutes: 45,
    is_sample: false,
    movements: [],
    ...changes,
  }) as unknown as TrackedWorkout;

const marked = (text: string, query: string) =>
  wordRanges(text, searchWords(query)).map(([start, end]) => text.slice(start, end));

describe('the words to search with', () => {
  it('are split at spaces, once each, without case or accents', () => {
    expect(searchWords('  Bench  PRESS bench ')).toEqual(['bench', 'press']);
    expect(searchWords('Rückentag')).toEqual(['ruckentag']);
    expect(foldedText('Straße ÉPAULE')).toBe('strasse epaule');
  });

  it('are none until two letters are typed', () => {
    expect(searchWords('')).toEqual([]);
    expect(searchWords(' a ')).toEqual([]);
    expect(searchWords('a a')).toEqual([]);
    expect(searchWords('ab')).toEqual(['ab']);
    expect(searchWords('a b')).toEqual(['a', 'b']);
  });

  it('keep the vowel signs that other scripts spell with', () => {
    expect(foldedText('कि')).not.toBe(foldedText('का'));
  });
});

describe('marking the words', () => {
  it('marks them as they are written', () => {
    expect(marked('Barbell Bench Press', 'press bench')).toEqual(['Bench', 'Press']);
    expect(marked('Rückentag', 'ruck')).toEqual(['Rück']);
    expect(marked('Große Straße', 'strasse')).toEqual(['Straße']);
    // An accent written as a character of its own belongs to its letter.
    expect(marked('Ru\u0308cken', 'ru')).toEqual(['Ru\u0308']);
  });

  it('joins words that overlap or touch and leaves out what is not there', () => {
    expect(marked('Overhead', 'over verh')).toEqual(['Overh']);
    expect(marked('Squat', 'press')).toEqual([]);
  });

  it('takes wildcards as they are', () => {
    expect(marked('Went 100% today', '0%')).toEqual(['0%']);
    expect(marked('Anything', '%%')).toEqual([]);
    expect(marked('a.b', '.*')).toEqual([]);
  });
});

describe('the piece of a note', () => {
  const long = `${'Warmed up slowly and kept the rest short. '.repeat(5)}Left shoulder clicked on the last set, so I stopped there. ${'Then stretched for ten minutes. '.repeat(4)}`;

  it('is the whole of a short note, on one line', () => {
    expect(notePiece(' Slept\n badly ', ['slept'])).toBe('Slept badly');
  });

  it('is cut between words around the first word found', () => {
    const piece = notePiece(long, ['clicked']);
    expect(piece).toMatch(/^…\S/);
    expect(piece).toMatch(/\S…$/);
    expect(piece).toContain('shoulder clicked on the last set');
    expect(piece.length).toBeLessThanOrEqual(92);
    expect(long).toContain(piece.slice(1, -1));
    expect(long[long.indexOf(piece.slice(1, -1)) - 1]).toBe(' ');
  });

  it('has no … at an end that is shown', () => {
    expect(notePiece(long, ['warmed'])).toMatch(/^Warmed/);
    expect(notePiece(`${long}Finish strong`, ['strong'])).toMatch(/Finish strong$/);
  });

  it('still shows a word longer than the piece and never half an emoji', () => {
    expect(notePiece('x'.repeat(300), ['xx'])).toMatch(/^x+…$/);
    const emoji = notePiece('💪'.repeat(100), ['none']);
    expect(emoji).toBe(`${'💪'.repeat(45)}…`);
  });
});

describe('searching the loaded sessions', () => {
  const sessions = [
    workout('newest', {
      name: 'Garage day',
      notes: 'Slept badly',
      movements: [
        movement('press', 'Overhead Press', 'Left shoulder sore', [], ['Military Press']),
        movement('squat', 'Back Squat', null, [null, 'Belt slipped']),
      ],
    }),
    workout('older', {
      name: 'Legs',
      movements: [
        movement('extension', 'Leg Extension'),
        movement('bench', 'Barbell Bench Press', 'Elbow pain'),
      ],
    }),
  ];
  const ids = (query: string) =>
    searchLoadedSessions(sessions, searchWords(query)).map((result) => result.id);
  const places = (query: string) =>
    searchLoadedSessions(sessions, searchWords(query))[0].matches.map((match) => [
      match.exercise_name,
      match.other_name,
      match.note,
    ]);

  it('finds names, exercises, their other names and every kind of note', () => {
    expect(places('garage')).toEqual([]);
    expect(places('slept')).toEqual([[null, null, 'Slept badly']]);
    expect(places('overhead')).toEqual([['Overhead Press', null, null]]);
    expect(places('military')).toEqual([['Overhead Press', 'Military Press', null]]);
    expect(places('sore')).toEqual([['Overhead Press', null, 'Left shoulder sore']]);
    expect(places('slipped')).toEqual([['Back Squat', null, 'Belt slipped']]);
    expect(ids('press')).toEqual(['newest', 'older']);
    expect(ids('')).toEqual([]);
  });

  it('finds an unnamed import by the type it shows', () => {
    const imported = [
      workout('push', { name: 'Imported workout · 2024-01-01' }),
      workout('custom', {
        name: 'Imported workout · 2024-01-02',
        workout_type: { name: 'Kettlebells' } as TrackedWorkout['workout_type'],
      }),
    ];
    const found = (query: string) =>
      searchLoadedSessions(imported, searchWords(query)).map((result) => result.id);
    expect(found('push')).toEqual(['push']);
    expect(found('kettle')).toEqual(['custom']);
    expect(found('imported')).toEqual([]);
  });

  it('keeps the words of one search together', () => {
    expect(ids('garage slept')).toEqual(['newest']);
    expect(ids('bench elbow')).toEqual(['older']);
    expect(ids('leg press')).toEqual([]);
    expect(ids('extension elbow')).toEqual([]);
  });

  it('says how many were found', () => {
    expect([0, 1, 1321].map(searchCount)).toEqual(['0 sessions', '1 session', '1,321 sessions']);
  });
});
