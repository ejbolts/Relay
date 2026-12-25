// offline.mjs <proxy port> <first|same> <kind> <rounds> <account>: what Home shows after a reload without (or with a very slow) line, with the service worker in charge.
//   first: visit build A, update to build B, then cut the line. same-a / same-b: one build only.   kind: off (browser offline), refuse, hang, slow
import http from 'node:http';
import { contextOptions, PASSWORD, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [port, how, kind, rounds, account = 'sample-regular'] = process.argv.slice(2);
const A = 8461, B = 8462; let up = how === 'same-b' ? B : A, line = 'ok';
const proxy = http.createServer((q, s) => {
  if (line === 'refuse') return q.socket.destroy();
  if (line === 'hang') return;
  const go = () => { const r = http.request({ host: '127.0.0.1', port: up, path: q.url, method: q.method, headers: q.headers }, (a) => { s.writeHead(a.statusCode, a.headers); a.pipe(s); }); r.on('error', () => s.destroy()); q.pipe(r); };
  if (line === 'slow') setTimeout(go, 9000); else go();
});
await new Promise((r) => proxy.listen(+port, '127.0.0.1', r));
const base = `http://localhost:${port}`; const browser = await chromium.launch(); let bad = 0; const times = [];
const cached = (page) => page.evaluate(async () => { let n = 0; for (const k of await caches.keys()) n += (await (await caches.open(k)).keys()).length; return n; });
const settle = async (page) => { let last = -1, same = 0; for (let i = 0; i < 100 && same < 5; i += 1) { const n = await cached(page); same = n === last && n > 20 ? same + 1 : 0; last = n; await page.waitForTimeout(200); } return last; };
for (let i = 0; i < +rounds; i += 1) {
  line = 'ok'; if (how === 'first') up = A;
  const context = await browser.newContext(contextOptions('390x844')); const notes = [];
  const answer = await context.request.post(`${base}/api/auth/login`, { data: { username: account, password: PASSWORD } }); if (!answer.ok()) throw new Error(`login ${answer.status()}`);
  await context.request.put(`${base}/api/app-notices`, { data: { release_seen: '99.0.0', weekly_review_seen: new Date().toISOString().slice(0, 10) } });
  const page = await context.newPage();
  page.on('pageerror', (e) => notes.push(`error ${e.message.slice(0, 120)}`));
  page.on('requestfailed', (r) => { if (/assets|\.js|\.css/.test(r.url())) notes.push(`failed ${r.url().split('/').pop()}`); });
  await page.goto(`${base}/`); await page.locator('.app-tab').first().waitFor(); await dismissPrompts(page, 600); let n = await settle(page);
  if (how === 'first') {
    up = B; await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r?.update(); });
    await page.waitForTimeout(300 + 700 * (i % 4)); // the line goes away at a different moment of the update each round
  }
  notes.length = 0;
  if (kind === 'off') await context.setOffline(true); else line = kind;
  for (let k = 0; k < 3; k += 1) {
    const start = Date.now(); let shown = 0, lost = 0, len = 0, seen = '';
    await page.reload({ waitUntil: 'commit', timeout: 30000 }).catch((e) => notes.push(`reload ${e.message.split('\n')[0].slice(0, 80)}`));
    while (Date.now() - start < 9000) {
      const now = await page.evaluate(() => { const m = document.querySelector('main') ?? document.body; return { len: (m?.innerText ?? '').trim().length, tabs: document.querySelectorAll('.app-tab').length, text: (m?.innerText ?? '').trim().slice(0, 60) }; }).catch(() => null);
      if (now) { len = now.len; seen = now.text; if (now.tabs && now.len > 150) shown ||= Date.now() - start; else if (shown) lost += 1; }
      if (shown && Date.now() - start > shown + 1500) break;
      await page.waitForTimeout(60);
    }
    times.push(shown || 99999);
    if (!shown || lost || len < 150) { bad += 1; console.log(`round ${i} reload ${k}: shown ${shown} lost ${lost} len ${len} "${seen.replace(/\n/g, ' / ')}" ${notes.join('; ').slice(0, 300)}`); await page.screenshot({ path: `/tmp/relay-review/rev-less-before-2/bad-${how}-${kind}-${i}-${k}.png` }); }
  }
  const errors = notes.filter((x) => x.startsWith('error')); if (errors.length) console.log(`round ${i}: ${errors.join('; ')}`);
  if (i === 0) console.log(`files kept by the service worker: ${n}`);
  await context.close();
}
times.sort((a, b) => a - b);
console.log(`${how} ${kind} ${account}: ${times.length} reloads, ${bad} bad, Home after ${times[0]} / ${times[times.length >> 1]} / ${times.at(-1)} ms (min, middle, max)`);
await browser.close(); proxy.close(); proxy.closeAllConnections();
