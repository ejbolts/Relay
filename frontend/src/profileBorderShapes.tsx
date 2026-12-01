import type { ReactNode } from 'react';
import { C, around, at, flame, leaf, round, star } from './profileBorderGeometry';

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
type Sides = 'feather' | 'flame' | 'crystal' | 'laurel' | 'hook';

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
  /** A fan of bristles behind the crest, like the crest on a centurion's helmet. */
  plume?: boolean;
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
  infinity: {
    d: 'M12 12c-1.6-2.1-3.1-3.6-5-3.6a3.6 3.6 0 0 0 0 7.2c1.9 0 3.4-1.5 5-3.6zm0 0c1.6 2.1 3.1 3.6 5 3.6a3.6 3.6 0 0 0 0-7.2c-1.9 0-3.4 1.5-5 3.6z',
  },
  shield: { d: 'M12 3l7 3v5.5c0 4.6-3 8.1-7 9.5-4-1.4-7-4.9-7-9.5V6zM12 8v8M8.5 11.5h7' },
  helmet: { d: 'M5 15a7 7 0 0 1 14 0v4h-3.5v-4h-7v4H5zM12 8V3.5M8 4.5h8' },
  swords: { d: 'M4.5 4.5l10 10M19.5 4.5l-10 10M7 15l2 2M17 15l-2 2M4 20l3.5-3.5M20 20l-3.5-3.5' },
  whale: {
    d: 'M12 21v-7.5M12 13.5C10 9.3 6.2 8.2 3 9c2 2.3 5 4.5 9 4.5zm0 0c2-4.2 5.8-5.3 9-4.5-2 2.3-5 4.5-9 4.5z',
  },
  diamond: { d: 'M7 4.5h10l4 4.8-9 10.7L3 9.3zM3 9.3h18M9.2 4.5L12 9.3l2.8-4.8M12 9.3V20' },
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

