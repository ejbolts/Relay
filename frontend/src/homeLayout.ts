// Plain data and rules only: the native app imports this module too. Icon names are checked
// where the web draws them (HomeLayoutSections).

// In default order. The next workout leads, so starting it needs no scrolling. The sections up to
// Friends make the default Home; the rest start hidden (DEFAULT_HIDDEN_HOME_SECTIONS).
export const HOME_SECTIONS = [
  {
    id: 'next-workout',
    title: 'Next workout',
    description: 'Your suggested session',
    icon: 'plus',
    size: 'full',
  },
  {
    id: 'this-week',
    title: 'This week',
    description: 'Each day this week, or your full calendar',
    icon: 'calendar',
    size: 'full',
  },
  {
    id: 'training-block',
    title: 'Training block',
    description: 'Current block and days left',
    icon: 'level',
    size: 'full',
  },
  {
    id: 'muscle-sets',
    title: 'Sets per muscle',
    description: 'Working sets this week',
    icon: 'pulse',
    size: 'full',
  },
  {
    id: 'combined-check-in',
    title: 'Body weight check-in',
    description: 'Log your weight and see its trend',
    icon: 'body',
    size: 'full',
  },
  {
    id: 'friends',
    title: 'Recent Friends Activity',
    description: 'Latest sessions from friends, with reactions',
    icon: 'user',
    size: 'full',
  },
  {
    id: 'profile',
    title: 'Profile',
    description: 'Your photo and all-time totals',
    icon: 'user',
    size: 'full',
  },
  {
    id: 'workouts',
    title: 'Workouts',
    description: 'Weekly count and trend',
    icon: 'calendar',
    size: 'stat',
  },
  {
    id: 'cardio-sessions',
    title: 'Cardio sessions',
    description: 'Weekly count and trend',
    icon: 'heart',
    size: 'stat',
  },
  {
    id: 'weekly-bodyweight',
    title: 'Body weight',
    description: 'Weekly average and trend',
    icon: 'body',
    size: 'stat',
  },
  {
    id: 'zone2',
    title: 'Cardio zone goals',
    description: 'Minutes and weekly goal',
    icon: 'heart',
    size: 'half',
  },
  {
    id: 'bodyweight-trend',
    title: 'Bodyweight trend',
    description: 'Recent check-ins and change',
    icon: 'trend',
    size: 'half',
  },
  {
    id: 'records',
    title: 'Recent records',
    description: 'Your latest strength milestones',
    icon: 'trophy',
    size: 'full',
  },
  {
    id: 'body-goal',
    title: 'Body goal',
    description: 'Progress to your body-weight goal',
    icon: 'level',
    size: 'full',
  },
  {
    id: 'exercise-spotlight',
    title: 'Exercise spotlight',
    description: 'One lift and its estimated 1RM trend',
    icon: 'sparkle',
    size: 'full',
  },
  {
    id: 'muscle-freshness',
    title: 'Muscle freshness',
    description: 'Days since each muscle was trained',
    icon: 'pulse',
    size: 'full',
  },
  {
    id: 'cardio-distance',
    title: 'Cardio distance',
    description: 'Distance by activity this week or month',
    icon: 'next',
    size: 'full',
  },
  {
    id: 'friends-week',
    title: 'Friends this week',
    description: 'Training days this week, you and your friends',
    icon: 'people',
    size: 'full',
  },
] as const satisfies ReadonlyArray<{
  id: string;
  title: string;
  description: string;
  icon: string;
  size: string;
}>;

export type HomeSectionId = (typeof HOME_SECTIONS)[number]['id'];

/** Opt-in sections start hidden, so a release adding one leaves everyone's Home as it was. */
export const OPTIONAL_HOME_SECTIONS: readonly HomeSectionId[] = [
  'body-goal',
  'exercise-spotlight',
  'muscle-freshness',
  'cardio-distance',
  'friends-week',
];

/**
 * Hidden until an account adds them, so Home opens on a few cards: what to train next, the week so
 * far, the muscles trained, body weight and friends. A saved layout keeps what it shows.
 */
