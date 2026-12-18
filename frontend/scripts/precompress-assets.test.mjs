import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { afterEach, expect, it } from 'vitest';
import { MIN_BYTES, precompressAssets } from './precompress-assets.mjs';

let dist;
afterEach(async () => {
  if (dist) await rm(dist, { recursive: true, force: true });
});

it('writes a Brotli copy of each script and stylesheet large enough to gain from one', async () => {
  dist = await mkdtemp(path.join(tmpdir(), 'relay-precompress-'));
  const assets = path.join(dist, 'assets');
  await mkdir(assets);
  const script = 'export const rows = ['.concat('"a repeated row",'.repeat(200), '];\n');
  const style = '.pulse-card { padding: 12px; }\n'.repeat(100);
  await writeFile(path.join(assets, 'App-abc.js'), script);
  await writeFile(path.join(assets, 'index-abc.css'), style);
  await writeFile(path.join(assets, 'tiny-abc.js'), 'export {};'.padEnd(MIN_BYTES - 1));
  await writeFile(path.join(assets, 'squat-abc.webp'), 'x'.repeat(4 * MIN_BYTES));
  await writeFile(path.join(dist, 'index.html'), '<!doctype html>'.repeat(200));

  expect(await precompressAssets(dist)).toEqual(['App-abc.js', 'index-abc.css']);
  expect((await readdir(assets)).filter((name) => name.endsWith('.br')).sort()).toEqual([
    'App-abc.js.br',
    'index-abc.css.br',
  ]);
  const copy = await readFile(path.join(assets, 'App-abc.js.br'));
  expect(copy.length).toBeLessThan(script.length / 10);
  expect(brotliDecompressSync(copy).toString()).toBe(script);
  expect(
    brotliDecompressSync(await readFile(path.join(assets, 'index-abc.css.br'))).toString(),
  ).toBe(style);
});
