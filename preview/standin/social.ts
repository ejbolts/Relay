/** Friends, profiles, reactions and comments: sharing.py, comments.py and lift_comparison.py. */
import { REACTIONS, reactionKey } from '../../frontend/src/friendFeedData';
import { type Account, makeId } from './account';
import { readBorders } from './awards';
import { cardioSessions, goalWeeks, zone2Week } from './cardio';
import { calendarDays, streakOf, trainingTime, weekStreak } from './dashboard';
import { addDays, byText, monthsBefore, Refusal, round, type Row, startOfWeek } from './lib';
import { allRecords, isPrEligible } from './records';
import { splitRead } from './split';
import { type World, zoned } from './world';

const RECENT_DAYS = 30;
const NOTICES = 20;

const isPublicFor = (world: World, viewer: string, member: Account) =>
  member.id === viewer ||
  member.db.sharing.visibility === 'public' ||
  world.friendship(viewer, member.id)?.status === 'accepted';

function requireSharing(viewer: Account) {
  if (viewer.db.sharing.visibility === 'private')
    throw new Refusal(
      403,
      "Share your profile with friends or everyone to see other members' profiles.",
      'sharing_required',
    );
}

const person = (account: Account): Row => ({
  id: account.id,
  display_name: account.me.display_name,
  profile_photo_url: account.me.profile_photo_url,
  profile_border: account.me.profile_border,
});

const newest = (account: Account) => account.newestFirst().filter((row) => !row.is_sample);
const timeOrder = (a: Row, b: Row) =>
  byText(b.workout_date, a.workout_date) || byText(b.created_at, a.created_at) || byText(b.id, a.id);

/** A workout with only what its owner shares. */
function sharedWorkout(owner: Account, workout: Row): Row {
  const { sharing } = owner.db;
  const shared = owner.workoutRead(workout);
  return {
    ...shared,
    notes: sharing.share_notes ? shared.notes : null,
    movements: shared.movements.map((movement: Row) => ({
      ...movement,
      exercise: { ...movement.exercise, is_favorite: false, extra_reps_enabled: false },
      notes: sharing.share_notes ? movement.notes : null,
      machine_settings: sharing.share_notes ? movement.machine_settings : [],
      machine_photos: sharing.share_machine_photos ? movement.machine_photos : [],
      sets: movement.sets.map((set: Row) => ({
        ...set,
        machine_photo_id: sharing.share_machine_photos ? set.machine_photo_id : null,
        notes: sharing.share_notes ? set.notes : null,
        bodyweight_kg: sharing.share_body_weight ? set.bodyweight_kg : null,
      })),
    })),
  };
}

const ORDER: string[] = REACTIONS.map((item) => item.kind as string);
function countsOf(kinds: string[]): Row[] {
  const counts = new Map<string, number>();
  for (const kind of kinds) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  const rank = (kind: string) => (ORDER.includes(kind) ? ORDER.indexOf(kind) : ORDER.length);
  return [...counts]
    .sort((a, b) => rank(a[0]) - rank(b[0]) || b[1] - a[1] || byText(a[0], b[0]))
    .map(([reaction, count]) => ({ reaction, count }));
}

export function reactionsOn(world: World, viewer: string, workoutId: string): Row {
  const blocked = world.blocked(viewer);
  const rows = world.shared.reactions.filter((row) => row.workout_id === workoutId && !blocked.has(row.user_id));
  return {
    counts: countsOf(rows.map((row) => row.reaction)),
    yours: rows.find((row) => row.user_id === viewer)?.reaction ?? null,
    comment_count: world.shared.comments.filter((row) => row.workout_id === workoutId && !blocked.has(row.user_id))
      .length,
  };
}

function memberStats(account: Account): Row {
  const workouts = newest(account);
  const strength = workouts.filter((row) => !account.isCardioOnly(row));
  const cutoff = addDays(account.today(), -RECENT_DAYS);
  return {
    workout_count: workouts.length,
    recent_workout_count: workouts.filter((row) => row.workout_date >= cutoff).length,
    recent_strength_workout_count: strength.filter((row) => row.workout_date >= cutoff).length,
    last_workout_date: workouts[0]?.workout_date ?? null,
    cardio_count: account.db.cardio.length,
    record_count: new Set(
      allRecords(account)
        .filter((record) => record.scope === 'all_time' && record.value > 0)
        .map((record) => record.set_id),
    ).size,
    strength_workout_count: strength.length,
    imported_workout_count: 0,
    imported_recent_workout_count: 0,
    imported_recent_strength_workout_count: 0,
  };
}

function friendStatus(row: Row | null, viewer: string): string {
  if (!row) return 'none';
  if (row.status === 'accepted') return 'friends';
  return row.requested_by_id === viewer ? 'outgoing' : 'incoming';
}

const friendsSince = (row: Row) => zoned(row.accepted_at ?? row.created_at);