export const DEFAULT_HIDDEN_HOME_SECTIONS: readonly HomeSectionId[] = [
  'profile',
  'workouts',
  'cardio-sessions',
  'weekly-bodyweight',
  'zone2',
  'bodyweight-trend',
  'records',
  ...OPTIONAL_HOME_SECTIONS,
];

/**
 * Saved layouts can still name sections this release no longer shows, such as the weekly review
 * that became a popup. Older apps keep reading them, so they are ignored here rather than removed.
 */
export function isHomeSectionId(id: string): id is HomeSectionId {
  return HOME_SECTIONS.some((section) => section.id === id);
}
export type HomeSectionWidth = 'compact' | 'full' | 'third';
export type HomeSectionWidths = Partial<Record<HomeSectionId, HomeSectionWidth>>;
export type CardioGoalCardStyle = 'progress' | 'ring' | 'list';
export interface CardioGoalCardSettings {
  /** null tracks every configured goal. */
  zone: number | null;
  style: CardioGoalCardStyle;
}
export type TrainingBlockCardStyle = 'progress' | 'timeline' | 'both';
/** The training block card's designs, in the order Customise offers them. */
export const TRAINING_BLOCK_CARD_STYLES: { id: TrainingBlockCardStyle; label: string }[] = [
  { id: 'progress', label: 'Progress' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'both', label: 'Both' },
];
export interface TrainingBlockCardSettings {
  style: TrainingBlockCardStyle;
}
/** `combined` is an unchanged card: it asks for body fat once one has been logged. */
export type BodyCheckInMode = 'weight' | 'fat' | 'combined' | 'combined-single';
export interface BodyCheckInSettings {
  mode: BodyCheckInMode;
}

export interface ActivityCardSettings {
  weeks: 4 | 8 | 12;
}
export interface ExerciseSpotlightSettings {
  /** null follows the most-trained exercise. */
  exercise_id: string | null;
}
export type CardioDistancePeriod = 'week' | 'month';
export interface CardioDistanceSettings {
  period: CardioDistancePeriod;
}
/** Display options for configurable sections, keyed by section. */
export interface HomeSectionSettings {
  check_in: BodyCheckInSettings;
  zone2: CardioGoalCardSettings;
  training_block: TrainingBlockCardSettings;
  workouts: ActivityCardSettings;
  cardio_sessions: ActivityCardSettings;
  exercise_spotlight: ExerciseSpotlightSettings;
  cardio_distance: CardioDistanceSettings;
}
export interface HomeLayout {
  order: HomeSectionId[];
  hidden: HomeSectionId[];
  /** Missing entries retain the original adaptive row packing. */
  widths?: HomeSectionWidths;
  settings?: HomeSectionSettings;
}

export const DEFAULT_HOME_SECTION_SETTINGS: HomeSectionSettings = {
  check_in: { mode: 'combined' },
  zone2: { zone: null, style: 'progress' },
  training_block: { style: 'both' },
  workouts: { weeks: 8 },
  cardio_sessions: { weeks: 8 },
  exercise_spotlight: { exercise_id: null },
  cardio_distance: { period: 'month' },
};

export function homeSectionSettings<Id extends keyof HomeSectionSettings>(
  layout: HomeLayout,
  id: Id,
): HomeSectionSettings[Id] {
  return { ...DEFAULT_HOME_SECTION_SETTINGS[id], ...layout.settings?.[id] };
}

export function activityCardSettings(
  layout: HomeLayout,
  id: 'workouts' | 'cardio_sessions',
): ActivityCardSettings {
  const settings = homeSectionSettings(layout, id);
  return { weeks: [4, 8, 12].includes(settings.weeks) ? settings.weeks : 8 };
}

export function updateHomeSectionSettings<Id extends keyof HomeSectionSettings>(
  layout: HomeLayout,
  id: Id,
  change: Partial<HomeSectionSettings[Id]>,
): HomeLayout {
  return {
    ...layout,
    settings: {
      ...DEFAULT_HOME_SECTION_SETTINGS,
      ...layout.settings,
      [id]: { ...homeSectionSettings(layout, id), ...change },
    },
  };
}

