/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { homeStylesPlugin } from './homeStyles';
import { VitePWA } from 'vite-plugin-pwa';
import releaseHistory from './release-history.json';
import releaseMetadata from './release.json';
import {
  announcedVersion,
  parseRelease,
  parseReleaseHistory,
  releaseHead,
} from './src/releaseMetadata';
import { startupShellPlugin } from './startupShell';

export function releaseNotesPlugin(): Plugin {
  return {
    name: 'validate-release-notes',
    // What the app needs of its release before anyone opens the notes. Their text is a module of
    // its own (`release.json?notes`), so it downloads with What's new.
    load(id) {
      if (id.endsWith('/release.json?head')) return JSON.stringify(releaseHead(releaseMetadata));
    },
    buildStart() {
      const release = parseRelease(releaseMetadata);
      if (!release || !releaseMetadata.date) {
        this.error(
          'release.json needs a version, valid YYYY-MM-DD date, title, summary, changes and an HTTPS GitHub URL. A silent patch also needs notesVersion, an earlier patch of the same minor, and silentChanges.',
        );
      }
      if (
        !parseReleaseHistory(releaseHistory, announcedVersion(release)) ||
        releaseHistory.some((release) => !release.date)
      ) {
        this.error(
          'release-history.json must list dated, valid, announced earlier releases, newest first, below the version release.json announces.',
        );
      }
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'release.json',
        source: JSON.stringify(releaseMetadata),
      });
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        // Vite uses /release.json?import for the bundled fallback; let its JSON
        // transformer handle module requests rather than answering them with raw JSON.
        if (request.originalUrl !== '/release.json') {
          next();
          return;
        }
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        response.setHeader('Cache-Control', 'no-store');
        response.end(JSON.stringify(releaseMetadata));
      });
    },
  };
}

/**
 * Moves the stylesheet from the head to the end of the page. In the head it holds back the first
 * paint until it has downloaded, and the logo in index.html is there to show before that. The app
 * still waits for it: a stylesheet in the page holds back the scripts.
 */
export function showSplashFirst(html: string): string {
  const [head, ...rest] = html.split('</head>');
  const links = [...head.matchAll(/<link rel="stylesheet"[^>]*>/g)].map(([link]) => link);
  if (rest.length !== 1 || links.length === 0) return html;
  const page = links.reduce((current, link) => current.replace(link, ''), head);
  return `${page}</head>${rest[0].replace('</body>', () => `${links.join('\n')}\n</body>`)}`;
}

export function startupSplashPlugin(): Plugin {
  return {
    name: 'startup-splash',
    apply: 'build',
    transformIndexHtml: { order: 'post', handler: showSplashFirst },
  };
}

const developmentServiceWorker = `
importScripts('/push-notifications.js');

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key)))),
      self.clients.claim(),
    ]),
  );
});
`;

function resetProductionWorkerDuringDevelopment(): Plugin {
  return {
    name: 'reset-production-service-worker-during-development',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.originalUrl?.split('?')[0] !== '/sw.js') {
          next();
          return;
        }
        response.statusCode = 200;
        response.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        response.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        response.setHeader('Service-Worker-Allowed', '/');
        response.end(developmentServiceWorker);
      });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    homeStylesPlugin(),
    startupSplashPlugin(),
    releaseNotesPlugin(),
    resetProductionWorkerDuringDevelopment(),
    startupShellPlugin(),
    VitePWA({
      // Registration is managed in appUpdates.ts without interrupting open forms.
      injectRegister: false,
      registerType: 'prompt',
      includeManifestIcons: false,
      workbox: {
        skipWaiting: false,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // Never answer API navigations with the app shell, and never cache /api responses:
        // auth state must always come from the server.
        navigateFallbackDenylist: [/^\/api\//],
        importScripts: ['push-notifications.js'],
        // Everything the app shows must be precached so the installed PWA works offline: the
        // bundled Inter font, exercise icons and in-app images, with the logo that shared
        // workout cards draw and the icon that notifications show. The larger launcher icons are
        // shown nowhere in the app: the browser downloads them when it installs it. Release
        // videos stay online-only.
        globPatterns: [
          '**/*.{js,css,html,woff2,webp}',
          'relay-logo.png',
          'icon-192.png',
          'favicon.png',
          'import-apps/*.png',
        ],
      },
      manifest: {
        name: 'Relay',
        short_name: 'Relay',
        description: 'Private workout tracking, progress, and video logging',
        theme_color: '#0b0d0f',
        background_color: '#0b0d0f',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  test: {
    // Loads the screens and dialogs that the app downloads on demand before each file's tests.
    setupFiles: ['./src/testSetup.ts'],
  },
  server: {
    allowedHosts: [loadEnv('development', '.', 'GYM_DEV_HOST').GYM_DEV_HOST].filter(Boolean),
    proxy: { '/api': { target: 'http://127.0.0.1:8000', ws: true } },
  },
});
