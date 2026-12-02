import { useId, type ReactNode } from 'react';
import './profileBadges.css';

/**
 * A badge's medallion. Its shape shows the kind (a hexagon for a badge, a shield for a
 * challenge); its colours, its emblem and the scene on its face are the badge's own. How hard a
 * badge is to earn shows in its metal and trim: bronze and plain, then silver with wings and a
 * stud, then gold with laurels, a star, ribbons and a glow. A badge family's three tiers are
 * bronze, silver and gold.
 *
 * A locked badge is drawn the same and dimmed by its stylesheet, as a locked border is.
 * A key this build has never seen still draws, plain with a star, so a newer server's badges
 * are not blank. Drawings use a 52-unit box: the medallion is the middle 40, and the trim uses
 * the margin, so every badge's medallion is the same size.
 */

/** 1 plain bronze, 2 silver with wings, 3 gold with laurels. */
type Level = 1 | 2 | 3;

interface Look {
  /** Top and bottom of the face's gradient. */
  colours: [string, string];
  /** A stroked path in a 24-unit box, or short text such as a distance. */
  glyph: { d: string } | { text: string };
  level: Level;
  /** Painted on the face under the emblem and clipped to it, in the medallion's 40-unit box. */
  scene?: ReactNode;
}

const STAR = 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z';
const INK = '#ffffff';

/** A road across the lower face: its surface, then lane dashes or a finish line. */
function road(marks: ReactNode): ReactNode {
  return (
    <>
      <rect x={0} y={24.6} width={40} height={5.6} fill="#000000" opacity={0.3} />
      {marks}
    </>
  );
}

const dashes = (y: number) => (
  <path d={`M7 ${y}h4M15 ${y}h4M23 ${y}h4M31 ${y}h4`} stroke={INK} strokeWidth={1.1} />
);

/** Two rows of alternating squares: a finish line. */
const chequers = Array.from({ length: 24 }, (_, index) => {
  const column = index % 12;
  const row = Math.floor(index / 12);
  return (column + row) % 2 === 0 ? (
    <rect key={index} x={3.2 + column * 2.8} y={24.6 + row * 2.8} width={2.8} height={2.8} />
  ) : null;
});

const TOGETHER = {
  colours: ['#f472b6', '#9d174d'],
  glyph: {
    d: 'M8.5 6.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 1 0 0-5.6M16 7.7a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 1 0 0-4.6M3.5 19c.6-3 2.4-4.5 5-4.5s4.4 1.5 5 4.5M15 14.6c2.6-.3 4.6 1.2 5.2 4.2',
  },
} satisfies Pick<Look, 'colours' | 'glyph'>;
/** Two halves, one for each of you. */
const TWO_HALVES = <path d="M23 0h17v40H17z" fill="#7c3aed" opacity={0.7} />;

/** Two of you meeting in a fist bump: the same friend, workout after workout. */
const BUDDIES = {
  colours: ['#38bdf8', '#0c4a6e'],
  // Two friends meeting in a fist bump.
  glyph: {
    d: 'M4.5 6.3a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0M5.4 10.6L5.4 15.8M3.5 21L5.4 15.8L7.3 21M5.4 10.9L8.1 12L10.4 11.1M9.85 11.1a0.55 0.55 0 1 0 1.1 0a0.55 0.55 0 1 0 -1.1 0M5.4 10.9L2.7 14.8M17.7 6.3a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0M18.6 10.6L18.6 15.8M20.5 21L18.6 15.8L16.7 21M18.6 10.9L15.9 12L13.6 11.1M13.05 11.1a0.55 0.55 0 1 0 1.1 0a0.55 0.55 0 1 0 -1.1 0M18.6 10.9L21.3 14.8',
  },
  // The gym floor under you both, and the bump's spark.
  scene: (
    <>
      <rect x={0} y={26.9} width={40} height={13.1} fill="#000000" opacity={0.28} />
      <path
        d="M20 17.4v-2.8M18.9 17.7l-.7-2.1M21.1 17.7l.7-2.1"
        stroke="#fef08a"
        strokeWidth={0.9}
        strokeLinecap="round"
      />
    </>
  ),
} satisfies Pick<Look, 'colours' | 'glyph' | 'scene'>;

/** Twelve months round the face, the last one lit. */
const YEAR_RING = Array.from({ length: 12 }, (_, index) => {
  const angle = (index * 30 * Math.PI) / 180;
  const last = index === 0;
  return (
    <circle
      key={index}
      cx={Math.round((20 + 11.4 * Math.sin(angle)) * 100) / 100}
      cy={Math.round((20 - 11.4 * Math.cos(angle)) * 100) / 100}
      r={last ? 1.7 : 1.05}
      fill={last ? '#fef3c7' : INK}
      opacity={last ? 1 : 0.45}
    />
  );
});

