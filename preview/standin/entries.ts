/** Which stored entry each exercise of a save goes on with: entries_before in repeated_exercises.py. */
import { groupBy, type Row } from './lib';

interface Content {
  sets: string[];
  /** Every value in the sets with the place of its field. */
  values: Set<string>;
  notes: string | null;
  settings: string;
  all: string;
}

const MOST_READINGS = 1000;

function contentOf(movement: Row, fields: string[]): Content {
  // Apps give a set without a machine the only one its exercise has.
  const only = movement.machine_photos.length === 1 ? movement.machine_photos[0].id : null;
  const rows: string[][] = movement.sets.map((set: Row) =>
    fields.map((field) => JSON.stringify(set[field] ?? (field === 'machine_photo_id' ? only : null))),
  );
  const sets = rows.map((row) => row.join());
  const settings = JSON.stringify(movement.machine_settings.map((item: Row) => [item.name, item.value]).sort());
  return {
    sets,
    values: new Set(rows.flatMap((row) => row.map((value, place) => `${place} ${value}`))),
    notes: movement.notes ?? null,
    settings,
    all: JSON.stringify([sets, movement.notes ?? null, settings]),
  };
}

/** Every way to give `count` of these places in turn, in Python's order of permutations. */
function* permutations(places: number[], count: number): Generator<number[]> {
  if (!count) yield [];
  else
    for (const [index, place] of places.entries())
      for (const rest of permutations([...places.slice(0, index), ...places.slice(index + 1)], count - 1))
        yield [place, ...rest];
}

/** The places before and after of the same entry: the reading that keeps the most as it was. */
function sameEntries(before: Content[], after: Content[]): Array<[number, number]> {
  if (before.length > after.length) return sameEntries(after, before).map(([now, was]) => [was, now]);
  let start = 0;
  while (start < before.length && before[start].all === after[start].all) start += 1;
  let end = 0;
  while (end < before.length - start && before[before.length - 1 - end].all === after[after.length - 1 - end].all) end += 1;
  const places = (length: number) => Array.from({ length: length - end - start }, (_, index) => start + index);
  const old = places(before.length);
  const left = places(after.length);
  const same: Array<[number, number]> = Array.from({ length: start }, (_, place) => [place, place]);
  for (let place = 1; place <= end; place += 1) same.push([before.length - place, after.length - place]);

  const kept = (reading: number[]): number[] => {
    const total = (value: (was: Content, now: Content) => number) =>
      reading.reduce((all, now, index) => all + value(before[old[index]], after[now]), 0);
    return [
      total((was, now) => +(was.all === now.all)),
      total((was, now) => +(was.notes !== null && was.notes === now.notes)),
      total((was, now) => +(was.sets.join('|') === now.sets.join('|'))),
      -reading.reduce((all, first, index) => all + reading.slice(index + 1).filter((second) => first > second).length, 0),
      total((was, now) => [...was.values].filter((value) => now.values.has(value)).length),
    ];
  };
  const more = (a: number[], b: number[]) => {
    const at = a.findIndex((value, index) => value !== b[index]);
    return at >= 0 && a[at] > b[at];
  };

  let readings = 1;
  for (let index = 0; index < old.length; index += 1) readings *= left.length - index;
  if (readings <= MOST_READINGS) {
    let best: number[] | null = null;
    let most: number[] = [];
    for (const reading of permutations(left, old.length)) {
      const value = kept(reading);
      if (!best || more(value, most)) [best, most] = [reading, value];
    }
    return [...same, ...old.map((was, index): [number, number] => [was, best![index]])];
  }
  // Too many to try every way: the unchanged ones in turn, then the others in turn.
  const others: number[] = [];
  for (const was of old) {
    const at = left.findIndex((now) => before[was].all === after[now].all);
    if (at < 0) others.push(was);
    else same.push([was, left.splice(at, 1)[0]]);
  }
  return [...same, ...others.slice(0, left.length).map((was, index): [number, number] => [was, left[index]])];
}

/** The new place of each stored entry by its old order number; one that is gone has none. */
export function placesAfter(stored: Row[], sent: Row[], fields: string[]): Map<number, number> {
  const places = new Map<number, number>();
  const after = groupBy(sent.map((movement, place) => ({ movement, place })), ({ movement }) => movement.exercise_id as string);
  for (const [exercise, before] of groupBy(stored, (movement) => movement.exercise_id as string)) {
    const now = after.get(exercise);
    if (!now) continue;
    const pairs = sameEntries(
      before.map((movement) => contentOf(movement, fields)),
      now.map(({ movement }) => contentOf(movement, fields)),
    );
    for (const [was, is] of pairs) places.set(before[was].order_index, now[is].place);
  }
  return places;
}
