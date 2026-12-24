import { describe, expect, it } from 'vitest';
import {
  borderPace,
  chasePace,
  challengePace,
  challengeRestart,
  holdUnits,
  rollingChase,
} from './awardPace';
import type { ChallengeRun, ProfileBorder } from './types';

const border = (fields: Partial<ProfileBorder>): ProfileBorder => ({
  key: 'everest',
  name: 'Everest',
  group: 'Cardio',
  rarity: 'epic',
  requirement: 'Climb 8,849 m on foot within 45 days',
  unlocked: false,
  progress: { current: 0, target: 8849, unit: 'm' },
  needs_sex: false,
  ...fields,
});

describe('chasePace', () => {
  const base = {
    target: 100,
    unit: 'km',
    startsOn: '2026-12-01',
    endsOn: '2026-12-10',
  };

  it('is on track on an even schedule and projects the pace to the last day', () => {
    // Four days gone and today: 50 km in five days reaches 100 km.
    expect(chasePace({ ...base, current: 50, today: '2026-12-05' })).toEqual({
      status: 'on-track',
      label: 'On track',
      detail: 'At your pace: ~100\u00a0km by 10 Dec',
      restart: null,
    });
  });

  it('counts days behind an even schedule and says what is needed', () => {
    // Six days gone: the schedule expects 60 km; 30 km is three days short of it.
    const pace = chasePace({ ...base, current: 30, today: '2026-12-07', restart: 'Again' });
    expect(pace).toEqual({
      status: 'behind',
      label: '3 days behind',
      detail: 'At your pace: ~42.9 of 100\u00a0km · Needs 17.5\u00a0km a day',
      restart: 'Again',
    });
  });

  it('reads a gap under a day in hours, and the last day as today', () => {
    const pace = chasePace({ ...base, current: 85, today: '2026-12-10' });
    // Nine days gone expect 90 km: half a day short.
    expect(pace?.label).toBe('12 hours behind');
    expect(pace?.detail).toContain('Needs 15\u00a0km today');
  });

  it('says not started on the first day with nothing yet', () => {
    expect(chasePace({ ...base, current: 0, today: '2026-12-01' })).toEqual({
      status: 'behind',
      label: 'Not started',
      detail: 'Needs 10\u00a0km a day for 10 days',
      restart: null,
    });
  });

  it('puts training days out of reach once more are needed than are left', () => {
    const pace = chasePace({
      current: 2,
      target: 12,
      unit: 'days',
      startsOn: '2026-12-01',
      endsOn: '2026-12-31',
      today: '2026-12-25',
      daily: true,
    });
    expect(pace).toMatchObject({
      status: 'out-of-reach',
      label: 'Out of reach',
      detail: 'Needs 10 more days, 7 left',
    });
  });

  it('reads training days as days to train', () => {
    const pace = chasePace({
      current: 3,
      target: 12,
      unit: 'days',
      startsOn: '2026-12-01',
      endsOn: '2026-12-31',
      today: '2026-12-12',
      daily: true,
    });
    // Eleven days gone expect 4.3 training days; 3 is 3.25 days of that schedule short.
    expect(pace).toMatchObject({ status: 'behind', label: '4 days behind' });
    expect(pace?.detail).toBe('At your pace: ~8 of 12\u00a0days · Train 9 of the next 20 days');
  });

  it('says what keeps it on track when on schedule but the pace falls short', () => {
    // Eight days gone expect 80 km; the pace over nine days (today still to come) reaches 88.9.
    expect(chasePace({ ...base, current: 80, today: '2026-12-09' })).toEqual({
      status: 'on-track',
      label: 'On track',
      detail: 'Needs 10\u00a0km a day',
      restart: null,
    });
    expect(chasePace({ ...base, current: 90, today: '2026-12-10' })?.detail).toBe(
      'Needs 10\u00a0km today',
    );
  });

  it('reads just under a day behind as a day, not 24 hours', () => {
    // Five days gone expect 50 km; 40.3 km is 0.97 of a day short.
    expect(chasePace({ ...base, current: 40.3, today: '2026-12-06' })?.label).toBe('1 day behind');
  });

  it('words training days for the first and last day', () => {
    const month = {
      target: 12,
      unit: 'days',
      startsOn: '2026-12-01',
      endsOn: '2026-12-31',
      daily: true,
    };
    expect(chasePace({ ...month, current: 0, today: '2026-12-01' })?.detail).toBe(
      'Train 12 of the next 31 days',
    );
    expect(chasePace({ ...month, current: 11, today: '2026-12-31' })?.detail).toBe(
      'At your pace: ~11 of 12\u00a0days · Train today',
    );
    expect(chasePace({ ...month, current: 8, today: '2026-12-28' })?.detail).toContain(
      'Train all 4 days left',
    );
  });

  it('has nothing to say once done, before it opens or after it ends', () => {
    expect(chasePace({ ...base, current: 100, today: '2026-12-05' })).toBeNull();
    expect(chasePace({ ...base, current: 0, today: '2026-11-30' })).toBeNull();
    expect(chasePace({ ...base, current: 0, today: '2026-12-11' })).toBeNull();
  });
});

