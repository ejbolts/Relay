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
function value(selector: string, property: string): string {
  const start = css.indexOf(`${selector}{`) + selector.length + 1;
  expect(start).toBeGreaterThan(selector.length);
  const declarations = css.slice(start, css.indexOf('}', start)).split(';');
  return (
    declarations
      .map((declaration) => declaration.split(/:(.*)/))
      .find(([name]) => name === property)?.[1] ?? ''
  );
}

it("keeps the list to the sheet's width, so a long name can't push the handles off screen", () => {
  expect(value('.exercise-reorder-list', 'grid-template-columns')).toBe('minmax(0,1fr)');
  expect(value('.exercise-reorder-name', 'min-width')).toBe('0');
});

it('gives a long name two lines without making its row higher than the others', () => {
  const name = (property: string) => value('.exercise-reorder-name', property);
  expect(name('white-space')).toBe('');
  expect(name('-webkit-line-clamp')).toBe('2');
  // A drag counts places in rows of one height, which the handle sets.
  const lines = 2 * parseFloat(name('font-size')) * parseFloat(name('line-height'));
  expect(lines).toBeLessThanOrEqual(
    parseFloat(value('.exercise-reorder-row>.exercise-reorder-handle', 'height')),
  );
});
