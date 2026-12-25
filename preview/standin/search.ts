/** Past workouts by their name, an exercise or a word in their notes: workout_search.py. */
import type { Account } from './account';
import { byText, Refusal, type Row } from './lib';

const PAGE = 10;
const UNNAMED = /^\s*(imported workout\b|$)/i;

/** Text without case or accents. */
const folded = (text: string) =>
  text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replaceAll('ß', 'ss');
const hasEvery = (words: string[], ...texts: string[]) =>
  words.every((word) => texts.some((text) => text.includes(word)));
const hasAny = (words: string[], text: string) => words.some((word) => text.includes(word));

export function searchWorkouts(account: Account, query: string, page: number): Row {
  if (query.length > 100 || !(page >= 1)) throw new Refusal(422, 'Search with up to 100 characters.', 'validation_error');
  const words = [...new Set(folded(query).split(/\s+/).filter(Boolean))];
  const read: Row = { total: 0, page, page_size: PAGE, results: [] };
  if (words.join('').length < 2) return read;
  const names = new Map<string, Row>(
    account.db.exercises.map((exercise) => {
      const all: string[] = [exercise.name, ...(exercise.is_custom ? [] : (exercise.alternative_names ?? []))];
      return [
        exercise.id,
        { name: exercise.name, folded: folded(exercise.name), found: all.find((item) => hasEvery(words, folded(item))) },
      ];
    }),
  );
  const nameOf = (movement: Row) => names.get(account.exercise(movement.exercise_id).id)!;
  const builtin = (id: string) => account.db.workout_types.find((type) => type.id === id && !type.is_custom)?.name ?? '';
  const shownName = (workout: Row) =>
    folded(UNNAMED.test(workout.name) ? (account.workoutType(workout)?.name ?? builtin(workout.category)) : workout.name);
  const noteOf = (movement: Row): string | null =>
    [movement.notes, ...movement.sets.map((set: Row) => set.notes)].find(
      (note) => note && hasAny(words, folded(note)) && hasEvery(words, nameOf(movement).folded, folded(note)),
    ) ?? null;
  const found = account.db.workouts
    .filter(
      (workout) =>
        hasEvery(words, shownName(workout), folded(workout.notes ?? '')) ||
        workout.movements.some((movement: Row) => nameOf(movement).found || noteOf(movement)),
    )
    .sort((a, b) => byText(b.workout_date, a.workout_date) || byText(b.created_at, a.created_at) || byText(a.id, b.id));
  read.total = found.length;
  read.results = found.slice((page - 1) * PAGE, page * PAGE).map((workout) => {
    const own = folded(workout.notes ?? '');
    const nothing = { movement_id: null, exercise_id: null, exercise_name: null, other_name: null, note: null };
    return {
      id: workout.id,
      name: workout.name,
      workout_date: workout.workout_date,
      category: workout.category,
      workout_type_id: workout.workout_type_id,
      duration_minutes: workout.duration_minutes,
      is_sample: workout.is_sample,
      exercise_ids: workout.movements.map((movement: Row) => movement.exercise_id),
      matches: [
        ...(own && hasAny(words, own) && hasEvery(words, shownName(workout), own) ? [{ ...nothing, note: workout.notes }] : []),
        ...workout.movements.flatMap((movement: Row) => {
          const { name, found: found_name } = nameOf(movement);
          const note = noteOf(movement);
          if (!note && !found_name) return [];
          return [
            {
              movement_id: movement.id,
              exercise_id: movement.exercise_id,
              exercise_name: name,
              other_name: found_name && found_name !== name ? found_name : null,
              note,
            },
          ];
        }),
      ],
    };
  });
  return read;
}
