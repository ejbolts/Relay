import { build, type Rollup } from 'vite';
import { beforeAll, expect, it } from 'vitest';

let css = '';

beforeAll(async () => {
  const { output } = (await build({
    configFile: false,
    logLevel: 'silent',
    publicDir: false,
    build: { write: false, rollupOptions: { input: 'src/profileBorders.css' } },
  })) as Rollup.RollupOutput;
  const sheet = output.find((file) => file.fileName.endsWith('.css'));
  css = sheet?.type === 'asset' ? String(sheet.source) : '';
}, 60_000);

/** The body of the block that starts with `header`, up to its matching brace. */
function block(header: string) {
  expect(css).toContain(`${header}{`);
  const start = css.indexOf(`${header}{`) + header.length + 1;
  let depth = 1;
  let end = start;
  while (depth > 0 && end < css.length) {
    if (css[end] === '{') depth += 1;
    if (css[end] === '}') depth -= 1;
    end += 1;
  }
  return css.slice(start, end - 1);
}

it('fades a border without moving it when the device asks for less motion', () => {
  const reduced = block('@media(prefers-reduced-motion:reduce)');
  const animations = [...reduced.matchAll(/animation:([\w-]+)([^;}]*)/g)];
  expect(animations.length).toBeGreaterThan(0);
  for (const [, name, timing] of animations) {
    expect(timing).toContain('infinite');
    // pulse.css stops every animation with !important, so one without it would never run.
    expect(timing).toContain('!important');
    const frames = block(`@keyframes ${name}`);
    expect(frames).toContain('opacity');
    expect(frames).not.toMatch(/transform|rotate|scale|translate/);
  }
  for (const layer of ['aura', 'flare', 'embers', 'sparks', 'lights']) {
    expect(reduced).toContain(`.profile-border-${layer}`);
  }
});