describe('rollingChase', () => {
  const attempt = {
    kind: 'rolling',
    days: 45,
    starts_on: '2026-10-29',
    ends_on: '2026-12-12',
    current: 2100,
    entries: [
      ['2026-11-02', 100],
      ['2026-12-08', 1000],
      ['2026-12-12', 1000],
    ] as [string, number][],
  };

  it('starts the go where the pace reaches furthest, not at an old short walk', () => {
    const chase = rollingChase(attempt, 8849, 'm', '2026-12-12');
    expect(chase).toMatchObject({ current: 2000, startsOn: '2026-12-08', endsOn: '2027-01-21' });
    // 2,000 m read over a week projects 2,000 + 2,000 / 7 * 40 = 13,429 m.
    expect(chasePace(chase)).toMatchObject({
      status: 'on-track',
      detail: 'Since 8 Dec, at your pace: ~13,429\u00a0m by 21 Jan',
    });
  });

  it("reads today's window when the attempt was read on an earlier day", () => {
    // Read yesterday: the big climb on its first day has since dropped out of the window.
    const chase = rollingChase(
      {
        ...attempt,
        entries: [
          ['2026-10-29', 5000],
          ['2026-12-10', 500],
        ],
      },
      8849,
      'm',
      '2026-12-13',
    );
    expect(chase).toMatchObject({ current: 500, startsOn: '2026-12-10' });
    expect(chasePace(chase)).not.toBeNull();
  });

  it('starts fresh when there is no climbing in the window', () => {
    const chase = rollingChase({ ...attempt, entries: [] }, 8849, 'm', '2026-12-12');
    expect(chasePace(chase)).toEqual({
      status: 'behind',
      label: 'Not started',
      detail: 'Needs 197\u00a0m a day for 45 days',
      restart: null,
    });
  });

  it('suggests starting fresh when the go so far falls short', () => {
    const slow = rollingChase(
      {
        ...attempt,
        entries: [
          ['2026-11-12', 300],
          ['2026-11-20', 300],
          ['2026-12-01', 300],
        ],
      },
      8849,
      'm',
      '2026-12-12',
    );
    const pace = chasePace(slow);
    expect(pace).toMatchObject({
      status: 'behind',
      restart: 'Or start fresh: any 45 days in a row count',
    });
    expect(pace?.label).toMatch(/^\d+ days behind$/);
  });
});

