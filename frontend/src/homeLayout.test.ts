import { describe, expect, it } from 'vitest';
import {
  activityCardSettings,
  canDropHomeSectionInGap,
  defaultHomeLayout,
  dropHomeSection,
  findHomeDropTarget,
  HOME_SECTIONS,
  fillHomeSectionGap,
  homeLayoutDraft,
  homeSectionFolds,
  homeSectionGaps,
  homeSectionGridRows,
  homeSectionLists,
  homeSectionRows,
  homeSectionSpans,
  stepHomeSection,
  moveHomeSection,
  OPTIONAL_HOME_SECTIONS,
  showHomeSectionAfter,
  toggleHomeSection,
  toggleHomeSectionWidth,
  homeSectionSettings,
  updateHomeSectionSettings,
  type HomeDropRect,
  type HomeLayout,
} from './homeLayout';

describe('Home layout edits', () => {
  it('unhides and fits a section to a third-width gap while retaining other preferences', () => {
    const saved = {
      ...defaultHomeLayout(),
      hidden: ['friends' as const],
      widths: {
        friends: 'full' as const,
        workouts: 'compact' as const,
        'cardio-sessions': 'compact' as const,
      },
    };
    const added = fillHomeSectionGap(saved, 'friends', 'cardio-sessions', 2);
    expect(added.hidden).toEqual([]);
    expect(added.widths?.friends).toBe('third');
    expect(homeSectionSpans(['workouts', 'cardio-sessions', 'friends'], added.widths)).toEqual([
      2, 2, 2,
    ]);
    expect(saved.hidden).toEqual(['friends']);
    expect(saved.widths.friends).toBe('full');
  });
  it('fills unusable strips in mixed-size rows without removing usable drop spaces', () => {
    const widths = {
      consistency: 'compact',
      'weekly-bodyweight': 'compact',
      workouts: 'compact',
      'cardio-sessions': 'compact',
    } as const;
    expect(
      homeSectionSpans(['consistency', 'weekly-bodyweight', 'workouts', 'cardio-sessions'], widths),
    ).toEqual([3, 3, 2, 2]);
    expect(homeSectionSpans(['weekly-bodyweight', 'consistency'], widths)).toEqual([3, 3]);
    expect(homeSectionSpans(['consistency'], widths)).toEqual([3]);
    expect(homeSectionSpans(['workouts', 'cardio-sessions'], widths)).toEqual([2, 2]);
  });
  it('finds empty space beside a compact card before a full row and at the end', () => {
    expect([...homeSectionGaps(['consistency', 'friends', 'zone2'], [3, 6, 3])]).toEqual([
      ['consistency', 3],
      ['zone2', 3],
    ]);
    expect([...homeSectionGaps(['workouts', 'cardio-sessions', 'zone2'], [2, 2, 3])]).toEqual([
      ['cardio-sessions', 2],
      ['zone2', 3],
    ]);
    expect([...homeSectionGaps(['zone2', 'bodyweight-trend'], [3, 3])]).toEqual([]);
    expect([...homeSectionGaps([], [])]).toEqual([]);
    expect([...homeSectionGaps(['workouts', 'consistency', 'friends'], [2, 3, 6])]).toEqual([]);
  });

  it('fills a gap from either direction and keeps the source compact after saving', () => {
    const saved = {
      ...defaultHomeLayout(),
      hidden: [...OPTIONAL_HOME_SECTIONS],
      widths: { consistency: 'compact' as const },
    };
    const moved = fillHomeSectionGap(saved, 'zone2', 'consistency');
    expect(moved.order[moved.order.indexOf('consistency') + 1]).toBe('zone2');
    expect(moved.widths).toEqual({ consistency: 'compact', zone2: 'compact' });
    expect(homeSectionSpans(['consistency', 'zone2', 'friends'], moved.widths)).toEqual([3, 3, 6]);
    const forward = fillHomeSectionGap(saved, 'zone2', 'friends');
    expect(forward.order[forward.order.indexOf('friends') + 1]).toBe('zone2');
    expect(new Set(forward.order).size).toBe(HOME_SECTIONS.length);
    expect(moved.hidden).toEqual(saved.hidden);
    expect(saved.widths).toEqual({ consistency: 'compact' });
    expect(fillHomeSectionGap(saved, 'zone2', 'zone2')).toBe(saved);
  });
  it('fills rows after hiding or moving small cards without changing their order', () => {
    expect(homeSectionSpans(['workouts', 'cardio-sessions', 'weekly-bodyweight'])).toEqual([
      2, 2, 2,
    ]);
    expect(homeSectionSpans(['workouts', 'weekly-bodyweight'])).toEqual([3, 3]);
    expect(homeSectionSpans(['workouts', 'consistency', 'zone2', 'bodyweight-trend'])).toEqual([
      6, 6, 3, 3,
    ]);
    expect(homeSectionSpans(['zone2', 'records', 'bodyweight-trend'])).toEqual([6, 6, 6]);
  });
  it('opens on a few cards, led by the next workout', () => {
    const { visible } = homeSectionLists(defaultHomeLayout(), () => true);
    expect(visible).toEqual([
      'next-workout',
      'this-week',
      'training-block',
      'muscle-sets',
      'combined-check-in',
      'friends',
    ]);
  });
  it('says what a hidden card said until that card is on Home', () => {
    expect(homeSectionFolds(defaultHomeLayout())).toEqual({
      workouts: true,
      cardio: true,
      streak: true,
      bodyweightTrend: true,
    });
    expect(homeSectionFolds({ hidden: ['cardio-sessions', 'bodyweight-trend'] })).toEqual({
      workouts: false,
      cardio: true,
      streak: false,
      // The weekly body weight card already shows a trend.
      bodyweightTrend: false,
    });
  });
  it('moves in either direction while retaining hidden sections and not mutating the saved layout', () => {
    const saved = { ...defaultHomeLayout(), hidden: ['records' as const] };
    const first = HOME_SECTIONS[0].id;
    const reordered = moveHomeSection(saved, 'consistency', first);
    expect(reordered.order[0]).toBe('consistency');
    expect(reordered.order).toHaveLength(HOME_SECTIONS.length);
    expect(new Set(reordered.order).size).toBe(HOME_SECTIONS.length);
    expect(reordered.hidden).toEqual(['records']);
    expect(saved.order[0]).toBe(first);
    const last = HOME_SECTIONS.at(-1)!.id;
    expect(moveHomeSection(reordered, 'consistency', last).order.at(-1)).toBe('consistency');
    expect(moveHomeSection(saved, 'records', 'records')).toBe(saved);
  });

  it('shows an added section straight after the first card, keeping its width', () => {
    const saved = { ...defaultHomeLayout(), widths: { 'body-goal': 'full' as const } };
    const shown = showHomeSectionAfter(saved, 'body-goal', 'next-workout');
    expect(shown.order.slice(0, 2)).toEqual(['next-workout', 'body-goal']);
    expect(shown.order).toHaveLength(saved.order.length);
    expect(shown.hidden).not.toContain('body-goal');
    expect(shown.widths).toEqual(saved.widths);
    expect(saved.order).toEqual(defaultHomeLayout().order);
    expect(showHomeSectionAfter(saved, 'body-goal', undefined).order[0]).toBe('body-goal');
  });

  it('restores hidden sections at their saved position', () => {
    const saved = defaultHomeLayout();
    const hidden = toggleHomeSection(saved, 'friends');
    expect(hidden.hidden).toEqual([...saved.hidden, 'friends']);
    expect(saved.hidden).toEqual(defaultHomeLayout().hidden);
    expect(toggleHomeSection(hidden, 'friends')).toEqual(saved);
  });

  it('keeps explicitly resized cards at their chosen width and preserves default packing', () => {
    expect(
      homeSectionSpans(['workouts', 'cardio-sessions', 'weekly-bodyweight'], {
        workouts: 'full',
      }),
    ).toEqual([6, 3, 3]);
    expect(
      homeSectionSpans(['combined-check-in', 'records'], {
        'combined-check-in': 'compact',
        records: 'compact',
      }),
    ).toEqual([3, 3]);
    expect(homeSectionSpans(['combined-check-in'], { 'combined-check-in': 'compact' })).toEqual([
      3,
    ]);
    expect(homeSectionSpans(['workouts'], { workouts: 'compact' })).toEqual([2]);
  });

  it('resizes without mutating saved widths, order or visibility and resets overrides', () => {
    const saved = { ...defaultHomeLayout(), widths: { records: 'compact' as const } };
    const compact = toggleHomeSectionWidth(saved, 'combined-check-in', 6);
    expect(compact.widths).toEqual({ records: 'compact', 'combined-check-in': 'compact' });
    expect(compact.order).toEqual(saved.order);
    expect(compact.hidden).toEqual(saved.hidden);
    expect(saved.widths).toEqual({ records: 'compact' });
    expect(toggleHomeSectionWidth(compact, 'combined-check-in', 3).widths).toEqual({
      records: 'compact',
      'combined-check-in': 'full',
    });
    expect(moveHomeSection(compact, 'records', 'workouts').widths).toEqual(compact.widths);
    expect(toggleHomeSection(compact, 'records').widths).toEqual(compact.widths);
    expect(defaultHomeLayout().widths).toEqual({});
  });

  it('returns expanded stats to their shared row when shrinking and fills remaining space', () => {
    const stats = ['workouts', 'cardio-sessions', 'weekly-bodyweight'] as const;
    const expanded = toggleHomeSectionWidth(defaultHomeLayout(), 'workouts', 2);
    expect(homeSectionSpans([...stats], expanded.widths)).toEqual([6, 3, 3]);
    const shrunk = toggleHomeSectionWidth(expanded, 'workouts', 6);
    expect(homeSectionSpans([...stats], shrunk.widths)).toEqual([2, 2, 2]);
    expect(homeSectionSpans(['workouts', 'cardio-sessions'], shrunk.widths)).toEqual([2, 4]);
    expect(homeSectionSpans(['cardio-sessions', 'workouts'], shrunk.widths)).toEqual([4, 2]);
    expect(homeSectionSpans(['workouts', 'consistency'], shrunk.widths)).toEqual([2, 6]);
  });
});

