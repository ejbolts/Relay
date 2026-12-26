import { build, createServer, type Rollup, type ViteDevServer } from 'vite';
import { afterEach, expect, it } from 'vitest';
import metadata from '../release.json';
import { releaseNotesPlugin } from '../vite.config';
import { parseRelease, releaseHead } from './releaseMetadata';

let server: ViteDevServer | undefined;

afterEach(async () => {
  await server?.close();
  server = undefined;
});

it('serves fresh development notes while letting Vite transform JSON imports', async () => {
  server = await createServer({
    configFile: false,
    plugins: [releaseNotesPlugin()],
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0, strictPort: true },
  });
  await server.listen();
  const origin = server.resolvedUrls?.local[0];
  if (!origin) throw new Error('Development test server did not start');

  const release = await fetch(new URL('/release.json', origin));
  expect(release.status).toBe(200);
  expect(release.headers.get('cache-control')).toBe('no-store');
  expect(await release.json()).toEqual(metadata);

  const module = await fetch(new URL('/release.json?import', origin));
  expect(module.status).toBe(200);
  expect(module.headers.get('content-type')).toContain('javascript');
  expect(await module.text()).toContain('export default');

  const head = await server.ssrLoadModule('/release.json?head');
  expect(head.default).toEqual(releaseHead(parseRelease(metadata)!));
  const notes = await server.ssrLoadModule('/release.json?notes');
  expect(notes.default).toEqual(metadata);
}, 15_000);

it('keeps the text of the notes out of what loads before Home', async () => {
  // The modules that need the release from the start, and What's new behind a dynamic import.
  const entry = 'virtual:entry';
  const { output } = (await build({
    configFile: false,
    logLevel: 'silent',
    publicDir: false,
    plugins: [
      releaseNotesPlugin(),
      {
        name: 'entry',
        resolveId: (id) => (id === entry ? id : undefined),
        load: (id) =>
          id === entry
            ? `import { CLIENT_VERSION } from '/src/clientVersion.ts';
               import { useAppUpdates } from '/src/useAppUpdates.ts';
               import { useReleaseAnnouncement } from '/src/useReleaseAnnouncement.ts';
               console.log(CLIENT_VERSION, useAppUpdates, useReleaseAnnouncement);
               import('/src/bundledReleaseHistory.ts').then(console.log);`
            : undefined,
      },
    ],
    build: { write: false, rollupOptions: { input: entry, external: ['react'] } },
  })) as Rollup.RollupOutput;
  const chunks = output.filter((file) => file.type === 'chunk');
  const first = chunks.find((chunk) => chunk.isEntry)!;
  const [change] = metadata.changes;
  expect(first.imports).toEqual(['react']);
  expect(first.code).toContain(metadata.version);
  expect(first.code).toContain(metadata.title);
  expect(first.code).not.toContain(metadata.summary);
  expect(first.code).not.toContain(change);
  expect(chunks.filter((chunk) => !chunk.isEntry && chunk.code.includes(change))).toHaveLength(1);
}, 30_000);
