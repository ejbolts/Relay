import { build, type Rollup } from 'vite';
import { beforeAll, expect, it } from 'vitest';

let css = '';

beforeAll(async () => {
  const { output } = (await build({
    configFile: false,
    logLevel: 'silent',
    publicDir: false,
    build: { write: false, rollupOptions: { input: 'src/exerciseReorder.css' } },
  })) as Rollup.RollupOutput;
  const sheet = output.find((file) => file.fileName.endsWith('.css'));
  css = sheet?.type === 'asset' ? String(sheet.source) : '';
}, 60_000);

/** The value a rule gives a property, or an empty string without one. */
function value(selector: string, property: string, sheet = css): string {
  const start = sheet.indexOf(`${selector}{`) + selector.length + 1;
  expect(start).toBeGreaterThan(selector.length);
  const declarations = sheet.slice(start, sheet.indexOf('}', start)).split(';');
  return (
    declarations
      .map((declaration) => declaration.split(/:(.*)/))
      .find(([name]) => name === property)?.[1] ?? ''
  );
}

const number = (...from: Parameters<typeof value>) => parseFloat(value(...from));

it("keeps the list to the sheet's width, so a long name can't push the handles off screen", () => {
  expect(value('.exercise-reorder-list', 'grid-template-columns')).toBe('minmax(0,1fr)');
  expect(value('.exercise-reorder-name', 'min-width')).toBe('0');
});

it('wraps a long name without making its row higher than the others', () => {
  // A drag counts places in rows of one height.
  expect(value('.exercise-reorder-name', 'white-space')).toBe('');
  const line =
    number('.exercise-reorder-name', 'font-size') * number('.exercise-reorder-name', 'line-height');
  const largeText = css.slice(css.indexOf('@container'));
  for (const [sheet, lines] of [
    [css, 2],
    [largeText, 3],
  ] as const) {
    expect(number('.exercise-reorder-name', '-webkit-line-clamp', sheet)).toBe(lines);
    expect(lines * line).toBeLessThanOrEqual(number('.exercise-reorder-row', 'min-height', sheet));
  }
});
