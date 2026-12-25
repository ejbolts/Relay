import type { ReactNode } from 'react';
import { C, around, at, flame, leaf, round, star, xy } from './profileBorderGeometry';

/**
 * How each profile border looks. Every border is a frame in the style of a game rank border:
 * a bevelled ring in the border's colours, a crest medallion on top carrying its emblem, wings or
 * flames at the sides, and gems, a tier banner and a glow as it gets rarer. The frame's grade
 * follows the border's rarity, so a family's later tiers are visibly grander.
 *
 * The server owns a border's name and challenge; this file only knows how to draw its key, so a
 * key it has never seen leaves the photo plain. Drawings use a 120-unit box around the photo,
 * whose edge is the circle of radius 50 at the centre; ornaments reach out to about 70.
 */

/** 1 common, 2 rare, 3 epic, 4 legendary, 5 mythic. */
type Grade = 1 | 2 | 3 | 4 | 5;
type Sides =
  'feather' | 'flame' | 'crystal' | 'laurel' | 'hook' | 'arrow' | 'streak' | 'footprint' | 'scales';

interface Palette {
  deep: string;
  base: string;
  light: string;
  accent: string;
  glow: string;
}

interface Spec {
  grade: Grade;
  palette: Palette;
  glyph: keyof typeof GLYPHS;
  sides?: Sides;
  detail?: Detail;
  /** A tier in a family, shown on the banner. */
  tier?: number;
  /** Words on the banner instead of the tier, such as an event's year. */
  bannerText?: string;
  /** The colours of a fan of bristles behind the crest, like the one on a centurion's helmet. */
  plume?: Palette;
}

type Detail = (id: string, spec: Spec) => ReactNode;

const RING = 54;
const OUTLINE = '#070a12';
const WIDTH = [7, 7.8, 8.6, 9.4, 10.2];

/** Trim metal by grade: forged iron, silver, gold, radiant gold, and mythic holo. */
const TRIM: [number, string][][] = [
  ['#e7e5e4', '#857a70', '#3a332d'],
  ['#ffffff', '#b6c2d1', '#4e5b6c'],
  ['#fff6d5', '#f2b10e', '#7c4f05'],
  ['#ffffff', '#ffd86b', '#b26b06'],
].map(([light, mid, dark]) => [
  [0, light],
  [0.3, mid],
  [0.55, dark],
  [0.8, mid],
  [1, light],
]);
// Mythic trim shifts through the spectrum like a holographic card.
TRIM.push([
  [0, '#ffffff'],
  [0.18, '#f9a8d4'],
  [0.36, '#a5f3fc'],
  [0.54, '#fde68a'],
  [0.72, '#c4b5fd'],
  [0.88, '#86efac'],
  [1, '#ffffff'],
]);

