// Builds the app for the preview: its own source, unchanged, with relative paths, few files and
// the stand-in for the server started before it. See README.md.
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { releaseNotesPlugin, showSplashFirst } from '../frontend/vite.config';

const here = dirname(fileURLToPath(import.meta.url));
const frontend = resolve(here, '../frontend');
const out = resolve(here, process.env.PREVIEW_OUT ?? 'dist');

/** Files of `frontend/public` the app asks for by address. The release videos stay out. */
const PUBLIC_FILES = [
  'relay-logo.png',
  'favicon.png',
  'icon-192.png',
  'apple-touch-icon.png',
  'badge.png',
  'import-apps/hevy.png',
  'import-apps/strengthlevel.png',
  'import-apps/strong.png',
];

/** Pictures of the newest release notes. The app asks GitHub for them, which the page may not do;
 * standin/install.ts asks for these copies instead. */
function releasePictures() {
  const read = (name: string) => JSON.parse(readFileSync(resolve(frontend, name), 'utf8'));
  const shown = JSON.stringify([read('release.json'), ...read('release-history.json').slice(0, 1)]);
  mkdirSync(resolve(out, 'releases'), { recursive: true });
  for (const [, name] of shown.matchAll(/\/docs\/screenshots\/releases\/([\w.-]+)"/g)) {
    const file = resolve(frontend, '../docs/screenshots/releases', name);
    if (existsSync(file) && statSync(file).size < 1e6) copyFileSync(file, resolve(out, 'releases', name));
  }
}

/** The app asks for these from the root of its address; the preview lives in a folder. */
function relativePublicFiles(): Plugin {
  const pattern = new RegExp(
    `(['"\`])/(${[...PUBLIC_FILES, 'release.json'].map((name) => name.replace(/[.]/g, '\\.')).join('|')})\\1`,
    'g',
  );
  return {
    name: 'preview-relative-files',
    enforce: 'pre',
    transform(code, id) {
      if (!id.startsWith(resolve(frontend, 'src')) || !/\.tsx?$/.test(id)) return null;
      const next = code.replace(pattern, '$1./$2$1');
      return next === code ? null : { code: next, map: null };
    },
    closeBundle() {
      releasePictures();
      for (const name of PUBLIC_FILES) {
        mkdirSync(dirname(resolve(out, name)), { recursive: true });
        copyFileSync(resolve(frontend, 'public', name), resolve(out, name));
      }
    },
  };
}

/** Names the page app.html and starts the stand-in before anything of the app's. */
function previewPage(): Plugin {
  return {
    name: 'preview-page',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const page = showSplashFirst(html)
          .replaceAll('href="/', 'href="./')
          .replaceAll(' crossorigin', '')
          .replace('<meta charset="UTF-8" />', '<meta charset="UTF-8" />\n    <script src="./standin.js"></script>');
        if (!page.includes('standin.js')) throw new Error('index.html changed: add the stand-in again.');
        return page;
      },
    },
    closeBundle() {
      renameSync(resolve(out, 'index.html'), resolve(out, 'app.html'));
    },
  };
}

export default defineConfig({
  root: frontend,
  base: './',
  publicDir: false,
  plugins: [relativePublicFiles(), react(), releaseNotesPlugin(), previewPage()],
  build: {
    outDir: out,
    emptyOutDir: false,
    cssCodeSplit: false,
    modulePreload: false,
    assetsInlineLimit: 1024,
    chunkSizeWarningLimit: 6000,
    rollupOptions: {
      input: resolve(frontend, 'index.html'),
      output: {
        inlineDynamicImports: true,
        entryFileNames: 'assets/app.js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});