/** What lists show of a member. Uses the captured figures until their training is loaded. */
function summary(world: World, viewer: Account, id: string): Row {
  const listed = world.members()[id];
  const account = world.get(id);
  const friendship = world.friendship(viewer.id, id);
  const status = id === viewer.id ? 'none' : friendStatus(friendship, viewer.id);
  const { key: _, username: __, ...figures } = listed;
  const viewable = !account || isPublicFor(world, viewer.id, account);
  const hidden = viewable
    ? {}
    : Object.fromEntries(
        [...Object.keys(account ? memberStats(account) : {}), 'sex', 'shares', 'profile_border_unlocked_on'].map(
          (name) => [name, null],
        ),
      );
  return {
    ...figures,
    ...(account && {
      ...person(account),
      profile_border_name: account.me.profile_border_name,
      profile_border_unlocked_on: borderDate(account),
      sex: account.me.sex,
      visibility: account.db.sharing.visibility,
      shares: {
        notes: account.db.sharing.share_notes,
        body_weight: account.db.sharing.share_body_weight,
        body_sizes: account.db.sharing.share_body_sizes,
        goals: account.db.sharing.share_goals,
        machine_photos: account.db.sharing.share_machine_photos,
      },
      ...memberStats(account),
    }),
    ...hidden,
    id,
    is_you: id === viewer.id,
    friend_status: status,
    friends_since: status === 'friends' ? friendsSince(friendship!) : null,
    can_view: viewable,
    profile_badges: null,
  };
}

const borderDate = (account: Account): string | null =>
  account.me.profile_border &&
  (readBorders(account).borders.find((item: Row) => item.key === account.me.profile_border)?.unlocked_on ?? null);

async function member(world: World, viewer: Account, id: string, viewable = true): Promise<Account> {
  if (id !== viewer.id) requireSharing(viewer);
  if (!world.members()[id] || world.blocked(viewer.id).has(id))
    throw new Refusal(404, 'That profile is not shared.', 'profile_not_found');
  const account = await world.account(id);
  if (account.db.sharing.visibility === 'private' && id !== viewer.id)
    throw new Refusal(404, 'That profile is not shared.', 'profile_not_found');
  if (viewable && !isPublicFor(world, viewer.id, account))
    throw new Refusal(403, 'Only friends can see this profile.', 'profile_not_viewable');
  return account;
}

const SHARED_CARDIO = [
  'id',
  'session_date',
  'activity_type',
  'duration_minutes',
  'calories_kcal',
  'average_heart_rate_bpm',
  'distance_km',
  'average_speed_kph',
  'average_steps_per_minute',
  'incline_percent',
  'average_power_watts',
  'average_mets',
  'zone',
  'qualifies_zone2',
  'notes',
];

function sharedCardio(account: Account, offset: number, limit: number): Row {
  const rows = [...cardioSessions(account)].sort(
    (a, b) => byText(b.session_date, a.session_date) || byText(b.created_at, a.created_at) || byText(b.id, a.id),
  );
  return {
    total: rows.length,
    sessions: rows.slice(offset, offset + limit).map((row) => ({
      ...Object.fromEntries(SHARED_CARDIO.map((name) => [name, row[name]])),
      notes: account.db.sharing.share_notes ? row.notes : null,
    })),
  };
}

function consistency(account: Account): Row {
  const today = account.today();
  const days = [...new Set(newest(account).map((row) => row.workout_date as string))].filter((day) => day <= today);
  const first = addDays(startOfWeek(today, account.db.preferences.week_start), -77);
  const split = account.db.split?.enabled ? splitRead(account, today) : null;
  return {
    heatmap: calendarDays(account, null, null).map((day) => ({ ...day, workouts: [] })),
    current_streak: streakOf(days, today),
    week_streak: weekStreak(account, today),
    training_days: days.filter((day) => day >= first).length,
    workout_types: account.db.workout_types,
    training_split: split && { ...split, routine_id: null },
  };
}

async function profile(world: World, viewer: Account, id: string): Promise<Row> {
  const account = await member(world, viewer, id, false);
  const head = { ...summary(world, viewer, id), profile_badges: account.me.profile_badges ?? [] } as Row;
  if (!head.can_view) return head;
  const { db } = account;
  const today = account.today();
  const week = startOfWeek(today, db.preferences.week_start);
  const goal = db.goals.find((item) => item.active);
  const cardio = sharedCardio(account, 0, 5);
  return {
    ...head,
    profile_border_requirement:
      db.borders.borders.find((item: Row) => item.key === account.me.profile_border)?.requirement ?? null,
    body_weight: db.sharing.share_body_weight
      ? [...db.measurements]
          .sort((a, b) => byText(b.measurement_date, a.measurement_date))
          .map(({ measurement_date, weight_kg, body_fat_pct }) => ({ measurement_date, weight_kg, body_fat_pct }))
      : null,
    body_sizes: db.sharing.share_body_sizes ? db.body_sizes.map((row) => ({ ...row, ankle_cm: null })) : null,
    goals: db.sharing.share_goals
      ? {
          cardio_goals: goalWeeks(account, week, today),
          body_weight: goal
            ? {
                start_date: goal.start_date,
                target_date: goal.target_date,
                start_weight_kg: goal.start_weight_kg,
                target_weight_kg: goal.target_weight_kg,
                maintenance_min_kg: goal.maintenance_min_kg,
                maintenance_max_kg: goal.maintenance_max_kg,
              }
            : null,
          zone2: zone2Week(account, week),
        }
      : null,
    cardio_sessions: cardio.sessions,
    cardio_total: cardio.total,
    training_time: trainingTime(account),
    training_time_past_year: trainingTime(account, monthsBefore(today, 12)),
    consistency: consistency(account),
  };
}

