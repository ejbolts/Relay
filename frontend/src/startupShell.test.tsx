import { renderToStaticMarkup } from 'react-dom/server';
import type { Rollup } from 'vite';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  buildStartupScript,
  criticalCss,
  signedInAppFiles,
  STARTUP_OUTLINE_HTML,
  startupShellHtml,
} from '../startupShell';
import { AuthLoading } from './AuthGate';
import { LAST_USER_KEY } from './deviceAccount';
import { applySavedAppearance } from './startupAppearance';

it('puts the same outline in the page as the app first draws', () => {
  expect(STARTUP_OUTLINE_HTML).toBe(renderToStaticMarkup(<AuthLoading />));
});

describe('criticalCss', () => {
  const markup = '<main class="shell"><span class="block wide"></span></main>';

  it('keeps the rules that could apply to the markup, in order, inside their queries', () => {
    const css = [
      ':root{--surface:#111}',
      'html[data-colour-mode=light]{--surface:#fff}',
      '*,:before{box-sizing:border-box}',
      '.shell{padding:1rem}',
      '.other{color:red}',
      'main.shell>.block:not(.hidden){display:block}',
      '.shell .missing{color:red}',
      'section.shell{color:red}',
      '#root{min-height:100%}',
      '#dialog{color:red}',
      '@media (min-width:600px){.block{width:50%}.other{width:1px}}',
      '@media print{.other{color:red}}',
      '@supports (display:grid){.wide::after{content:""}}',
      '.block{animation:shimmer 1s infinite}',
      '@keyframes shimmer{to{opacity:.5}}',
      '@keyframes unused{to{opacity:0}}',
      '@font-face{font-family:Inter;src:url(inter.woff2)}',
    ].join('');
    expect(criticalCss(css, markup)).toBe(
      [
        ':root{--surface:#111}',
        'html[data-colour-mode=light]{--surface:#fff}',
        '*,:before{box-sizing:border-box}',
        '.shell{padding:1rem}',
        'main.shell>.block:not(.hidden){display:block}',
        '#root{min-height:100%}',
        '@media (min-width:600px){.block{width:50%}}',
        '@supports (display:grid){.wide::after{content:""}}',
        '.block{animation:shimmer 1s infinite}',
        '@keyframes shimmer{to{opacity:.5}}',
      ].join(''),
    );
  });
});

describe('startupShellHtml', () => {
  const html = [
    '<!doctype html><html><head><title>Relay</title>',
    '<script type="module" crossorigin src="/assets/index-1.js"></script>',
    '<link rel="stylesheet" crossorigin href="/assets/index-2.css">',
    '</head><body><div id="root"></div></body></html>',
  ].join('\n');
  const chunk = (fileName: string, module: string, imports: string[] = [], isEntry = false) => ({
    [fileName]: {
      type: 'chunk',
      fileName,
      isEntry,
      imports,
      moduleIds: [`/relay/frontend/src/${module}`],
    },
  });
  const bundle = (source: string) =>
    ({
      'assets/index-2.css': { type: 'asset', fileName: 'assets/index-2.css', source },
      ...chunk('assets/index-1.js', 'main.tsx', ['assets/shared-3.js'], true),
      ...chunk('assets/shared-3.js', 'api.ts'),
      ...chunk('assets/App-4.js', 'App.tsx', ['assets/index-1.js', 'assets/Avatar-5.js']),
      ...chunk('assets/Avatar-5.js', 'ProfileAvatar.tsx', ['assets/shared-3.js']),
      ...chunk('assets/AuthScreen-6.js', 'AuthScreen.tsx'),
    }) as unknown as Rollup.OutputBundle;
  const css = '.today-loading-skeleton .skeleton-block{display:block}.unrelated{color:red}';

  it('adds the outline, its rules and the appearance script, and moves the stylesheet below the outline', () => {
    const page = startupShellHtml(html, bundle(css), 'run("$&")');
    expect(page).toBe(
      [
        '<!doctype html><html><head><title>Relay</title>',
        '<script type="module" crossorigin src="/assets/index-1.js"></script>',
        '<script data-app-files="/assets/App-4.js /assets/Avatar-5.js">run("$&")</script>',
        '<style>.today-loading-skeleton .skeleton-block{display:block}</style>',
        `</head><body><div id="root">${STARTUP_OUTLINE_HTML}</div>`,
        '<link rel="stylesheet" crossorigin href="/assets/index-2.css"></body></html>',
      ].join('\n'),
    );
  });

  it('names the signed-in app’s files that the page’s own script does not bring', () => {
    expect(signedInAppFiles(bundle(css))).toEqual(['/assets/App-4.js', '/assets/Avatar-5.js']);
    const without = bundle(css);
    delete without['assets/App-4.js'];
    expect(() => signedInAppFiles(without)).toThrow(/not in this build/);
  });

  it('stops the build when the stylesheet has nothing for the outline', () => {
    expect(() => startupShellHtml(html, bundle('.unrelated{color:red}'), '')).toThrow(
      /no rules for the loading outline/,
    );
  });

  it('stops the build when the page does not have exactly one stylesheet it knows', () => {
    expect(() => startupShellHtml(html.replace(/<link[^>]*>/, ''), bundle(css), '')).toThrow(
      /expected one stylesheet/,
    );
    expect(() => startupShellHtml(html, {} as Rollup.OutputBundle, '')).toThrow(
      /not a stylesheet in this build/,
    );
  });

  it('stops the build when a screen has a stylesheet of its own', () => {
    const twoStylesheets = {
      ...bundle(css),
      'assets/Screen-3.css': bundle(css)['assets/index-2.css'],
    };
    expect(() => startupShellHtml(html, twoStylesheets, '')).toThrow(/Import it from appStyles.ts/);
  });

  it('stops the build when the script would end its tag early', () => {
    expect(() => startupShellHtml(html, bundle(css), 'a="</script>"')).toThrow(/end their tag/);
  });
});

