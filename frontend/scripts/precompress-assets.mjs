// Writes a Brotli copy (`<name>.br`) beside each built script and stylesheet in dist/assets. The
// server sends it to browsers that accept Brotli instead of compressing the file on every
// request (backend/app/frontend.py). At the highest quality it is about a sixth smaller than the
// proxy's own compression, which counts most on a slow connection's first visit. Runs after
// `vite build`:
//
//   node scripts/precompress-assets.mjs [dist]
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';

const compress = promisify(brotliCompress);

/** Smaller files gain too little to be worth a second copy. */
export const MIN_BYTES = 1024;

/**
 * Compresses dist/assets' scripts and stylesheets, two at a time (the server builds on a small
 * machine), and returns the names of the files that now have a Brotli copy.
 */
export async function precompressAssets(dist, { parallel = 2 } = {}) {
  const folder = path.join(dist, 'assets');
  const names = (await readdir(folder)).filter((name) => /\.(?:js|css)$/.test(name));
  const written = [];
  let next = 0;
  async function work() {
    while (next < names.length) {
      const name = names[next++];
      const source = await readFile(path.join(folder, name));
      if (source.length < MIN_BYTES) continue;
      const compressed = await compress(source, {
        params: {
          [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
          [constants.BROTLI_PARAM_SIZE_HINT]: source.length,
        },
      });
      if (compressed.length >= source.length) continue;
      await writeFile(path.join(folder, `${name}.br`), compressed);
      written.push(name);
    }
  }
  await Promise.all(Array.from({ length: parallel }, work));
  return written.sort();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const started = Date.now();
  const written = await precompressAssets(path.resolve(process.argv[2] ?? 'dist'));
  console.log(`Brotli copies of ${written.length} assets in ${Date.now() - started} ms`);
}
