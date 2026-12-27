import { describe, expect, it } from 'vitest';
import { changesFromSave } from './savedCopyChange';

/** `copies` with a save the server answered with `answer`. */
function after(copies: Record<string, unknown>, method: string, url: string, answer?: unknown) {
  const next = { ...copies };
  for (const { key, change } of changesFromSave(method, url, answer))
    // Made twice, as when it is in the answer already.
    if (key in next) next[key] = change(change(next[key]));
  return next;
}
const key = (path: string) => `response:/api/${path}`;

describe('what a save changes in the saved copies', () => {
  it('replaces, adds and removes one item of a list', () => {
    const routines = { [key('routines')]: [{ id: 'a', name: 'A' }, { id: 'b' }] };
    const saved = { id: 'a', name: 'New' };
    expect(after(routines, 'PUT', '/api/routines/a', saved)).toEqual({
      [key('routines')]: [saved, { id: 'b' }],
    });
    expect(after(routines, 'POST', '/api/routines', { id: 'c' })).toEqual({
      [key('routines')]: [{ id: 'a', name: 'A' }, { id: 'b' }, { id: 'c' }],
    });
    expect(after(routines, 'DELETE', '/api/routines/a')).toEqual({
      [key('routines')]: [{ id: 'b' }],
    });
  });

  it('puts a new weight goal first and ends the one before it', () => {
    const goals = { [key('body-weight-goals')]: [{ id: 'old', active: true }] };
    expect(after(goals, 'POST', '/api/body-weight-goals', { id: 'new', active: true })).toEqual({
      [key('body-weight-goals')]: [
        { id: 'new', active: true },
        { id: 'old', active: false },
      ],
    });
  });

  it('keeps body measurements by day, newest first', () => {
    const day = (date: string, waist = 80) => ({ measurement_date: date, waist });
    const copies = { [key('body-sizes')]: [day('2026-12-20'), day('2026-12-01')] };
    expect(after(copies, 'PUT', '/api/body-sizes', day('2026-12-10'))).toEqual({
      [key('body-sizes')]: [day('2026-12-20'), day('2026-12-10'), day('2026-12-01')],
    });
    expect(after(copies, 'PUT', '/api/body-sizes', day('2026-12-01', 79))).toEqual({
      [key('body-sizes')]: [day('2026-12-20'), day('2026-12-01', 79)],
    });
  });

  it("moves Home's copy with the split only when the answer names the day there", () => {
    const home = { training_split: { step: 1 }, recommendation: { split_step: 1 } };
    const copies = { [key('training-split')]: { step: 1 }, 'dashboard-v2': home };
    const split = { step: 2 };
    const changed = { ...copies, [key('training-split')]: split };
    const day = '?on_date=2026-12-25';
    const move = `/api/training-split/position${day}`;
    expect(after(copies, 'PUT', move, split)).toEqual(changed);
    expect(after(copies, 'POST', `/api/routines/a/use${day}`, split)).toEqual(changed);
    // A skip's own answer does, so a slow connection never shows the skipped day again.
    const recommendation = { split_step: 2 };
    expect(after(copies, 'PUT', move, { ...split, recommendation })).toEqual({
      [key('training-split')]: split,
      'dashboard-v2': { training_split: split, recommendation },
    });
  });

  it('changes a cardio session, and removes the ones of a deleted workout', () => {
    const run = { id: 'run', source_workout_id: null, duration_minutes: 51 };
    const row = { id: 'row', source_workout_id: 'one', duration_minutes: 20 };
    const copies = { [key('cardio')]: { goals: 1, sessions: [run, row] } };
    const edited = { ...run, duration_minutes: 37 };
    const sessions = (items: unknown[]) => ({ [key('cardio')]: { goals: 1, sessions: items } });
    expect(after(copies, 'PUT', '/api/cardio/run', edited)).toEqual(sessions([edited, row]));
    expect(after(copies, 'PATCH', '/api/cardio/run/metrics', edited)).toEqual(
      sessions([edited, row]),
    );
    expect(after(copies, 'DELETE', '/api/cardio/run')).toEqual(sessions([row]));
    expect(after(copies, 'DELETE', '/api/workouts/one')).toEqual(sessions([run]));
  });

  it('keeps a removed workout type, as the server does', () => {
    const copies = { [key('workout-types')]: [{ id: 'arms', archived: false }] };
    expect(after(copies, 'DELETE', '/api/workout-types/arms')).toEqual({
      [key('workout-types')]: [{ id: 'arms', archived: true }],
    });
  });

  it('takes settings the server answers in full, each for its own machine', () => {
    const url = '/api/exercises/bench/machine-settings?machine_photo_id=a';
    const other = 'response:/api/exercises/bench/machine-settings';
    const copies = { [`response:${url}`]: { settings: [] }, [other]: { settings: [] } };
    const saved = { settings: [{ name: 'Seat', value: '4' }] };
    expect(after(copies, 'PUT', url, saved)).toEqual({ ...copies, [`response:${url}`]: saved });
    const preferences = { [key('training-preferences')]: { a: 1 } };
    expect(after(preferences, 'PUT', '/api/training-preferences', { a: 2 })).toEqual({
      [key('training-preferences')]: { a: 2 },
    });
  });

  it('changes nothing for a request that saves nothing a copy holds', () => {
    expect(changesFromSave('PUT', '/api/active-workout', { id: 'x' })).toEqual([]);
    expect(changesFromSave('POST', '/api/cardio/scan', { fields_found: [] })).toEqual([]);
    expect(changesFromSave('POST', '/api/exercises/a/machine-photos', { id: 'p' })).toEqual([]);
    expect(changesFromSave('DELETE', '/api/workouts/import/batches/one', { id: 'one' })).toEqual(
      [],
    );
    expect(changesFromSave('PUT', '/api/routines/a', null)).toEqual([]);
  });
});
