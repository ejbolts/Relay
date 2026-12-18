import { isStairClimber } from './cardioForm';
import { cardioWeekTotals } from './cardioTrend';
import { addDays, weekStartFor } from './trainingSummary';
import type {
  CardioGoalWeek,
  CardioOverview,
  CardioSession,
  Exercise,
  ExerciseLibrarySummary,
} from './types';

/**
 * Cardio in the exercise library. Each cardio exercise is a library row, and its sessions come
 * from the cardio overview. A session belongs to the exercise it was logged with (`exercise_id`,
 * missing from older servers), else to the one cardio exercise whose name or other name matches
 * its activity. Activities that match none, or more than one (screenshot and CSV imports, older
 * sessions), get a row of their own so every session keeps a page where it can be edited.
 */

const ACTIVITY_ROW = 'activity-';

/** An activity name compared without case or extra spaces. */
export function cardioActivityKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

// A short stable id from the activity's name, safe in app routes and URLs (FNV-1a).
function activityRowId(key: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return ACTIVITY_ROW + hash.toString(36);
}

/** A library row for a logged activity that is not a library exercise. */
export function isCardioActivityRow(id: string): boolean {
  return id.startsWith(ACTIVITY_ROW);
}

/** A cardio row's library summary: the last session's minutes, as lifts show their 1RM. */
export interface CardioLibrarySummary extends ExerciseLibrarySummary {
  last_minutes: number;
  /** The last session's minutes less the one before it; null with one session. */
  minutes_change: number | null;
  /** Minutes per training day over the eight weeks up to the last session, oldest first. */
  minutes_trend: number[];
}

export function isCardioSummary(
  summary: ExerciseLibrarySummary | null | undefined,
): summary is CardioLibrarySummary {
  return Boolean(summary && 'last_minutes' in summary);
}

export interface CardioLibrary {
  /** Cardio exercises, then a row for each activity that matches none. */
  rows: Exercise[];
  /** Each row's sessions, newest first. */
  sessions: ReadonlyMap<string, CardioSession[]>;
  summaries: CardioLibrarySummary[];
}

const newestFirst = (a: CardioSession, b: CardioSession) =>
  b.session_date.localeCompare(a.session_date) || b.created_at.localeCompare(a.created_at);

export function cardioLibrary(exercises: Exercise[], sessions: CardioSession[]): CardioLibrary {
  const machines = exercises.filter((exercise) => exercise.kind === 'cardio');
  const byId = new Map(machines.map((exercise) => [exercise.id, exercise]));
  // A name two exercises share matches neither.
  const byName = new Map<string, Exercise | null>();
  for (const exercise of machines) {
    for (const name of new Set(
      [exercise.name, ...(exercise.alternative_names ?? [])].map(cardioActivityKey),
    )) {
      const found = byName.get(name);
      byName.set(name, found === undefined || found === exercise ? exercise : null);
    }
  }
  const rows = [...machines];
  const grouped = new Map<string, CardioSession[]>();
  for (const session of sessions) {
    const key = cardioActivityKey(session.activity_type);
    let id = byId.get(session.exercise_id ?? '')?.id ?? byName.get(key)?.id;
    if (!id) {
      id = activityRowId(key);
      if (!grouped.has(id)) rows.push(activityRow(id, session.activity_type));
    }
    const group = grouped.get(id);
    if (group) group.push(session);
    else grouped.set(id, [session]);
  }
  const summaries: CardioLibrarySummary[] = [];
  for (const [id, items] of grouped) {
    items.sort(newestFirst);
    summaries.push(cardioSummary(id, items));
  }
  return { rows, sessions: grouped, summaries };
}

function activityRow(id: string, activity: string): Exercise {
  return {
    id,
    name: activity.trim() || 'Cardio',
    category: 'cardio',
    kind: 'cardio',
    muscle_group: 'Cardio',
    equipment: null,
    is_custom: false,
    is_favorite: false,
    muscle_contributions: [],
  };
}

function cardioSummary(id: string, newest: CardioSession[]): CardioLibrarySummary {
  const [last, previous] = newest;
  // As lifts' sparklines: the eight weeks up to the last session, one point per day.
  const start = addDays(last.session_date, -56);
  const daily = new Map<string, number>();
  for (const session of newest) {
    if (session.session_date < start) break;
    daily.set(
      session.session_date,
      (daily.get(session.session_date) ?? 0) + session.duration_minutes,
    );
  }
  return {
    exercise_id: id,
    session_count: newest.length,
    last_date: last.session_date,
    latest_estimated_1rm: null,
    change_kg: null,
    change_percent: null,
    trend: [],
    last_minutes: last.duration_minutes,
    minutes_change: previous ? last.duration_minutes - previous.duration_minutes : null,
    minutes_trend: [...daily].sort(([a], [b]) => a.localeCompare(b)).map(([, minutes]) => minutes),
  };
}

/** The library's summaries by exercise, cardio rows' own summaries taking precedence. */
export function libraryRowSummaries(
  strength: readonly ExerciseLibrarySummary[] | undefined,
  cardio: readonly CardioLibrarySummary[],
): Map<string, ExerciseLibrarySummary> {
  return new Map([...(strength ?? []), ...cardio].map((summary) => [summary.exercise_id, summary]));
}

/** "Cardio this week" at the top of Sessions. */
export interface CardioWeekStrip {
  minutes: number;
  sessions: number;
  /** The Zone 2 goal's week, when the account has one. */
  zone2: CardioGoalWeek | null;
  /** Zone minutes count only once heart-rate zones are set. */
  zonesSet: boolean;
}

