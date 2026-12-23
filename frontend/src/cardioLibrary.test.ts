import { describe, expect, it } from 'vitest';
import {
  cardioLibrary,
  cardioMinutesPerWeek,
  cardioRangeWeeks,
  cardioRecords,
  cardioWeekStrip,
  isCardioActivityRow,
  isCardioSummary,
  libraryRowSummaries,
} from './cardioLibrary';
import { exerciseLibraryMuscles, filterExerciseLibrary } from './exerciseLibraryFilter';
import type { CardioOverview, CardioSession, Exercise, ExerciseLibrarySummary } from './types';

const bike = {
  id: 'bike',
  kind: 'cardio',
  name: 'Stationary Bike',
  alternative_names: ['Spin bike'],
  equipment: 'Bike',
  muscle_group: 'Cardio',
} as Exercise;
const rower = {
  id: 'rower',
  kind: 'cardio',
  name: 'Rowing Machine',
  equipment: 'Machine',
} as Exercise;
const curl = { id: 'curl', kind: 'strength', name: 'Curl', muscle_group: 'Biceps' } as Exercise;
let created = 0;
const session = (activity_type: string, session_date: string, extra: Partial<CardioSession> = {}) =>
  ({
    id: `s${(created += 1)}`,
    activity_type,
    session_date,
    created_at: `2026-11-01T00:00:${String(created).padStart(2, '0')}Z`,
    duration_minutes: 20,
    ...extra,
  }) as CardioSession;

describe('cardio in the exercise library', () => {
  it('puts each session under its exercise, by id and then by a unique name', () => {
    const { rows, sessions } = cardioLibrary(
      [bike, rower, curl],
      [
        session('Morning ride', '2026-11-10', { exercise_id: 'bike' }),
        session(' spin   BIKE ', '2026-11-12'),
        session('Rowing machine', '2026-11-11'),
      ],
    );
    expect(rows.map((row) => row.id)).toEqual(['bike', 'rower']);
    // Newest first, whatever order the overview sent.
    expect(sessions.get('bike')!.map((item) => item.session_date)).toEqual([
      '2026-11-12',
      '2026-11-10',
    ]);
    expect(sessions.get('rower')).toHaveLength(1);
  });

  it('gives activities that match no exercise, or two, a row of their own', () => {
    const twin = { ...rower, id: 'rower-2' };
    const { rows, sessions } = cardioLibrary(
      [bike, rower, twin],
      [
        session('Coastal walk', '2026-11-10'),
        session('coastal  WALK', '2026-11-12'),
        session('Rowing Machine', '2026-11-11'),
      ],
    );
    const extra = rows.slice(3);
    expect(extra.map((row) => row.name)).toEqual(['Coastal walk', 'Rowing Machine']);
    for (const row of extra) {
      expect(isCardioActivityRow(row.id)).toBe(true);
      expect(row).toMatchObject({ kind: 'cardio', muscle_group: 'Cardio', is_custom: false });
    }
    expect(sessions.get(extra[0].id)).toHaveLength(2);
    expect(sessions.has('rower')).toBe(false);
    expect(isCardioActivityRow('bike')).toBe(false);
    // The id stays the same between loads, so a page can be reopened.
    expect(cardioLibrary([], [session('Coastal walk', '2026-11-01')]).rows[0].id).toBe(extra[0].id);
  });

  it('summarises a row with its last session’s minutes, change and recent trend', () => {
    const { summaries } = cardioLibrary(
      [bike],
      [
        session('Stationary Bike', '2026-09-01', { duration_minutes: 90 }),
        session('Stationary Bike', '2026-11-10', { duration_minutes: 30 }),
        session('Stationary Bike', '2026-11-12', { duration_minutes: 15 }),
        session('Stationary Bike', '2026-11-12', { duration_minutes: 25 }),
      ],
    );
    expect(summaries).toHaveLength(1);
    const [summary] = summaries;
    expect(isCardioSummary(summary)).toBe(true);
    expect(summary).toMatchObject({
      exercise_id: 'bike',
      session_count: 4,
      last_date: '2026-11-12',
      last_minutes: 25,
      minutes_change: 10,
      change_percent: null,
      // One point per day over the eight weeks up to the last session.
      minutes_trend: [30, 40],
    });
    expect(isCardioSummary({ exercise_id: 'curl' } as ExerciseLibrarySummary)).toBe(false);
    const one = cardioLibrary([bike], [session('Stationary Bike', '2026-11-12')]).summaries[0];
    expect(one.minutes_change).toBeNull();
  });

  it('adds a Cardio chip and mixes cardio into every sort', () => {
    const { rows, summaries } = cardioLibrary(
      [bike, curl],
      [session('Stationary Bike', '2026-11-14'), session('Coastal walk', '2026-11-09')],
    );
    const lifts = [
      { exercise_id: 'curl', last_date: '2026-11-12', change_percent: 4 } as ExerciseLibrarySummary,
    ];
    const merged = libraryRowSummaries(lifts, summaries);
    const list = (sort: number, extra: { muscle?: string; query?: string } = {}) =>
      filterExerciseLibrary([curl, ...rows], merged, {
        query: '',
        muscle: 'All',
        equipment: '',
        customOnly: false,
        hiddenOnly: false,
        sort,
        ...extra,
      }).map((exercise) => exercise.name);
    expect(exerciseLibraryMuscles([curl, ...rows])).toEqual(['Biceps', 'Cardio']);
    expect(list(0)).toEqual(['Stationary Bike', 'Curl', 'Coastal walk']);
    expect(list(1)).toEqual(['Coastal walk', 'Curl', 'Stationary Bike']);
    // Cardio has no strength change, so it follows the lifts that do.
    expect(list(2)).toEqual(['Curl', 'Coastal walk', 'Stationary Bike']);
    expect(list(0, { muscle: 'Cardio' })).toEqual(['Stationary Bike', 'Coastal walk']);
    expect(list(0, { query: 'coastal' })).toEqual(['Coastal walk']);
    expect(libraryRowSummaries(undefined, summaries).size).toBe(2);
  });
});

