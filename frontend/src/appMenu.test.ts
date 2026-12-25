import postcss, { type Rule } from 'postcss';
import { describe, expect, it } from 'vitest';

const styles = import.meta.glob<string>('./*.css', {
  query: '?raw',
  import: 'default',
  eager: true,
});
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
const LOOK = /^(background|border|border-(radius|color|width|style)|box-shadow|padding|animation)$/;

function rulesOf(sheet: string): Rule[] {
  const rules: Rule[] = [];
  postcss.parse(styles[`./${sheet}`]).walkRules((rule) => void rules.push(rule));
  return rules;
}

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

  it('have rows a thumb can hit, in every step of the menu', () => {
    const row = rulesOf('appMenu.css').find(
      (rule) => rule.selector === '.app-menu button:where(:not(.pulse-button))',
    );
    // 2.75rem is 44px, and grows with the text.
    expect(declared(row)['min-height']).toBe('2.75rem');
    const rowHeights = Object.keys(styles)
      .filter((file) => file !== './appMenu.css')
      .flatMap((file) => rulesOf(file.slice(2)))
      .filter((rule) =>
        rule.selectors.some((selector) =>
          MENUS.some((menu) => new RegExp(`\\.${menu}\\b.*button`).test(selector)),
        ),
      )
      .flatMap((rule) => Object.keys(declared(rule)))
      .filter((property) => /height$/.test(property));
    expect(rowHeights).toEqual([]);
  });

  it('keep only their place and width in their own stylesheets', () => {
    const own = Object.keys(styles)
      .filter((file) => file !== './appMenu.css')
      .flatMap((file) =>
        rulesOf(file.slice(2))
          .filter((rule) =>
            rule.selectors.some((selector) =>
              MENUS.some((menu) => new RegExp(`\\.${menu}( button)?$`).test(selector)),
            ),
          )
          .flatMap((rule) => Object.keys(declared(rule)))
          .filter((property) => LOOK.test(property))
          .map((property) => `${file}: ${property}`),
      );
    expect(own).toEqual([]);
  });

  it('mark what removes something in red, with a line above it', () => {
    const danger = rulesOf('appMenu.css').find((rule) => rule.selector.includes('.is-danger'));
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
