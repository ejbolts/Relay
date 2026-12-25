import fs from 'node:fs'; import path from 'node:path';
for (const root of process.argv.slice(2)) {
  const src = `${root}/frontend/src`; const files = fs.readdirSync(src).filter((f) => /\.tsx?$/.test(f) && !/\.test\.|\.d\.ts/.test(f)); const have = new Set(files); const g = {};
  for (const f of files) {
    const t = fs.readFileSync(`${src}/${f}`, 'utf8'); g[f] = [];
    for (const m of t.matchAll(/^(?:import|export)\s+(?!type\b)([^'";]*?from\s*)?['"]\.\/([^'"]+)['"]/gm)) {
      if (m[1] && /^\{[^}]*\}/.test(m[1]) && m[1].replace(/[{}\n]|from/g, '').split(',').every((x) => !x.trim() || x.trim().startsWith('type '))) continue;
      const n = [m[2], `${m[2]}.ts`, `${m[2]}.tsx`].find((x) => have.has(x)); if (n) g[f].push(n);
    }
  }
  let i = 0; const idx = {}, low = {}, on = new Set(), st = [], out = [];
  const go = (v) => { idx[v] = low[v] = i++; st.push(v); on.add(v); for (const w of g[v]) { if (!(w in idx)) { go(w); low[v] = Math.min(low[v], low[w]); } else if (on.has(w)) low[v] = Math.min(low[v], idx[w]); } if (low[v] === idx[v]) { const c = []; let w; do { w = st.pop(); on.delete(w); c.push(w); } while (w !== v); if (c.length > 1) out.push(c); } };
  for (const f of files) if (!(f in idx)) go(f);
  console.log(root.split('/').pop(), files.length, 'files, circles:', out.length ? out.map((c) => c.join(' <-> ')).join('\n   ') : 'none');
}