describe('cardio this week', () => {
  const overview = {
    sessions: [
      session('Stationary Bike', '2026-11-16', { duration_minutes: 30 }),
      session('Rowing Machine', '2026-11-18', { duration_minutes: 25 }),
      // Last week, and a session dated after today, are left out.
      session('Stationary Bike', '2026-11-15', { duration_minutes: 40 }),
      session('Stationary Bike', '2026-11-20', { duration_minutes: 40 }),
    ],
    current_week: {
      week_start: '2026-11-16',
      week_end: '2026-11-22',
      goal_minutes: 150,
      completed_minutes: 30,
      remaining_minutes: 120,
    },
    goal_weeks: [
      { zone: 2, goal_minutes: 120, completed_minutes: 30, remaining_minutes: 90, complete: false },
    ],
    cardio_preferences: { heart_rate_zones: [], goals: [{ zone: 2, minutes: 120 }] },
  } as unknown as CardioOverview;

  it('totals the minutes and sessions logged so far this week', () => {
    expect(cardioWeekStrip(overview, '2026-11-19')).toEqual({
      minutes: 55,
      sessions: 2,
      zone2: overview.goal_weeks![0],
      zonesSet: false,
    });
  });

  it('reads the Zone 2 week from older servers’ current week', () => {
    const older = { ...overview, goal_weeks: undefined } as unknown as CardioOverview;
    expect(cardioWeekStrip(older, '2026-11-19')!.zone2).toEqual({
      zone: 2,
      goal_minutes: 150,
      completed_minutes: 30,
      remaining_minutes: 120,
      complete: false,
    });
  });

  it('is hidden until the account logs cardio or sets heart-rate zones', () => {
    expect(cardioWeekStrip({ ...overview, sessions: [] }, '2026-11-19')).toBeNull();
    const zones = {
      ...overview,
      sessions: [],
      cardio_preferences: {
        heart_rate_zones: [{ zone: 2, min_bpm: 110, max_bpm: 139 }],
        goals: [],
      },
    } as unknown as CardioOverview;
    expect(cardioWeekStrip(zones, '2026-11-19')).toMatchObject({
      minutes: 0,
      sessions: 0,
      zonesSet: true,
    });
  });
});

