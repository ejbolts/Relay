import { build, type Rollup } from 'vite';
import { beforeAll, expect, it } from 'vitest';

let css = '';

beforeAll(async () => {
  const { output } = (await build({
    configFile: false,
    logLevel: 'silent',
    publicDir: false,
    build: {
      write: false,
      rollupOptions: { input: ['src/socialFeed.css', 'src/trainTogether.css'] },
    },
  })) as Rollup.RollupOutput;
  css = output
    .flatMap((file) =>
      file.type === 'asset' && file.fileName.endsWith('.css') ? [String(file.source)] : [],
    )
    .join('');
}, 60_000);

/** The grid row the feed gives to the part a selector ends in, or null without a rule for it. */
function rowOf(selector: string): number | null {
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const row = body.match(/(?:^|;)grid-(?:area|row):(\d+)/)?.[1];
    if (row && selectors.split(',').includes(selector)) return Number(row);
  }
  return null;
}

// From top to bottom, with the selector that places each on an ordinary card.
const parts = [
  { part: '.feed-stats', rule: '.feed-stats' },
  { part: '.workout-photos', rule: '.feed-card .workout-photos' },
  { part: '.workout-photo-error', rule: '.feed-card .workout-photo-error' },
  { part: '.feed-exercises', rule: '.feed-exercises' },
  { part: '.workout-discussion-thread', rule: '.feed-card .workout-discussion-thread' },
];

it('gives every part of a feed card a row of its own', () => {
  expect(parts.map(({ rule }) => rowOf(rule))).toEqual([2, 3, 4, 5, 6]);
});

it('moves every part a row down on a card with training partners, so none covers another', () => {
  expect(rowOf('.tt-with-faces')).toBe(2);
  const shared = parts.map(({ part }) => rowOf(`.feed-card>article:has(.tt-with-faces) ${part}`));
  expect(shared).toEqual([3, 4, 5, 6, 7]);
});