const THERE_AND_BACK: Omit<Look, 'level'> = {
  colours: ['#60a5fa', '#1d4ed8'],
  glyph: { d: 'M5 9h13l-3-3M19 15H6l3 3' },
  // The loop out and home again.
  scene: (
    <ellipse
      cx={20}
      cy={17.6}
      rx={12.6}
      ry={9.4}
      fill="none"
      stroke={INK}
      strokeWidth={1}
      strokeDasharray="2.2 2"
      opacity={0.45}
    />
  ),
};
const LONG_WAY_UP: Omit<Look, 'level'> = {
  colours: ['#34d399', '#047857'],
  glyph: { d: 'M3 19l6-10 3.5 5L15 10l6 9z' },
  // A sun over the range the emblem outlines.
  scene: (
    <>
      <circle cx={27.5} cy={10.2} r={3.4} fill="#fef08a" />
      <path d="M13.25 22.75l4.5-7.5 2.6 3.75 1.9-3 4.5 6.75z" fill="#064e3b" opacity={0.75} />
      <path d="M6 40L13.5 27l4 5.5L21 28l7 12z" fill="#064e3b" opacity={0.35} />
    </>
  ),
};

const LOOKS: Record<string, Look> = {
  'first-pr': {
    colours: ['#c084fc', '#6d28d9'],
    glyph: { d: STAR },
    level: 1,
    // Rays behind the star.
    scene: (
      <path
        d="M20 20V2M20 20l12.7-12.7M20 20h18M20 20l12.7 12.7M20 20v18M20 20L7.3 32.7M20 20H2M20 20L7.3 7.3"
        stroke={INK}
        strokeWidth={2.6}
        opacity={0.16}
      />
    ),
  },
  'first-pull-up': {
    colours: ['#f87171', '#991b1b'],
    // A dead hang: a wide grip on the bar, the head between the arms.
    glyph: {
      d: 'M2 4H22M4.4 4L9.3 10.9Q10.2 12.3 12 12.3Q13.8 12.3 14.7 10.9L19.6 4M11.1 7.5a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0M12 12.3V16.8M10.5 21.6L12 16.8L13.5 21.6',
    },
    level: 1,
    // The rig the bar spans.
    scene: (
      <path d="M8.2 40V13.9h23.6V40" fill="none" stroke="#000000" strokeWidth={2.4} opacity={0.3} />
    ),
  },
  'bodyweight-bar': {
    colours: ['#818cf8', '#312e81'],
    // A loaded bar.
    glyph: { d: 'M1.5 12h21M5 7v10M19 7v10M7.6 8.8v6.4M16.4 8.8v6.4' },
    level: 2,
    // The scales it matches.
    scene: (
      <>
        <rect x={12.6} y={25.4} width={14.8} height={6} rx={1.6} fill="#000000" opacity={0.32} />
        <path
          d="M17.2 30a2.8 2.8 0 0 1 5.6 0M20 30l1.5-1.9"
          fill="none"
          stroke={INK}
          strokeWidth={0.8}
          strokeLinecap="round"
          opacity={0.85}
        />
      </>
    ),
  },
  'first-5k': {
    colours: ['#a3e635', '#3f6212'],
    glyph: { text: '5K' },
    level: 1,
    scene: road(dashes(27.4)),
  },
  'first-10k': {
    colours: ['#2dd4bf', '#0f766e'],
    glyph: { text: '10K' },
    level: 2,
    scene: road(
      <>
        {dashes(27.4)}
        <path d="M0 24.6h40M0 30.2h40" stroke={INK} strokeWidth={0.7} opacity={0.75} />
      </>,
    ),
  },
  'first-half': {
    colours: ['#fb923c', '#9a3412'],
    glyph: { text: '21K' },
    level: 3,
    scene: road(<g fill={INK}>{chequers}</g>),
  },
  // The first workout together is plain; 25 and 150 of them step up to silver and gold.
  'trained-together': { ...TOGETHER, level: 1 },
  'trained-together-25': { ...TOGETHER, level: 2, scene: TWO_HALVES },
  'trained-together-150': { ...TOGETHER, level: 3, scene: TWO_HALVES },
  // With the same friend: bronze at ten workouts, silver at fifty, gold at a hundred.
  'gym-buddies-10': { ...BUDDIES, level: 1 },
  'gym-buddies-50': { ...BUDDIES, level: 2 },
  'gym-buddies-100': { ...BUDDIES, level: 3 },
  'one-year-strong': {
    colours: ['#facc15', '#a16207'],
    // A calendar page on day one.
    glyph: { d: 'M4 6h16v14H4zM4 10h16M8.5 4v4M15.5 4v4M11 13.7l1.6-1.2v5.3' },
    level: 2,
    scene: YEAR_RING,
  },
  // Bronze, silver and gold: each tier of a challenge is its own badge.
  'there-and-back': { ...THERE_AND_BACK, level: 1 },
  'there-and-back-2': { ...THERE_AND_BACK, level: 2 },
  'there-and-back-3': { ...THERE_AND_BACK, level: 3 },
  'long-way-up': { ...LONG_WAY_UP, level: 1 },
  'long-way-up-2': { ...LONG_WAY_UP, level: 2 },
  'long-way-up-3': { ...LONG_WAY_UP, level: 3 },
};
const UNKNOWN: Look = { colours: ['#94a3b8', '#334155'], glyph: { d: STAR }, level: 1 };

