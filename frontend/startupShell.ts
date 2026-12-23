import postcss, { type Container } from 'postcss';
import { build, type Plugin, type Rollup } from 'vite';

/**
 * Lets the page draw the loading outline as soon as it arrives, rather than after the app's script
 * and stylesheet have downloaded (seconds on a first visit over a slow connection):
 *
 * - The outline's markup goes into `#root`. React replaces it with the same outline when it starts.
 * - The stylesheet's rules for that markup are copied into the page.
 * - A small script puts this device's saved look on the page before it draws, so the outline has
 *   the right colours from the first frame. On a first visit it also asks who is signed in, and
 *   starts the signed-in app's download once the server has said (`startupSession.ts`).
 * - The stylesheet's link moves below the outline, so the outline can draw while it downloads. The
 *   app's script still waits for the whole stylesheet before it runs. (Safari draws nothing while a
 *   stylesheet is loading, so there the outline shows once the stylesheet is in rather than once the
 *   script has run.)
 *
 * Builds only: the development server serves index.html as it is.
 */
export function startupShellPlugin(): Plugin {
  let root: string | undefined;
  let script: Promise<string> | undefined;
  return {
    name: 'startup-shell',
    apply: 'build',
    configResolved(config) {
      root = config.root;
    },
    buildStart() {
      script = buildStartupScript(root);
      // Reported where it is awaited.
      script.catch(() => undefined);
    },
    transformIndexHtml: {
      order: 'post',
      async handler(html, { bundle }) {
        if (!bundle || !script) return html;
        return startupShellHtml(html, bundle, await script);
      },
    },
  };
}

const kpi =
  '<div class="pulse-kpi"><span class="skeleton-block skeleton-label"></span><span class="skeleton-block skeleton-value"></span></div>';

/** What `AuthLoading` draws (startupShell.test.tsx checks that the two match). */
export const STARTUP_OUTLINE_HTML = [
  '<div class="tracker-app"><main class="tracker-content">',
  '<section class="today-screen content-page today-loading-skeleton" role="status" aria-live="polite" aria-busy="true">',
  '<p class="sr-only">Loading your training summary</p>',
  '<div class="page-header" aria-hidden="true"><div><span class="skeleton-block skeleton-eyebrow"></span><span class="skeleton-block skeleton-title"></span></div></div>',
  '<div class="pulse-card skeleton-card skeleton-card-tall" aria-hidden="true"></div>',
  `<div class="pulse-kpis" aria-hidden="true">${kpi}${kpi}${kpi}</div>`,
  '<div class="pulse-card skeleton-card" aria-hidden="true"></div>',
  '</section></main></div>',
].join('');

const EMPTY_ROOT = '<div id="root"></div>';

/** The built index.html with the outline, its rules and the appearance script in place. */
export function startupShellHtml(
  html: string,
  bundle: Rollup.OutputBundle,
  script: string,
): string {
  const links = [...html.matchAll(/<link rel="stylesheet"[^>]*href="\/([^"]+)"[^>]*>\s*/g)];
  if (links.length !== 1) {
    throw new Error(`startup-shell: expected one stylesheet in index.html, found ${links.length}`);
  }
  const [link, fileName] = links[0];
  const stylesheet = bundle[fileName];
  if (stylesheet?.type !== 'asset' || typeof stylesheet.source !== 'string') {
    throw new Error(`startup-shell: ${fileName} is not a stylesheet in this build`);
  }
  // A screen's own stylesheet, loaded later, would be added above this one (now at the end of the
  // page) and change which rules win. appStyles.ts imports every stylesheet so there is only one.
  const stylesheets = Object.keys(bundle).filter((name) => name.endsWith('.css'));
  if (stylesheets.length !== 1) {
    throw new Error(
      `startup-shell: expected one stylesheet in the build, found ${stylesheets.join(', ')}. Import it from appStyles.ts.`,
    );
  }
  const styles = criticalCss(stylesheet.source, STARTUP_OUTLINE_HTML);
  if (!styles.includes('.today-loading-skeleton')) {
    throw new Error('startup-shell: the stylesheet has no rules for the loading outline');
  }
  if (/<\/(script|style)/i.test(script + styles)) {
    throw new Error('startup-shell: the script or styles would end their tag early');
  }
  if (!html.includes(EMPTY_ROOT) || !html.includes('</head>')) {
    throw new Error('startup-shell: index.html needs an empty #root and a </head>');
  }
  const appFiles = signedInAppFiles(bundle).join(' ');
  // Functions, so `$` in the script or styles is never read as a replacement pattern.
  return html
    .replace(link, () => '')
    .replace(
      '</head>',
      () =>
        `<script data-app-files="${appFiles}">${script}</script>\n<style>${styles}</style>\n</head>`,
    )
    .replace(EMPTY_ROOT, () => `<div id="root">${STARTUP_OUTLINE_HTML}</div>\n${link.trim()}`);
}