describe('borderPace', () => {
  it('reads an open event by its window, one training day at a time', () => {
    const christmas = border({
      key: 'christmas-2026',
      kind: 'event',
      status: 'active',
      starts_on: '2026-12-01',
      ends_on: '2026-12-31',
      days_left: 20,
      progress: { current: 5, target: 12, unit: 'days' },
    });
    expect(borderPace(christmas, '2026-12-12')).toMatchObject({ status: 'on-track' });
    expect(borderPace({ ...christmas, status: 'upcoming' }, '2026-12-12')).toBeNull();
  });

  it('reads a month or week from its attempt and says when the next starts', () => {
    const month = border({
      key: 'marathon-month',
      progress: { current: 30, target: 42.2, unit: 'km' },
      attempt: {
        kind: 'period',
        days: 31,
        starts_on: '2026-12-01',
        ends_on: '2026-12-31',
        current: 4,
      },
    });
    expect(borderPace(month, '2026-12-12')).toMatchObject({
      status: 'behind',
      restart: 'A new month starts 1 Jan',
    });
    // The bar shows the best month; the pace reads this one.
    expect(borderPace(month, '2026-12-12')?.detail).toMatch(/^This month, at your pace: /);
    const week = border({
      key: 'cardiomaniac-1',
      progress: { current: 100, target: 150, unit: 'min' },
      attempt: {
        kind: 'period',
        days: 7,
        starts_on: '2026-12-07',
        ends_on: '2026-12-13',
        current: 20,
      },
    });
    expect(borderPace(week, '2026-12-12')).toMatchObject({
      restart: 'A new week starts Mon',
      detail: 'This week, at your pace: ~23 of 150\u00a0min · Needs 65\u00a0min a day',
    });
  });

  it('skips earned borders, times and borders without a time limit', () => {
    expect(borderPace(border({ unlocked: true }), '2026-12-12')).toBeNull();
    expect(
      borderPace(
        border({ progress: { current: 1800, target: 1500, unit: 's', kind: 'time' } }),
        '2026-12-12',
      ),
    ).toBeNull();
    expect(borderPace(border({ attempt: null }), '2026-12-12')).toBeNull();
    expect(
      borderPace(
        border({
          attempt: {
            kind: 'later',
            days: 3,
            starts_on: '2026-12-10',
            ends_on: '2026-12-12',
            current: 1,
          },
        }),
        '2026-12-12',
      ),
    ).toBeNull();
  });
});

describe('challengePace', () => {
  const run: ChallengeRun = {
    started_on: '2026-12-08',
    ends_on: '2026-12-14',
    status: 'active',
    days_left: 3,
    tiers_reached: 0,
    goals: [
      { label: 'Climb', current: 100, target: 300, unit: 'm' },
      { label: 'Distance', current: 9, target: 10, unit: 'km' },
      { label: 'Best 3 km', current: 0, target: 1260, unit: 's', kind: 'time' },
    ],
  };

  it('paces each total and offers a fresh run while no tier is reached', () => {
    const paces = run.goals.map((goal) => challengePace(run, goal, '2026-12-12'));
    expect(paces[0]).toMatchObject({
      status: 'behind',
      restart: 'Start again for a full 7 days',
    });
    expect(paces[1]).toMatchObject({ status: 'on-track' });
    expect(paces[2]).toBeNull();
    expect(challengeRestart(paces)).toBe('Start again for a full 7 days');
  });

  it('offers no fresh run once a tier is reached, and nothing once the run ended', () => {
    const reached = { ...run, tiers_reached: 1 };
    expect(challengePace(reached, run.goals[0], '2026-12-12')?.restart).toBeNull();
    expect(challengePace({ ...run, status: 'ended' }, run.goals[0], '2026-12-15')).toBeNull();
  });
});

describe('holdUnits', () => {
  it('keeps each number on the line of the word after it, and nothing else', () => {
    expect(holdUnits('Log a workout on 100 days within any 200 days')).toBe(
      'Log a workout on 100\u00a0days within any 200\u00a0days',
    );
    expect(holdUnits('Climb 8,849 m on foot')).toBe('Climb 8,849\u00a0m on foot');
    expect(holdUnits('Tier 1, 2 or none')).toBe('Tier 1, 2\u00a0or none');
  });
});