function workoutsPage(world: World, viewer: Account, account: Account, query: URLSearchParams): Row {
  const offset = Number(query.get('offset') ?? 0);
  const limit = Number(query.get('limit') ?? 10);
  const type = query.get('workout_type_id');
  const category = query.get('category');
  const exercise = query.get('exercise_id');
  const machine = query.get('machine_photo_id');
  const kind = query.get('kind');
  const rows = newest(account).filter(
    (row) =>
      (!type || row.workout_type_id === type) &&
      (type || !category || (row.category === category && !row.workout_type_id)) &&
      (!exercise || row.movements.some((item: Row) => item.exercise_id === exercise)) &&
      (!machine ||
        row.movements.some((item: Row) => item.machine_photos.some((photo: Row) => photo.id === machine))) &&
      row.workout_date >= (query.get('start_date') ?? '') &&
      row.workout_date <= (query.get('end_date') ?? '9999') &&
      (!kind || (kind === 'cardio') === account.isCardioOnly(row)),
  );
  const page = rows.slice(offset, offset + limit);
  const ids = new Set(page.map((row) => row.id));
  const { sharing } = account.db;
  return {
    total: rows.length,
    workouts: page.map((row) => sharedWorkout(account, row)),
    personal_records: allRecords(account)
      .filter((record) => record.scope === 'all_time' && ids.has(record.workout_id))
      .filter((record) => sharing.share_body_weight || record.record_type !== 'relative_strength')
      .map((record) => (sharing.share_body_weight ? record : { ...record, bodyweight_kg: null }))
      .sort((a, b) => byText(a.workout_id, b.workout_id) || byText(a.set_id, b.set_id)),
    reactions: Object.fromEntries(page.map((row) => [row.id, reactionsOn(world, viewer.id, row.id)])),
  };
}

function filters(account: Account): Row {
  const exercises = new Map<string, string>();
  const machines = new Map<string, Row>();
  const types = new Set<string>();
  for (const workout of newest(account)) {
    types.add(workout.workout_type_id);
    for (const movement of workout.movements) {
      exercises.set(movement.exercise_id, account.exercise(movement.exercise_id).name);
      for (const photo of movement.machine_photos) machines.set(photo.id, photo);
    }
  }
  return {
    exercises: [...exercises].map(([id, name]) => ({ id, name })).sort((a, b) => byText(a.name, b.name)),
    machines: account.db.sharing.share_machine_photos
      ? [...machines.values()].sort((a, b) => byText(a.caption, b.caption))
      : [],
    workout_types: account.db.workout_types.filter((item) => !item.is_custom || types.has(item.id)),
  };
}

/** Each lift's best estimated 1RM, by exercise name, so two members' lifts can be matched. */
function bestLifts(account: Account): Map<string, Row> {
  return account.memo('lifts', () => {
    const factors = account.weightFactors();
    const best = new Map<string, Row>();
    for (const workout of account.oldestFirst())
      for (const movement of workout.movements) {
        const exercise = account.exercise(movement.exercise_id);
        if (exercise.kind !== 'strength') continue;
        for (const set of movement.sets) {
          if (!isPrEligible(set) || !(set.weight_kg > 0) || !(set.reps >= 1 && set.reps <= 30)) continue;
          const machines = factors[exercise.id];
          const weight = machines ? round(set.weight_kg * (machines[set.machine_photo_id] ?? 1), 1) : set.weight_kg;
          const estimate = round(weight * (1 + set.reps / 30), 1);
          const key = exercise.name.toLowerCase();
          if ((best.get(key)?.estimated_1rm ?? 0) >= estimate) continue;
          best.set(key, {
            exercise_id: exercise.id,
            weight_kg: weight,
            reps: set.reps,
            estimated_1rm: estimate,
            achieved_date: workout.workout_date,
            normalised: Boolean(machines),
          });
        }
      }
    return best;
  });
}