/** The right-hand side ornaments; the left is the same drawing mirrored. */
function sideArt(id: string, spec: Spec): ReactNode {
  const style = spec.sides ?? 'feather';
  const fan = FAN[spec.grade];
  const r0 = RING + 1;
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
      {spec.plume && plume(id, spec, cy, r)}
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
function plume(id: string, spec: Spec, cy: number, r: number) {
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
        fill={spec.palette.base}
        stroke={OUTLINE}
        strokeWidth={0.8}
        strokeLinejoin="round"
      />
      <path
        d={tips
          .map((deg) => `M${point(r + 1.5, r + 1.5, deg)}L${point(r + 13, r + 8.5, deg)}`)
          .join('')}
        stroke={spec.palette.deep}
        strokeWidth={0.7}
        strokeLinecap="round"
      />
      <path
        d={tips
          .map((deg) => `M${point(r + 4, r + 3, deg + 4)}L${point(r + 12, r + 7.5, deg + 4)}`)
          .join('')}
        stroke={spec.palette.light}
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

const NUMERALS = ['I', 'II', 'III', 'IV', 'V'];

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
      {/* Only mythic, tier V of the strength families, has the circling sheen. */}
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

/** Coloured arcs laid over the ring. */
const colourArcs =
  (colours: string[]): Detail =>
  (_, spec) => {
    const span = 360 / colours.length;
    return (
      <>
        {colours.map((colour, index) => (
          <path
            key={colour}
            d={arcPath(RING, index * span + 4, (index + 1) * span - 4)}
            fill="none"
            stroke={colour}
            strokeWidth={ringWidth(spec) - 2}
          />
        ))}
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

/** A gilded dial: the clock's hour marks cast in the trim's gold, for the longest hour count. */
const dial: Detail = (id, spec) => {
  const reach = ringWidth(spec) / 2 - 0.6;
  const hours = radialLines(around(12), RING - reach, RING + reach);
  return (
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
      <path d={hours} stroke={OUTLINE} strokeWidth={3.6} />
      <path d={hours} stroke={`url(#${id}trim)`} strokeWidth={2.2} />
    </>
  );
};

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

/* Palettes: deep, base, light, accent, glow. */
const palette = (deep: string, base: string, light: string, accent: string, glow = accent) => ({
  deep,
  base,
  light,
  accent,
  glow,
});

const P = {
  violet: palette('#2e1065', '#7c3aed', '#ddd6fe', '#c4b5fd', '#a78bfa'),
  ember: palette('#431407', '#ea580c', '#fed7aa', '#fbbf24', '#fb923c'),
  ice: palette('#082f49', '#0ea5e9', '#e0f2fe', '#bae6fd', '#38bdf8'),
  bronze: palette('#3b1d0a', '#a16207', '#fde68a', '#fcd34d', '#f59e0b'),
  garnet: palette('#3b0716', '#9f1239', '#ffe4e6', '#fbbf24', '#f43f5e'),
  emerald: palette('#022c22', '#047857', '#d1fae5', '#fde047', '#34d399'),
  ocean: palette('#042f2e', '#0f766e', '#99f6e4', '#5eead4', '#2dd4bf'),
  bullion: palette('#3d2c03', '#d4a106', '#fffbe0', '#fff3a3', '#facc15'),
  crimson: palette('#3f0a0a', '#dc2626', '#fecaca', '#fca5a5', '#ef4444'),
  cobalt: palette('#0b1b4d', '#2563eb', '#dbeafe', '#93c5fd', '#3b82f6'),
  molten: palette('#0c0a09', '#57534e', '#d6d3d1', '#fb923c', '#f97316'),
  copper: palette('#3b1405', '#c2410c', '#fed7aa', '#fdba74', '#fb923c'),
  gold: palette('#422006', '#ca8a04', '#fef9c3', '#fde047', '#facc15'),
  cosmic: palette('#170b3b', '#7c3aed', '#f5f3ff', '#f0abfc', '#c084fc'),
  heart: palette('#4c0519', '#e11d48', '#ffe4e6', '#fb7185', '#f43f5e'),
  sprout: palette('#052e16', '#16a34a', '#dcfce7', '#86efac', '#4ade80'),
  sky: palette('#0c1e4a', '#2563eb', '#e0f2fe', '#7dd3fc', '#38bdf8'),
  lime: palette('#1a2e05', '#65a30d', '#ecfccb', '#bef264', '#a3e635'),
  dawn: palette('#3b0764', '#db2777', '#fde68a', '#fdba74', '#fb7185'),
  night: palette('#0b1033', '#3730a3', '#e0e7ff', '#fde68a', '#818cf8'),
  iron: palette('#111827', '#4b5563', '#e5e7eb', '#cbd5e1', '#94a3b8'),
  seasons: palette('#14532d', '#0f766e', '#ecfeff', '#fde047', '#5eead4'),
  slate: palette('#0f172a', '#334155', '#f1f5f9', '#f87171', '#94a3b8'),
  tempo: palette('#2a0f1f', '#be185d', '#fce7f3', '#fde68a', '#f472b6'),
  aeon: palette('#0b0f2a', '#1e3a8a', '#e0e7ff', '#fde047', '#93c5fd'),
  void: palette('#1e0636', '#7e22ce', '#f3e8ff', '#e879f9', '#c084fc'),
  magenta: palette('#3b0764', '#c026d3', '#fae8ff', '#fde047', '#e879f9'),
  track: palette('#431407', '#ea580c', '#ffedd5', '#fef3c7', '#fb923c'),
  forge: palette('#1c1917', '#78716c', '#f5f5f4', '#f97316', '#fb923c'),
  summit: palette('#082f49', '#0369a1', '#f0f9ff', '#e0f2fe', '#7dd3fc'),
  christmas: palette('#052e16', '#15803d', '#dcfce7', '#ef4444', '#f87171'),
  newYear: palette('#0b1033', '#1e3a8a', '#fef9c3', '#fde047', '#facc15'),
  halloween: palette('#1c0533', '#6b21a8', '#fed7aa', '#f97316', '#fb923c'),
  winter: palette('#082f49', '#0284c7', '#f0f9ff', '#e0f2fe', '#7dd3fc'),
  blueprint: palette('#0a1a2f', '#0e7490', '#e0f2fe', '#67e8f9', '#22d3ee'),
  rival: palette('#18181b', '#52525b', '#f4f4f5', '#f87171', '#ef4444'),
};

const SEASONS = ['#4ade80', '#facc15', '#f97316', '#7dd3fc'];

/** Baubles hung round the ring, alternating red and gold. */
const baubles: Detail = () => (
  <>
    {around(10, 18).map((deg, index) => {
      const [x, y] = at(RING + 0.4, deg)
        .split(' ')
        .map(Number);
      return (
        <g key={deg}>
          <circle
            cx={x}
            cy={y}
            r={2.3}
            fill={index % 2 ? '#fbbf24' : '#ef4444'}
            stroke={OUTLINE}
            strokeWidth={0.6}
          />
          <circle cx={round(x - 0.7)} cy={round(y - 0.7)} r={0.7} fill="#ffffff" opacity={0.8} />
        </g>
      );
    })}
  </>
);

const BENCH = { palette: P.crimson, glyph: 'bench', detail: plates } as const;
// Squat curls its side spikes into rack hooks, so it doesn't read as Bench in blue.
const SQUAT = { palette: P.cobalt, glyph: 'rack', detail: plates, sides: 'hook' } as const;
const DEADLIFT = { palette: P.molten, glyph: 'bentbar', detail: plates } as const;
const BODYWEIGHT = { palette: P.void, glyph: 'pullup', detail: facets } as const;

/*
 * Every permanent border, at the grade of its rarity. The server's catalogue is checked against
 * these keys and grades, so a new border needs an entry here.
 */
const SPECS: Record<string, Spec> = {
  'first-steps': { grade: 1, palette: P.sky, glyph: 'steps', detail: segments(5), tier: 1 },
  'seven-straight': { grade: 1, palette: P.sprout, glyph: 'seven', tier: 1 },
  'locked-in': { grade: 2, palette: P.bronze, glyph: 'lock', sides: 'laurel', tier: 2 },
  'hundred-days': { grade: 3, palette: P.garnet, glyph: 'flame', sides: 'laurel', tier: 3 },
  unbreakable: {
    grade: 3,
    palette: P.emerald,
    glyph: 'infinity',
    sides: 'laurel',
    detail: rivets,
    tier: 4,
  },
  regular: { grade: 1, palette: P.violet, glyph: 'shield', detail: chain, tier: 2 },
  // A hundred workouts is the first big jump, so Centurion wears a crest of bristles too.
  centurion: { grade: 3, palette: P.ember, glyph: 'helmet', plume: true, tier: 3 },
  'iron-legion': { grade: 4, palette: P.ice, glyph: 'swords', tier: 4 },
  'monday-club': { grade: 2, palette: P.lime, glyph: 'calendar', detail: segments(12) },
  'dawn-patrol': { grade: 2, palette: P.dawn, glyph: 'sunrise', detail: sunrays },
  'night-shift': { grade: 2, palette: P.night, glyph: 'moon', detail: starlight },
  // The same workout over and over: its exercises, in order, round the ring.
  specialist: { grade: 2, palette: P.blueprint, glyph: 'repeat', detail: segments(3) },
  'iron-habit': { grade: 3, palette: P.iron, glyph: 'anvil', detail: rivets },
  'four-seasons': { grade: 3, palette: P.seasons, glyph: 'seasons', detail: colourArcs(SEASONS) },
  'whale-lifter': { grade: 2, palette: P.ocean, glyph: 'whale', detail: waves, tier: 1 },
  'million-kilo': { grade: 3, palette: P.bullion, glyph: 'diamond', tier: 2 },
  'hundred-hours': { grade: 1, palette: P.slate, glyph: 'hourglass', detail: clock, tier: 1 },
  'time-under-tension': { grade: 2, palette: P.tempo, glyph: 'stopwatch', detail: clock, tier: 2 },
  'thousand-hours': {
    grade: 3,
    palette: P.aeon,
    glyph: 'clockface',
    sides: 'crystal',
    detail: dial,
    tier: 3,
  },
  // The legendary clock that Thousand Hours wore before it became Epic.
  clockwork: {
    grade: 4,
    palette: P.aeon,
    glyph: 'clockface',
    sides: 'crystal',
    detail: clock,
    tier: 4,
  },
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
  'hat-trick': { grade: 1, palette: P.magenta, glyph: 'stars' },
  // Breaking through a best that held for months.
  'old-rival': { grade: 2, palette: P.rival, glyph: 'ceiling', sides: 'flame', detail: rivets },
  'record-breaker-1': { grade: 1, palette: P.copper, glyph: 'trophy', tier: 1 },
  'record-breaker-2': { grade: 2, palette: P.gold, glyph: 'trophy', tier: 2 },
  'record-breaker-3': {
    grade: 3,
    palette: P.cosmic,
    glyph: 'trophy',
    sides: 'crystal',
    detail: runesOnRing,
    tier: 3,
  },
  'marathon-month': { grade: 2, palette: P.track, glyph: 'medal', sides: 'laurel', detail: lanes },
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
  everest: {
    grade: 4,
    palette: P.summit,
    glyph: 'mountain',
    sides: 'crystal',
    detail: runesOnRing,
  },
};

const EVENT_LOOKS: Record<string, Omit<Spec, 'bannerText'>> = {
  'new-year': {
    grade: 1,
    palette: P.newYear,
    glyph: 'firework',
    sides: 'crystal',
    detail: starlight,
  },
  winter: { grade: 1, palette: P.winter, glyph: 'snowflake', sides: 'crystal', detail: starlight },
  halloween: {
    grade: 1,
    palette: P.halloween,
    glyph: 'pumpkin',
    sides: 'flame',
    detail: starlight,
  },
  christmas: { grade: 1, palette: P.christmas, glyph: 'tree', detail: baubles },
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
