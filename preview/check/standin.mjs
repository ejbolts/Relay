// The stand-in outside a browser: bundled, with its data read from preview/data.
import { mkdtempSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { build } = createRequire(path.join(root, 'node_modules/vite/package.json'))('esbuild');

globalThis.window ??= { name: '', addEventListener() {}, setInterval() {} };
globalThis.document ??= { addEventListener() {} };
const file = path.join(mkdtempSync(path.join(tmpdir(), 'preview-check-')), 'standin.mjs');
await build({
  stdin: {
    contents: `export { Api } from './api'; export { session } from './auth'; export { installClock } from './clock'; export { stored } from './storage';`,
    resolveDir: path.join(root, 'standin'),
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  mainFields: ['module', 'main'],
  outfile: file,
  logLevel: 'error',
});
export const { Api, session, installClock, stored } = await import(pathToFileURL(file));
installClock(true);
globalThis.Date = window.Date;

export function open(key) {
  const api = new Api(async (name) => JSON.parse(readFileSync(path.join(root, 'data', name), 'utf8')));
  const ask = async (method, url, body) => {
    const parts = [];
    const answer = await api.answer(method, url, body, (part) => parts.push(part));
    return { ...answer, needsServer: parts[0] ?? null, body: JSON.parse(JSON.stringify(answer.body ?? null)) };
  };
  return {
    api,
    ask,
    async signIn() {
      await api.world.open();
      const [id] = Object.entries(api.world.members()).find(([, item]) => item.key === key);
      session.start(id);
      return api.world.account(id);
    },
  };
}
