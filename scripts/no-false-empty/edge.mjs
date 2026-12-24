// a workout in progress on the server, this device has none, everything silent: start, then the server comes back. node edge.mjs port
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, account='sample-edge'] = process.argv.slice(2);
const o = await open({ port: Number(port), account, device: '390x844', context: { serviceWorkers: 'block' } }); const { page, context, base } = o; let hang = true;
const server = async () => { const d = await (await context.request.get(`${base}/api/active-workout`)).json(); return [d.revision, d.draft?.sessionId ?? d.draft?.name, d.draft?.exercises?.length]; };
console.log(port, 'server has', JSON.stringify(await server()));
await page.goto('about:blank'); const cdp = await context.newCDPSession(page); await cdp.send('Storage.clearDataForOrigin', { origin: base, storageTypes: 'indexeddb,local_storage,cache_storage' });
await context.route('**/api/**', async (r) => { if (r.request().url().includes('/api/auth/') || !hang) return r.continue().catch(() => {}); });
const t0 = Date.now(); await page.goto(`${base}/#dashboard`, { waitUntil: 'commit' });
const btn = page.locator('.next-session-actions button').first(); await btn.waitFor({ timeout: 25000 }).then(() => console.log(port, 'Start on Home after', Date.now() - t0), () => console.log(port, 'no Start on Home in 25 s'));
const dlg = () => page.evaluate(() => [...document.querySelectorAll('dialog[open],[role=dialog]')].filter((d) => d.checkVisibility()).map((d) => d.innerText.replace(/\s+/g, ' ').slice(0, 260)));
if (await btn.count()) await page.evaluate(() => document.querySelector('.next-session-actions button').click());
else { await page.evaluate(() => [...document.querySelectorAll('.app-tab')].find((x) => x.textContent.trim() === 'Start')?.click()); await page.waitForTimeout(800); console.log(port, 'start menu', JSON.stringify(await dlg()), await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.checkVisibility() && /empty/i.test(b.innerText)).map(b => b.innerText))); await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.checkVisibility() && /empty/i.test(b.innerText)).at(-1)?.click()); }
await page.waitForTimeout(2500); console.log(port, 'after start', await page.evaluate(() => location.hash), JSON.stringify(await dlg())); await page.screenshot({ path: `edge-${port}-1.png` });
hang = false; await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('online')); });
await page.waitForTimeout(16000); console.log(port, 'server back', await page.evaluate(() => location.hash), JSON.stringify(await dlg()), 'server has', JSON.stringify(await server())); await page.screenshot({ path: `edge-${port}-2.png` });
await o.browser.close();
