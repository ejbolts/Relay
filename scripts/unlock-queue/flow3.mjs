// one left, more than five, hidden, two tabs, account switch: node flow3.mjs <port> <mode>
import { start, sleep } from './lib.mjs';
const port = +process.argv[2], mode = process.argv[3];
const s = await start({ port, account: 'sample-edge', goto: false });
const { page } = s; const say = async (n, x = s) => console.log(n, JSON.stringify(await x.state()));
const tidy = async (p) => { const x = p.getByRole('dialog', { name: 'Unfinished workout' }).locator('.popup-dialog-close'); await x.waitFor({ timeout: 60000 }).then(() => x.click()).catch(() => {}); };
const next = async () => { await s.d.getByRole('button', { name: 'Next' }).click(); await sleep(500); };
if (mode === 'many') await page.route('**/api/profile/unlocks', async (r) => { const j = await (await r.fetch()).json(); if (j.unlocks.length) for (let i = 1; i < 4; i++) j.unlocks.push({ ...j.unlocks[0], key: `extra-${i}`, name: `Extra ${i}`, family: null, tier: null }); await r.fulfill({ json: j }); });
if (mode === 'switch') await page.route('**/api/profile/unlocks/seen', (r) => r.abort());
void tidy(page); await page.goto(s.base + '/'); if (mode === 'back') { await page.locator('.app-tab-navigation .app-tab', { hasText: 'Body' }).click({ timeout: 60000 }); await sleep(300); await page.locator('.app-tab-navigation .app-tab', { hasText: 'Home' }).click({ timeout: 60000 }); } await s.d.waitFor({ timeout: 80000 }).catch(async (e) => { await page.screenshot({ path: 'stuck.png' }); console.log(s.calls); throw e; }); await sleep(900); await say('1');
if (mode === 'left') { await next(); await next(); await next(); await say('4'); await s.d.locator('.popup-dialog-close').click(); await sleep(700); await say('closed'); await page.screenshot({ path: `h-left.png` }); await page.goBack().catch(() => {}); }
if (mode === 'back') { await next(); await page.goBack({ timeout: 3000 }).catch(() => {}); await sleep(900); await say('after Back'); console.log(page.url()); }
if (mode === 'escape') { await next(); await page.keyboard.press('Escape'); await sleep(900); await say('after Escape'); }
if (mode === 'many') { for (let i = 0; i < 4; i++) await next(); await say('5'); await s.d.getByRole('button', { name: 'Done' }).click(); await sleep(800); await say('done'); await page.screenshot({ path: `h-many.png` }); }
if (mode === 'tabs') {
  await next(); await say('first tab at 2'); console.log('told before', s.calls);
  const p2 = await s.context.newPage(); void tidy(p2); await p2.goto(s.base + '/'); await sleep(25000);
  const d2 = p2.locator('dialog.unlock-spotlight[open]'); console.log('second tab shows', (await d2.count()) ? await d2.innerText() : null, s.calls);
}
if (mode === 'switch') {
  await next(); await say('edge at 2'); const regular = await s.context.request.get(s.base + '/api/profile/unlocks'); console.log('edge unseen', (await regular.json()).unlocks.length);
  await s.login('sample-regular'); await page.reload(); await s.d.waitFor({ timeout: 60000 }); await sleep(900); await say('regular'); console.log('regular unseen', JSON.stringify(await s.unseen()));
  console.log(s.calls); await s.login('sample-edge'); void tidy(page); await page.reload(); await s.d.waitFor({ timeout: 80000 }); await sleep(900); await say('edge again');
}
await sleep(1000); console.log('unseen', JSON.stringify(await s.unseen())); console.log(s.calls, s.problems); await s.close();