function compareLifts(viewer: Account, account: Account): Row {
  const chosen = viewer.db.lifts;
  if (viewer.id === account.id) return { selected: chosen, lifts: [] };
  const yours = bestLifts(viewer);
  const theirs = bestLifts(account);
  return {
    selected: chosen,
    lifts: viewer.db.exercises
      .filter((item) => item.kind === 'strength' && (!item.hidden || chosen.includes(item.id)))
      .sort((a, b) => byText(a.name, b.name))
      .map((item) => ({
        exercise_id: item.id,
        name: item.name,
        muscle_group: item.muscle_group,
        equipment: item.equipment,
        yours: yours.get(item.name.toLowerCase()) ?? null,
        theirs: theirs.get(item.name.toLowerCase()) ?? null,
      })),
  };
}

async function timeline(world: World, viewer: Account, query: URLSearchParams): Promise<Row> {
  requireSharing(viewer);
  const offset = Number(query.get('offset') ?? 0);
  const limit = Number(query.get('limit') ?? 10);
  const friends = await world.load(world.friendIds(viewer.id));
  const rows = [viewer, ...friends.filter((friend) => isPublicFor(world, viewer.id, friend))]
    // A page needs at most this many of each member's.
    .flatMap((owner) =>
      newest(owner)
        .slice(0, offset + limit + 1)
        .map((workout) => ({ owner, workout })),
    )
    .sort((a, b) => timeOrder(a.workout, b.workout));
  return {
    has_more: rows.length > offset + limit,
    items: rows.slice(offset, offset + limit).map(({ owner, workout }) => ({
      member: { ...person(owner), is_you: owner.id === viewer.id },
      workout: sharedWorkout(owner, workout),
      reactions: reactionsOn(world, viewer.id, workout.id),
      record_count: new Set(
        allRecords(owner)
          .filter((record) => record.scope === 'all_time' && record.workout_id === workout.id)
          .map((record) => record.set_id),
      ).size,
    })),
  };
}

async function feed(world: World, viewer: Account, limit: number): Promise<Row> {
  requireSharing(viewer);
  const friends = await world.load(world.friendIds(viewer.id));
  const rows = friends
    .filter((friend) => newest(friend).length)
    .map((friend) => ({ friend, workout: newest(friend)[0] }))
    .sort((a, b) => timeOrder(a.workout, b.workout));
  return {
    friends: friends.length,
    with_sessions: rows.length,
    items: rows.slice(0, limit).map(({ friend, workout }) => ({
      friend: { ...person(friend), presence: world.presence(friend) },
      workout: sharedWorkout(friend, workout),
      reactions: reactionsOn(world, viewer.id, workout.id),
    })),
  };
}

function connection(world: World, id: string, since: string): Row {
  const account = world.get(id);
  const listed = world.members()[id];
  return {
    id,
    display_name: account?.me.display_name ?? listed.display_name,
    profile_photo_url: account ? account.me.profile_photo_url : listed.profile_photo_url,
    profile_border: account ? account.me.profile_border : listed.profile_border,
    since: zoned(since),
  };
}

function requests(world: World, viewer: Account): Array<{ other: string; row: Row }> {
  const blocked = world.blocked(viewer.id);
  return world
    .friendshipsOf(viewer.id)
    .filter(({ other, row }) => row.status === 'pending' && !blocked.has(other))
    .sort((a, b) => byText(b.row.created_at, a.row.created_at));
}

async function friends(world: World, viewer: Account): Promise<Row> {
  const blocked = world.shared.blocks
    .filter((row) => row.blocker === viewer.id)
    .map((row) => connection(world, row.blocked, row.created_at));
  if (viewer.db.sharing.visibility === 'private')
    return { locked: true, friends: [], requests: [], sent: [], blocked };
  const members = await world.load(world.friendIds(viewer.id));
  const since = addDays(viewer.today(), -7);
  const pending = requests(world, viewer);
  return {
    locked: false,
    friends: members
      .map((friend) => {
        const workouts = newest(friend);
        return {
          ...connection(world, friend.id, friendsSince(world.friendship(viewer.id, friend.id)!)),
          latest: workouts.length
            ? {
                workout: sharedWorkout(friend, workouts[0]),
                reactions: reactionsOn(world, viewer.id, workouts[0].id),
              }
            : null,
          recent_workout_count: memberStats(friend).recent_workout_count,
          recent_strength_workout_count: memberStats(friend).recent_strength_workout_count,
          training_dates: [
            ...new Set(workouts.filter((row) => row.workout_date >= since).map((row) => row.workout_date as string)),
          ].sort(),
          presence: world.presence(friend),
        } as Row;
      })
      .sort(
        (a, b) =>
          byText(b.latest?.workout.workout_date ?? '', a.latest?.workout.workout_date ?? '') ||
          byText(a.display_name.toLowerCase(), b.display_name.toLowerCase()),
      ),
    requests: pending
      .filter(({ row }) => row.requested_by_id !== viewer.id)
      .map(({ other, row }) => connection(world, other, row.created_at)),
    sent: pending
      .filter(({ row }) => row.requested_by_id === viewer.id)
      .map(({ other, row }) => connection(world, other, row.created_at)),
    blocked,
  };
}

