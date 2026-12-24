import postcss, { type Rule } from 'postcss';
import { build, type Rollup } from 'vite';
import { beforeAll, expect, it } from 'vitest';

/** The sheets of Home, the tab bar, Training and Social, which stay open for a whole workout. */
const SHEETS = ['homeLayout', 'profileBorders', 'pulse', 'sharing', 'styles'];
/** The browser repeats these without laying the page out or drawing it again. */
const CHEAP = ['opacity', 'rotate', 'scale', 'transform', 'translate'];
/** Seen only until a screen has loaded. */
const WHILE_LOADING = ['pulse-skeleton'];

const root = postcss.root();
const endless: { rule: Rule; animation: string }[] = [];

beforeAll(async () => {
  const { output } = (await build({
    configFile: false,
    logLevel: 'silent',
    publicDir: false,
    build: {
      write: false,
      rollupOptions: { input: SHEETS.map((sheet) => `src/${sheet}.css`) },
    },
  })) as Rollup.RollupOutput;
  for (const file of output)
    if (file.type === 'asset' && file.fileName.endsWith('.css'))
      root.append(postcss.parse(String(file.source)));
  root.walkDecls('animation', (declaration) => {
    // One declaration can list several animations.
    for (const animation of declaration.value.split(/,(?![^(]*\))/))
      if (/\binfinite\b/.test(animation))
        endless.push({ rule: declaration.parent as Rule, animation });
  });
}, 60_000);

function movedProperties(animation: string) {
  const properties = new Set<string>();
  root.walkAtRules('keyframes', (keyframes) => {
    if (animation.split(/\s+/).includes(keyframes.params))
      keyframes.walkDecls(({ prop }) => void properties.add(prop));
  });
  return [...properties];
}

it('repeats without end only what the browser can move without drawing the page again', () => {
  expect(endless.length).toBeGreaterThan(10);
  for (const { rule, animation } of endless) {
    if (WHILE_LOADING.some((name) => animation.includes(name))) continue;
    const moved = movedProperties(animation);
    expect(moved, `${rule.selector}: ${animation}`).not.toEqual([]);
    expect(
      moved.filter((property) => !CHEAP.includes(property)),
      `${rule.selector}: ${animation}`,
    ).toEqual([]);
  }
});

it('leaves nothing of a ring or dot behind when motion is reduced', () => {
  // The animation then ends at once, on the shape's own rule: a disc as large as its widest.
  const ripples = endless.filter(({ animation }) => /\bripple\b/.test(animation));
  expect(ripples).toHaveLength(3);
  for (const { rule } of ripples) {
    const opacity = rule.nodes.find((node) => node.type === 'decl' && node.prop === 'opacity');
    expect(opacity, rule.selector).toMatchObject({ value: '0' });
  }
});

it('stops the rings, dots, bell and borders of a screen the open workout covers', () => {
  const paused: string[] = [];
  root.walkDecls('animation-play-state', ({ value, parent }) => {
    const { selector } = parent as Rule;
    if (value === 'paused' && selector.includes('[inert]')) paused.push(selector);
  });
  const all = paused.join(' ');
  for (const loop of [
    '.outline-ripple',
    '.live-dot',
    '.presence-dot',
    '.friend-activity-kind',
    '.ringing-bell',
    '.profile-border-art',
  ])
    expect(all).toContain(loop);
  // Home is inert but in view while it is edited, or shows above a workout being dragged down.
  // Closing animations run on inert parts too.
  for (const selector of paused) {
    expect(selector).toContain(':not(.home-section-content)');
    expect(selector).toContain('body:not(.live-workout-sheet-dragging)');
    expect(selector).not.toMatch(/\*/);
  }
});
