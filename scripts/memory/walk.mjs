// node mem.mjs <port> <out> <rounds> <phase,phase...>   counts on Home, after forced garbage collection
import fs from 'node:fs';
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, out, R, list] = [process.argv[2], process.argv[3], +process.argv[4], process.argv[5].split(',')];
const { page, context } = await open({ port, account: 'sample-heavy', device: '390x844' });
page.setDefaultTimeout(6000); await page.waitForTimeout(4000);
const cdp = await context.newCDPSession(page); await cdp.send('HeapProfiler.enable'); await cdp.send('Performance.enable');
const rows = []; const failed = {}; let did = 0;
const wait = (ms) => page.waitForTimeout(ms);
const clear = async () => { for (let i = 0; i < 12; i++) { if (await page.locator('dialog[open]:visible').count()) { await page.keyboard.press('Escape'); await wait(350); } else return; } };
const act = async (name, f) => { try { await f(); did++; } catch (e) { failed[name] = (failed[name] ?? 0) + 1; if (failed[name] === 1) { failed[name + ' why'] = e.message.split('\n')[0].slice(0, 120); await page.screenshot({ path: `fail-${out}-${name.replace(/\W/g, '_')}.png`, scale: 'css' }).catch(() => {}); } await clear(); } };
const tab = (n) => act('tab ' + n, async () => { await clear(); await page.locator('.app-tab', { hasText: n }).first().tap(); await wait(450); });
const button = (name) => page.getByRole('button', { name }).filter({ visible: true });
const seg = (n) => page.locator('button:visible', { hasText: new RegExp(`^\\s*${n}\\s*$`) }).first();
const scroll = async (n = 6) => { for (let i = 0; i < n; i++) { await page.mouse.wheel(0, 900); await wait(110); } await page.evaluate(() => scrollTo(0, 0)); await wait(150); };
const measure = async (phase, round) => {
  await clear(); if (await button('Minimise workout').isVisible()) await button('Minimise workout').tap(); await wait(400);
  await tab('Home'); await page.evaluate(() => scrollTo(0, 0)); await wait(4500);
  for (let i = 0; i < 4; i++) { await cdp.send('HeapProfiler.collectGarbage'); await wait(250); }
  const heap = await cdp.send('Runtime.getHeapUsage'); const dom = await cdp.send('Memory.getDOMCounters');
  const inPage = await page.evaluate(() => { let n = 1; const w = document.createTreeWalker(document, NodeFilter.SHOW_ALL); while (w.nextNode()) n++; return n; });
  const row = { phase, round, mb: +(heap.usedSize / 1e6).toFixed(2), backing: +((heap.backingStorageSize ?? 0) / 1e6).toFixed(2), nodes: dom.nodes, inPage, listeners: dom.jsEventListeners };
  rows.push(row); fs.writeFileSync(`${out}.json`, JSON.stringify({ rows, failed, did })); console.log(JSON.stringify(row));
};
const rnd = (n) => Math.floor(Math.random() * n);
const phases = {
  lift: async (i) => {
    await tab('Training'); await act('exercises', async () => { if (!page.url().endsWith('#progress')) { await seg('Exercises').tap(); await wait(300); } });
    const name = ['Deadlift', 'Face Pull', 'Hammer Curl', 'Lat Pulldown', 'Seated Cable Row'][i % 5];
    await act('lift page', async () => { await button(new RegExp(`^${name}`)).first().tap(); await seg('Top set').waitFor(); if (process.env.ALL) { await wait(500); await seg('All').tap(); } await wait(500); await button('Back to exercises').first().tap(); await wait(300); });
    await tab('Home');
  },
  cardio: async (i) => {
    await tab('Training'); await act('exercises', async () => { if (!page.url().endsWith('#progress')) { await seg('Exercises').tap(); await wait(300); } });
    const name = 'Cycling';
    await act('cardio page', async () => { await button(new RegExp(`^${name}`)).first().tap(); await wait(700); const b = button('Back to exercises').first(); await b.waitFor(); await b.tap(); await wait(300); });
    await tab('Home');
  },
  hide: async (i) => {
    await tab('Training'); await act('exercises', async () => { if (!page.url().endsWith('#progress')) { await seg('Exercises').tap(); await wait(300); } });
    const name = ['Deadlift', 'Face Pull', 'Hammer Curl', 'Lat Pulldown', 'Seated Cable Row'][i % 5];
    await act('hide page', async () => { await button(new RegExp(`^${name}`)).first().tap(); await seg('Top set').waitFor(); await wait(300); await button(/^Options for/).first().tap(); await wait(250); await page.locator('button:visible, [role=menuitem]:visible', { hasText: 'Hide from exercise lists' }).first().tap(); await wait(900); await button('Undo').first().tap(); await wait(1000); await button('Back to exercises').first().tap(); await wait(300); });
    await tab('Home');
  },
  day: async (i) => { await phases.finish(i); await phases.lift(i); },
  fin: async (i) => { await phases.finish(i); await tab('Home'); },
  mix: async (i) => { await phases.finish(i); await phases.lift(i); await phases.cardio(i); await phases.history(i); await tab('Social'); await tab('Body'); await tab('Home'); },
  alt: async (i) => { await phases.lift(i); await phases.cardio(i); },
  tabs: async () => { for (const n of ['Training', 'Social', 'Body', 'Home']) await tab(n); await scroll(3); },
  history: async (i) => {
    await tab('Training'); await act('sessions', async () => { if (page.url().endsWith('#progress')) { await seg('Sessions').tap(); await wait(400); } });
    await scroll(10); const days = button(/View 1 workout/);
    await act('day', async () => { await days.nth(rnd(await days.count())).tap(); await wait(450); await page.locator('dialog[open]').getByRole('button', { name: /^Close/ }).first().tap(); await wait(350); });
    await act('open a workout', async () => { await days.nth(-1 - (i % 10)).tap().catch(() => days.last().tap()); await wait(400); await page.locator('dialog[open] button', { hasText: /\bmin\b.*BW|Upper|Lower|Push|Pull|Legs/ }).first().tap(); await wait(700); await page.evaluate(() => scrollTo(0, 0)); await wait(200); });
  },
  exercises: async (i) => {
    await tab('Training'); await act('exercises', async () => { if (!page.url().endsWith('#progress')) { await seg('Exercises').tap(); await wait(400); } if (await seg('Top set').isVisible()) { await button(/back/i).first().tap(); await wait(400); } });
    const name = ['Deadlift', 'Face Pull', 'Hammer Curl', 'Lat Pulldown', 'Seated Cable Row'][i % 5];
    await act('exercise page', async () => { await button(new RegExp(`^${name}`)).first().tap(); await wait(900); await seg('Top set').tap(); await wait(250); await seg('All').tap(); await wait(350); await button(/back/i).first().tap(); await wait(500); });
  },
  recent: async (i) => {
    await tab('Training'); await act('open a recent workout', async () => { await button(/View 1 workout/).nth(-1 - (i % 10)).tap(); await wait(400); await page.locator('dialog[open] button', { hasText: /Upper|Lower|Push|Pull|Legs/ }).first().tap(); await wait(700); await page.evaluate(() => scrollTo(0, 0)); await wait(200); });
  },
  finish: async () => {
    await act('start', async () => { await clear(); if (!(await button('Finish workout').first().isVisible())) { const r = button(/^Resume$/).first(); if (await r.isVisible()) await r.tap(); else { await page.locator('.app-tab', { hasText: 'Start' }).first().tap(); await wait(500); await button(/^Up next/).first().tap(); } await wait(1100); } });
    await act('tick first', async () => { const x = page.locator('.movement-card').first().getByRole('button', { name: /^Complete set 1$/ }); if (await x.isVisible()) await x.tap(); await wait(500); });
    await act('finish', async () => { await button('Finish workout').first().tap(); await wait(700); const d = page.locator('dialog[open]').getByRole('button', { name: /^Finish/ }).first(); if (await d.isVisible()) await d.tap(); await page.waitForFunction(() => !location.hash.includes('log'), null, { timeout: 15000 }).catch(() => {}); await wait(1500); await page.screenshot({ path: `after-${out}.png`, scale: 'css' }); for (let i = 0; i < 5; i++) { const x = page.locator('dialog[open] button:visible', { hasText: /^(Done|Not now|Next|Close|Skip|Keep|Continue)/ }).last(); if (!(await x.isVisible())) break; await x.tap(); await wait(600); } await clear(); });
  },
  social: async () => {
    await tab('Social'); await scroll(8);
    await act('friend workout', async () => { await button(/^Open Harper Ives’s Lower workout/).first().tap(); await wait(900); const b = button(/^(Go back|Back|Close)/).first(); await b.tap(); await wait(500); });
    await act('friends list', async () => { await seg('Friends').tap(); await wait(600); await seg('Feed').tap(); await wait(500); });
  },
  body: async () => {
    await tab('Body'); for (const n of ['1M', '1Y', 'All', '3M']) await act('body ' + n, async () => { await seg(n).tap(); await wait(250); });
    await act('body page', async () => { await button('Next daily bodyweight history page').first().tap(); await wait(250); await button('Page 1 of 79').first().tap(); await wait(250); }); await scroll(4);
  },
  settings: async () => {
    await tab('Home'); await act('settings', async () => { await button('Settings').first().tap(); await wait(800); await button(/^(Go back|Back|Close)/).first().tap(); await wait(500); });
    await act('notifications', async () => { await button(/^Notifications/).first().tap(); await wait(800); await button(/^(Go back|Back|Close)/).first().tap(); await wait(500); });
    await act('start sheet', async () => { await page.locator('.app-tab', { hasText: 'Start' }).first().tap(); await wait(500); await page.keyboard.press('Escape'); await wait(400); });
  },
  live: async (i) => {
    if (!(await button('Minimise workout').isVisible())) await act('resume', async () => { await clear(); await button(/^(Start upper body workout|Resume)/).first().tap(); await wait(700); });
    await act('edit weight', async () => { await button(/^Edit weight for set 1$/).first().tap(); await wait(200); await page.keyboard.type(String(80 + (i % 20))); await page.keyboard.press('Enter'); await wait(250); });
    await act('tick', async () => { const tick = page.locator('.movement-card').first().getByRole('button', { name: /^(Complete|Done editing) set 1$/ }); await tick.tap(); await wait(500); await clear(); });
    await act('add and delete a set', async () => { await button(/Add set$/).first().tap(); await wait(400); const w = button(/^Edit weight for set/); await w.nth(3).tap(); await wait(250); await button(/^Delete set/).first().tap(); await wait(500); });
    await act('minimise', async () => { await clear(); await button('Minimise workout').tap(); await wait(600); });
    if (i % 2) { await tab('Training'); await tab('Home'); }
  },
};
const snap = async (name) => { const f = fs.createWriteStream(`${name}.heapsnapshot`); const h = (e) => f.write(e.chunk); cdp.on('HeapProfiler.addHeapSnapshotChunk', h); await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }); cdp.off('HeapProfiler.addHeapSnapshotChunk', h); await new Promise((r) => f.end(r)); };
const every = +(process.env.EVERY ?? 10);
for (const item of list) {
  const [phase, n] = item.split('*'); const rounds = n ? +n : R;
  if (phase.startsWith('snap')) { await snap(`${out}-${phase}`); console.log('snapshot', phase); continue; }
  if (phase.startsWith('idle')) { await measure('idle', 0); for (let m = 2; m <= +phase.slice(4); m += 2) { await wait(120000 - 8000); await measure('idle', m); } continue; }
  await phases[phase](0); if (rounds > 1) await measure(phase, 1);
  for (let i = 1; i < rounds; i++) { await phases[phase](i); if ((i + 1) % every === 0) await measure(phase, i + 1); }
}
console.log('done', did, JSON.stringify(failed)); process.exit(0);