/**
 * This week's cardio, or null for an account that has never logged cardio or set heart-rate
 * zones: every account has the default Zone 2 goal, so the goal alone does not show the strip.
 */
export function cardioWeekStrip(overview: CardioOverview, today: string): CardioWeekStrip | null {
  const zonesSet = Boolean(overview.cardio_preferences?.heart_rate_zones.length);
  if (!overview.sessions.length && !zonesSet) return null;
  const week = overview.current_week;
  const totals = cardioWeekTotals(overview.sessions, week.week_start, today);
  // Servers before per-zone goals reported only the Zone 2 week.
  const zone2 = overview.goal_weeks
    ? (overview.goal_weeks.find((goal) => goal.zone === 2) ?? null)
    : {
        zone: 2,
        goal_minutes: week.goal_minutes,
        completed_minutes: week.completed_minutes,
        remaining_minutes: week.remaining_minutes,
        complete: week.completed_minutes >= week.goal_minutes,
      };
  return { minutes: totals.time, sessions: totals.sessions, zone2, zonesSet };
}

export type CardioRecordKey =
  'longest' | 'calories' | 'steps' | 'power' | 'distance' | 'speed' | 'sessions';

export interface CardioRecord {
  key: CardioRecordKey;
  label: string;
  value: number | null;
  unit: string;
  /** When the record was set; for Sessions, the first session. */
  date: string | null;
}

const RECORD_READS: Record<
  Exclude<CardioRecordKey, 'longest' | 'calories' | 'sessions'>,
  { label: string; unit: string; read: (session: CardioSession) => number | null | undefined }
> = {
  steps: { label: 'Best step rate', unit: 'spm', read: (s) => s.average_steps_per_minute },
  power: { label: 'Best power', unit: 'W', read: (s) => s.average_power_watts },
  distance: { label: 'Longest distance', unit: 'km', read: (s) => s.distance_km },
  speed: { label: 'Best speed', unit: 'km/h', read: (s) => s.average_speed_kph },
};

// The highest logged value and the first day it was reached.
function best(
  sessions: readonly CardioSession[],
  read: (s: CardioSession) => number | null | undefined,
): { value: number | null; date: string | null } {
  let found: { value: number | null; date: string | null } = { value: null, date: null };
  for (const session of sessions) {
    const value = read(session);
    if (
      value != null &&
      (found.value === null ||
        value > found.value ||
        (value === found.value && session.session_date < found.date!))
    )
      found = { value, date: session.session_date };
  }
  return found;
}

/**
 * A cardio exercise's records: its longest session, most calories, the best that suits the
 * machine (step rate on a stair climber, power on a bike, otherwise distance or speed, whichever
 * was logged) and how many sessions it has.
 */
export function cardioRecords(name: string, sessions: readonly CardioSession[]): CardioRecord[] {
  const lower = name.toLocaleLowerCase();
  const options: (keyof typeof RECORD_READS)[] = isStairClimber(name)
    ? ['steps']
    : /cycl|bike|spin/.test(lower)
      ? ['power', 'distance', 'speed']
      : ['distance', 'speed', 'power', 'steps'];
  const machine =
    options.find((key) => best(sessions, RECORD_READS[key].read).value !== null) ?? options[0];
  const first = sessions.reduce<string | null>(
    (oldest, session) =>
      oldest === null || session.session_date < oldest ? session.session_date : oldest,
    null,
  );
  return [
    { key: 'longest', label: 'Longest', unit: 'min', ...best(sessions, (s) => s.duration_minutes) },
    {
      key: 'calories',
      label: 'Most calories',
      unit: 'kcal',
      ...best(sessions, (s) => s.calories_kcal),
    },
    {
      key: machine,
      label: RECORD_READS[machine].label,
      unit: RECORD_READS[machine].unit,
      ...best(sessions, RECORD_READS[machine].read),
    },
    { key: 'sessions', label: 'Sessions', value: sessions.length, unit: '', date: first },
  ];
}

export interface CardioMinutesWeek {
  start: string;
  minutes: number;
  sessions: number;
}

/** Weeks a range of months covers, ending with the current week; null covers every session. */
export function cardioRangeWeeks(months: number | null): number | null {
  return months === null ? null : Math.ceil((months * 365.25) / 12 / 7);
}

/**
 * Minutes per week, oldest first, ending with the week holding `today`. `weeks` null starts at
 * the week of the oldest session.
 */
export function cardioMinutesPerWeek(
  sessions: readonly CardioSession[],
  weekStartDay: number,
  today: string,
  weeks: number | null,
): CardioMinutesWeek[] {
  const current = weekStartFor(today, weekStartDay);
  const oldest = sessions.reduce<string | null>(
    (found, session) =>
      found === null || session.session_date < found ? session.session_date : found,
    null,
  );
  const count =
    weeks ??
    (oldest
      ? Math.round(
          (Date.parse(`${current}T12:00:00Z`) -
            Date.parse(`${weekStartFor(oldest, weekStartDay)}T12:00:00Z`)) /
            (7 * 86_400_000),
        ) + 1
      : 1);
  const totals = new Map<string, CardioMinutesWeek>();
  const result = Array.from({ length: Math.max(1, count) }, (_, index) => {
    const week = { start: addDays(current, (index - count + 1) * 7), minutes: 0, sessions: 0 };
    totals.set(week.start, week);
    return week;
  });
  for (const session of sessions) {
    if (session.session_date > today) continue;
    const week = totals.get(weekStartFor(session.session_date, weekStartDay));
    if (!week) continue;
    week.minutes += session.duration_minutes;
    week.sessions += 1;
  }
  return result;
}