/** A badge's metal, 1 bronze to 3 gold: how hard it is to earn, and how grand it looks. */
export function badgeLevel(key: string): Level {
  return (LOOKS[key] ?? UNKNOWN).level;
}

/** Light and dark of each level's metal: bronze, silver, gold. */
const METALS: Record<Level, [string, string]> = {
  1: ['#f6d2ad', '#8c4a1c'],
  2: ['#ffffff', '#7d8a99'],
  3: ['#fff7d6', '#b98a1c'],
};
const OUTLINE = '#0b0d11';

const SHAPES = {
  first: {
    rim: 'M20 1 37.3 11v18L20 39 2.7 29V11z',
    face: 'M20 3.9 34.8 12.4v15.2L20 36.1 5.2 27.6V12.4z',
    glyphAt: [11, 11],
  },
  challenge: {
    rim: 'M2.8 2h34.4v22L20 39.5 2.8 24z',
    face: 'M5.3 4.5h29.4v18.4L20 36.2 5.3 22.9z',
    glyphAt: [11, 8.5],
  },
} as const;

/** The middle of the 52-unit box. */
const C = 26;
const round = (value: number) => Math.round(value * 100) / 100;
/** A point `r` from the middle, `deg` clockwise from the top. */
const at = (r: number, deg: number) => {
  const angle = (deg * Math.PI) / 180;
  return `${round(C + r * Math.sin(angle))} ${round(C - r * Math.cos(angle))}`;
};

/** Silver wings on the right: two feathers swept upwards. The left side mirrors them. */
const WINGS = [70, 95]
  .map(
    (deg) =>
      `M${at(16, deg - 9)}Q${at(22, deg - 12)} ${at(25.4, deg - 17)}Q${at(22.5, deg + 3)} ${at(16, deg + 9)}Z`,
  )
  .join('');

/** A laurel branch up the right side: a stem with leaves pointing up and out. */
const LAUREL_STEM = `M${at(20.8, 138)}A20.8 20.8 0 0 0 ${at(20.8, 48)}`;
const LAUREL_LEAVES = [132, 112, 92, 72, 53]
  .map(
    (deg) =>
      `M${at(20.6, deg)}Q${at(25, deg + 3)} ${at(25.5, deg - 13)}Q${at(21.4, deg - 11)} ${at(20.6, deg)}Z`,
  )
  .join('');

/** A ribbon tail hanging behind the lower left; the right one mirrors it. */
const RIBBON = 'M19.4 37.6 14 50.4l3.6-1.7 2.8 2.9L25.2 40z';

const CROWN_STAR = (() => {
  const points = Array.from({ length: 10 }, (_, index) => {
    const r = index % 2 === 0 ? 4.7 : 2;
    const angle = (index * 36 * Math.PI) / 180;
    return `${round(C + r * Math.sin(angle))} ${round(5.3 - r * Math.cos(angle))}`;
  });
  return `M${points.join('L')}Z`;
})();
const STUD = 'M26 2.2 29.2 5.8 26 9.4 22.8 5.8z';
const sparkle = (x: number, y: number, size: number) =>
  `M${x} ${y - size}Q${x} ${y} ${x + size} ${y}Q${x} ${y} ${x} ${y + size}Q${x} ${y} ${x - size} ${y}Q${x} ${y} ${x} ${y - size}Z`;

