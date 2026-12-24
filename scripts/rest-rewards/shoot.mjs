// node shoot.mjs <port> <before|after> <device> [dark] [account]
import { start } from './lib.mjs';
const [port, state, device, scheme = '', account = 'sample-regular'] = process.argv.slice(2);
const media = process.env.OUT ?? '/tmp/relay-review/media/rest-rewards';
const s = await start({ port: +port, account, device, goto: false, context: scheme ? { colorScheme: scheme } : {} });
const { page } = s; page.setDefaultTimeout(120000);
const news = (await (await s.context.request.get(`${s.base}/api/profile/unlocks`)).json()).unlocks, keys = (kind) => news.filter((u) => u.kind === kind).map((u) => u.key);
await s.context.request.post(`${s.base}/api/profile/unlocks/seen`, { data: { borders: keys('border'), badges: keys('badge') } });
 const sleep = (ms) => page.waitForTimeout(ms);
await page.goto(`http://127.0.0.1:${port}/`);
await page.locator('button[aria-label^="Profile"]:visible').first().click({ timeout: 120000 });
await page.waitForTimeout(2000);
const d = page.locator('dialog.border-picker[open]');
for (let i = 0; i < 4 && !(await d.count()); i++) { await page.locator('.profile-collection-button:visible').first().click({ timeout: 120000 }); await d.waitFor({ timeout: 120000 }).catch(() => {}); } await d.locator('.border-tile').first().waitFor({ timeout: 120000 }).catch(async (e) => { await page.screenshot({ path: 'stuck.png' }); throw e; }); await sleep(1200);
const suffix = `${state}${scheme ? '-' + scheme : ''}${account === 'sample-regular' ? '' : '-' + account.slice(7)}-${device}.png`;
const wanted = [['hundred-days', /^(Seven St|Locked In|Hundred)/, 3], ['monday-club', /^(Monday Club|Never Miss)/], ['iron-habit', /^Iron/, 1], ['four-seasons', /^Four Seasons/]];
console.log(JSON.stringify(await d.locator('.border-tile-name').allInnerTexts()).slice(0, 700));
for (const [key, name, tier] of wanted) {
  await d.locator('.border-tile').filter({ has: page.locator('.border-tile-name', { hasText: name }) }).first().click();
  if (tier) await d.locator('.border-tiers button').nth(tier - 1).click();
  await sleep(500); await d.evaluate((el) => { el.scrollTop = 0; el.querySelectorAll('*').forEach((x) => { if (x.scrollTop) x.scrollTop = 0; }); });
  console.log(key, JSON.stringify((await d.locator('.border-preview-copy').innerText()).split('\n').filter(Boolean)));
  await sleep(300); await page.screenshot({ path: `${media}/collection-${key}-${suffix}` });
}
const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); console.log('sideways', over, 'problems', JSON.stringify(s.problems ?? []));
await s.close();
