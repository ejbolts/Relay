// The changed borders' details at every size: nothing cut off, nothing sideways. node sizes.mjs <port> <account> [dark]
import fs from 'node:fs'; import { start } from './lib.mjs';
const [port, account, scheme = ''] = process.argv.slice(2);
const out = `sizes-${account.slice(7)}${scheme}`; fs.mkdirSync(out, { recursive: true });
const S = ['320x568','344x882','360x780','375x667','384x832','390x844','393x852','402x874','412x915','440x956','466x678','669x951','690x829','1440x900', ...[330,340,350,370,380,400,410,420,430].map((w) => `${w}x780`)];
const s = await start({ port: +port, account, device: '390x844', goto: false, context: { deviceScaleFactor: 1.5, ...(scheme ? { colorScheme: scheme } : {}) } }); const { page } = s; page.setDefaultTimeout(60000);
process.on('uncaughtException', async (e) => { console.log('FAILED', account, String(e.message).slice(0, 900)); await page.screenshot({ path: `stuck-${account}.png` }).catch(() => {}); process.exit(1); });
const news = (await (await s.context.request.get(`${s.base}/api/profile/unlocks`)).json()).unlocks, keys = (kind) => news.filter((u) => u.kind === kind).map((u) => u.key);
await s.context.request.post(`${s.base}/api/profile/unlocks/seen`, { data: { borders: keys('border'), badges: keys('badge') } });
await page.goto(`${s.base}/`); await page.locator('button[aria-label^="Profile"]:visible').first().click(); await page.waitForTimeout(2500);
const d = page.locator('dialog.border-picker[open]');
for (let i = 0; i < 4 && !(await d.count()); i++) { await page.locator('.profile-collection-button:visible').first().click(); await d.waitFor({ timeout: 25000 }).catch(() => {}); }
await d.locator('.border-tile-name', { hasText: 'Monday Club' }).first().waitFor({ timeout: 60000 }); await page.waitForTimeout(1500);
let bad = 0;
for (const size of S) {
  const [width, height] = size.split('x').map(Number); await page.setViewportSize({ width, height }); await page.waitForTimeout(250);
  for (const [key, name] of [['streak', /^(Seven St|Locked In|Hundred)/], ['monday', /^Monday Club/], ['iron', /^Iron/], ['seasons', /Seasons$/]]) {
    await page.evaluate(([src]) => { const q = 'dialog.border-picker[open] ', n = new RegExp(src); [...document.querySelectorAll(q + '.border-tile')].find((t) => n.test(t.querySelector('.border-tile-name').textContent.trim())).click(); }, [name.source]); await page.waitForTimeout(80); await page.evaluate(() => [...document.querySelectorAll('dialog.border-picker[open] .border-tiers button')].at(-1)?.click()); await page.waitForTimeout(120);
    const r = await page.evaluate(() => { const c = document.querySelector('dialog.border-picker[open] .border-preview-copy'), box = c.getBoundingClientRect(); const cut = [...c.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && e.clientWidth).map((e) => e.className); const out = [...c.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > box.right + 1).map((e) => e.className || e.tagName); return { side: document.documentElement.scrollWidth - innerWidth, cut, out, lines: Math.round(c.querySelector('.border-preview-requirement').getBoundingClientRect().height / 19.6), rows: new Set([...c.querySelectorAll('.border-tiers button')].map((b) => Math.round(b.getBoundingClientRect().top))).size }; });
    if (r.side > 0 || r.cut.length || r.out.length) { bad++; console.log(size, key, JSON.stringify(r)); }
    if (key === 'iron' || size === '1440x900') await page.screenshot({ path: `${out}/${key}-${size}.png` });
  }
}
console.log(account, scheme || 'light', S.length, 'sizes', bad, 'problems; console', JSON.stringify(s.problems)); await s.close();