/** The workout a reaction or comment is on, from whichever member owns it. */
async function discussed(world: World, viewer: Account, workoutId: string) {
  const find = (account: Account) => account.db.workouts.find((row) => row.id === workoutId);
  const own = find(viewer);
  if (own) return { owner: viewer, workout: own };
  const loaded = Object.keys(world.members()).map((id) => world.get(id));
  for (const account of loaded) {
    const workout = account && find(account);
    if (account && workout) return { owner: account, workout };
  }
  for (const account of await world.load(world.friendIds(viewer.id))) {
    const workout = find(account);
    if (workout) return { owner: account, workout };
  }
  throw new Refusal(404, 'That workout is not available.', 'workout_not_found');
}

function readComment(world: World, viewer: Account, row: Row, ownerId: string): Row {
  const reactions = world.shared.comment_reactions.filter((item) => item.comment_id === row.id);
  const target = world.shared.comments.find((item) => item.id === row.reply_to_id);
  const author = (id: string) => ({ ...connection(world, id, row.created_at), since: undefined, presence: null });
  return {
    id: row.id,
    author: author(row.user_id),
    body: row.body,
    reaction: row.reaction,
    parent_id: row.parent_id,
    reply_to: target ? author(target.user_id) : null,
    created_at: zoned(row.created_at),
    edited_at: row.edited_at ? zoned(row.edited_at) : null,
    can_edit: row.user_id === viewer.id,
    can_delete: row.user_id === viewer.id || ownerId === viewer.id,
    reactions: {
      counts: countsOf(reactions.map((item) => item.reaction)),
      yours: reactions.find((item) => item.user_id === viewer.id)?.reaction ?? null,
      comment_count: 0,
    },
  };
}

async function comments(world: World, viewer: Account, workoutId: string, offset: number): Promise<Row> {
  const { owner } = await discussed(world, viewer, workoutId);
  const blocked = world.blocked(viewer.id);
  const rows = world.shared.comments
    .filter((row) => row.workout_id === workoutId && !blocked.has(row.user_id))
    .sort((a, b) => byText(a.created_at, b.created_at));
  const roots = rows.filter((row) => !row.parent_id);
  const ids = new Set(roots.slice(offset, offset + 20).map((row) => row.id));
  return {
    total: rows.length,
    reactions: reactionsOn(world, viewer.id, workoutId),
    next_offset: roots.length > offset + 20 ? offset + 20 : null,
    items: rows
      .filter((row) => ids.has(row.id) || ids.has(row.parent_id))
      .map((row) => readComment(world, viewer, row, owner.id)),
  };
}

async function workoutNames(world: World, viewer: Account, ids: Set<string>) {
  const names = new Map<string, string>();
  for (const id of ids)
    try {
      names.set(id, (await discussed(world, viewer, id)).workout.name);
    } catch {
      // Deleted since: its notices go with it.
    }
  return names;
}

async function notifications(world: World, viewer: Account): Promise<Row> {
  const blocked = world.blocked(viewer.id);
  const own = new Map(viewer.db.workouts.map((row) => [row.id, row.name]));
  const newestFirst = (rows: Row[]) => [...rows].sort((a, b) => byText(b.created_at, a.created_at));
  const replies = world.shared.notices.filter((row) => row.recipient_id === viewer.id);
  const comments = new Map(world.shared.comments.map((row) => [row.id, row]));
  const names = await workoutNames(
    world,
    viewer,
    new Set(replies.map((row) => comments.get(row.comment_id)?.workout_id).filter(Boolean)),
  );
  return {
    requests: requests(world, viewer)
      .filter(({ row }) => row.requested_by_id !== viewer.id)
      .map(({ other, row }) => ({
        ...connection(world, other, row.created_at),
        is_read: Boolean(row.notification_seen),
      })),
    accepted: world
      .friendshipsOf(viewer.id)
      .filter(({ other, row }) => row.status === 'accepted' && row.requested_by_id === viewer.id && !blocked.has(other))
      .sort((a, b) => byText(b.row.accepted_at, a.row.accepted_at))
      .slice(0, NOTICES)
      .map(({ other, row }) => ({
        ...connection(world, other, friendsSince(row)),
        is_read: Boolean(row.notification_seen),
      })),
    reactions: newestFirst(
      world.shared.reactions.filter((row) => own.has(row.workout_id) && !blocked.has(row.user_id)),
    )
      .slice(0, NOTICES)
      .map((row) => ({
        ...connection(world, row.user_id, row.created_at),
        workout_id: row.workout_id,
        workout_name: own.get(row.workout_id),
        reaction: row.reaction,
        is_read: Boolean(row.notification_seen),
      })),
    comments: newestFirst(replies)
      .map((row) => ({ row, comment: comments.get(row.comment_id) }))
      .filter(({ row, comment }) => comment && names.has(comment.workout_id) && !blocked.has(row.actor_id))
      .slice(0, NOTICES)
      .map(({ row, comment }) => ({
        ...connection(world, row.actor_id, row.created_at),
        presence: null,
        notice_id: row.id,
        kind: row.kind,
        is_read: Boolean(row.is_read),
        comment_id: comment!.id,
        workout_id: comment!.workout_id,
        workout_name: names.get(comment!.workout_id),
        body: comment!.body,
        reaction: row.reaction,
      })),
  };
}

