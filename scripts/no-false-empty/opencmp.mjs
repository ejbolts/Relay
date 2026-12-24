// Reopen two builds alternately: when Home shows real figures, and whether it claimed to be empty first.
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import fs from 'node:fs';
// While a lane run is on, runner.sh keeps this branch's other work off the two servers.
if (process.argv[7]?.startsWith('one-')) { fs.writeFileSync('lane.busy', ''); process.on('exit', () => fs.rmSync('lane.busy', { force: true })); for (const g of ['SIGTERM', 'SIGINT']) process.on(g, () => process.exit(1)); }
const [ports, account, asked, cpu, lat, tag] = process.argv.slice(2); const rounds = tag?.startsWith('one-') ? 9 : asked; // the lane keeps one entry per account, so each does all nine
const L = () => { window.__l = []; window.__log = (...a) => window.__l.push([Math.round(performance.now()), ...a]); let last=''; const look = () => { const c = document.querySelector('.next-session-actions')?.closest('.pulse-card'); const t = c ? c.innerText.replace(/\n/g, '|').slice(0, 24) : document.querySelector('.today-loading-skeleton') ? 'skeleton' : ''; const pend = document.querySelectorAll('.today-screen .pending-value').length; const k = t + (c ? ' pending ' + pend : ''); if (k !== last) { last = k; window.__log('CARD', k); } requestAnimationFrame(look); }; requestAnimationFrame(look); 
 let cls=0; new PerformanceObserver(l=>{for(const e of l.getEntries()) if(!e.hadRecentInput) window.__cls=(cls+=e.value)}).observe({type:'layout-shift',buffered:true}); };
const s = [];
for (const port of ports.split(',')) { const o = await open({ port: Number(port), account }); await o.context.addInitScript(L); await o.page.waitForTimeout(8000);
  const cdp = await o.context.newCDPSession(o.page); await cdp.send('Network.enable');
  if (Number(lat)) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: Number(lat), downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 });
  if (Number(cpu) > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(cpu) }); s.push({ port, ...o, rows: [] }); }
for (let n = 0; n < Number(rounds) + 1; n++) for (const o of s) {
  await o.page.reload(); await o.page.waitForFunction(() => window.__l?.some((x) => /^Up next.*pending 0/.test(x[2])), null, { timeout: 40000, polling: 100 }).catch(() => {}); await o.page.waitForTimeout(1500);
  const [l, cls] = await o.page.evaluate(() => [window.__l, window.__cls ?? 0]);
  if (!n) continue;
  const at = (f) => l.find(f)?.[0];
  o.rows.push({ skel: at((x) => /skeleton/.test(x[2])), flash: l.some((x) => /^Ready/.test(x[2])), blink: l.filter((x) => /^(Up next|Ready)/.test(x[2])).length, home: at((x) => /^Up next/.test(x[2])), full: at((x) => /^Up next.*pending 0/.test(x[2])), copies: at((x) => x[1] === 'copies'), dash: at((x) => x[1] === 'dashboard answer'), cls: +cls.toFixed(3) });
}
const med = (a) => { a = a.filter((x) => x !== undefined).sort((x, y) => x - y); return a.length ? `${a[a.length >> 1]} (${a[0]}-${a.at(-1)}) n${a.length}` : '-'; };
for (const o of s) { if (tag) fs.appendFileSync(`rows-${tag}-${o.port}.jsonl`, o.rows.map((r) => JSON.stringify(r)).join('\n') + '\n'); console.log(o.port, 'flash', o.rows.filter((r) => r.flash).length + '/' + o.rows.length, ...['skel', 'home', 'full', 'copies', 'dash', 'cls'].map((k) => `${k} ${med(o.rows.map((r) => r[k]))}`).join(' | ').split('\n')); await o.close(); }
