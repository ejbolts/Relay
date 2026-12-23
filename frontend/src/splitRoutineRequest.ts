import { api } from './api';
import type { Routine, TrainingSplit } from './types';

// One request per split as saved; a refreshed dashboard hands over a new split object.
const requests = new WeakMap<TrainingSplit, Promise<Routine | null>>();

/** The plan behind a split, shared by the calendar's planned days and the workout logger. */
export function loadSplitRoutine(split: TrainingSplit): Promise<Routine | null> {
  let request = requests.get(split);
  if (!request) {
    request = api.routines
      .list()
      .then((routines) => routines.find((routine) => routine.id === split.routine_id) ?? null);
    requests.set(split, request);
    request.catch(() => requests.delete(split));
  }
  return request;
}