export function ProfileBadge({
  badge,
  locked = false,
  className = '',
}: {
  badge: { key: string; kind: string };
  /** Dims the badge: it is listed but not earned yet. */
  locked?: boolean;
  className?: string;
}) {
  const id = `bd${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const look = LOOKS[badge.key] ?? UNKNOWN;
  const { level } = look;
  const shape = SHAPES[badge.kind === 'challenge' ? 'challenge' : 'first'];
  const [x, y] = shape.glyphAt;
  const [light, dark] = METALS[level];
  const metal = `url(#${id}rim)`;
  const mirrored = (art: ReactNode) => (
    <>
      <g>{art}</g>
      <g transform="matrix(-1 0 0 1 52 0)">{art}</g>
    </>
  );
  return (
    <svg
      className={`badge-medal${locked ? ' is-locked' : ''} ${className}`.trim()}
      viewBox="0 0 52 52"
      data-level={level}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id={`${id}rim`}
          gradientUnits="userSpaceOnUse"
          x1={8}
          y1={4}
          x2={40}
          y2={50}
        >
          <stop offset="0" stopColor={light} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <linearGradient id={`${id}face`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={look.colours[0]} />
          <stop offset="1" stopColor={look.colours[1]} />
        </linearGradient>
        <clipPath id={`${id}clip`}>
          <path d={shape.face} />
        </clipPath>
        {level === 3 && (
          <radialGradient id={`${id}glow`}>
            <stop offset="0.45" stopColor={look.colours[0]} stopOpacity={0.6} />
            <stop offset="1" stopColor={look.colours[0]} stopOpacity={0} />
          </radialGradient>
        )}
      </defs>
      {level === 3 && (
        <>
          <circle className="badge-medal-glow" cx={C} cy={C} r={26} fill={`url(#${id}glow)`} />
          {mirrored(
            <path
              className="badge-medal-ribbon"
              d={RIBBON}
              fill={look.colours[1]}
              stroke={OUTLINE}
              strokeWidth={0.5}
              strokeLinejoin="round"
            />,
          )}
          {mirrored(
            <g className="badge-medal-laurel">
              <path
                className="badge-medal-trim-line"
                d={LAUREL_STEM}
                fill="none"
                stroke={dark}
                strokeWidth={0.9}
              />
              <path
                className="badge-medal-trim"
                d={LAUREL_LEAVES}
                fill={metal}
                stroke={OUTLINE}
                strokeWidth={0.45}
                strokeLinejoin="round"
              />
            </g>,
          )}
        </>
      )}
      {level === 2 &&
        mirrored(
          <path
            className="badge-medal-trim badge-medal-wings"
            d={WINGS}
            fill={metal}
            stroke={OUTLINE}
            strokeWidth={0.45}
            strokeLinejoin="round"
          />,
        )}
      <g transform="translate(6 6)">
        <path className="badge-medal-rim" d={shape.rim} fill={metal} />
        <path className="badge-medal-face" d={shape.face} fill={`url(#${id}face)`} />
        {look.scene && (
          <g className="badge-medal-scene" clipPath={`url(#${id}clip)`}>
            {look.scene}
          </g>
        )}
        {level >= 2 && (
          <path
            className="badge-medal-bevel"
            d={shape.face}
            transform="translate(20 20) scale(0.87) translate(-20 -20)"
            fill="none"
            stroke={INK}
            strokeOpacity={0.4}
            strokeWidth={0.9}
          />
        )}
        {'d' in look.glyph ? (
          <path
            className="badge-medal-glyph"
            d={look.glyph.d}
            transform={`translate(${x} ${y}) scale(0.75)`}
            fill="none"
            stroke={INK}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <text
            className="badge-medal-glyph"
            x={20}
            y={look.scene ? 16.6 : y + 9}
            textAnchor="middle"
            dominantBaseline="central"
            fill={INK}
            fontSize={look.glyph.text.length > 2 ? 9.5 : 11}
            fontWeight={800}
            fontFamily="inherit"
          >
            {look.glyph.text}
          </text>
        )}
      </g>
      {level === 2 && (
        <path
          className="badge-medal-trim"
          d={STUD}
          fill={metal}
          stroke={OUTLINE}
          strokeWidth={0.45}
          strokeLinejoin="round"
        />
      )}
      {level === 3 && (
        <>
          <path
            className="badge-medal-trim"
            d={CROWN_STAR}
            fill={metal}
            stroke={OUTLINE}
            strokeWidth={0.45}
            strokeLinejoin="round"
          />
          <path
            className="badge-medal-sparkle"
            d={sparkle(6.2, 12, 2.4) + sparkle(46.4, 39.6, 1.9)}
            fill={INK}
          />
        </>
      )}
    </svg>
  );
}