/**
 * What the default Home's cards also say for the cards it hides. A figure moves back out as soon
 * as its own card is on Home, so nothing shows twice.
 */
export function homeSectionFolds(layout: Pick<HomeLayout, 'hidden'>) {
  const hidden = (id: HomeSectionId) => layout.hidden.includes(id);
  return {
    /** In This week: the week's workouts and cardio sessions. */
    workouts: hidden('workouts'),
    cardio: hidden('cardio-sessions'),
    /** In the check-in: the recent trend and its change. */
    bodyweightTrend: hidden('weekly-bodyweight') && hidden('bodyweight-trend'),
  };
}

/** The calendar's own card, before it became This week's other view. */
const CALENDAR_CARD = 'consistency';

/**
 * A saved layout as this release shows it. Where the calendar still had its own card, This week
 * stands for both: it takes the calendar's place if only that was on Home. The old card is then
 * marked hidden, so hiding This week later is not undone. Older apps keep reading their card.
 */
export function mergedCalendarLayout(saved: HomeLayout): HomeLayout {
  const order: string[] = saved.order;
  const hidden: string[] = saved.hidden;
  if (!order.includes(CALENDAR_CARD) || hidden.includes(CALENDAR_CARD)) return saved;
  const layout = { ...saved, hidden: [...hidden, CALENDAR_CARD] as HomeSectionId[] };
  if (!hidden.includes('this-week')) return layout;
  const width = (saved.widths as Record<string, HomeSectionWidth> | undefined)?.[CALENDAR_CARD];
  return {
    ...layout,
    // The two swap places, so every other card keeps its own.
    order: order.map((id) =>
      id === CALENDAR_CARD ? 'this-week' : id === 'this-week' ? CALENDAR_CARD : id,
    ) as HomeSectionId[],
    hidden: layout.hidden.filter((id) => id !== 'this-week'),
    ...(width && { widths: { ...saved.widths, 'this-week': width } }),
  };
}

/** A section's title, description, icon and size. */
export function homeSection(id: HomeSectionId) {
  return HOME_SECTIONS.find((section) => section.id === id)!;
}

/** A copy to edit, with every section's settings filled in so saving keeps them all. */
export function homeLayoutDraft(layout: HomeLayout): HomeLayout {
  return {
    order: [...layout.order],
    hidden: [...layout.hidden],
    widths: { ...layout.widths },
    settings: { ...DEFAULT_HOME_SECTION_SETTINGS, ...layout.settings },
  };
}

/**
 * The sections Home shows, in order, and the hidden ones it could add. `shown` says whether a
 * section has anything to show on this screen (the training block needs a block, for example).
 */
export function homeSectionLists(
  layout: HomeLayout,
  shown: (id: HomeSectionId) => boolean = () => true,
): { visible: HomeSectionId[]; hidden: HomeSectionId[] } {
  const ids = layout.order.filter(isHomeSectionId).filter(shown);
  return {
    visible: ids.filter((id) => !layout.hidden.includes(id)),
    hidden: ids.filter((id) => layout.hidden.includes(id)),
  };
}

/** Home's visible sections grouped into rows of the six-column grid, with each one's span. */
export function homeSectionRows(
  ids: HomeSectionId[],
  widths: HomeSectionWidths = {},
): { id: HomeSectionId; span: number }[][] {
  const spans = homeSectionSpans(ids, widths);
  const rows: { id: HomeSectionId; span: number }[][] = [];
  let used = 6;
  ids.forEach((id, index) => {
    if (used + spans[index] > 6) {
      rows.push([]);
      used = 0;
    }
    rows.at(-1)!.push({ id, span: spans[index] });
    used += spans[index];
  });
  return rows;
}

export interface HomeSectionGap {
  after: HomeSectionId;
  span: number;
}

export interface HomeSectionRow {
  items: { id: HomeSectionId; span: number }[];
  gap: HomeSectionGap | null;
}