/** The signed-in app's file and what it imports, less what the page's own script brings. */
export function signedInAppFiles(bundle: Rollup.OutputBundle): string[] {
  const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
  const withImports = (chunk: Rollup.OutputChunk, found = new Set<string>()) => {
    if (found.has(chunk.fileName)) return found;
    found.add(chunk.fileName);
    for (const name of chunk.imports) {
      const imported = bundle[name];
      if (imported?.type === 'chunk') withImports(imported, found);
    }
    return found;
  };
  const entry = chunks.find((chunk) => chunk.isEntry);
  const app = chunks.find((chunk) =>
    chunk.moduleIds.some((id) => id.replaceAll('\\', '/').endsWith(SIGNED_IN_APP)),
  );
  if (!entry || !app) throw new Error(`startup-shell: ${SIGNED_IN_APP} is not in this build`);
  const loaded = withImports(entry);
  return [...withImports(app)].filter((name) => !loaded.has(name)).map((name) => `/${name}`);
}

const SIGNED_IN_APP = '/src/App.tsx';

/**
 * The rules in `css` that could apply to `markup`, inside their media and support queries, with the
 * animations they run. Generous: a selector is left out only when it names a tag, class or id that
 * the markup doesn't have (or isn't `html`, `body` or `#root`). Copies come before the full
 * stylesheet and match its order, so the full stylesheet decides every value once it is in.
 */
export function criticalCss(css: string, markup: string): string {
  const classes = new Set(
    [...markup.matchAll(/class="([^"]*)"/g)].flatMap((match) => match[1].split(/\s+/)),
  );
  const ids = new Set(['root', ...[...markup.matchAll(/id="([^"]*)"/g)].map((match) => match[1])]);
  const tags = new Set([
    'html',
    'body',
    ...[...markup.matchAll(/<([a-z][a-z0-9]*)/g)].map((match) => match[1]),
  ]);

  const compoundMayMatch = (compound: string) => {
    const tag = /^[a-z][a-z0-9-]*/i.exec(compound)?.[0].toLowerCase();
    if (tag && !tags.has(tag)) return false;
    for (const [, name] of compound.matchAll(/\.([\w-]+)/g)) if (!classes.has(name)) return false;
    for (const [, name] of compound.matchAll(/#([\w-]+)/g)) if (!ids.has(name)) return false;
    return true;
  };
  const selectorMayMatch = (selector: string) => {
    let simple = selector.replace(/:root\b/g, 'html');
    // Pseudo-classes, pseudo-elements and attributes can't rule a match out here: drop them.
    for (let depth = 0; depth < 4; depth++) simple = simple.replace(/:{1,2}[\w-]+\([^()]*\)/g, '');
    simple = simple.replace(/\[[^\]]*\]/g, '').replace(/:{1,2}[\w-]+/g, '');
    return simple
      .split(/\s*[>+~]\s*|\s+/)
      .filter(Boolean)
      .every(compoundMayMatch);
  };

  const animations = new Set<string>();
  const copyMatching = (from: Container, to: Container) => {
    from.each((node) => {
      if (node.type === 'rule') {
        if (!node.selectors.some(selectorMayMatch)) return;
        to.append(node.clone());
        node.walkDecls(/^animation(-name)?$/, (declaration) => {
          for (const word of declaration.value.split(/[\s,]+/)) animations.add(word);
        });
      } else if (node.type === 'atrule') {
        if (node.name === 'property' || (node.name === 'layer' && !node.nodes)) {
          to.append(node.clone());
        } else if (GROUPING_RULES.has(node.name) && node.nodes) {
          const group = node.clone({ nodes: [] });
          copyMatching(node, group);
          if (group.nodes?.length) to.append(group);
        }
      }
    });
  };

  const stylesheet = postcss.parse(css);
  const kept = postcss.root();
  copyMatching(stylesheet, kept);
  stylesheet.walkAtRules('keyframes', (keyframes) => {
    if (animations.has(keyframes.params)) kept.append(keyframes.clone());
  });
  return kept.toString();
}

const GROUPING_RULES = new Set(['media', 'supports', 'layer', 'container']);

const STARTUP_SCRIPT_ENTRY = 'src/startupScript.ts';

/** `startupScript.ts` and what it imports, as one script for the page to run inline. */
export async function buildStartupScript(root?: string): Promise<string> {
  const result = await build({
    configFile: false,
    root,
    logLevel: 'silent',
    publicDir: false,
    build: {
      write: false,
      modulePreload: false,
      reportCompressedSize: false,
      rollupOptions: { input: STARTUP_SCRIPT_ENTRY, output: { format: 'iife' } },
    },
  });
  const outputs = (Array.isArray(result) ? result : [result]).flatMap((entry) =>
    'output' in entry ? entry.output : [],
  );
  const [script] = outputs;
  if (outputs.length !== 1 || script.type !== 'chunk') {
    throw new Error(`startup-shell: ${STARTUP_SCRIPT_ENTRY} must build to a single script`);
  }
  return script.code.trim();
}