function notify(world: World, comment: string, actor: string, recipient: string, kind: string, reaction?: string) {
  if (actor === recipient) return;
  world.shared.notices.push({
    id: makeId(),
    comment_id: comment,
    recipient_id: recipient,
    actor_id: actor,
    kind,
    reaction: reaction ?? null,
    created_at: world.now(),
    is_read: 0,
  });
}

function chosenReaction(body: Row): string {
  const kind = String(body?.reaction ?? '').trim();
  if (!kind || kind.length > 16) throw new Refusal(422, 'Choose a single emoji', 'validation_error');
  return ORDER.includes(kind) ? kind : (reactionKey(kind) as string);
}

function commentBody(body: Row): string {
  const text = String(body?.body ?? '').trim();
  if (!text) throw new Refusal(422, 'Write a comment first.', 'validation_error');
  if (text.length > 280) throw new Refusal(422, 'Comments can be up to 280 characters.', 'validation_error');
  return text;
}

function react(world: World, viewer: Account, workoutId: string, reaction: string | null) {
  const rows = world.shared.reactions;
  const current = rows.find((row) => row.workout_id === workoutId && row.user_id === viewer.id);
  if (reaction === null) world.shared.reactions = rows.filter((row) => row !== current);
  else if (!current)
    rows.push({
      workout_id: workoutId,
      user_id: viewer.id,
      reaction,
      created_at: world.now(),
      notification_seen: 0,
    });
  else if (current.reaction !== reaction)
    Object.assign(current, { reaction, created_at: world.now(), notification_seen: 0 });
}

const same = (a: string, b: string) => Date.parse(zoned(a)) === Date.parse(zoned(b));

