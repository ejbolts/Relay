import postcss from 'postcss';
import type { Plugin, Rollup } from 'vite';

/**
 * Keep rules that could style the entry, sign-in or Home, in their original order. Keep whole selector
 * lists if any selector matches, and err on the side of keeping dynamic names and pseudo-classes.
 * The complete sheet still takes over, unchanged, before any other screen can render.
 */
export function homeStyles(css: string, code: string): string {
  const names = new Set(code.match(/[\w-]+/g));
  const prefixes = [...names].filter((name) => name.length > 1 && name.endsWith('-'));
  function mayMatch(selector: string) {
    if (selector.includes('\\')) return true;
    // A missing class inside :not(), :is() etc. cannot rule out the selector, but one outside
    // them can: every element the selector names must carry it.
    for (const [, name] of outsideParentheses(selector).matchAll(/\.([a-zA-Z_][\w-]*)/g)) {
      if (!names.has(name) && !prefixes.some((prefix) => name.startsWith(prefix))) return false;
    }
    return true;
  }
  const root = postcss.parse(css);
  root.walkRules((rule) => {
    if (!rule.selectors.some(mayMatch)) rule.remove();
  });
  root.walkAtRules((rule) => {
    if (rule.name === 'font-face' || rule.nodes?.length === 0) rule.remove();
  });
  // Animations of the rules that went. One the code names itself stays.
  const animated = new Set<string>();
  root.walkDecls(/^animation(-name)?$/, ({ value }) => {
    for (const word of value.split(/[\s,]+/)) animated.add(word);
  });
  root.walkAtRules('keyframes', (rule) => {
    if (!animated.has(rule.params) && !names.has(rule.params)) rule.remove();
  });
  return root.toString();
}

/** The selector without what its functional pseudo-classes, such as :not(.x), hold. */
function outsideParentheses(selector: string): string {
  let depth = 0;
  let outside = '';
  for (const character of selector) {
    if (character === '(') depth += 1;
    else if (character === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0) outside += character;
  }
  return outside;
}

/** Sign-in is lazy too, but must not wait for a signed-in app's worth of styles. */
function openingCode(bundle: Rollup.OutputBundle): string {
  const chunks = new Set<Rollup.OutputChunk>();
  function visit(chunk: Rollup.OutputChunk) {
    if (chunks.has(chunk)) return;
    chunks.add(chunk);
    for (const name of chunk.imports) {
      const dependency = bundle[name];
      if (dependency?.type === 'chunk') visit(dependency);
    }
  }
  for (const file of Object.values(bundle)) {
    if (
      file.type === 'chunk' &&
      (file.isEntry || file.moduleIds.some((id) => /\/src\/(App|AuthScreen)\.tsx$/.test(id)))
    )
      visit(file);
  }
  return [...chunks].map((chunk) => chunk.code).join('\n');
}

/**
 * Work on the final HTML, after Vite and the startup outline. A copy of Home's rules, in the page
 * itself, blocks the first render. The original, ordered appStyles.ts bundle stays in the offline
 * precache and loads after Home (or on demand for a deep link).
 */
export function homeStylesPlugin(): Plugin {
  return {
    name: 'home-styles',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset' || typeof page.source !== 'string') return;
      const match = /<link rel="stylesheet"[^>]*href="\/([^"]+)"[^>]*>/.exec(page.source);
      const full = match && bundle[match[1]];
      if (!match || full?.type !== 'asset' || typeof full.source !== 'string')
        this.error('home-styles: expected the appStyles.ts stylesheet in index.html');
      const source = homeStyles(full.source, openingCode(bundle));
      if (
        !['.next-session', '.today-loading-skeleton', '.auth-submit'].every((rule) =>
          source.includes(rule),
        )
      )
        this.error('home-styles: missing Home, sign-in or loading outline rules');
      if (/<\/style/i.test(source)) this.error('home-styles: the rules would end their <style>');
      // Vite writes the module script first, so on a first visit these bytes arrive while that
      // script is being asked for, rather than as a file of their own beside it.
      page.source = page.source.replace(
        match[0],
        () => `<style data-screen-styles="/${match[1]}">${source}</style>`,
      );
    },
  };
}