/** Emblems for the crest, drawn as strokes in a 24-unit box like the app's icons. */
const GLYPHS = {
  lock: { d: 'M7.5 11V8a4.5 4.5 0 0 1 9 0v3M6.5 11h11v9h-11zM12 14.5v2' },
  flame: {
    d: 'M12 2.8c.8 3.6 5.4 5.6 5.4 10.4a5.4 5.4 0 0 1-10.8 0c0-2.6 1.6-4.2 2.6-5.2 0 2.2 1 3.2 2.1 3.2-1-3.2.1-6.2.7-8.4z',
  },
  shield: { d: 'M12 3l7 3v5.5c0 4.6-3 8.1-7 9.5-4-1.4-7-4.9-7-9.5V6zM12 8v8M8.5 11.5h7' },
  helmet: { d: 'M5 15a7 7 0 0 1 14 0v4h-3.5v-4h-7v4H5zM12 8V3.5M8 4.5h8' },
  // A star over two stripes: a long-serving rank.
  rank: {
    d: 'M12 3.4l.8 2.1 2.2.1-1.7 1.4.6 2.2L12 8l-1.9 1.2.6-2.2L9 5.6l2.2-.1zM5.5 15.5L12 11.5l6.5 4M5.5 20L12 16l6.5 4',
  },
  // A castle keep: the guard that has stood longest.
  keep: {
    d: 'M5 20.5V6h3v2.6h2.6V6h2.8v2.6H16V6h3v14.5zM9.8 20.5v-4.3a2.2 2.2 0 0 1 4.4 0v4.3M5 12.4h14',
  },
  // A star between two laurel branches.
  laurels: {
    d: 'M12 5.2l2 4.2 4.6.6-3.4 3.2.9 4.6-4.1-2.3-4.1 2.3.9-4.6L5.4 10l4.6-.6zM5.2 4.2C1.6 8 1.3 14.5 4.7 18.8c1.5 1.8 3.5 2.9 5.8 3.2M18.8 4.2c3.6 3.8 3.9 10.3.5 14.6-1.5 1.8-3.5 2.9-5.8 3.2',
  },
  swords: { d: 'M4.5 4.5l10 10M19.5 4.5l-10 10M7 15l2 2M17 15l-2 2M4 20l3.5-3.5M20 20l-3.5-3.5' },
  whale: {
    d: 'M12 21v-7.5M12 13.5C10 9.3 6.2 8.2 3 9c2 2.3 5 4.5 9 4.5zm0 0c2-4.2 5.8-5.3 9-4.5-2 2.3-5 4.5-9 4.5z',
  },
  diamond: { d: 'M7 4.5h10l4 4.8-9 10.7L3 9.3zM3 9.3h18M9.2 4.5L12 9.3l2.8-4.8M12 9.3V20' },
  rocket: {
    d: 'M19.8 4.2c-4.6-.3-8.2 1.5-10.7 5.2l-1.6 2.4 4.7 4.7 2.4-1.6c3.7-2.5 5.5-6.1 5.2-10.7zM9.1 9.4L5.5 9.9 3.6 13l3.9-1.2M14.6 14.9l-.5 3.6-3.1 1.9 1.2-3.9M7.2 15.8c-1.8.7-2.6 2.2-2.8 4 1.8-.2 3.3-1 4-2.8',
  },
  eiffel: {
    d: 'M12 1.8v3.7M12 5.5c-.4 6-2.3 11.5-7 16h3.6c.2-2 1.6-3.3 3.4-3.3s3.2 1.3 3.4 3.3H19c-4.7-4.5-6.6-10-7-16zM9 11h6M7 16h10',
  },
  bench: { d: 'M2.5 7h19M5 4v6M19 4v6M7.2 5v4M16.8 5v4M6 15h12M8.5 15v5M15.5 15v5' },
  rack: { d: 'M6 3v18M18 3v18M2.5 9h19M8.5 7v4M15.5 7v4M3.5 21h5M15.5 21h5' },
  bentbar: { d: 'M2.5 9.5q9.5 5 19 0M5 6.5v8M19 6.5v8M7.3 7.5v6.5M16.7 7.5v6.5' },
  trophy: {
    d: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5.5a3 3 0 0 0 3 4M16 6h2.5a3 3 0 0 1-3 4M12 13.5V17M8.5 20.5h7M9.5 17h5v3.5h-5z',
  },
  heart: {
    d: 'M20 6a4.8 4.8 0 0 0-6.8 0L12 7.3 10.8 6A4.8 4.8 0 0 0 4 12.8L12 20.5l8-7.7A4.8 4.8 0 0 0 20 6zM6.5 12.5h3l1.3-2.6 2.4 5 1.3-2.4h3',
  },
  steps: {
    d: 'M8.5 3.5c1.9 0 2.9 1.9 2.9 4.8s-1 4.6-2.9 4.6-2.9-1.7-2.9-4.6 1-4.8 2.9-4.8zM15.5 10.5c1.6 0 2.5 1.6 2.5 4s-.9 4-2.5 4-2.5-1.6-2.5-4 .9-4 2.5-4zM7 15.2h3M14 20.5h3',
  },
  seven: { text: '7' },
  calendar: { d: 'M4.5 6h15v14h-15zM4.5 10h15M8.5 3.5v4M15.5 3.5v4M8 14l2.2 3L12 14l1.8 3 2.2-3' },
  sunrise: {
    d: 'M3 17.5h18M7 17.5a5 5 0 0 1 10 0M12 6v3.2M5.6 9.6l2.1 2.1M18.4 9.6l-2.1 2.1M3 14h2.4M18.6 14H21M8 21h8',
  },
  moon: {
    d: 'M19.5 14.5A7.8 7.8 0 1 1 9.5 4.5a6.3 6.3 0 0 0 10 10zM17 4l.6 1.4L19 6l-1.4.6L17 8l-.6-1.4L15 6l1.4-.6z',
  },
  anvil: {
    d: 'M3.5 7h13c0 2.8 2 4 4 4-2 0-4 1-5 3H9c-1-2-3-3-5.5-3zM10 14v3M14 14v3M7 20.5h10l-2-3.5H9z',
  },
  seasons: {
    d: 'M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4M12 3l-2 2M12 3l2 2M12 21l-2-2M12 21l2-2',
  },
  hourglass: {
    d: 'M6 3h12M6 21h12M7.5 3c0 5.2 9 6 9 9s-9 3.8-9 9M16.5 3c0 5.2-9 6-9 9s9 3.8 9 9M9.5 18.5h5',
  },
  stopwatch: {
    d: 'M12 20.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 10v3.5l2.4 1.6M10 3h4M12 3v3.5M17.6 6.6l1.4-1.4',
  },
  clockface: {
    d: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3.2 2M12 4.8v1.4M12 17.8v1.4M4.8 12h1.4M17.8 12h1.4',
  },
  stars: {
    d: 'M12 3l1.6 3.4 3.7.5-2.7 2.6.6 3.7L12 11.4l-3.3 1.8.7-3.7-2.7-2.6 3.7-.5zM5.5 13.5l.9 1.9 2 .3-1.5 1.4.4 2.1-1.8-1-1.9 1 .4-2.1-1.5-1.4 2.1-.3zM18.5 13.5l.9 1.9 2.1.3-1.5 1.4.3 2.1-1.8-1-1.8 1 .3-2.1-1.5-1.4 2.1-.3z',
  },
  medal: {
    d: 'M8 3l4 6.2L16 3M12 21a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 12.3v5.4M10.4 13.6L12 12.3',
  },
  bolt: { d: 'M13.5 2.5L5 14h6.2l-1.2 7.5L19 10h-6.2z' },
  pullup: {
    d: 'M2.5 4h19M8 4l2.5 6.5M16 4l-2.5 6.5M10.5 10.5h3M12 5.6a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6M12 9.2v6.3M12 15.5l-2 5M12 15.5l2 5',
  },
  tree: {
    d: 'M12 2.8l5.2 6.2h-3l4.3 5.2h-3.2l4.2 5.3H4.5l4.2-5.3H5.5L9.8 9h-3zM12 19.5v2.2M12 2.8v-.1',
  },
  maple: {
    d: 'M12 22v-5M12 2.2l2.2 4 2.3-1.2-.6 5 3.3-2.5.7 2.1 2.8-.2-1.5 3 1.3 1.3-5.3 3.2.5 1.9-5.7-1-5.7 1 .5-1.9-5.3-3.2 1.3-1.3-1.5-3 2.8.2.7-2.1 3.3 2.5-.6-5 2.3 1.2zM12 17V9.5',
  },
  repeat: {
    d: 'M17 2.5l3 3-3 3M4 11.5v-1a5 5 0 0 1 5-5h11M7 21.5l-3-3 3-3M20 12.5v1a5 5 0 0 1-5 5H4',
  },
  ceiling: { d: 'M3 12h3.5M10.25 12h3.5M17.5 12H21M12 21V3.5M7.5 8L12 3.5 16.5 8' },
  firework: {
    d: 'M12 12V3M12 12l6.4-6.4M12 12h9M12 12l6.4 6.4M12 12v9M12 12l-6.4 6.4M12 12H3M12 12L5.6 5.6',
  },
  pumpkin: {
    d: 'M12 6.5c-4.6 0-8 2.9-8 6.9s3.4 7 8 7 8-3 8-7-3.4-6.9-8-6.9zM12 6.5V3.8c1 0 2 .5 2.6 1.4M8.6 11l1.6 1.6-1.6 1.6M15.4 11l-1.6 1.6 1.6 1.6M9 17.2h6',
  },
  snowflake: {
    d: 'M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6M12 2.5L10 4.5M12 2.5l2 2M12 21.5l-2-2M12 21.5l2-2M3.8 7.2l2.7-.4M3.8 7.2l1 2.6M20.2 16.8l-2.7.4M20.2 16.8l-1-2.6',
  },
  mountain: {
    d: 'M2.5 20l6.5-11 4 6.5 2.5-3.5 6 8zM9 9l1.6 3 1.9-1.4M18 4l.6 1.4L20 6l-1.4.6L18 8l-.6-1.4L16 6l1.4-.6z',
  },
  range: {
    d: 'M1.5 20.5L7 12l3 4.5L14.5 6l4 7.5 1.5-2 2.5 9zM12.4 10.8l2.1 1.5 1.6-1.4',
  },
  gear: {
    d: 'M9.9 5.1L10.1 2.4H13.9L14.1 5.1L16.9 6.7L19.4 5.6L21.3 8.8L19 10.4V13.6L21.3 15.2L19.4 18.4L16.9 17.3L14.1 18.9L13.9 21.6H10.1L9.9 18.9L7.1 17.3L4.6 18.4L2.7 15.2L5 13.6V10.4L2.7 8.8L4.6 5.6L7.1 6.7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  },
  press: {
    d: 'M2.5 5h19M5 2.5v5M19 2.5v5M7.3 3.5v3M16.7 3.5v3M7 15.5l5-5 5 5M7 20.5l5-5 5 5',
  },
  scale: {
    d: 'M12 4v16.5M8 20.5h8M4 7.5h16M4 7.5L1.5 14M4 7.5L6.5 14M20 7.5L17.5 14M20 7.5l2.5 6.5M1.5 14h5a2.5 2.5 0 0 1-5 0zM17.5 14h5a2.5 2.5 0 0 1-5 0z',
  },
  pentagon: {
    d: 'M12 3l8.6 6.2-3.3 10.1H6.7L3.4 9.2zM12 3v9l8.6-2.8M12 12l5.3 7.3M12 12l-5.3 7.3M12 12L3.4 9.2',
  },
  road: { d: 'M9.5 3L4 21M14.5 3L20 21M12 4.5V7M12 10v3M12 16.5v4' },
  shoe: {
    d: 'M6 8.5l2.2 1 1.8-1.5 3.2 3.4 5.6 1.6c1.6.5 2.7 1.6 2.7 3V17H6zM6 17h15.5M11 11.6l1.4-1.2M13 13.3l1.4-1.2M1.5 10.5h2.5M1 13.5h3M2 16.5h2',
  },
} as const satisfies Record<string, { d: string } | { text: string }>;

function defs(id: string, spec: Spec) {
  const { palette, grade } = spec;
  const trim = TRIM[grade - 1];
  const glowStrength = [0.5, 0.5, 0.5, 0.75, 0.9][grade - 1];
  return (
    <defs>
      <linearGradient
        id={`${id}body`}
        gradientUnits="userSpaceOnUse"
        x1={8}
        y1={0}
        x2={112}
        y2={120}
      >
        <stop offset={0} stopColor={palette.light} />
        <stop offset={0.24} stopColor={palette.base} />
        <stop offset={0.52} stopColor={palette.deep} />
        <stop offset={0.78} stopColor={palette.base} />
        <stop offset={1} stopColor={palette.light} />
      </linearGradient>
      <linearGradient
        id={`${id}trim`}
        gradientUnits="userSpaceOnUse"
        x1={0}
        y1={6}
        x2={120}
        y2={114}
      >
        {trim.map(([offset, colour]) => (
          <stop key={offset} offset={offset} stopColor={colour} />
        ))}
      </linearGradient>
      <radialGradient id={`${id}gem`} cx={0.35} cy={0.3} r={0.9}>
        <stop offset={0} stopColor="#ffffff" />
        <stop offset={0.35} stopColor={palette.accent} />
        <stop offset={1} stopColor={palette.deep} />
      </radialGradient>
      <radialGradient id={`${id}glow`} gradientUnits="userSpaceOnUse" cx={C} cy={C} r={76}>
        <stop offset={0.6} stopColor={palette.glow} stopOpacity={0} />
        <stop offset={0.73} stopColor={palette.glow} stopOpacity={glowStrength} />
        <stop offset={1} stopColor={palette.glow} stopOpacity={0} />
      </radialGradient>
      <radialGradient id={`${id}fire`} gradientUnits="userSpaceOnUse" cx={C} cy={C} r={74}>
        <stop offset={0.68} stopColor={palette.base} />
        <stop offset={0.84} stopColor={palette.accent} />
        <stop offset={1} stopColor="#fffbea" />
      </radialGradient>
    </defs>
  );
}

const ringWidth = (spec: Spec) => WIDTH[spec.grade - 1];

/** The bevelled ring: an outline, the body metal and a highlight on each edge. */
function ring(id: string, spec: Spec) {
  const w = ringWidth(spec);
  return (
    <>
      <circle cx={C} cy={C} r={RING} fill="none" stroke={OUTLINE} strokeWidth={w + 2.8} />
      <circle cx={C} cy={C} r={RING} fill="none" stroke={`url(#${id}body)`} strokeWidth={w} />
      <circle
        cx={C}
        cy={C}
        r={RING - w / 2 + 0.7}
        fill="none"
        stroke="#ffffff"
        strokeOpacity={0.4}
        strokeWidth={0.8}
      />
      <circle
        cx={C}
        cy={C}
        r={RING + w / 2 - 0.7}
        fill="none"
        stroke="#000000"
        strokeOpacity={0.35}
        strokeWidth={0.9}
      />
    </>
  );
}

/** From rare: a trim rim outside the ring; from epic, an energy line round the photo too. */
function rims(id: string, spec: Spec) {
  const w = ringWidth(spec);
  if (spec.grade < 2) return null;
  const outer = RING + w / 2 + 1.7;
  return (
    <>
      <circle cx={C} cy={C} r={outer} fill="none" stroke={OUTLINE} strokeWidth={2.9} />
      <circle
        cx={C}
        cy={C}
        r={outer}
        fill="none"
        stroke={`url(#${id}trim)`}
        strokeWidth={spec.grade >= 3 ? 1.8 : 1.3}
      />
      {spec.grade === 5 && (
        <circle
          cx={C}
          cy={C}
          r={RING}
          fill="none"
          stroke={`url(#${id}trim)`}
          strokeOpacity={0.45}
          strokeWidth={w - 3.4}
        />
      )}
      {spec.grade >= 3 && (
        <circle
          cx={C}
          cy={C}
          r={RING - w / 2 - 1.3}
          fill="none"
          stroke={spec.palette.accent}
          strokeOpacity={0.9}
          strokeWidth={1}
        />
      )}
    </>
  );
}

/** A faceted gem: a diamond with a lit upper facet. */
function gem(id: string, x: number, y: number, size: number, key: string | number) {
  const p = (dx: number, dy: number) => `${round(x + dx)} ${round(y + dy)}`;
  return (
    <g key={key}>
      <path
        d={`M${p(0, -size * 1.3)}L${p(size, 0)}L${p(0, size * 1.3)}L${p(-size, 0)}Z`}
        fill={`url(#${id}gem)`}
        stroke={OUTLINE}
        strokeWidth={0.7}
        strokeLinejoin="round"
      />
      <path
        d={`M${p(0, -size * 1.3)}L${p(size * 0.45, -size * 0.15)}L${p(-size * 0.45, -size * 0.15)}Z`}
        fill="#ffffff"
        opacity={0.55}
      />
    </g>
  );
}

function gems(id: string, spec: Spec) {
  if (spec.grade < 3) return null;
  const size = [0, 0, 3, 3.6, 4.1][spec.grade - 1];
  return (
    <>
      {[45, 135, 225, 315].map((deg) => {
        const [x, y] = at(RING, deg).split(' ').map(Number);
        return gem(id, x, y, size, deg);
      })}
    </>
  );
}

/** A curved blade from the ring outwards, leaning by `sweep` degrees. */
function blade(deg: number, r0: number, r1: number, half: number, sweep: number) {
  const tip = at(r1, deg + sweep);
  const c1 = at(r0 + (r1 - r0) * 0.55, deg - half * 0.9 + sweep * 0.3);
  const c2 = at(r0 + (r1 - r0) * 0.45, deg + half * 1.1 + sweep * 0.6);
  return `M${at(r0, deg - half)}Q${c1} ${tip}Q${c2} ${at(r0, deg + half)}Z`;
}

/**
 * A rack hook: a broad base that curls up into a point, like the J-hooks a squat bar rests on.
 * Its upper edge dips in under the tip and its lower edge bulges out, so it reads as a hook
 * rather than a feather.
 */
function hook(deg: number, r0: number, r1: number, half: number, sweep: number) {
  const curl = sweep - half * 1.25;
  const tip = at(r1 + 3, deg + curl);
  const under = at(r0 + (r1 - r0) * 0.7, deg + half * 0.1 + curl * 0.1);
  const back = at(r1 + 1, deg + half * 1.7 + sweep * 0.2);
  return `M${at(r0, deg - half * 1.15)}Q${under} ${tip}Q${back} ${at(r0, deg + half * 1.35)}Z`;
}

function shard(deg: number, r0: number, r1: number, half: number, sweep: number) {
  return `M${at(r0, deg - half)}L${at(r1, deg + sweep)}L${at(r0, deg + half)}L${at(r0 + (r1 - r0) * 0.35, deg + sweep * 0.3)}Z`;
}

/** Wing feathers on the right, by grade: [angle, reach, sweep, half width]. */
const FAN: Record<Grade, [number, number, number, number][]> = {
  1: [
    [78, 66, -8, 5],
    [96, 65, -3, 5],
  ],
  2: [
    [66, 70, -13, 5.6],
    [82, 73, -8, 6],
    [99, 69, -3, 5.4],
  ],
  3: [
    [57, 72, -15, 5.2],
    [71, 77, -11, 5.8],
    [86, 78, -7, 6],
    [101, 74, -3, 5.6],
    [116, 68, 1, 5],
  ],
  4: [
    [49, 74, -18, 5.2],
    [62, 79.5, -14, 5.8],
    [76, 82, -10, 6.2],
    [91, 81, -6, 6.2],
    [106, 76, -2, 5.8],
    [121, 70.5, 2, 5.2],
  ],
  5: [
    [42, 75, -22, 5.2],
    [54, 81, -18, 5.8],
    [67, 85.5, -14, 6.2],
    [81, 87, -10, 6.5],
    [96, 85, -6, 6.3],
    [111, 80, -2, 5.9],
    [126, 72.5, 2, 5.2],
  ],
};

/**
 * A point near the ring at `deg`, moved `along` the ring towards the crest (on the right-hand
 * side) and `out` away from the centre.
 */
function onRing(r: number, deg: number) {
  const angle = ((deg - 90) * Math.PI) / 180;
  const [x, y] = xy(r, deg);
  return (along: number, out: number) =>
    `${round(x + Math.sin(angle) * along + Math.cos(angle) * out)} ${round(y - Math.cos(angle) * along + Math.sin(angle) * out)}`;
}

/** A notched arrowhead beside the ring, pointing along it towards the crest. */
function arrowhead(r: number, deg: number, length: number, half: number) {
  const p = onRing(r, deg);
  return `M${p(length / 2, 0)}L${p(-length / 2, half)}L${p(-length * 0.08, 0)}L${p(-length / 2, -half)}Z`;
}

/** Arrowheads climbing each side to the crest, by grade: [angle, size]. */
const ARROWS: Record<Grade, [number, number][]> = {
  1: [
    [101, 1],
    [81, 1],
  ],
  2: [
    [106, 1],
    [88, 1.05],
    [70, 1],
  ],
  3: [
    [112, 1],
    [95, 1.1],
    [78, 1.1],
    [61, 1],
  ],
  4: [
    [116, 1],
    [100, 1.12],
    [84, 1.2],
    [68, 1.12],
    [52, 1],
  ],
  5: [
    [121, 1],
    [106, 1.12],
    [91, 1.22],
    [76, 1.22],
    [61, 1.12],
    [46, 1],
  ],
};

/** Speed lines trailing from each side, by grade: [height above the centre, length]. */
const STREAKS: Record<Grade, [number, number][]> = {
  1: [
    [7, 18],
    [-3, 21],
  ],
  2: [
    [11, 18],
    [1, 24],
    [-9, 19],
  ],
  3: [
    [15, 18],
    [5, 26],
    [-5, 26],
    [-15, 18],
  ],
  4: [
    [19, 18],
    [9.5, 27],
    [0, 31],
    [-9.5, 27],
    [-19, 18],
  ],
  5: [
    [23, 18],
    [14, 28],
    [5, 34],
    [-4, 34],
    [-13, 28],
    [-22, 18],
  ],
};

/** A speed line tapering away from just outside the ring, `y` above the centre. */
function streak(y: number, length: number, thickness: number) {
  const x = C + Math.sqrt(RING * RING - y * y) + 2;
  const top = C - y;
  return `M${round(x)} ${round(top - thickness / 2)}L${round(x + length)} ${round(top - length * 0.12)}L${round(x)} ${round(top + thickness / 2)}Z`;
}

/** One footprint, toes towards the crest: a sole and, just behind it, a heel. */
function footprint(r: number, deg: number) {
  const p = onRing(r, deg);
  const ellipse = (along: number, length: number, width: number) =>
    `M${p(along + length / 2, 0)}A${length / 2} ${width / 2} ${round(deg)} 0 1 ${p(along - length / 2, 0)}` +
    `A${length / 2} ${width / 2} ${round(deg)} 0 1 ${p(along + length / 2, 0)}Z`;
  return ellipse(2.9, 8, 4.8) + ellipse(-4.6, 4.2, 3.9);
}

/** The right-hand side ornaments; the left is the same drawing mirrored. */
function sideArt(id: string, spec: Spec): ReactNode {
  const style = spec.sides ?? 'feather';
  const fan = FAN[spec.grade];
  const r0 = RING + 1;
  const metal = spec.grade >= 3 ? `url(#${id}trim)` : `url(#${id}body)`;
  if (style === 'arrow') {
    // Arrowheads climbing to the crest, like a bar driven overhead.
    const r = RING + 11 + spec.grade * 0.6;
    return (
      <>
        {spec.grade >= 4 && (
          <path
            d={ARROWS[spec.grade]
              .map(([deg, size]) => arrowhead(r, deg + 8 * size, 11 * size, 6.4 * size))
              .join('')}
            fill={`url(#${id}body)`}
            stroke={OUTLINE}
            strokeWidth={0.7}
            strokeLinejoin="round"
          />
        )}
        <path
          d={ARROWS[spec.grade]
            .map(([deg, size]) => arrowhead(r, deg, 12 * size, 7 * size))
            .join('')}
          fill={metal}
          stroke={OUTLINE}
          strokeWidth={0.8}
          strokeLinejoin="round"
        />
      </>
    );
  }
  if (style === 'streak') {
    const lines = STREAKS[spec.grade];
    const thickness = 4 + spec.grade * 0.3;
    return (
      <>
        {spec.grade >= 4 && (
          <path
            d={lines.map(([y, length]) => streak(y - 4.5, length * 0.75, thickness * 0.7)).join('')}
            fill={spec.palette.accent}
            stroke={OUTLINE}
            strokeWidth={0.5}
            strokeLinejoin="round"
          />
        )}
        <path
          d={lines.map(([y, length]) => streak(y, length, thickness)).join('')}
          fill={metal}
          stroke={OUTLINE}
          strokeWidth={0.7}
          strokeLinejoin="round"
        />
      </>
    );
  }
  if (style === 'footprint') {
    const count = [3, 4, 5, 6, 7][spec.grade - 1];
    const step = [17, 15.5, 14, 13, 12][spec.grade - 1];
    const r = RING + 10;
    return (
      <path
        d={Array.from({ length: count }, (_, index) =>
          footprint(r + (index % 2 ? 2.6 : -2.6), 122 - index * step),
        ).join('')}
        fill={spec.palette.light}
        stroke={OUTLINE}
        strokeWidth={0.6}
      />
    );
  }
  if (style === 'scales') {
    // A balance: a beam out from the ring with a pan hung from its end, the same on both sides.
    const size = [0.9, 0.95, 1, 1.08, 1.16][spec.grade - 1];
    const tip = C + 68;
    const beam = C - 27;
    const pan = C + 4;
    const half = 7.5 * size;
    const chains = `M${tip} ${beam}L${round(tip - half + 1)} ${pan}M${tip} ${beam}L${round(tip + half - 1)} ${pan}`;
    return (
      <>
        <path d={chains} stroke={OUTLINE} strokeWidth={1.6} fill="none" />
        <path d={chains} stroke={spec.palette.light} strokeWidth={0.6} fill="none" />
        <path
          d={`M${C + 46} ${beam - 1.4}H${tip}V${beam + 1.4}H${C + 46}Z`}
          fill={metal}
          stroke={OUTLINE}
          strokeWidth={0.7}
        />
        <path
          d={`M${round(tip - half)} ${pan}Q${tip} ${round(pan + 12 * size)} ${round(tip + half)} ${pan}Z`}
          fill={metal}
          stroke={OUTLINE}
          strokeWidth={0.8}
          strokeLinejoin="round"
        />
        {spec.grade >= 3 ? (
          gem(id, tip, beam, 1.8 + (spec.grade - 3) * 0.4, 'beam')
        ) : (
          <circle cx={tip} cy={beam} r={1.9} fill={metal} stroke={OUTLINE} strokeWidth={0.7} />
        )}
      </>
    );
  }
  if (style === 'laurel') {
    // Gilded leaves climbing each side towards the crest, denser as the border gets rarer.
    const count = [5, 6, 7, 9, 11][spec.grade - 1];
    const step = 116 / count;
    const leaves = Array.from({ length: count }, (_, index) => 34 + index * step);
    return (
      <>
        <path
          d={leaves.map((deg) => leaf(RING + 6.8, deg, 14 + spec.grade, 5.8, 40)).join('')}
          fill={`url(#${id}gem)`}
          stroke={OUTLINE}
          strokeWidth={0.7}
        />
        <path
          d={`M${at(RING + 4, 30)}A${RING + 4} ${RING + 4} 0 0 1 ${at(RING + 4, 154)}`}
          fill="none"
          stroke={spec.palette.accent}
          strokeWidth={1}
          opacity={0.8}
        />
      </>
    );
  }
  if (style === 'flame') {
    return (
      <>
        <path
          className="profile-border-flames"
          d={fan.map(([deg, r1, , half]) => flame(deg, r0 - 2, r1 - r0 + 3, half * 1.6)).join('')}
          fill={`url(#${id}fire)`}
          stroke={OUTLINE}
          strokeWidth={0.6}
        />
        <path
          className="profile-border-embers"
          d={fan.map(([deg, r1, , half]) => flame(deg + 3, r0 - 1, (r1 - r0) * 0.6, half)).join('')}
          fill="#fffbea"
          opacity={0.85}
        />
      </>
    );
  }
  const path = style === 'crystal' ? shard : style === 'hook' ? hook : blade;
  return (
    <>
      {spec.grade >= 4 && (
        <path
          d={fan
            .map(([deg, r1, sweep, half]) => path(deg + 6.5, r0, r1 + 2.5, half, sweep))
            .join('')}
          fill={style === 'crystal' ? `url(#${id}gem)` : `url(#${id}body)`}
          stroke={OUTLINE}
          strokeWidth={0.6}
          strokeLinejoin="round"
        />
      )}
      <path
        d={fan.map(([deg, r1, sweep, half]) => path(deg, r0, r1, half, sweep)).join('')}
        fill={
          style === 'crystal'
            ? `url(#${id}gem)`
            : spec.grade >= 3
              ? `url(#${id}trim)`
              : `url(#${id}body)`
        }
        stroke={OUTLINE}
        strokeWidth={0.7}
        strokeLinejoin="round"
      />
      <path
        d={fan
          .map(([deg, r1, sweep]) => `M${at(r0 + 1, deg)}L${at(r1 - 2.5, deg + sweep * 0.8)}`)
          .join('')}
        stroke="#ffffff"
        strokeOpacity={0.55}
        strokeWidth={0.6}
        strokeLinecap="round"
        fill="none"
      />
    </>
  );
}

function sides(id: string, spec: Spec) {
  const art = sideArt(id, spec);
  return (
    <>
      <g>{art}</g>
      <g transform="matrix(-1 0 0 1 120 0)">{art}</g>
    </>
  );
}

/** The crest on top: a medallion with the border's emblem, spikes from epic and a crown at legendary. */
function crest(id: string, spec: Spec) {
  const { grade, palette } = spec;
  const cy = C - RING;
  const r = [9.4, 10.8, 12.2, 13.4, 14.6][grade - 1];
  const inner = r - 2.2;
  const glyph = GLYPHS[spec.glyph];
  const base = cy - r + 2.2;
  const crown =
    `M${round(C - r * 0.9)} ${round(base)}L${round(C - r * 1.05)} ${round(base - 7)}` +
    `L${round(C - r * 0.48)} ${round(base - 3.2)}L${C} ${round(base - 9)}` +
    `L${round(C + r * 0.48)} ${round(base - 3.2)}L${round(C + r * 1.05)} ${round(base - 7)}` +
    `L${round(C + r * 0.9)} ${round(base)}Z`;
  const scale = (inner * 1.62) / 24;
  return (
    <>
      {grade >= 3 && (
        <path
          d={star(
            RING,
            0,
            r + (grade >= 4 ? 11 + (grade - 4) * 3 : 7.5),
            r + 1.2,
            grade >= 4 ? 12 : 8,
          )}
          fill={`url(#${id}trim)`}
          stroke={OUTLINE}
          strokeWidth={0.8}
          strokeLinejoin="round"
        />
      )}
      {spec.plume && plume(id, spec.plume, cy, r)}
      {grade === 5 && (
        <ellipse
          className="profile-border-halo"
          cx={C}
          cy={round(base - 13)}
          rx={round(r * 0.95)}
          ry={2.6}
          fill="none"
          stroke={`url(#${id}trim)`}
          strokeWidth={1.6}
        />
      )}
      {grade >= 4 && (
        <>
          <path
            d={crown}
            fill={`url(#${id}trim)`}
            stroke={OUTLINE}
            strokeWidth={0.8}
            strokeLinejoin="round"
          />
          {[
            [C - r * 1.05, base - 7],
            [C, base - 9],
            [C + r * 1.05, base - 7],
          ].map(([x, y]) => gem(id, x, y, 1.5, `${x}`))}
        </>
      )}
      <circle cx={C} cy={cy} r={r} fill={`url(#${id}trim)`} stroke={OUTLINE} strokeWidth={1.1} />
      <circle
        cx={C}
        cy={cy}
        r={inner}
        fill={palette.deep}
        stroke={palette.accent}
        strokeOpacity={0.8}
        strokeWidth={0.5}
      />
      {'text' in glyph ? (
        <text
          x={C}
          y={round(cy + inner * (glyph.text.length > 1 ? 0.42 : 0.52))}
          textAnchor="middle"
          fontSize={round(inner * 1.55 * [1, 1, 0.78, 0.6][Math.min(glyph.text.length, 3)])}
          fontWeight={900}
          fontFamily="system-ui, 'Segoe UI', sans-serif"
          fill={palette.light}
        >
          {glyph.text}
        </text>
      ) : (
        <path
          d={glyph.d}
          transform={`translate(${round(C - 12 * scale)} ${round(cy - 12 * scale)}) scale(${round(scale * 1000) / 1000})`}
          fill="none"
          stroke={palette.light}
          strokeWidth={2.1}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </>
  );
}

/** Bristles fanning out across the top of the crest, gathered in a trim band at their root. */
function plume(id: string, colours: Palette, cy: number, r: number) {
  const point = (rx: number, ry: number, deg: number) => {
    const angle = (deg * Math.PI) / 180;
    return `${round(C + rx * Math.sin(angle))} ${round(cy - ry * Math.cos(angle))}`;
  };
  const tips = Array.from({ length: 17 }, (_, index) => -96 + index * 12);
  const outline =
    `M${point(r, r, -102)}` +
    tips.map((deg) => `L${point(r + 12, r + 7, deg - 5)}L${point(r + 16, r + 11, deg)}`).join('') +
    `L${point(r + 12, r + 7, 101)}L${point(r, r, 102)}Z`;
  return (
    <g className="profile-border-plume">
      <path
        d={outline}
        fill={colours.base}
        stroke={OUTLINE}
        strokeWidth={0.8}
        strokeLinejoin="round"
      />
      <path
        d={tips
          .map((deg) => `M${point(r + 1.5, r + 1.5, deg)}L${point(r + 13, r + 8.5, deg)}`)
          .join('')}
        stroke={colours.deep}
        strokeWidth={0.7}
        strokeLinecap="round"
      />
      <path
        d={tips
          .map((deg) => `M${point(r + 4, r + 3, deg + 4)}L${point(r + 12, r + 7.5, deg + 4)}`)
          .join('')}
        stroke={colours.light}
        strokeOpacity={0.7}
        strokeWidth={0.6}
        strokeLinecap="round"
      />
      <path
        d={`M${point(r + 1.6, r + 1.6, -104)}A${r + 1.6} ${r + 1.6} 0 0 1 ${point(r + 1.6, r + 1.6, 104)}`}
        fill="none"
        stroke={`url(#${id}trim)`}
        strokeWidth={2.2}
      />
    </g>
  );
}

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'];

/** The bottom: a banner with the tier for a family, a gem for a single border from rare. */
function base(id: string, spec: Spec) {
  const y = C + RING;
  const text = spec.bannerText ?? (spec.tier ? NUMERALS[spec.tier - 1] : null);
  if (!text) {
    return spec.grade >= 2 ? gem(id, C, y, 2.9 + spec.grade * 0.5, 'base') : null;
  }
  const w = Math.max(16 + spec.grade * 4, text.length * 5.6 + 9);
  const left = C - w / 2;
  const right = C + w / 2;
  const tail = (edge: number, out: number) =>
    `M${edge} ${y - 3.6}L${edge + out * 9} ${y - 2.6}L${edge + out * 5.6} ${y + 1.2}L${edge + out * 9} ${y + 5.2}L${edge} ${y + 5}Z`;
  return (
    <>
      <path
        d={tail(left + 1, -1) + tail(right - 1, 1)}
        fill={spec.palette.deep}
        stroke={OUTLINE}
        strokeWidth={0.8}
        strokeLinejoin="round"
      />
      <rect
        x={left}
        y={y - 5.2}
        width={w}
        height={10.4}
        rx={1.6}
        fill={`url(#${id}body)`}
        stroke={OUTLINE}
        strokeWidth={1}
      />
      <path
        d={`M${left + 1.2} ${y - 3.7}H${right - 1.2}M${left + 1.2} ${y + 3.7}H${right - 1.2}`}
        stroke={`url(#${id}trim)`}
        strokeWidth={0.8}
      />
      <text
        x={C}
        y={y + 2.9}
        textAnchor="middle"
        fontSize={8.2}
        fontWeight={800}
        letterSpacing={0.4}
        fontFamily="Georgia, 'Times New Roman', serif"
        fill="#fff8e1"
        stroke={OUTLINE}
        strokeWidth={1.3}
        paintOrder="stroke"
      >
        {text}
      </text>
    </>
  );
}

const SPARKS: [number, number, number][] = [
  [34, 66, 2.8],
  [148, 66, 2.2],
  [214, 68, 2.6],
  [326, 67, 2.2],
  [250, 71, 1.8],
  [112, 72, 1.8],
];

function effects(id: string, spec: Spec, layer: 'back' | 'front') {
  if (spec.grade < 3) return null;
  if (layer === 'back') {
    return (
      <>
        <circle className="profile-border-aura" cx={C} cy={C} r={76} fill={`url(#${id}glow)`} />
        {spec.grade === 5 && (
          <>
            <path
              className="profile-border-flare"
              d={[45, 135, 225, 315]
                .map(
                  (deg) =>
                    `M${at(48, deg - 3)}L${at(94, deg)}L${at(48, deg + 3)}Z` +
                    `M${at(48, deg + 42)}L${at(80, deg + 45)}L${at(48, deg + 48)}Z`,
                )
                .join('')}
              fill={`url(#${id}trim)`}
              opacity={0.55}
            />
            <g className="profile-border-orbit">
              <circle
                cx={C}
                cy={C}
                r={70}
                fill="none"
                stroke={`url(#${id}trim)`}
                strokeOpacity={0.7}
                strokeWidth={0.6}
              />
              {[20, 140, 260].map((deg) => {
                const [x, y] = at(70, deg).split(' ').map(Number);
                return (
                  <g key={deg}>
                    <circle cx={x} cy={y} r={3.2} fill={spec.palette.glow} opacity={0.45} />
                    <circle cx={x} cy={y} r={1.6} fill="#ffffff" />
                  </g>
                );
              })}
            </g>
          </>
        )}
        {spec.grade >= 4 && (
          <g className="profile-border-runes">
            <circle
              cx={C}
              cy={C}
              r={64}
              fill="none"
              stroke={spec.palette.accent}
              strokeOpacity={0.85}
              strokeWidth={0.7}
              strokeDasharray="0.8 2.6"
            />
            {around(8, 22.5).map((deg) => {
              const [x, y] = at(64, deg).split(' ').map(Number);
              const p = (dx: number, dy: number) => `${round(x + dx)} ${round(y + dy)}`;
              return (
                <path
                  key={deg}
                  d={`M${p(0, -1.6)}L${p(1.2, 0)}L${p(0, 1.6)}L${p(-1.2, 0)}Z`}
                  fill={spec.palette.accent}
                />
              );
            })}
          </g>
        )}
      </>
    );
  }
  return (
    <>
      {/* Only mythic borders have the circling sheen. */}
      {spec.grade === 5 && (
        <circle
          className="profile-border-sheen"
          cx={C}
          cy={C}
          r={RING}
          fill="none"
          stroke="#ffffff"
          strokeWidth={ringWidth(spec)}
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray="6 94"
          opacity={0.5}
          transform={`rotate(-60 ${C} ${C})`}
        />
      )}
      <path
        className="profile-border-sparks"
        d={SPARKS.slice(0, spec.grade >= 4 ? 6 : 3)
          .map(([deg, r, size]) => star(r, deg, size, size * 0.28, 4))
          .join('')}
        fill="#ffffff"
      />
    </>
  );
}

/** A whole border from its spec. */
function frame(id: string, spec: Spec): ReactNode {
  return (
    <>
      {defs(id, spec)}
      {effects(id, spec, 'back')}
      {sides(id, spec)}
      {ring(id, spec)}
      {spec.detail?.(id, spec)}
      {rims(id, spec)}
      {gems(id, spec)}
      {crest(id, spec)}
      {base(id, spec)}
      {effects(id, spec, 'front')}
    </>
  );
}

/* Ring details: what each border carves into or lays over its ring. */

const radialLines = (angles: number[], inner: number, outer: number) =>
  angles.map((deg) => `M${at(inner, deg)}L${at(outer, deg)}`).join('');

/** Gaps cut through the ring, splitting it into segments. */
const segments =
  (count: number): Detail =>
  (_, spec) => {
    const w = ringWidth(spec);
    return (
      <path
        d={radialLines(around(count, 180 / count), RING - w / 2 - 0.6, RING + w / 2 + 0.6)}
        stroke={OUTLINE}
        strokeWidth={2}
      />
    );
  };

/** Chain links along the ring. */
const chain: Detail = (_, spec) => {
  const r1 = RING + 2;
  const r2 = RING - 2;
  const links = around(15, 12)
    .map(
      (d) =>
        `M${at(r1, d - 6)}A${r1} ${r1} 0 0 1 ${at(r1, d + 6)}A2 2 0 0 1 ${at(r2, d + 6)}` +
        `A${r2} ${r2} 0 0 0 ${at(r2, d - 6)}A2 2 0 0 1 ${at(r1, d - 6)}Z`,
    )
    .join('');
  return (
    <>
      <path d={links} fill="none" stroke={OUTLINE} strokeWidth={2.2} />
      <path d={links} fill="none" stroke={spec.palette.light} strokeWidth={1.1} />
      <path
        d={radialLines(around(15), RING - 2.6, RING + 2.6)}
        stroke={spec.palette.light}
        strokeWidth={1.4}
        strokeLinecap="round"
      />
    </>
  );
};

/** Bumper-plate lettering, as on a weight plate. */
const plates: Detail = () => (
  <path
    d={[
      [16, 46],
      [134, 164],
      [196, 226],
      [314, 344],
    ]
      .map(([from, to]) => `M${at(RING, from)}A${RING} ${RING} 0 0 1 ${at(RING, to)}`)
      .join('')}
    fill="none"
    stroke="#ffffff"
    strokeOpacity={0.8}
    strokeWidth={2.4}
    strokeDasharray="1.4 1.1"
  />
);

const arcPath = (r: number, from: number, to: number) =>
  `M${at(r, from)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${at(r, to)}`;

const SEASONS = ['#4ade80', '#facc15', '#f97316', '#7dd3fc'];

/** The seasons of this many years round the ring: spring, summer, autumn, winter, spring... */
const seasons =
  (years: number): Detail =>
  (_, spec) => {
    const w = ringWidth(spec);
    const span = 90 / years;
    return (
      <>
        {SEASONS.map((colour, season) => (
          <path
            key={colour}
            d={around(years, season * span)
              .map((from) => arcPath(RING, from, from + span))
              .join('')}
            fill="none"
            stroke={colour}
            strokeWidth={w - 2}
          />
        ))}
        <path
          d={radialLines(around(years * 4), RING - w / 2 + 0.6, RING + w / 2 - 0.6)}
          stroke={spec.palette.deep}
          strokeWidth={2}
        />
      </>
    );
  };

/** A heartbeat trace round the ring. */
const heartbeat: Detail = (_, spec) => {
  const beats = [32, 148, 212, 328];
  const d = `M${at(RING, 0)}${beats
    .map(
      (deg) =>
        `A${RING} ${RING} 0 0 1 ${at(RING, deg - 6)}L${at(RING - 3.4, deg - 4.4)}L${at(RING + 5.4, deg - 1.6)}` +
        `L${at(RING - 6.4, deg + 2.2)}L${at(RING, deg + 4.6)}`,
    )
    .join('')}A${RING} ${RING} 0 0 1 ${at(RING, 359.9)}`;
  return (
    <>
      {spec.grade >= 3 && (
        <path d={d} fill="none" stroke={spec.palette.accent} strokeWidth={3.4} opacity={0.45} />
      )}
      <path d={d} fill="none" stroke="#fff1f2" strokeWidth={1.2} strokeLinejoin="round" />
    </>
  );
};

/** Clock ticks for the hour count. */
const clock: Detail = () => (
  <>
    <path
      d={radialLines(
        around(60).filter((_, index) => index % 5 !== 0),
        RING - 1,
        RING + 1,
      )}
      stroke="#cbd5e1"
      strokeWidth={0.5}
    />
    <path d={radialLines(around(12), RING - 2.6, RING + 2.6)} stroke="#ffffff" strokeWidth={1.3} />
  </>
);

/** Rivets round the ring, for iron. */
const rivets: Detail = (id) => (
  <>
    {around(16, 11.25).map((deg) => {
      const [x, y] = at(RING, deg).split(' ').map(Number);
      return (
        <g key={deg}>
          <circle cx={x} cy={y} r={1.3} fill={OUTLINE} />
          <circle cx={x} cy={y} r={0.95} fill={`url(#${id}trim)`} />
        </g>
      );
    })}
  </>
);

/** Waves along the outside, for the ocean. */
const waves: Detail = (_, spec) => {
  const r = RING + 1.4;
  const d = around(18, 10)
    .map((deg) => `M${at(r, deg - 10)}Q${at(r + 3.6, deg - 5)} ${at(r, deg)}T${at(r, deg + 10)}`)
    .join('');
  return <path d={d} fill="none" stroke={spec.palette.light} strokeWidth={1} opacity={0.9} />;
};

/** Diamond facets cut across the ring. */
const facets: Detail = () => (
  <path
    d={around(24)
      .map((deg) => `M${at(RING - 3.4, deg)}L${at(RING + 3.4, deg + 7.5)}`)
      .join('')}
    stroke="#ffffff"
    strokeOpacity={0.45}
    strokeWidth={0.6}
  />
);

/** Running-track lanes. */
const lanes: Detail = () => (
  <>
    <circle
      cx={C}
      cy={C}
      r={RING - 1.6}
      fill="none"
      stroke="#ffffff"
      strokeOpacity={0.75}
      strokeWidth={0.5}
    />
    <circle
      cx={C}
      cy={C}
      r={RING + 1.6}
      fill="none"
      stroke="#ffffff"
      strokeOpacity={0.75}
      strokeWidth={0.5}
    />
    <path d={radialLines([200], RING - 3.4, RING + 3.4)} stroke="#ffffff" strokeWidth={2} />
  </>
);

/** Half the ring burns: lifting meets cardio. */
const hybrid: Detail = (_, spec) => (
  <>
    <path
      d={arcPath(RING, 4, 176)}
      fill="none"
      stroke={spec.palette.accent}
      strokeWidth={ringWidth(spec) - 2}
    />
    <path
      d={`M${at(RING + 3, 84)}L${at(RING - 3, 90)}L${at(RING + 2, 92)}L${at(RING - 3.4, 99)}`}
      fill="none"
      stroke="#fef9c3"
      strokeWidth={1.3}
      strokeLinejoin="round"
    />
  </>
);

/** Stars scattered on the ring, for the night. */
const starlight: Detail = () => (
  <path
    d={[24, 70, 118, 162, 205, 248, 296, 336]
      .map((deg, index) => star(RING, deg, index % 2 ? 1.2 : 1.8, 0.5, 4))
      .join('')}
    fill="#fef9c3"
  />
);

/** Sun rays fanning from the bottom half. */
const sunrays: Detail = () => (
  <path
    d={radialLines(around(24, 7.5), RING - 2.4, RING + 2.4)}
    stroke="#fff7ed"
    strokeOpacity={0.55}
    strokeWidth={0.7}
  />
);

/** The cuts of a gem, for the grandest crystal borders. */
const runesOnRing: Detail = (_, spec) => (
  <path
    d={around(36)
      .map((deg) => `M${at(RING, deg - 1.5)}A${RING} ${RING} 0 0 1 ${at(RING, deg + 1.5)}`)
      .join('')}
    fill="none"
    stroke={spec.palette.light}
    strokeOpacity={0.55}
    strokeWidth={1}
  />
);

/** A road: white edge lines and a dashed centre line. */
const road: Detail = (_, spec) => {
  const w = ringWidth(spec);
  return (
    <>
      {[RING - w / 2 + 1.3, RING + w / 2 - 1.3].map((r) => (
        <circle
          key={r}
          cx={C}
          cy={C}
          r={r}
          fill="none"
          stroke="#ffffff"
          strokeOpacity={0.7}
          strokeWidth={0.5}
        />
      ))}
      <circle
        cx={C}
        cy={C}
        r={RING}
        fill="none"
        stroke={spec.palette.accent}
        strokeWidth={1.3}
        pathLength={120}
        strokeDasharray="2.6 2.4"
      />
    </>
  );
};

/** Speed marks slashed across the ring in threes. */
const slashes: Detail = (_, spec) => {
  const w = ringWidth(spec);
  return (
    <path
      d={[58, 122, 238, 302]
        .flatMap((deg) => [-4, 0, 4].map((offset) => deg + offset))
        .map((deg) => `M${at(RING - w / 2 + 1, deg - 1.6)}L${at(RING + w / 2 - 1, deg + 1.6)}`)
        .join('')}
      stroke={spec.palette.light}
      strokeWidth={1.2}
      strokeLinecap="round"
    />
  );
};

/** Five segments, one for each muscle group: the crest tops one, a coloured stud each of the rest. */
const STUDS = ['#ef4444', '#3b82f6', '#22c55e', '#a855f7'];
const studs: Detail = (id, spec) => (
  <>
    {segments(5)(id, spec)}
    {[72, 144, 216, 288].map((deg, index) => (
      <path
        key={deg}
        d={`M${at(RING + 4.4, deg)}L${at(RING + 1.2, deg + 4.3)}L${at(RING - 3.6, deg + 2.7)}L${at(RING - 3.6, deg - 2.7)}L${at(RING + 1.2, deg - 4.3)}Z`}
        fill={STUDS[index]}
        stroke={OUTLINE}
        strokeWidth={0.7}
        strokeLinejoin="round"
      />
    ))}
  </>
);

/* Palettes: deep, base, light, accent, glow. */
const palette = (deep: string, base: string, light: string, accent: string, glow = accent) => ({
  deep,
  base,
  light,
  accent,
  glow,
});

const P = {
  ember: palette('#431407', '#ea580c', '#fed7aa', '#fbbf24', '#fb923c'),
  emerald: palette('#022c22', '#047857', '#d1fae5', '#fde047', '#34d399'),
  ocean: palette('#042f2e', '#0f766e', '#99f6e4', '#5eead4', '#2dd4bf'),
  crimson: palette('#3f0a0a', '#dc2626', '#fecaca', '#fca5a5', '#ef4444'),
  cobalt: palette('#0b1b4d', '#2563eb', '#dbeafe', '#93c5fd', '#3b82f6'),
  molten: palette('#0c0a09', '#57534e', '#d6d3d1', '#fb923c', '#f97316'),
  gold: palette('#422006', '#ca8a04', '#fef9c3', '#fde047', '#facc15'),
  heart: palette('#4c0519', '#e11d48', '#ffe4e6', '#fb7185', '#f43f5e'),
  lime: palette('#1a2e05', '#65a30d', '#ecfccb', '#bef264', '#a3e635'),
  dawn: palette('#3b0764', '#db2777', '#fde68a', '#fdba74', '#fb7185'),
  night: palette('#0b1033', '#3730a3', '#e0e7ff', '#fde68a', '#818cf8'),
  iron: palette('#111827', '#4b5563', '#e5e7eb', '#cbd5e1', '#94a3b8'),
  seasons: palette('#14532d', '#0f766e', '#ecfeff', '#fde047', '#5eead4'),
  aeon: palette('#0b0f2a', '#1e3a8a', '#e0e7ff', '#fde047', '#93c5fd'),
  void: palette('#1e0636', '#7e22ce', '#f3e8ff', '#e879f9', '#c084fc'),
  magenta: palette('#3b0764', '#c026d3', '#fae8ff', '#fde047', '#e879f9'),
  track: palette('#431407', '#ea580c', '#ffedd5', '#fef3c7', '#fb923c'),
  forge: palette('#1c1917', '#78716c', '#f5f5f4', '#f97316', '#fb923c'),
  autumn: palette('#431407', '#b45309', '#ffedd5', '#fbbf24', '#f59e0b'),
  summit: palette('#082f49', '#0369a1', '#f0f9ff', '#e0f2fe', '#7dd3fc'),
  christmas: palette('#052e16', '#15803d', '#dcfce7', '#ef4444', '#f87171'),
  newYear: palette('#0b1033', '#1e3a8a', '#fef9c3', '#fde047', '#facc15'),
  halloween: palette('#1c0533', '#6b21a8', '#fed7aa', '#f97316', '#fb923c'),
  winter: palette('#082f49', '#0284c7', '#f0f9ff', '#e0f2fe', '#7dd3fc'),
  blueprint: palette('#0a1a2f', '#0e7490', '#e0f2fe', '#67e8f9', '#22d3ee'),
  rival: palette('#18181b', '#52525b', '#f4f4f5', '#f87171', '#ef4444'),
  plate: palette('#052e16', '#16a34a', '#dcfce7', '#bbf7d0', '#4ade80'),
  bronze: palette('#2b1306', '#a8622e', '#fde8d0', '#f6c58a', '#f59e0b'),
  ivory: palette('#57472c', '#d9cba8', '#fffbeb', '#fde68a', '#fcd34d'),
  asphalt: palette('#020617', '#334155', '#cbd5e1', '#facc15', '#cbd5e1'),
  volt: palette('#1f2203', '#d0d816', '#fdffd6', '#f4ff6b', '#e2ec3a'),
};

/**
 * Lights strung round the ring, alternating red and gold. Each is an unlit bulb with its lit
 * self over it, so where a border moves the two colours take turns to come on, and where it
 * stays still they are all on.
 */
const lights: Detail = () => (
  <>
    {(
      [
        ['red', 18, '#7f1d1d', '#ef4444'],
        ['gold', 54, '#78350f', '#fbbf24'],
      ] as const
    ).map(([color, start, unlit, lit]) => {
      const bulbs = around(5, start).map((deg) =>
        at(RING + 0.4, deg)
          .split(' ')
          .map(Number),
      );
      return (
        <g key={color}>
          {bulbs.map(([x, y]) => (
            <circle
              key={`${x} ${y}`}
              cx={x}
              cy={y}
              r={3.1}
              fill={unlit}
              stroke={OUTLINE}
              strokeWidth={0.6}
            />
          ))}
          <g className={`profile-border-lights is-${color}`}>
            {bulbs.map(([x, y]) => (
              <g key={`${x} ${y}`}>
                <circle cx={x} cy={y} r={9} fill={lit} opacity={0.2} />
                <circle cx={x} cy={y} r={5.6} fill={lit} opacity={0.45} />
                <circle cx={x} cy={y} r={3.1} fill={lit} stroke={OUTLINE} strokeWidth={0.6} />
                <circle cx={round(x - 0.8)} cy={round(y - 0.8)} r={1.1} fill="#ffffff" />
              </g>
            ))}
          </g>
        </g>
      );
    })}
  </>
);

/** Leaves fallen on the ring, clear of the crest and the banner: [angle, tilt]. */
const FALLEN: [number, number][] = [
  [22, 38],
  [44, -24],
  [68, 62],
  [91, 14],
  [114, -40],
  [136, 48],
  [157, 5],
  [203, -5],
  [226, 40],
  [248, -52],
  [270, 20],
  [293, 66],
  [315, -28],
  [338, 36],
];
const LEAVES = ['#fbbf24', '#e2452b', '#fb923c', '#fde68a'];
const fallenLeaves: Detail = () => (
  <>
    {FALLEN.map(([deg, tilt], index) => (
      <path
        key={deg}
        d={leaf(RING + [-1.2, 1.4, 0][index % 3], deg, 10, 5, tilt)}
        fill={LEAVES[index % LEAVES.length]}
        stroke={OUTLINE}
        strokeWidth={0.7}
      />
    ))}
  </>
);

const BENCH = { palette: P.crimson, glyph: 'bench', detail: plates } as const;
// Squat curls its side spikes into rack hooks, so it doesn't read as Bench in blue.
const SQUAT = { palette: P.cobalt, glyph: 'rack', detail: plates, sides: 'hook' } as const;
const DEADLIFT = { palette: P.molten, glyph: 'bentbar', detail: plates } as const;
const BODYWEIGHT = { palette: P.void, glyph: 'pullup', detail: facets } as const;
// The fourth lift club wears bumper-plate green, with arrowheads climbing to the bar overhead.
const PRESS = { palette: P.plate, glyph: 'press', detail: plates, sides: 'arrow' } as const;
// A bodyweight multiple: a balance with a pan hung on each side.
const POUND = { palette: P.bronze, glyph: 'scale', sides: 'scales' } as const;

// The other tiered families share one look too: the same colours, sides and ring detail at
// every tier, grander with each grade. Where the tiers have their own names, each keeps its
// own emblem.
const STREAK = { palette: P.emerald, sides: 'laurel' } as const;
const WORKOUTS = { palette: P.ember, detail: chain } as const;
const YEARS = { palette: P.seasons, glyph: 'seasons' } as const;
const TONNES = { palette: P.ocean, detail: waves } as const;
const HOURS = { palette: P.aeon, sides: 'crystal', detail: clock } as const;
const IRON = { palette: P.iron, detail: rivets } as const;
const RECORDS = {
  palette: P.gold,
  glyph: 'trophy',
  sides: 'crystal',
  detail: runesOnRing,
} as const;
// Everest's icy shards; Seven Summits, the bigger climb, wears a range of peaks.
const CLIMB = { palette: P.summit, sides: 'crystal', detail: runesOnRing } as const;
// A road with footprints walking up each side to the crest.
const LONG_HAUL = { palette: P.asphalt, glyph: 'road', sides: 'footprint', detail: road } as const;
// Neon speed: lines streaming off each side and a running shoe on the crest.
const PACE = { palette: P.volt, glyph: 'shoe', sides: 'streak', detail: slashes } as const;

/*
 * Every permanent border, at the grade of its rarity. The server's catalogue is checked against
 * these keys and grades, so a new border needs an entry here.
 */
const SPECS: Record<string, Spec> = {
  'seven-straight': { grade: 1, ...STREAK, glyph: 'seven', tier: 1 },
  'locked-in': { grade: 2, ...STREAK, glyph: 'lock', tier: 2 },
  'hundred-days': { grade: 3, ...STREAK, glyph: 'flame', tier: 3 },
  'first-steps': { grade: 1, ...WORKOUTS, glyph: 'steps', tier: 1 },
  regular: { grade: 2, ...WORKOUTS, glyph: 'shield', tier: 2 },
  // Centurion wears the crest of bristles from a centurion's helmet, and the tiers after it keep
  // it: Old Guard's is white, so it doesn't read as Veteran.
  centurion: { grade: 2, ...WORKOUTS, glyph: 'helmet', plume: P.ember, tier: 3 },
  veteran: { grade: 3, ...WORKOUTS, glyph: 'rank', plume: P.ember, tier: 4 },
  'old-guard': { grade: 3, ...WORKOUTS, glyph: 'keep', plume: P.ivory, tier: 5 },
  'living-legend': { grade: 4, ...WORKOUTS, glyph: 'laurels', plume: P.ember, tier: 6 },
  'monday-club': { grade: 2, palette: P.lime, glyph: 'calendar', detail: segments(12) },
  'dawn-patrol': { grade: 2, palette: P.dawn, glyph: 'sunrise', detail: sunrays },
  'night-shift': { grade: 2, palette: P.night, glyph: 'moon', detail: starlight },
  // The same workout over and over: its exercises, in order, round the ring.
  specialist: { grade: 2, palette: P.blueprint, glyph: 'repeat', detail: segments(3) },
  // Every major muscle group in the same week: five parts, a stud for each.
  'balanced-build': { grade: 2, palette: P.ivory, glyph: 'pentagon', detail: studs },
  'iron-habit': { grade: 3, ...IRON, glyph: 'anvil', tier: 1 },
  'iron-legion': { grade: 4, ...IRON, glyph: 'swords', tier: 2 },
  // An arc of the ring for every season trained through.
  'four-seasons': { grade: 3, ...YEARS, detail: seasons(1), tier: 1 },
  'eight-seasons': { grade: 3, ...YEARS, detail: seasons(2), tier: 2 },
  'twelve-seasons': { grade: 4, ...YEARS, detail: seasons(3), tier: 3 },
  'twenty-seasons': { grade: 4, ...YEARS, detail: seasons(5), sides: 'crystal', tier: 4 },
  'whale-lifter': { grade: 2, ...TONNES, glyph: 'whale', tier: 1 },
  'million-kilo': { grade: 3, ...TONNES, glyph: 'diamond', tier: 2 },
  // Icy shards, so it doesn't read as the Million Kilo Club, which is as rare.
  moonshot: { grade: 3, ...TONNES, glyph: 'rocket', sides: 'crystal', tier: 3 },
  'iron-lady': { grade: 4, ...TONNES, glyph: 'eiffel', tier: 4 },
  'on-the-clock': { grade: 1, ...HOURS, glyph: 'hourglass', tier: 1 },
  'hundred-hours': { grade: 2, ...HOURS, glyph: 'stopwatch', tier: 2 },
  clockwork: { grade: 3, ...HOURS, glyph: 'gear', tier: 3 },
  'thousand-hours': { grade: 4, ...HOURS, glyph: 'clockface', tier: 4 },
  'bench-club-1': { grade: 1, ...BENCH, tier: 1 },
  'bench-club-2': { grade: 2, ...BENCH, tier: 2 },
  'bench-club-3': { grade: 3, ...BENCH, tier: 3 },
  'bench-club-4': { grade: 4, ...BENCH, tier: 4 },
  'bench-club-5': { grade: 5, ...BENCH, tier: 5 },
  'squat-club-1': { grade: 1, ...SQUAT, tier: 1 },
  'squat-club-2': { grade: 2, ...SQUAT, tier: 2 },
  'squat-club-3': { grade: 3, ...SQUAT, tier: 3 },
  'squat-club-4': { grade: 4, ...SQUAT, tier: 4 },
  'squat-club-5': { grade: 5, ...SQUAT, tier: 5 },
  'deadlift-club-1': { grade: 1, ...DEADLIFT, tier: 1 },
  'deadlift-club-2': { grade: 2, ...DEADLIFT, tier: 2, sides: 'flame' },
  'deadlift-club-3': { grade: 3, ...DEADLIFT, tier: 3, sides: 'flame' },
  'deadlift-club-4': { grade: 4, ...DEADLIFT, tier: 4, sides: 'flame' },
  'deadlift-club-5': { grade: 5, ...DEADLIFT, tier: 5, sides: 'flame' },
  'gravity-defier-1': { grade: 1, ...BODYWEIGHT, tier: 1 },
  'gravity-defier-2': { grade: 2, ...BODYWEIGHT, tier: 2 },
  'gravity-defier-3': { grade: 3, ...BODYWEIGHT, tier: 3, sides: 'crystal' },
  'gravity-defier-4': { grade: 4, ...BODYWEIGHT, tier: 4, sides: 'crystal' },
  'gravity-defier-5': { grade: 5, ...BODYWEIGHT, tier: 5, sides: 'crystal' },
  'press-club-1': { grade: 1, ...PRESS, tier: 1 },
  'press-club-2': { grade: 2, ...PRESS, tier: 2 },
  'press-club-3': { grade: 3, ...PRESS, tier: 3 },
  'press-club-4': { grade: 4, ...PRESS, tier: 4 },
  'press-club-5': { grade: 5, ...PRESS, tier: 5 },
  'pound-for-pound-1': { grade: 2, ...POUND, tier: 1 },
  'pound-for-pound-2': { grade: 3, ...POUND, tier: 2 },
  'pound-for-pound-3': { grade: 4, ...POUND, tier: 3 },
  'hat-trick': { grade: 1, palette: P.magenta, glyph: 'stars' },
  // Breaking through a best that held for months.
  'old-rival': { grade: 2, palette: P.rival, glyph: 'ceiling', sides: 'flame', detail: rivets },
  'record-breaker-1': { grade: 1, ...RECORDS, tier: 1 },
  'record-breaker-2': { grade: 2, ...RECORDS, tier: 2 },
  'record-breaker-3': { grade: 3, ...RECORDS, tier: 3 },
  'record-breaker-4': { grade: 4, ...RECORDS, tier: 4 },
  'marathon-month': { grade: 1, palette: P.track, glyph: 'medal', sides: 'laurel', detail: lanes },
  'cardiomaniac-1': { grade: 1, palette: P.heart, glyph: 'heart', detail: heartbeat, tier: 1 },
  'cardiomaniac-2': { grade: 2, palette: P.heart, glyph: 'heart', detail: heartbeat, tier: 2 },
  'cardiomaniac-3': {
    grade: 3,
    palette: P.heart,
    glyph: 'heart',
    sides: 'flame',
    detail: heartbeat,
    tier: 3,
  },
  hybrid: { grade: 3, palette: P.forge, glyph: 'bolt', detail: hybrid },
  everest: { grade: 3, ...CLIMB, glyph: 'mountain', tier: 1 },
  'seven-summits': { grade: 4, ...CLIMB, glyph: 'range', tier: 2 },
  'long-haul-1': { grade: 1, ...LONG_HAUL, tier: 1 },
  'long-haul-2': { grade: 2, ...LONG_HAUL, tier: 2 },
  'long-haul-3': { grade: 3, ...LONG_HAUL, tier: 3 },
  'long-haul-4': { grade: 4, ...LONG_HAUL, tier: 4 },
  'pace-5k-1': { grade: 1, ...PACE, tier: 1 },
  'pace-5k-2': { grade: 2, ...PACE, tier: 2 },
  'pace-5k-3': { grade: 3, ...PACE, tier: 3 },
  'pace-5k-4': { grade: 4, ...PACE, tier: 4 },
  'pace-5k-5': { grade: 5, ...PACE, tier: 5 },
};

const EVENT_LOOKS: Record<string, Omit<Spec, 'bannerText'>> = {
  'new-year': {
    grade: 1,
    palette: P.newYear,
    glyph: 'firework',
    sides: 'crystal',
    detail: starlight,
  },
  autumn: {
    grade: 1,
    palette: P.autumn,
    glyph: 'maple',
    sides: 'laurel',
    detail: fallenLeaves,
  },
  winter: { grade: 1, palette: P.winter, glyph: 'snowflake', sides: 'crystal', detail: starlight },
  halloween: {
    grade: 1,
    palette: P.halloween,
    glyph: 'pumpkin',
    sides: 'flame',
    detail: starlight,
  },
  christmas: { grade: 1, palette: P.christmas, glyph: 'tree', detail: lights },
};
const EVENT_KEY = /^([a-z-]+)-(\d{4})$/;

function specFor(key: string): Spec | undefined {
  if (Object.hasOwn(SPECS, key)) return SPECS[key];
  const event = EVENT_KEY.exec(key);
  if (event && Object.hasOwn(EVENT_LOOKS, event[1])) {
    return { ...EVENT_LOOKS[event[1]], bannerText: event[2] };
  }
  return undefined;
}

/** Whether this build can draw the border, so an unknown key leaves the photo plain. */
export function hasProfileBorderArt(border: string | null | undefined): border is string {
  return typeof border === 'string' && specFor(border) !== undefined;
}

/** Draws a border's shapes. `id` prefixes its gradients, which the whole page shares. */
export function profileBorderShapes(border: string, id: string): ReactNode {
  const spec = specFor(border);
  return spec ? frame(id, spec) : null;
}

/** The art's grade, 1 to 5, which follows the border's rarity; null when this build can't draw it. */
export function profileBorderGrade(border: string | null | undefined): Grade | null {
  return (typeof border === 'string' && specFor(border)?.grade) || null;
}