/** Answers everything under /api/sharing. `parts` is the path after it. */
export async function sharing(
  world: World,
  viewer: Account,
  method: string,
  parts: string[],
  query: URLSearchParams,
  body: Row,
): Promise<Row | null | undefined> {
  const [area = '', id = '', action = ''] = parts;
  const route = `${method} ${area}${action ? `/${action}` : ''}`;
  const { shared } = world;
  const reading = method === 'GET';
  const answer = await (async (): Promise<Row | null | undefined> => {
    switch (route) {
      case 'GET ':
        return {
          ...viewer.db.sharing,
          pending_requests: requests(world, viewer).filter(({ row }) => row.requested_by_id !== viewer.id).length,
        };
      case 'GET feed':
        return feed(world, viewer, Number(query.get('limit') ?? 5));
      case 'GET timeline':
        return timeline(world, viewer, query);
      case 'GET friends':
        return friends(world, viewer);
      case 'GET notifications':
        return notifications(world, viewer);
      case 'GET suggestions': {
        requireSharing(viewer);
        const known = new Set([
          viewer.id,
          ...world.blocked(viewer.id),
          ...world.friendshipsOf(viewer.id).map((row) => row.other),
        ]);
        const all = Object.keys(world.members())
          .filter((member) => !known.has(member))
          .map((member) => ({ ...summary(world, viewer, member), username: world.members()[member].username }) as Row)
          .filter((item) => item.visibility === 'public')
          .sort((a, b) => byText(a.display_name.toLowerCase(), b.display_name.toLowerCase()));
        const page = Math.min(Number(query.get('page') ?? 1), Math.max(1, Math.ceil(all.length / 8)));
        return { profiles: all.slice((page - 1) * 8, page * 8), total: all.length, page, page_size: 8 };
      }
      case 'GET profiles': {
        if (!id) {
          requireSharing(viewer);
          const term = query.get('q')?.trim().toLowerCase();
          if (term === '') return [];
          const group = (item: Row) => (item.is_you ? 0 : item.friend_status === 'friends' ? 1 : item.can_view ? 2 : 3);
          return Object.entries(world.members())
            .filter(([member]) => !world.blocked(viewer.id).has(member))
            .map(
              ([member, listed]) =>
                ({ ...summary(world, viewer, member), username: term === undefined ? null : listed.username }) as Row,
            )
            .filter(
              (item) =>
                (item.is_you || item.visibility !== 'private') &&
                (term === undefined ||
                  item.id === term ||
                  item.display_name.toLowerCase().includes(term) ||
                  item.username.toLowerCase().includes(term)),
            )
            .sort(
              (a, b) =>
                group(a) - group(b) ||
                byText(b.last_workout_date ?? '', a.last_workout_date ?? '') ||
                byText(a.display_name.toLowerCase(), b.display_name.toLowerCase()),
            );
        }
        return profile(world, viewer, id);
      }
      case 'GET profiles/workouts':
        return workoutsPage(world, viewer, await member(world, viewer, id), query);
      case 'GET profiles/workout-filters':
        return filters(await member(world, viewer, id));
      case 'GET profiles/cardio':
        return sharedCardio(
          await member(world, viewer, id),
          Number(query.get('offset') ?? 0),
          Number(query.get('limit') ?? 5),
        );
      case 'GET profiles/lifts':
        return compareLifts(viewer, await member(world, viewer, id));
      case 'GET profiles/collection': {
        const { borders, badges } = (await member(world, viewer, id)).db;
        return {
          borders: borders.borders
            .filter((item: Row) => item.unlocked || item.status !== 'upcoming')
            .map((item: Row) => ({
              key: item.key,
              name: item.name,
              group: item.group,
              rarity: item.rarity,
              family: item.family,
              tier: item.tier,
              unlocked: item.unlocked,
              unlocked_on: item.unlocked_on,
              requirement: item.requirement,
            })),
          badges: badges.badges.map((item: Row) => ({
            key: item.key,
            name: item.name,
            kind: item.kind,
            requirement: item.requirement,
            family: item.family,
            tier: item.tier,
            earned_on: item.earned_on,
          })),
        };
      }
      case 'GET lifts': {
        const exercise = viewer.db.exercises.find((item) => item.id === id);
        if (!exercise) throw new Refusal(404, 'Exercise was not found.', 'exercise_not_found');
        const others = await world.load(world.friendIds(viewer.id));
        if (!others.length || exercise.kind !== 'strength') return { entries: [] };
        return {
          entries: [viewer, ...others]
            .map((account) => ({
              member: { ...person(account), presence: null },
              is_you: account.id === viewer.id,
              best: bestLifts(account).get(exercise.name.toLowerCase()) ?? null,
            }))
            .filter((item) => item.best)
            .sort(
              (a, b) =>
                b.best!.estimated_1rm - a.best!.estimated_1rm || byText(a.best!.achieved_date, b.best!.achieved_date),
            ),
        };
      }
      case 'GET workouts/comments':
        return comments(world, viewer, id, Number(query.get('offset') ?? 0));
      case 'GET workouts/reactions': {
        await discussed(world, viewer, id);
        const offset = Number(query.get('offset') ?? 0);
        const blocked = world.blocked(viewer.id);
        const rows = shared.reactions
          .filter((row) => row.workout_id === id && !blocked.has(row.user_id))
          .sort((a, b) => byText(b.created_at, a.created_at));
        return {
          items: rows.slice(offset, offset + 30).map((row) => {
            const { since: _since, ...who } = connection(world, row.user_id, row.created_at);
            return { ...who, reaction: row.reaction };
          }),
          total: rows.length,
          next_offset: rows.length > offset + 30 ? offset + 30 : null,
        };
      }
      case 'PUT workouts/reaction':
      case 'DELETE workouts/reaction': {
        const { owner } = await discussed(world, viewer, id);
        if (owner.id === viewer.id)
          throw new Refusal(422, 'You cannot react to your own workout.', 'cannot_react_to_yourself');
        react(world, viewer, id, method === 'PUT' ? chosenReaction(body) : null);
        return reactionsOn(world, viewer.id, id);
      }
      case 'POST workouts/comments': {
        const { owner } = await discussed(world, viewer, id);
        const text = commentBody(body);
        const target = body.reply_to_id ? shared.comments.find((row) => row.id === body.reply_to_id) : null;
        if (body.reply_to_id && !target)
          throw new Refusal(404, 'That comment is not available.', 'comment_not_found');
        const row: Row = {
          id: makeId(),
          workout_id: id,
          user_id: viewer.id,
          parent_id: target ? (target.parent_id ?? target.id) : null,
          reply_to_id: target?.id ?? null,
          body: text,
          reaction: body.reaction ? chosenReaction(body) : null,
          created_at: world.now(),
          edited_at: null,
        };
        shared.comments.push(row);
        if (row.reaction && owner.id !== viewer.id) react(world, viewer, id, row.reaction);
        for (const recipient of new Set([owner.id, target?.user_id ?? owner.id]))
          notify(world, row.id, viewer.id, recipient, target ? 'reply' : 'comment');
        return readComment(world, viewer, row, owner.id);
      }
      case 'PATCH comments':
      case 'DELETE comments':
      case 'PUT comments/reaction':
      case 'DELETE comments/reaction': {
        const row = shared.comments.find((item) => item.id === id);
        if (!row) throw new Refusal(404, 'That comment is not available.', 'comment_not_found');
        const { owner } = await discussed(world, viewer, row.workout_id);
        if (action === 'reaction') {
          shared.comment_reactions = shared.comment_reactions.filter(
            (item) => item.comment_id !== id || item.user_id !== viewer.id,
          );
          if (method === 'PUT') {
            const reaction = chosenReaction(body);
            shared.comment_reactions.push({ comment_id: id, user_id: viewer.id, reaction });
            notify(world, id, viewer.id, row.user_id, 'comment_reaction', reaction);
          }
          return readComment(world, viewer, row, owner.id);
        }
        if (method === 'PATCH') {
          if (row.user_id !== viewer.id)
            throw new Refusal(403, 'You can only edit your own comments.', 'comment_owner_required');
          Object.assign(row, { body: commentBody(body), edited_at: world.now() });
          return readComment(world, viewer, row, owner.id);
        }
        if (row.user_id !== viewer.id && owner.id !== viewer.id)
          throw new Refusal(403, 'You cannot delete that comment.', 'comment_owner_required');
        const gone = new Set(shared.comments.filter((item) => item.id === id || item.parent_id === id).map((item) => item.id));
        shared.comments = shared.comments.filter((item) => !gone.has(item.id));
        shared.notices = shared.notices.filter((item) => !gone.has(item.comment_id));
        return null;
      }
      case 'POST notifications/read':
      case 'POST notifications': {
        // `notifications/read` marks what was shown; `notifications/{member}/dismiss` one notice.
        const friendships = world.friendshipsOf(viewer.id);
        const seen = (other: string, kind: string, since: string) => {
          const row = friendships.find((item) => item.other === other)?.row;
          if (row && same(kind === 'request' ? row.created_at : (row.accepted_at ?? row.created_at), since))
            row.notification_seen = 1;
        };
        if (id === 'read')
          for (const item of body.items ?? []) {
            if (item.kind === 'comment') {
              const notice = shared.notices.find((row) => row.id === item.id && row.recipient_id === viewer.id);
              if (notice) notice.is_read = 1;
            } else if (item.kind === 'reaction') {
              const row = shared.reactions.find((r) => r.workout_id === item.workout_id && r.user_id === item.id);
              if (row && same(row.created_at, item.since)) row.notification_seen = 1;
            } else seen(item.id, item.kind, item.since);
          }
        return null;
      }
      case 'POST notifications/dismiss': {
        const row = world.friendship(viewer.id, id);
        if (row) row.notification_seen = 1;
        return null;
      }
      case 'POST friends':
      case 'POST friends/accept': {
        if (id === viewer.id)
          throw new Refusal(422, 'You cannot add yourself as a friend.', 'cannot_friend_yourself');
        requireSharing(viewer);
        await member(world, viewer, id, false);
        const row = world.friendship(viewer.id, id);
        if (row?.status === 'pending' && row.requested_by_id !== viewer.id)
          Object.assign(row, { status: 'accepted', accepted_at: world.now(), notification_seen: 0 });
        else if (!row && action === 'accept')
          throw new Refusal(404, 'That friend request was withdrawn.', 'friend_request_not_found');
        else if (!row)
          shared.friendships.push({
            member_a_id: viewer.id,
            member_b_id: id,
            requested_by_id: viewer.id,
            status: 'pending',
            created_at: world.now(),
            accepted_at: null,
            notification_seen: 0,
          });
        return { status: friendStatus(world.friendship(viewer.id, id), viewer.id) };
      }
      case 'DELETE friends':
        shared.friendships = shared.friendships.filter((row) => row !== world.friendship(viewer.id, id));
        return null;
      case 'POST blocks': {
        if (id === viewer.id) throw new Refusal(422, 'You cannot block yourself.', 'cannot_block_yourself');
        const other = await world.account(id);
        shared.friendships = shared.friendships.filter((row) => row !== world.friendship(viewer.id, id));
        const theirs = new Set(other.db.workouts.map((row) => row.id));
        const own = new Set(viewer.db.workouts.map((row) => row.id));
        shared.reactions = shared.reactions.filter(
          (row) => !(row.user_id === id && own.has(row.workout_id)) && !(row.user_id === viewer.id && theirs.has(row.workout_id)),
        );
        if (!shared.blocks.some((row) => row.blocker === viewer.id && row.blocked === id))
          shared.blocks.push({ blocker: viewer.id, blocked: id, created_at: world.now() });
        return null;
      }
      case 'DELETE blocks':
        shared.blocks = shared.blocks.filter((row) => row.blocker !== viewer.id || row.blocked !== id);
        return null;
      case 'POST reactions':
      default:
        if (method === 'POST' && area === 'reactions') {
          // /reactions/{workout}/{member}/dismiss
          const row = shared.reactions.find((r) => r.workout_id === id && r.user_id === action);
          if (row) row.notification_seen = 1;
          return null;
        }
        return undefined;
    }
  })();
  if (!reading && answer !== undefined) world.save();
  return answer;
}
