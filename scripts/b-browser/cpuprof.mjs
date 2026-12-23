// Summarises a CDP CPU profile: self and inclusive time by function (source-mapped by name in the unminified build).
export function summarise(profile, { top = 40, from = 0, to = Infinity } = {}) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const self = new Map(), total = new Map(); let t = profile.startTime; const key = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop().replace(/-[\w-]{8}\.js/, '')}:${n.callFrame.lineNumber + 1}`;
  let sum = 0;
  profile.samples.forEach((id, i) => { const d = profile.timeDeltas[i]; t += d; const at = (t - profile.startTime) / 1000; if (at < from || at > to) return; const ms = d / 1000; sum += ms;
    let n = nodes.get(id); const k = key(n); self.set(k, (self.get(k) || 0) + ms); const seen = new Set(); for (let x = id; x !== undefined; x = parent.get(x)) { const kk = key(nodes.get(x)); if (!seen.has(kk)) { seen.add(kk); total.set(kk, (total.get(kk) || 0) + ms); } } });
  const list = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, top).map(([k, v]) => `${v.toFixed(1).padStart(8)} ${k}`).join('\n');
  return { sum, self: list(self), total: list(total) };
}
