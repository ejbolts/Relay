/**
 * The live workout: active_workouts.py. The rules are those of the server the app's own tests run
 * against, so an app that numbers its saves or lists the unanswered ones is understood here too.
 */
import { SharedWorkoutServer } from '../../frontend/src/sharedWorkoutTestServer';
import type { Account } from './account';
import { Refusal, type Row } from './lib';

const KEPT_SAVES = 40;

/** Kept with the draft: the last save of each device, and the workout last live. */
interface Memory {
  recent: Map<string, Row>;
  last?: string;
  finished: Map<string, string>;
}

function opened(account: Account, older: boolean, finished: Memory['finished']) {
  const { revision, draft, last, recent = [] } = account.db.active_workout;
  const server = new SharedWorkoutServer({ revision, draft }, older);
  const memory = server as unknown as Memory;
  Object.assign(memory, { recent: new Map(recent), last: last ?? draft?.clientSessionId, finished });
  return { server, memory };
}

const keep = (account: Account, { server, memory }: ReturnType<typeof opened>) =>
  account.saveDraft({ ...server.read(), last: memory.last, recent: [...memory.recent].slice(-KEPT_SAVES) });

export const readLive = ({ db: { active_workout: live } }: Account) => ({ revision: live.revision, draft: live.draft });

export function changeLive(account: Account, change: Row): Row {
  const session = change.draft?.clientSessionId;
  const saved = session && account.db.workouts.some((row) => row.client_session_id === session);
  const open = opened(account, !change.save, new Map(saved ? [[session, '']] : []));
  const answer = open.server.put({ ...change, save: change.save ?? {} } as Parameters<SharedWorkoutServer['put']>[0]);
  if (!answer.conflict) keep(account, open);
  return answer;
}

/**
 * Ends the live workout a save finishes, or refuses the save when another device changed it or
 * finished it otherwise. `saved` is what is stored of it already, as text; true says it was.
 */
export function finishLive(account: Account, body: Row, session: string | null, content: string, saved: string | null) {
  if (!session) return false;
  // The live workout of that moment is not kept, only the latest one.
  if (account.replaying) return saved !== null;
  const open = opened(account, false, new Map(saved === null ? [] : [[session, JSON.stringify(saved)]]));
  const fields = { ...body, active_workout_revision: body.active_workout_revision ?? undefined };
  if (!open.server.finish(session, fields as Parameters<SharedWorkoutServer['finish']>[1], content))
    throw new Refusal(
      409,
      saved === null
        ? 'This workout changed on another device. Resume it and review the latest sets before saving.'
        : 'This workout was already saved on another device. Your different version is kept on this device for review.',
      'active_workout_changed',
    );
  if (saved === null) keep(account, open);
  return saved !== null;
}

/** Whether a save sends the end of a live workout that ended here before: its answer was lost. */
export const endedBefore = ({ db: { active_workout: live } }: Account, body: Row) =>
  body.active_workout_revision != null &&
  !live.draft &&
  Boolean(body.active_workout_session_id) &&
  live.last === body.active_workout_session_id;
