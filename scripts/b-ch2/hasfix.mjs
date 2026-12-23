// Elements restyled per action with: the rules as shipped, removed (as with classes), and replaced by plain selectors.
import { launch, home, logger, settle, tap, byText } from './common.mjs';
const [port = 8283, account = 'sample-edge'] = process.argv.slice(2);
const b = await launch(); const p = await home(b, port, account); await logger(p); const { page } = p; await settle(page, 1200);
const bc = await b.newBrowserCDPSession(); let events = []; bc.on('Tracing.dataCollected', (e) => events.push(...e.value));
const targets = ['.home-section-content > .pulse-card:has(> .pulse-card-header) > .pulse-card-header + *', '.home-section-content > .pulse-card:has(> .pulse-card-header) > :last-child', '.home-sections.is-editing .home-edit-card:has(:focus-visible:not([data-quiet-focus]))', 'body:has(.app-guide[open]) .tracker-content > .cached-tab-panel:not([hidden]) > *', '.follow-notifications[open]:has(> .pagination-controls) > *', '.follow-notifications[open]:has(> .pagination-controls) > .follow-notification-list'];
const mine = ['.home-section-content > .pulse-card > .pulse-card-header.pulse-card-header + * { margin-top: auto; }', '.home-section-content > .pulse-card > .pulse-card-header.pulse-card-header ~ :last-child { margin-bottom: auto; }', '.home-edit-card.is-editing:has(:focus-visible:not([data-quiet-focus])) { animation-play-state: paused; }', 'body.guide-open .tracker-content > .cached-tab-panel:not([hidden]) > * { animation: none; }', '.follow-notifications[open] > * { flex-shrink: 0; }', '.follow-notifications[open] > .follow-notification-list { flex-grow: 1; }'];
await bc.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'blink.user_timing'] } });
const found = await page.evaluate(async ([targets, mine]) => {
  const norm = (s) => s.replace(/\s+/g, ' ').trim(); const T = targets.map(norm); const gone = [];
  const boxes = () => JSON.stringify([...document.querySelectorAll('.home-section-content > .pulse-card > *')].map((e) => { const s = getComputedStyle(e); return [s.marginTop, s.marginBottom, e.getBoundingClientRect().top.toFixed(1), e.getBoundingClientRect().height.toFixed(1)]; }));
  const row = [...document.querySelectorAll('.workout-browser .set-swipe-shell')].at(-1); const flush = () => document.body.offsetHeight && getComputedStyle(row).color;
  const pause = () => new Promise((r) => setTimeout(r, 40));
  const run = async (tag) => { for (let k = 0; k < 2; k++) { flush(); await pause(); flush(); performance.mark('A|' + tag); const c = row.cloneNode(true); row.after(c); flush(); performance.mark('B|' + tag); c.remove(); flush(); performance.mark('C|' + tag); const d = document.createElement('dialog'); d.textContent = 'x'; document.body.append(d); d.showModal(); flush(); d.close(); d.remove(); flush(); performance.mark('E|' + tag); } };
  await run('shipped'); const before = boxes();
  const walk = (o) => { for (let i = o.cssRules.length - 1; i >= 0; i--) { const r = o.cssRules[i]; if (r.selectorText && T.includes(norm(r.selectorText))) { gone.push(norm(r.selectorText)); o.deleteRule(i); } else if (r.cssRules?.length) walk(r); } }; for (const s of document.styleSheets) walk(s);
  await run('removed'); const without = boxes();
  const st = document.createElement('style'); st.textContent = mine.join('\n'); document.head.append(st); await run('plain'); const after = boxes();
  return { gone: [...new Set(gone)].length, same: before === after, changedWithout: before !== without, cards: JSON.parse(before).length };
}, [targets, mine]);
const done = new Promise((r) => bc.once('Tracing.tracingComplete', r)); await bc.send('Tracing.end'); await done; events.sort((a, b) => a.ts - b.ts);
let cur = null; const out = {}; for (const e of events) { if (/^[A-E]\|/.test(e.name)) { const [k, t] = e.name.split('|'); cur = [k, t]; out[t] ??= { A: 0, B: 0, C: 0, E: 0 }; continue; } if (e.name === 'UpdateLayoutTree' && cur && cur[0] !== 'E') out[cur[1]][cur[0]] += e.args.elementCount || 0; }
console.log(account, found); for (const [t, v] of Object.entries(out)) console.log(t.padEnd(9), 'row added', v.A / 2, ' row removed', v.B / 2, ' dialog open+close', v.C / 2);
await b.close();
