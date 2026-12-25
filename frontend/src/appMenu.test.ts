import postcss, { type Rule } from 'postcss';
import { build, type Rollup } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>('./*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** The menus of the family, each by the class that says where it opens. */
const MENUS = [
  'movement-overflow-menu',
  'live-workout-menu',
  'set-type-menu',
  'body-history-actions',
  'exercise-options-menu',
  'workout-share-options',
  'profile-follow-menu',
];
/** What the shared sheet decides, so that no menu drifts away from the others again. */
const LOOK =
  /^(background|border|border-(radius|color|width|style)|box-shadow|padding|animation|font-size|min-height)$/;

/** Every rule of the app, in the order it loads them. */
const rules: Rule[] = [];
beforeAll(async () => {
  const { output } = (await build({
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    build: { write: false, minify: false, rollupOptions: { input: 'src/appStyles.ts' } },
  })) as Rollup.RollupOutput;
  const sheet = output.find((file) => file.fileName.endsWith('.css'));
  if (sheet?.type !== 'asset') throw new Error('No stylesheet was built');
  postcss.parse(String(sheet.source)).walkRules((rule) => void rules.push(rule));
  expect(rules.length).toBeGreaterThan(1000);
}, 60_000);

function declared(rule: Rule | undefined): Record<string, string> {
  const values: Record<string, string> = {};
  rule?.walkDecls((declaration) => {
    values[declaration.prop] = declaration.value;
  });
  return values;
}

describe('the menus that open from a button', () => {
  it('all take the shared look', () => {
    const classes = Object.entries(sources)
      .filter(([file]) => !file.endsWith('.test.tsx'))
      .flatMap(([, source]) => [...source.matchAll(/className="([^"]*)"/g)].map(([, name]) => name))
      .map((name) => name.split(' '));
    for (const menu of MENUS) {
      const uses = classes.filter((names) => names.includes(menu));
      expect(uses, menu).not.toEqual([]);
      expect(
        uses.filter((names) => !names.includes('app-menu')),
        menu,
      ).toEqual([]);
    }
  });

  it('have rows a thumb can hit', () => {
    const row = rules.find(
      (rule) => rule.selector === '.app-menu button:where(:not(.pulse-button))',
    );
    // 2.75rem is 44px, and grows with the text.
    expect(declared(row)['min-height']).toBe('2.75rem');
  });

  it('keep only their place and width for themselves', () => {
    // Matches the menu and its items, not what stands inside an item, such as a set type's letter.
    const own = MENUS.map((menu) => new RegExp(`\\.${menu}( button[^ ]*)?$`));
    const placed = rules.filter((rule) =>
      rule.selectors.some((selector) => own.some((menu) => menu.test(selector))),
    );
    expect(placed.length).toBeGreaterThanOrEqual(MENUS.length);
    expect(
      placed.flatMap((rule) =>
        Object.keys(declared(rule))
          .filter((property) => LOOK.test(property))
          .map((property) => `${rule.selector} sets ${property}`),
      ),
    ).toEqual([]);
  });

  it('mark what removes something in red, with a line above it', () => {
    const danger = rules.find((rule) => rule.selectors.includes('.app-menu .is-danger'));
    expect(declared(danger).color).toBe('var(--p-danger)');
    for (const [file, label] of [
      ['WorkoutLoggerScreen', 'Remove exercise'],
      ['RoutineMovementList', 'Remove exercise'],
      ['BodyHistoryRowMenu', 'label="Delete"'],
      ['SharedProfiles', 'Block\n'],
    ])
      expect(sources[`./${file}.tsx`], file).toMatch(
        new RegExp(`(is-danger[\\s\\S]{0,700}${label}|${label}[\\s\\S]{0,120}is-danger)`),
      );
  });
});
