// bytes.mjs <dist> …: what a build downloads before Home: the page, its script and every file these need by a static import, plus App's (the one lazy file main waits for). Brotli 11.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const br = (b) => zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: b.length } }).length;
for (const dist of process.argv.slice(2)) {
  const html = fs.readFileSync(`${dist}/index.html`); const text = html.toString();
  const entry = [...text.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
  const all = fs.readdirSync(`${dist}/assets`); const app = all.filter((f) => /^App-[\w-]+\.js$/.test(f)).map((f) => `assets/${f}`);
  const seen = new Set(); const todo = [...entry, ...app];
  while (todo.length) {
    const f = todo.pop(); if (seen.has(f)) continue; seen.add(f);
    if (!f.endsWith('.js')) continue;
    const js = fs.readFileSync(`${dist}/${f}`, 'utf8');
    for (const m of js.matchAll(/(?:^|[;}\n])(?:import|export)(?:[\w*{}\s,$]*?from)?\s*"(\.\/[^"]+)"/g)) todo.push(path.posix.join('assets', m[1]));
  }
  let sum = br(html); const rows = [`page ${sum}`];
  for (const f of [...seen].sort()) { const n = br(Buffer.from(fs.readFileSync(`${dist}/${f}`, 'utf8').replace(/\n?\/\/# sourceMappingURL=.*\s*$/, ''))); sum += n; rows.push(`${f.replace(/^assets\/|-[\w-]{8}(?=\.)/g, '')} ${n}`); }
  console.log(`${dist.replace('/frontend/dist', '').replace(/.*\//, '')}: ${sum}  (${rows.join(', ')}); js files ${all.filter((f) => f.endsWith('.js')).length}, late css ${all.filter((f) => f.endsWith('.css')).length}`);
}