describe('a cardio exercise’s page', () => {
  it('picks the records that suit the machine', () => {
    const stairs = [
      session('Stair Climber', '2026-11-02', { average_steps_per_minute: 70, calories_kcal: 200 }),
      session('Stair Climber', '2026-11-09', {
        duration_minutes: 45,
        average_steps_per_minute: 70,
        distance_km: 3,
      }),
    ];
    expect(cardioRecords('Stair Climber', stairs)).toEqual([
      { key: 'longest', label: 'Longest', unit: 'min', value: 45, date: '2026-11-09' },
      { key: 'calories', label: 'Most calories', unit: 'kcal', value: 200, date: '2026-11-02' },
      // Tied, so the first day it was reached.
      { key: 'steps', label: 'Best step rate', unit: 'spm', value: 70, date: '2026-11-02' },
      { key: 'sessions', label: 'Sessions', unit: '', value: 2, date: '2026-11-02' },
    ]);
    const ride = [session('Bike', '2026-11-02', { distance_km: 12, average_speed_kph: 24 })];
    expect(cardioRecords('Spin Bike', ride)[2]).toMatchObject({ key: 'distance', value: 12 });
    expect(cardioRecords('Spin Bike', [{ ...ride[0], average_power_watts: 180 }])[2]).toMatchObject(
      { key: 'power', label: 'Best power', value: 180 },
    );
    const walk = [session('Treadmill', '2026-11-02', { average_speed_kph: 6 })];
    expect(cardioRecords('Treadmill', walk)[2]).toMatchObject({ key: 'speed', value: 6 });
    // Nothing logged: the machine's usual record, empty.
    expect(cardioRecords('Treadmill', [session('Treadmill', '2026-11-02')])[2]).toMatchObject({
      key: 'distance',
      value: null,
      date: null,
    });
    expect(cardioRecords('Treadmill', [])[3]).toMatchObject({ value: 0, date: null });
  });

  it('charts minutes per week over a range, ending with this week', () => {
    const sessions = [
      session('Bike', '2026-11-17', { duration_minutes: 30 }),
      session('Bike', '2026-11-18', { duration_minutes: 15 }),
      session('Bike', '2026-11-03', { duration_minutes: 40 }),
      session('Bike', '2026-08-03', { duration_minutes: 50 }),
    ];
    expect(cardioRangeWeeks(1)).toBe(5);
    expect(cardioRangeWeeks(3)).toBe(14);
    expect(cardioRangeWeeks(null)).toBeNull();
    // Weeks start on Monday (1).
    expect(cardioMinutesPerWeek(sessions, 1, '2026-11-19', 3)).toEqual([
      { start: '2026-11-02', minutes: 40, sessions: 1 },
      { start: '2026-11-09', minutes: 0, sessions: 0 },
      { start: '2026-11-16', minutes: 45, sessions: 2 },
    ]);
    const all = cardioMinutesPerWeek(sessions, 1, '2026-11-19', null);
    expect(all[0]).toEqual({ start: '2026-08-03', minutes: 50, sessions: 1 });
    expect(all).toHaveLength(16);
    expect(cardioMinutesPerWeek([], 1, '2026-11-19', null)).toEqual([
      { start: '2026-11-16', minutes: 0, sessions: 0 },
    ]);
    // A Sunday start moves the boundary.
    expect(cardioMinutesPerWeek(sessions, 0, '2026-11-19', 1)).toEqual([
      { start: '2026-11-15', minutes: 45, sessions: 2 },
    ]);
  });
});