describe('Home section settings', () => {
  it.each([16, 0, null, 'future'])(
    'tolerates an unknown activity window (%j) without altering saved data',
    (weeks) => {
      const layout = {
        ...defaultHomeLayout(),
        settings: {
          ...defaultHomeLayout().settings,
          workouts: { weeks },
          cardio_sessions: { weeks: 4 },
        },
      } as unknown as HomeLayout;
      expect(activityCardSettings(layout, 'workouts')).toEqual({ weeks: 8 });
      expect(activityCardSettings(layout, 'cardio_sessions')).toEqual({ weeks: 4 });
      expect(layout.settings?.workouts.weeks).toBe(weeks);
    },
  );

  it('defaults older layouts and updates one option without losing the others', () => {
    const older = { order: defaultHomeLayout().order, hidden: [] };
    expect(homeSectionSettings(older, 'zone2')).toEqual({ zone: null, style: 'progress' });
    expect(homeSectionSettings(older, 'workouts')).toEqual({ weeks: 8 });
    expect(homeSectionSettings(older, 'cardio_sessions')).toEqual({ weeks: 8 });
    const ring = updateHomeSectionSettings(older, 'zone2', { style: 'ring' });
    const zone4 = updateHomeSectionSettings(ring, 'zone2', { zone: 4 });
    expect(zone4.settings?.zone2).toEqual({ zone: 4, style: 'ring' });
    expect(zone4.order).toBe(older.order);
    expect(older).not.toHaveProperty('settings');
    const activity = updateHomeSectionSettings(
      updateHomeSectionSettings(zone4, 'workouts', { weeks: 4 }),
      'cardio_sessions',
      { weeks: 12 },
    );
    expect(activity.settings?.workouts).toEqual({ weeks: 4 });
    expect(activity.settings?.cardio_sessions).toEqual({ weeks: 12 });
    expect(activity.settings?.zone2).toEqual(zone4.settings?.zone2);
  });
});

