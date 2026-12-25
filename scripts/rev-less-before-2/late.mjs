// late.mjs <port> <abort|reopen>: abort = every late script fails; which text does each tab, bell, start menu and logger show? reopen = reload on every tab and with a live workout, open by address
import fs from 'node:fs'; import { open, contextOptions, PASSWORD, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); const [port, mode] = process.argv.slice(2); const base = `http://127.0.0.1:${port}`; const out = {}; const errors = [];
const browser = await chromium.launch();
const start = async (account) => {
  const context = await browser.newContext({ ...contextOptions('390x844'), reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.request.post(`${base}/api/auth/login`, { data: { username: account, password: PASSWORD } });
  await context.request.put(`${base}/api/app-notices`, { data: { release_seen: '99.0.0', weekly_review_seen: new Date().toISOString().slice(0, 10) } });
  const page = await context.newPage(); page.on('pageerror', (e) => errors.push(e.message.slice(0, 160))); return page;
};
const text = (page) => page.evaluate(() => { const d = [...document.querySelectorAll('dialog[open], .live-workout-sheet')].pop(); return (d ?? document.querySelector('main') ?? document.body).innerText.replace(/\s+/g, ' ').slice(0, 260); });
if (mode === 'abort') {
  const page = await start('sample-regular');
  await page.route(/assets\/(?!index-|App-|ProfileAvatar-).*\.js/, (r) => r.abort());
  await page.goto(base); await page.locator('.app-tab').first().waitFor(); await page.waitForTimeout(3000); out.home = await text(page);
  for (const t of ['Training', 'Social', 'Body']) { await page.locator('.app-tab', { hasText: t }).first().evaluate((el) => el.click()); await page.waitForTimeout(2500); out[t] = await text(page); }
  await page.locator('.app-tab', { hasText: 'Home' }).first().evaluate((el) => el.click()); await page.waitForTimeout(500);
  await page.locator('button[aria-label*="otification"]').first().evaluate((el) => el.click()); await page.waitForTimeout(2500); out.bell = await text(page); await page.keyboard.press('Escape');
  await page.unroute(/assets\/(?!index-|App-|ProfileAvatar-).*\.js/); await page.locator('.app-tab', { hasText: 'Training' }).first().evaluate((el) => el.click()); await page.waitForTimeout(800);
  const again = page.getByRole('button', { name: /try again|reload/i }).first(); if (await again.count()) { await again.evaluate((el) => el.click()); await page.waitForTimeout(3500); } out['Training, line back'] = await text(page);
} else {
  const page = await start('sample-regular');
  await page.goto(base); await page.locator('.app-tab').first().waitFor(); await dismissPrompts(page, 600);
  for (const t of ['Training', 'Social', 'Body']) { await page.locator('.app-tab', { hasText: t }).first().evaluate((el) => el.click()); await page.waitForTimeout(1200); const url = page.url().replace(base, ''); await page.reload(); await page.locator('.app-tab').first().waitFor(); await page.waitForTimeout(2200); out[`reload on ${t} ${url}`] = await text(page); }
  for (const hash of ['#training', '#social', '#body', '#cardio', '#settings', '#profile', '#exercises', '#admin']) { const p = await page.context().newPage(); p.on('pageerror', (e) => errors.push(e.message.slice(0, 160))); await p.goto(`${base}/${hash}`); await p.locator('.app-tab').first().waitFor(); await p.waitForTimeout(1500); out[`by address ${hash}`] = await text(p); await p.close(); }
  await page.locator('.app-tab-start').first().evaluate((el) => el.click()); await page.waitForTimeout(700); await page.locator('.start-menu-option[aria-label^="Up next"], .start-menu-option').first().evaluate((el) => el.click()); await page.locator('.live-workout-sheet').waitFor({ timeout: 15000 }); await page.waitForTimeout(1500);
  await page.reload(); await page.locator('.app-tab, .live-workout-sheet').first().waitFor(); await page.waitForTimeout(2500); out['live workout after reload'] = await text(page);
}
fs.writeFileSync(`late-${mode}-${port}.txt`, Object.entries(out).map(([k, v]) => `${k}: ${v}`).join('\n') + `\nerrors: ${errors.join(' | ')}\n`); await browser.close();
