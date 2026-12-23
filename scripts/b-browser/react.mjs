// React commit log for a build made with react-dom/profiling: what rendered, and how long it took.
export function reactProbe() {
  const log = (window.__r = { commits: [], on: true });
  const name = (f) => { const t = f.type; return typeof t === 'function' ? t.displayName || t.name || 'Anon' : t && typeof t === 'object' ? (t.displayName || t.render?.name || t.type?.name || t.type?.displayName || (t.$$typeof && String(t.$$typeof).slice(7, 24)) || 'Obj') : typeof t === 'string' ? t : null; };
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, renderers: new Map(), inject() { return 1; }, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, checkDCE() {},
    onCommitFiberRoot(_, root) {
      if (!log.on) return;
      const seen = new Map(); let hosts = 0, comps = 0; const t0 = performance.now();
      const walk = (f) => {
        for (; f; f = f.sibling) {
          const prev = f.alternate;
          const isComp = f.tag === 0 || f.tag === 1 || f.tag === 11 || f.tag === 15 || f.tag === 14;
          const did = prev === null ? true : (f.flags & 1) !== 0; // PerformedWork
          if (isComp && did) { comps++; const n = name(f); let self = f.actualDuration || 0; for (let c = f.child; c; c = c.sibling) self -= c.actualDuration || 0; const e = seen.get(n) || [0, 0, 0]; e[0]++; e[1] += Math.max(0, self); e[2] = Math.max(e[2], f.actualDuration || 0); seen.set(n, e); }
          if (f.tag === 5 && did) hosts++;
          if (prev === null || f.child !== prev.child) walk(f.child);
        }
      };
      walk(root.current.child);
      log.commits.push({ at: Math.round(t0), dur: +(root.current.actualDuration || 0).toFixed(1), comps, hosts, top: [...seen].sort((a, b) => b[1][1] - a[1][1]).slice(0, 14).map(([n, [c, s, t]]) => `${n}x${c} ${s.toFixed(1)}/${t.toFixed(1)}`) });
    },
  };
}