describe('the startup script', () => {
  let script: string;

  beforeAll(async () => {
    script = await buildStartupScript();
  }, 60_000);

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Just enough of a page for the appearance code, recording what it changes. */
  function fakePage(saved: Record<string, string>, systemDark: boolean | null) {
    const storage = new Map(Object.entries(saved));
    const localStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, String(value)),
      removeItem: (key: string) => void storage.delete(key),
    };
    const attributes = new Set<string>();
    const properties = new Map<string, string>();
    const root = {
      dataset: {} as Record<string, string>,
      style: { setProperty: (name: string, value: string) => void properties.set(name, value) },
      toggleAttribute: (name: string, on: boolean) =>
        void (on ? attributes.add(name) : attributes.delete(name)),
    };
    let themeColour = '#0b0d0f';
    const document = {
      documentElement: root,
      querySelector: (selector: string) =>
        selector === 'meta[name="theme-color"]'
          ? { setAttribute: (_: string, value: string) => void (themeColour = value) }
          : null,
    };
    const window = {
      localStorage,
      matchMedia:
        systemDark === null
          ? undefined
          : (query: string) => ({
              matches: query.includes('dark') === systemDark,
              addEventListener: () => undefined,
              removeEventListener: () => undefined,
            }),
    };
    const look = () => ({
      dataset: { ...root.dataset },
      attributes: [...attributes],
      properties: Object.fromEntries(properties),
      themeColour,
      storage: Object.fromEntries(storage),
    });
    return { document, localStorage, window, look };
  }

  const saved = {
    nothing: {},
    choices: {
      'gym-logger-appearance-reset': '4',
      'gym-logger-colour-mode': 'light',
      'gym-logger-colour-theme': 'emerald',
      'gym-logger-light-style': 'stained',
      'gym-logger-glass': 'off',
      'gym-logger-reduce-motion': 'reduced',
    },
    'choices from before the last reset': {
      'gym-logger-colour-mode': 'light',
      'gym-logger-colour-theme': 'plum',
    },
  };

  it.each(
    Object.keys(saved).flatMap((name) =>
      [true, false, null].map((systemDark) => [name as keyof typeof saved, systemDark] as const),
    ),
  )('applies the same look as the app with %s saved (system dark: %s)', (name, systemDark) => {
    const page = fakePage(saved[name], systemDark);
    new Function('document', 'localStorage', 'window', script)(
      page.document,
      page.localStorage,
      page.window,
    );

    const app = fakePage(saved[name], systemDark);
    vi.stubGlobal('document', app.document);
    vi.stubGlobal('localStorage', app.localStorage);
    vi.stubGlobal('window', app.window);
    applySavedAppearance();

    expect(page.look()).toEqual(app.look());
    expect(page.look().dataset.colourTheme).toBeTruthy();
  });

  it('asks who is signed in on a first visit, naming the files the page gave it', async () => {
    const page = { ...fakePage({}, true), fetch: vi.fn(async () => new Response('{}')) };
    const links: Array<{ href?: string }> = [];
    Object.assign(page.document, {
      currentScript: { dataset: { appFiles: '/assets/App-4.js /assets/Avatar-5.js' } },
      createElement: () => ({}),
      head: { append: (link: object) => void links.push(link) },
    });
    const run = () =>
      new Function('document', 'localStorage', 'window', 'fetch', script)(
        page.document,
        page.localStorage,
        page.window,
        page.fetch,
      );
    run();
    expect(page.fetch).toHaveBeenCalledWith('/api/auth/me', expect.anything());
    await vi.waitFor(() =>
      expect(links.map((link) => link.href)).toEqual(['/assets/App-4.js', '/assets/Avatar-5.js']),
    );

    page.localStorage.setItem(LAST_USER_KEY, JSON.stringify({ id: 'a', display_name: 'A' }));
    run();
    expect(page.fetch).toHaveBeenCalledOnce();
  });

  it('builds to a small script that runs on its own', () => {
    expect(script).not.toMatch(/\bimport\b|\bexport\b/);
    // It is in every page load: the release notes, for one, must stay out of it.
    expect(script.length).toBeLessThan(8000);
  });
});