/**
 * Visible sections grouped into six-column rows together with any usable empty space at the end
 * of a row. Both web and mobile layout editors use the same row and empty-slot rules.
 */
export function homeSectionGridRows(
  ids: HomeSectionId[],
  widths: HomeSectionWidths = {},
): HomeSectionRow[] {
  const spans = homeSectionSpans(ids, widths);
  const gaps = homeSectionGaps(ids, spans);
  return homeSectionRows(ids, widths).map((items) => {
    const last = items.at(-1);
    const gapSpan = last ? gaps.get(last.id) : undefined;
    return {
      items,
      gap: last && gapSpan !== undefined ? { after: last.id, span: gapSpan } : null,
    };
  });
}

export type HomeDropTarget =
  { kind: 'card'; id: HomeSectionId } | { kind: 'gap'; after: HomeSectionId; span: number };

export interface HomeDropRect {
  target: HomeDropTarget;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Whether `source` can be dropped into the empty space of `gapSpan` columns after `after`. */
export function canDropHomeSectionInGap(
  source: HomeSectionId,
  after: HomeSectionId,
  gapSpan: number,
): boolean {
  if (source === after || !Number.isFinite(gapSpan)) return false;
  const compactSpan = homeSectionSpans([source], { [source]: 'third' })[0];
  return compactSpan <= gapSpan;
}

/** Apply a card-to-card or card-to-empty-space drop without losing or duplicating sections. */
export function dropHomeSection(
  layout: HomeLayout,
  source: HomeSectionId,
  target: HomeDropTarget,
): HomeLayout {
  if (target.kind === 'gap') {
    if (!canDropHomeSectionInGap(source, target.after, target.span)) return layout;
    return fillHomeSectionGap(layout, source, target.after, target.span);
  }
  return moveHomeSection(layout, source, target.id);
}

/** Find the valid drop target containing a point in the grid's coordinates, or null. */
export function findHomeDropTarget(
  rects: readonly HomeDropRect[],
  source: HomeSectionId,
  x: number,
  y: number,
): HomeDropTarget | null {
  for (const rect of rects) {
    if (x < rect.x || x > rect.x + rect.width || y < rect.y || y > rect.y + rect.height) continue;
    const { target } = rect;
    if (target.kind === 'gap') {
      return canDropHomeSectionInGap(source, target.after, target.span) ? target : null;
    }
    return target.id !== source ? target : null;
  }
  return null;
}

/** Moves a visible section one place earlier (-1) or later (1) among the visible sections. */
export function stepHomeSection(
  layout: HomeLayout,
  visible: HomeSectionId[],
  id: HomeSectionId,
  direction: -1 | 1,
): HomeLayout {
  const target = visible[visible.indexOf(id) + direction];
  return target ? moveHomeSection(layout, id, target) : layout;
}

export function defaultHomeLayout(): HomeLayout {
  return {
    order: HOME_SECTIONS.map((section) => section.id),
    hidden: [...DEFAULT_HIDDEN_HOME_SECTIONS],
    widths: {},
    settings: DEFAULT_HOME_SECTION_SETTINGS,
  };
}

/** Fill each row when hiding or moving a small card leaves fewer neighbours. */
export function homeSectionSpans(ids: HomeSectionId[], widths: HomeSectionWidths = {}): number[] {
  const spans: number[] = [];
  const sizeFor = (id: HomeSectionId) => {
    const size = HOME_SECTIONS.find((section) => section.id === id)!.size;
    return widths[id] === 'third'
      ? 'stat'
      : widths[id] === 'full'
        ? 'full'
        : widths[id] === 'compact' && size === 'full'
          ? 'half'
          : size;
  };
  for (let start = 0; start < ids.length;) {
    const size = sizeFor(ids[start]);
    let end = start + 1;
    while (end < ids.length && sizeFor(ids[end]) === size) end++;
    const perRow = size === 'stat' ? 3 : size === 'half' ? 2 : 1;
    for (let row = start; row < end; row += perRow) {
      const count = Math.min(perRow, end - row);
      const compactCount = ids
        .slice(row, row + count)
        .filter((id) => widths[id] === 'compact' || widths[id] === 'third').length;
      const compactSpan = 6 / perRow;
      const adaptiveSpan = (6 - compactCount * compactSpan) / (count - compactCount || 1);
      for (let item = 0; item < count; item++)
        spans.push(
          ['compact', 'third'].includes(widths[ids[row + item]] ?? '') ? compactSpan : adaptiveSpan,
        );
    }
    start = end;
  }
  // A one-column strip cannot accept any card. Give it to the smallest card in that row,
  // while retaining larger spaces that can be filled by dragging another section.
  let rowStart = 0;
  let used = 0;
  spans.forEach((span, index) => {
    used += span;
    if (index === spans.length - 1 || used + spans[index + 1] > 6) {
      if (used === 5) {
        let smallest = rowStart;
        for (let item = rowStart + 1; item <= index; item++)
          if (spans[item] < spans[smallest]) smallest = item;
        spans[smallest]++;
      }
      rowStart = index + 1;
      used = 0;
    }
  });
  return spans;
}

/** Usable space at the end of a grid row, keyed by the card before the space. */
export function homeSectionGaps(ids: HomeSectionId[], spans: number[]): Map<HomeSectionId, number> {
  const gaps = new Map<HomeSectionId, number>();
  let used = 0;
  ids.forEach((id, index) => {
    used += spans[index];
    if (index === ids.length - 1 || used + spans[index + 1] > 6) {
      // The smallest compact card spans two columns; a single column cannot accept a card.
      if (used <= 4) gaps.set(id, 6 - used);
      used = 0;
    }
  });
  return gaps;
}

/** Fill a row's empty space without resizing its existing cards or expanding the moved card. */
export function fillHomeSectionGap(
  layout: HomeLayout,
  source: HomeSectionId,
  after: HomeSectionId,
  span = 3,
): HomeLayout {
  if (source === after || !layout.order.includes(source) || !layout.order.includes(after))
    return layout;
  const order = layout.order.filter((id) => id !== source);
  order.splice(order.indexOf(after) + 1, 0, source);
  const compactSpan = homeSectionSpans([source], { [source]: 'compact' })[0];
  return {
    ...layout,
    order,
    hidden: layout.hidden.filter((id) => id !== source),
    widths: { ...layout.widths, [source]: span === 2 && compactSpan > 2 ? 'third' : 'compact' },
  };
}

/** Explicit compact widths stay compact even when a card has no neighbour. */
export function toggleHomeSectionWidth(
  layout: HomeLayout,
  id: HomeSectionId,
  span: number,
): HomeLayout {
  return { ...layout, widths: { ...layout.widths, [id]: span === 6 ? 'compact' : 'full' } };
}

/** Move to the target's position, preserving hidden sections and every other section. */
export function moveHomeSection(
  layout: HomeLayout,
  source: HomeSectionId,
  target: HomeSectionId,
): HomeLayout {
  const sourceIndex = layout.order.indexOf(source);
  const targetIndex = layout.order.indexOf(target);
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return layout;
  const order = [...layout.order];
  order.splice(sourceIndex, 1);
  order.splice(targetIndex, 0, source);
  return { ...layout, order };
}

/**
 * Shows a hidden section straight after `after` (Home's first card), so a section added from
 * **Add sections** lands in view rather than at the bottom of a long page.
 */
export function showHomeSectionAfter(
  layout: HomeLayout,
  id: HomeSectionId,
  after: HomeSectionId | undefined,
): HomeLayout {
  if (!layout.order.includes(id)) return layout;
  const order = layout.order.filter((item) => item !== id);
  order.splice(after && after !== id ? order.indexOf(after) + 1 : 0, 0, id);
  return { ...layout, order, hidden: layout.hidden.filter((item) => item !== id) };
}

export function toggleHomeSection(layout: HomeLayout, id: HomeSectionId): HomeLayout {
  return {
    ...layout,
    hidden: layout.hidden.includes(id)
      ? layout.hidden.filter((item) => item !== id)
      : [...layout.hidden, id],
  };
}
