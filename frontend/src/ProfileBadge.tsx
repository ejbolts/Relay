import { useId } from 'react';
import './profileBadges.css';

/**
 * A badge's medallion. Its shape shows the kind (a hexagon for a first, a shield for a
 * challenge), and its colours and emblem are the badge's own. A key this build has never seen
 * still draws, with a plain star, so a newer server's badges are not blank.
 */

interface Look {
  /** Top and bottom of the face's gradient. */
  colours: [string, string];
  /** A stroked path in a 24-unit box, or short text such as a distance. */
  glyph: { d: string } | { text: string };
}

const STAR = 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z';

const LOOKS: Record<string, Look> = {
  'first-pr': { colours: ['#c084fc', '#6d28d9'], glyph: { d: STAR } },
  'first-5k': { colours: ['#a3e635', '#3f6212'], glyph: { text: '5K' } },
  'first-10k': { colours: ['#2dd4bf', '#0f766e'], glyph: { text: '10K' } },
  'first-half': { colours: ['#fb923c', '#9a3412'], glyph: { text: '21K' } },
  'trained-together': {
    colours: ['#f472b6', '#9d174d'],
    glyph: {
      d: 'M8.5 6.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 1 0 0-5.6M16 7.7a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 1 0 0-4.6M3.5 19c.6-3 2.4-4.5 5-4.5s4.4 1.5 5 4.5M15 14.6c2.6-.3 4.6 1.2 5.2 4.2',
    },
  },
  'there-and-back': { colours: ['#60a5fa', '#1d4ed8'], glyph: { d: 'M5 9h13l-3-3M19 15H6l3 3' } },
  'long-way-up': { colours: ['#34d399', '#047857'], glyph: { d: 'M3 19l6-10 3.5 5L15 10l6 9z' } },
};
const UNKNOWN: Look = { colours: ['#94a3b8', '#334155'], glyph: { d: STAR } };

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

export function ProfileBadge({
  badge,
  locked = false,
  className = '',
}: {
  badge: { key: string; kind: string };
  locked?: boolean;
  className?: string;
}) {
  const id = `bd${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const look = LOOKS[badge.key] ?? UNKNOWN;
  const shape = SHAPES[badge.kind === 'challenge' ? 'challenge' : 'first'];
  const [x, y] = shape.glyphAt;
  const ink = locked ? '#4b5263' : '#ffffff';
  return (
    <svg
      className={`badge-medal${locked ? ' is-locked' : ''} ${className}`.trim()}
      viewBox="0 0 40 40"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}rim`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor={locked ? '#353a47' : '#fff7d6'} />
          <stop offset="1" stopColor={locked ? '#23262f' : '#b98a1c'} />
        </linearGradient>
        <linearGradient id={`${id}face`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={locked ? '#1d2028' : look.colours[0]} />
          <stop offset="1" stopColor={locked ? '#15171d' : look.colours[1]} />
        </linearGradient>
      </defs>
      <path className="badge-medal-rim" d={shape.rim} fill={`url(#${id}rim)`} />
      <path className="badge-medal-face" d={shape.face} fill={`url(#${id}face)`} />
      {'d' in look.glyph ? (
        <path
          className="badge-medal-glyph"
          d={look.glyph.d}
          transform={`translate(${x} ${y}) scale(0.75)`}
          fill="none"
          stroke={ink}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <text
          className="badge-medal-glyph"
          x={20}
          y={y + 9}
          textAnchor="middle"
          dominantBaseline="central"
          fill={ink}
          fontSize={look.glyph.text.length > 2 ? 9.5 : 11}
          fontWeight={800}
          fontFamily="inherit"
        >
          {look.glyph.text}
        </text>
      )}
    </svg>
  );
}
