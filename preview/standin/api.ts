/** Answers the app's requests from the sample data: one place for every path it can ask. */
import type { Account, Write } from './account';
import { auth, changePassword, deleteAccount, nameInUse, session } from './auth';
import {
  awardImpact,
  challenge,
  collectionProgress,
  pin,
  readBadges,
  readBorders,
  readUnlocks,
  reconcile,
  wear,
} from './awards';
import { cardioOverview } from './cardio';
import { calendarDays, dashboard, muscleVolume, trainingTime } from './dashboard';
import { clone, NeedsServer, Refusal, type Row, startOfWeek } from './lib';
import { changeLive, readLive } from './live';
import { blockSummary, exerciseProgress, historyBaselines, libraryProgress, personalRecords } from './records';
import { searchWorkouts } from './search';
import { sharing } from './social';
import { splitRead } from './split';
import { copyRoutine, lastMachines, machineUsage, readMapping, removeWorkout, routineRead, routinesOf, updateWorkout, write } from './training';
import { World } from './world';

export interface Answer {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}

/** Saves that change nothing the training screens or awards are worked out from. */
const QUIET = /^(tips|app-notices|home-layout|workout-auto-save|sharing)(\/|$)/;

const split = (path: string) => {
  const url = new URL(path, 'http://preview.example');
  const parts = url.pathname.replace(/^.*?\/api\//, '').split('/').filter(Boolean).map(decodeURIComponent);
  return { parts, query: url.searchParams };
};

/** Saves about the member's profile and awards. */
function profileWrite(account: Account, method: string, parts: string[], body: Row): unknown {
  const [, area = '', key = '', action = ''] = parts;
  switch (`${method} ${area}`) {
    case 'PATCH ':
      if (body.display_name != null) account.me.display_name = String(body.display_name).trim().replace(/\s+/g, ' ');
      if (body.sex != null && body.sex !== account.me.sex) {
        if (account.me.sex)
          throw new Refusal(409, 'Your sex is already set. Ask an administrator to change it.', 'sex_locked');
        account.me.sex = body.sex;
      }
      return account.me;
    case 'PUT border':
      wear(account, body.border);
      return account.me;
    case 'PUT badges':
      pin(account, body.badges);
      return readBadges(account);
    case 'POST badges':
    case 'DELETE badges':
      if (action !== 'run') return undefined;
      challenge(account, key, method === 'POST');
      account.touch();
      return readBadges(account);
    case 'POST unlocks':
      account.db.awards.seen.push(
        ...(body.borders ?? []).map((item: string) => `border:${item}`),
        ...(body.badges ?? []).map((item: string) => `badge:${item}`),
      );
      return null;
    case 'DELETE photo':
      Object.assign(account.me, { profile_photo_url: null });
      return account.me;
    default:
      return undefined;
  }
}

/** Every save about one member's own data. Applied again, in order, when the page is reopened. */
function applyWrite(account: Account, method: string, path: string, body: Row): unknown {
  const { parts, query } = split(path);
  const quiet = QUIET.test(parts.join('/'));
  if (!quiet) account.changed = true;
  const answer =
    parts[0] === 'profile' ? profileWrite(account, method, parts, body) : write(account, method, parts, query, body);
  if (answer !== undefined) account.touch();
  if (!quiet && answer !== undefined) {
    reconcile(account);
    // Everything else holds: only awards and what is worn changed since.
    account.revise('borders', 'badges');
  }
  return answer;
}

/** The parts of Relay that only its real server can do, by the start of their path. */
const NEEDS_SERVER: Array<[test: RegExp, part: string]> = [
  [/^\w+ workouts\/import/, 'Importing workouts'],
  [/^\w+ workouts\/export/, 'Exporting workouts'],
  [/^\w+ body-measurements\/(import|export)/, 'Importing and exporting measurements'],
  [/^\w+ account-archive/, 'Exporting and restoring an account'],
  [/^\w+ account-backups/, 'Backing up an account'],
  [/^\w+ cardio\/scan/, 'Reading a cardio screenshot'],
  [/^\w+ (sessions|clips|timestamps)/, 'Workout video'],
  [/^\w+ youtube/, 'YouTube'],
  [/^PUT profile\/photo/, 'Adding a profile photo'],
  [/^POST (workouts\/[^/]+\/photos|exercises\/[^/]+\/machine-photos|machine-photos)/, 'Adding photos'],
  [/^\w+ notifications\/push/, 'Turning on phone notifications'],
  [/^\w+ train-together/, 'Training together'],
  [/^\w+ feedback/, 'Sending feedback'],
  [/^\w+ admin/, 'Opening the admin screens'],
  [/^\w+ profile\/password/, 'Changing the password of a sample account'],
  [/^DELETE profile$/, 'Deleting a sample account'],
];

export class Api {
  readonly world: World;

  constructor(read: (name: string) => Promise<Row>) {
    this.world = new World(read, (account: Account, saved: Write) => {
      if (saved.p === '/api/routines/copied') copyRoutineAgain(account, saved.b as Row);
      else applyWrite(account, saved.m, saved.p, (saved.b ?? {}) as Row);
    });
  }

  /** The answer to one request. Refusals come back in the server's shape. */
  async answer(method: string, path: string, body: unknown, onNeedsServer: (part: string) => void): Promise<Answer> {
    try {
      const { body: value, account } = await this.route(method, path, (body ?? {}) as Row);
      return {
        status: value === null ? (method === 'GET' ? 200 : 204) : method === 'POST' ? 201 : 200,
        body: value,
        headers: account ? { 'X-Workout-Revision': account.revision } : {},
      };
    } catch (error) {
      if (error instanceof NeedsServer) onNeedsServer(error.part);
      else if (!(error instanceof Refusal)) console.error('Preview: no answer for', method, path, error);
      const refusal =
        error instanceof Refusal ? error : new Refusal(500, 'The preview could not answer that.', 'preview_error');
      console.debug('Preview refused', refusal.status, method, path, refusal.message);
      return {
        status: refusal.status,
        body: { error: { code: refusal.code, message: refusal.message, ...refusal.extra } },
      };
    }
  }

  private async route(method: string, path: string, body: Row): Promise<{ body: unknown; account?: Account }> {
    const { parts, query } = split(path);
    await this.world.open();
    const { world } = this;
    if (parts[0] === 'health') return { body: world.base.shared.health };
    if (parts[0] === 'auth') {
      const answer = await auth(world, method, parts[1], body);
      const id = session.get();
      const account = id && ['me', 'login'].includes(parts[1]) ? (world.get(id) ?? undefined) : undefined;
      if (answer !== undefined) return { body: answer, account };
    }
    const id = session.get();
    if (!id || !world.members()[id]) throw new Refusal(401, 'Sign in to continue.', 'not_authenticated');
    const account = await world.account(id);
    const value =
      method === 'GET'
        ? await this.read(account, parts, query)
        : await this.save(account, method, parts, query, path, body);
    if (value !== undefined) return { body: value, account };
    const route = `${method} ${parts.join('/')}`;
    const part = NEEDS_SERVER.find(([test]) => test.test(route))?.[1];
    if (!part) console.warn('Preview: nothing answers', route);
    throw new NeedsServer(part ?? 'That');
  }

  private async save(
    account: Account,
    method: string,
    parts: string[],
    query: URLSearchParams,
    path: string,
    body: Row,
  ): Promise<unknown> {
    const { world } = this;
    const [area, id = '', action = ''] = parts;
    if (area === 'active-workout') return changeLive(account, body);
    // The phone's own reminders. The app sends them whether or not notifications are on.
    if (area === 'notifications' && /cancel$|^active-workout$/.test(parts[parts.length - 1])) return null;
    if (area === 'notifications' && method === 'DELETE') return null;
    if (area === 'sharing' && !(method === 'PUT' && (!id || id === 'lifts'))) {
      const answer = await sharing(world, account, method, parts.slice(1), query, body);
      if (answer !== undefined) account.touch();
      return answer;
    }
    if (area === 'routines' && id === 'profile' && parts[4] === 'copy') {
      const from = await world.account(action);
      const source = routinesOf(from).find((item) => item.id === parts[3]);
      if (!source) throw new Refusal(404, 'Split not found.');
      // Saved with what was copied, so the friend's data is not needed to apply it again.
      const saved = { source, types: from.db.workout_types, exercises: exercisesIn(from, source) };
      return account.record('POST', '/api/routines/copied', saved, () => copyRoutineAgain(account, saved));
    }
    if (area === 'profile') {
      if (id === 'password') return (await changePassword(world, account.id, body)) ? null : undefined;
      if (method === 'DELETE' && !id) return (await deleteAccount(world, account.id, body)) ? null : undefined;
      if (method === 'PATCH' && body.display_name != null && nameInUse(world, body.display_name, account.id))
        throw new Refusal(409, 'Another account already uses that name.', 'display_name_taken');
    }
    if (method === 'PUT' && area === 'workouts' && query.get('check_awards') === 'true') {
      const awards = changedAwards(account, id, () => void updateWorkout(account, id, body));
      if (awards.borders.length || awards.badges.length)
        throw new Refusal(409, 'These changes would take away a border or badge you have.', 'awards_at_stake', { awards });
    }
    if (this.known(method, parts)) {
      const answer = account.record(method, path, body, () => applyWrite(account, method, path, body));
      if (answer !== undefined && area === 'profile') this.listed(account);
      return area === 'sharing' && !id ? sharing(world, account, 'GET', [], query, {}) : answer;
    }
    return undefined;
  }

  /** Whether a save is answered here at all, checked first so refused ones are never recorded. */
  private known(method: string, parts: string[]): boolean {
    const route = `${method} ${parts.join('/')}`;
    return !NEEDS_SERVER.some(([test]) => test.test(route));
  }

  /** Keeps a new account's name in lists after it changes. */
  private listed(account: Account) {
    const created = this.world.shared.created[account.id];
    if (!created) return;
    created.summary.display_name = account.me.display_name;
    this.world.save();
  }

  private async read(account: Account, parts: string[], query: URLSearchParams): Promise<unknown> {
    const { world } = this;
    const { db } = account;
    const [area, id = '', action = '', extra = ''] = parts;
    const today = query.get('on_date') ?? account.today();
    switch (area) {
      case 'active-workout':
        return readLive(account);
      case 'app-notices':
        return db.app_notices;
      case 'body-measurements':
        return id ? undefined : db.measurements;
      case 'body-sizes':
        return db.body_sizes;
      case 'body-weight-goals':
        return db.goals;
      case 'calendar':
        return calendarDays(account, query.get('start'), query.get('end'));
      case 'cardio':
        return id ? undefined : cardioOverview(account);
      case 'cardio-preferences':
        return db.cardio_preferences;
      case 'dashboard':
        return dashboard(account, today, query.get('calendar_start'), query.get('compact') === '1' || query.get('compact') === 'true');
      case 'exercise-history-baselines':
        return historyBaselines(account, query.get('before') ?? today, query.get('normalised') === 'true');
      case 'exercises':
        if (!id) return [...db.exercises].sort((a, b) => (a.name < b.name ? -1 : 1));
        if (action === 'machine-photos') return extra === 'last-used' ? lastMachines(account, id) : machineUsage(account, id);
        if (action === 'weight-mapping') return readMapping(account, id);
        if (action === 'machine-settings') {
          const photo = query.get('machine_photo_id');
          return db.machine_settings[photo ? `${id}:${photo}` : id] ?? { settings: [] };
        }
        return undefined;
      case 'home-layout':
        return db.home_layout;
      case 'machine-photos':
        if (!id) return machineUsage(account, null);
        if (action !== 'workouts') return undefined;
        return account
          .newestFirst()
          .filter((row) =>
            row.movements.some((movement: Row) => movement.machine_photos.some((photo: Row) => photo.id === id)),
          )
          .map((row) => account.workoutRead(row));
      case 'muscle-volume':
        return muscleVolume(
          account,
          query.get('start') ?? startOfWeek(query.get('end') ?? account.today(), db.preferences.week_start),
          query.get('end') ?? account.today(),
        );
      case 'notifications':
        // Off, so the app does not offer what this page cannot do.
        return id === 'push' && action === 'config' ? { ...world.base.shared.push_config, enabled: false } : undefined;
      case 'personal-records':
        return personalRecords(account, query);
      case 'profile':
        if (id === 'borders') return readBorders(account);
        if (id === 'badges') return readBadges(account);
        if (id === 'unlocks') return readUnlocks(account);
        if (id === 'collection' && action === 'progress')
          return collectionProgress(account, query.get('start') ?? today, query.get('end') ?? today);
        if (id === 'collection') return { borders: readBorders(account), badges: readBadges(account) };
        return undefined;
      case 'progress':
        return id
          ? exerciseProgress(account, id, query.get('block_id'))
          : libraryProgress(account, query.get('block_id'));
      case 'routines':
        if (id === 'profile') return routinesOf(await world.account(action));
        return db.routines.map((item) => routineRead(account, item));
      case 'sessions':
        return id ? undefined : [];
      case 'sharing':
        return sharing(world, account, 'GET', parts.slice(1), query, {});
      case 'tips':
        return db.tips;
      case 'train-together':
        return id ? undefined : { session: null, ended: null };
      case 'training-blocks':
        return id ? blockSummary(account, id) : account.blocks();
      case 'training-preferences':
        return db.preferences;
      case 'training-split':
        return splitRead(account, today);
      case 'training-time':
        return trainingTime(account);
      case 'workout-auto-save':
        return db.auto_save;
      case 'workout-type-colors':
        return (db as unknown as Row).workout_type_colors;
      case 'workout-type-exercises':
        return db.workout_type_exercises.map((row) => routineRead(account, { days: [row] }).days[0]).map(({ workout_type_id, movements }: Row) => ({ workout_type_id, movements }));
      case 'workout-search':
        return searchWorkouts(account, query.get('q') ?? '', Number(query.get('page') ?? 1));
      case 'workout-types':
        return db.workout_types;
      case 'workouts':
        return this.readWorkouts(account, id, action, query);
      case 'youtube':
        return world.base.shared.youtube;
      default:
        return undefined;
    }
  }

  private readWorkouts(account: Account, id: string, action: string, query: URLSearchParams): unknown {
    if (id === 'revision') return { revision: account.revision };
    if (id === 'import') return action === 'batches' ? [] : undefined;
    if (id === 'export.csv') return undefined;
    const rows = account.newestFirst();
    if (id === '' || id === 'snapshot') {
      const start = query.get('start') ?? '';
      const end = query.get('end') ?? '9999';
      const wanted = rows.filter((row) => row.workout_date >= start && row.workout_date <= end);
      if (!query.get('compact')) {
        const workouts = wanted.map((row) => account.workoutRead(row));
        return id ? { revision: account.revision, workouts } : workouts;
      }
      const used = new Set<string>(wanted.flatMap((row) => row.movements.map((item: Row) => item.exercise_id)));
      return {
        revision: query.get('include_revision') === 'false' ? null : account.revision,
        workouts: wanted.map(account.workoutCompact),
        exercises: Object.fromEntries([...used].map((item) => [item, account.exercise(item)])),
      };
    }
    const workout = rows.find((row) => row.id === id);
    if (!workout) throw new Refusal(404, 'Workout was not found.');
    if (action !== 'border-impact') return account.workoutRead(workout);
    return changedAwards(account, id, () => removeWorkout(account, id));
  }
}

/** The awards a change to a workout would take away, with everything put back afterwards. */
function changedAwards(account: Account, id: string, change: () => void): Row {
  return awardImpact(account, (run) => {
    const { db, changed } = account;
    const { workouts, cardio, active_workout: live } = db;
    db.workouts = workouts.map((row) => (row.id === id ? clone(row) : row));
    db.cardio = cardio.map((row) => ({ ...row }));
    account.changed = true;
    try {
      change();
      account.touch();
      return run();
    } finally {
      Object.assign(db, { workouts, cardio });
      if (db.active_workout !== live) account.saveDraft(live);
      account.changed = changed;
      account.touch();
    }
  });
}

const exercisesIn = (account: Account, routine: Row): Row[] =>
  routine.days.flatMap((day: Row) => day.movements.map((movement: Row) => account.exercise(movement.exercise_id)));

function copyRoutineAgain(account: Account, { source, types, exercises }: Row): Row {
  const from = {
    db: { workout_types: types },
    exercise: (id: string) => exercises.find((item: Row) => item.id === id),
  } as unknown as Account;
  return copyRoutine(account, source, from);
}
