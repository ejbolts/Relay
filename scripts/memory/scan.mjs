// For each component: the functions kept with useCallback that are renewed, grouped by what renews them.
import { createRequire } from 'node:module'; import fs from 'node:fs';
const ts = createRequire('/home/user/wt/exercise-page-memory/frontend/')('typescript');
for (const f of fs.readdirSync('src').filter((n) => /\.tsx?$/.test(n) && !/test/.test(n))) {
  const s = ts.createSourceFile(f, fs.readFileSync('src/' + f, 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS); const by = new Map();
  const walk = (n, fn) => {
    if ((ts.isFunctionDeclaration(n) && n.name)) fn = n.name.text; 
    if (ts.isVariableDeclaration(n) && n.initializer && ts.isCallExpression(n.initializer) && /useCallback$/.test(n.initializer.expression.getText())) { const d = n.initializer.arguments[1]?.getText().replace(/\s+/g, ' ') ?? 'every'; (by.get(fn) ?? by.set(fn, []).get(fn)).push([n.name.getText(), d]); }
    ts.forEachChild(n, (c) => walk(c, fn));
  }; walk(s, '?');
  for (const [fn, list] of by) { const names = new Set(list.map((x) => x[0])); const stable = new Set(); let more = true; while (more) { more = false; for (const [n, d] of list) if (!stable.has(n)) { const deps = d.replace(/[\[\],]/g, ' ').split(' ').filter(Boolean); if (deps.every((x) => stable.has(x) || /^(set[A-Z]\w*|showToast|dismissToast|dismiss|show)$/.test(x))) { stable.add(n); more = true; } } }
    const moving = list.filter((x) => !stable.has(x[0])); if (new Set(moving.map((x) => x[1])).size > 1) console.log(`${f} ${fn}: ` + moving.map(([n, d]) => `${n} ${d}`).join(' | ')); }
}