describe('Home layout for the app', () => {
  it('lists the shown and hidden sections, skipping retired ids and empty sections', () => {
    const layout: HomeLayout = {
      ...defaultHomeLayout(),
      order: ['weekly-review' as never, 'records', 'profile', 'training-block', 'body-goal'],
      hidden: ['body-goal'],
    };
    expect(homeSectionLists(layout, (id) => id !== 'training-block')).toEqual({
      visible: ['records', 'profile'],
      hidden: ['body-goal'],
    });
  });

  it('groups the visible sections into rows of the six-column grid', () => {
    expect(
      homeSectionRows(['workouts', 'cardio-sessions', 'weekly-bodyweight', 'zone2', 'records']),
    ).toEqual([
      [
        { id: 'workouts', span: 2 },
        { id: 'cardio-sessions', span: 2 },
        { id: 'weekly-bodyweight', span: 2 },
      ],
      [{ id: 'zone2', span: 6 }],
      [{ id: 'records', span: 6 }],
    ]);
    expect(
      homeSectionRows(['records', 'friends'], { records: 'compact', friends: 'compact' }),
    ).toEqual([
      [
        { id: 'records', span: 3 },
        { id: 'friends', span: 3 },
      ],
    ]);
  });

  it('steps a section past its visible neighbour, keeping hidden ones in place', () => {
    const layout: HomeLayout = {
      ...defaultHomeLayout(),
      order: ['records', 'body-goal', 'friends', 'profile'],
      hidden: ['body-goal'],
    };
    const visible = ['records', 'friends', 'profile'] as const;
    expect(stepHomeSection(layout, [...visible], 'friends', -1).order).toEqual([
      'friends',
      'records',
      'body-goal',
      'profile',
    ]);
    expect(stepHomeSection(layout, [...visible], 'profile', 1)).toBe(layout);
  });

  it('drafts a copy with every section setting filled in', () => {
    const saved: HomeLayout = { order: ['records'], hidden: [], settings: undefined };
    const draft = homeLayoutDraft(saved);
    expect(draft.settings?.workouts).toEqual({ weeks: 8 });
    expect(draft.order).not.toBe(saved.order);
  });

  it('pairs each six-column row with its trailing empty slot when space remains', () => {
    expect(
      homeSectionGridRows(['consistency', 'friends', 'workouts', 'cardio-sessions', 'zone2'], {
        consistency: 'compact',
        friends: 'full',
        workouts: 'compact',
        'cardio-sessions': 'compact',
        zone2: 'compact',
      }),
    ).toEqual([
      {
        items: [{ id: 'consistency', span: 3 }],
        gap: { after: 'consistency', span: 3 },
      },
      {
        items: [{ id: 'friends', span: 6 }],
        gap: null,
      },
      {
        items: [
          { id: 'workouts', span: 2 },
          { id: 'cardio-sessions', span: 2 },
        ],
        gap: { after: 'cardio-sessions', span: 2 },
      },
      {
        items: [{ id: 'zone2', span: 3 }],
        gap: { after: 'zone2', span: 3 },
      },
    ]);
  });

  it('drops cards into gaps or onto other cards and hit-tests grid targets', () => {
    const saved: HomeLayout = {
      ...defaultHomeLayout(),
      widths: { consistency: 'compact', friends: 'full' },
    };
    expect(canDropHomeSectionInGap('friends', 'consistency', 3)).toBe(true);
    expect(canDropHomeSectionInGap('consistency', 'consistency', 3)).toBe(false);
    expect(canDropHomeSectionInGap('friends', 'consistency', 1)).toBe(false);

    const inGap = dropHomeSection(saved, 'friends', {
      kind: 'gap',
      after: 'consistency',
      span: 3,
    });
    expect(inGap.order[inGap.order.indexOf('consistency') + 1]).toBe('friends');
    expect(inGap.widths?.friends).toBe('compact');
    expect(new Set(inGap.order).size).toBe(HOME_SECTIONS.length);

    const onCard = dropHomeSection(saved, 'zone2', { kind: 'card', id: 'consistency' });
    expect(onCard.order.indexOf('zone2')).toBe(saved.order.indexOf('consistency'));
    expect(new Set(onCard.order).size).toBe(HOME_SECTIONS.length);

    const rects: HomeDropRect[] = [
      { target: { kind: 'card', id: 'consistency' }, x: 0, y: 0, width: 170, height: 90 },
      {
        target: { kind: 'gap', after: 'consistency', span: 3 },
        x: 180,
        y: 0,
        width: 170,
        height: 90,
      },
      { target: { kind: 'card', id: 'friends' }, x: 0, y: 100, width: 350, height: 60 },
    ];
    expect(findHomeDropTarget(rects, 'friends', 220, 40)).toEqual({
      kind: 'gap',
      after: 'consistency',
      span: 3,
    });
    expect(findHomeDropTarget(rects, 'consistency', 220, 40)).toBeNull();
    expect(findHomeDropTarget(rects, 'friends', 50, 40)).toEqual({
      kind: 'card',
      id: 'consistency',
    });
    expect(findHomeDropTarget(rects, 'friends', 50, 120)).toBeNull();
    expect(findHomeDropTarget(rects, 'friends', 400, 40)).toBeNull();
  });
});
