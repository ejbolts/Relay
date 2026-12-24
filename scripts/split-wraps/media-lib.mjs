// Pictures of the split library, with the touch areas measured: node media-lib.mjs <port> <before|after> <device> <account> [scheme]
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from '../unsaved/ready.mjs';
const [port, state, device, account, scheme = 'light'] = process.argv.slice(2);
const s = await open({ port, account, device, context: { colorScheme: scheme } }); const { page } = s; await ready(page);
const name = (n) => `/tmp/relay-review/media/split-wraps/${n}-${state}${scheme === 'dark' ? '-dark' : ''}${account === 'sample-regular' ? '' : `-${account.slice(7)}`}-${device}.png`;
await page.locator('.app-tab').first().click(); await page.getByRole('button', { name: /^Edit split$/ }).first().click(); await page.locator('.split-editor-all').click(); await page.locator('.split-library-templates').waitFor(); await page.waitForTimeout(900);
const area = (sel) => page.locator(sel).first().evaluate((e) => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); let a = 1e9, b = -1, c = 1e9, d = -1; for (let x = r.x - 24; x < r.right + 24; x += 1) for (let y = r.y - 24; y < r.bottom + 24; y += 1) if (e.contains(document.elementFromPoint(x, y))) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return [Math.round(b - a) + 1, Math.round(d - c) + 1]; });
await page.screenshot({ path: name('split-library') });
const out = { calendar: await area('.split-calendar-toggle'), next: await area('[aria-label="Next preview week"]'), plan: await area('.split-plan-exercises > summary') };
// Presses that must still do their work.
const label = page.locator('.split-preview-controls > span').first(); const before = await label.innerText(); await page.getByRole('button', { name: 'Next preview week' }).first().click(); await page.waitForTimeout(300); out.nextWorks = (await label.innerText()) !== before; await page.getByRole('button', { name: 'Previous preview week' }).first().click(); await page.waitForTimeout(300); out.previousWorks = (await label.innerText()) === before;
await page.locator('.split-plan-exercises > summary').first().click(); await page.waitForTimeout(400); out.muscles = await area('.routine-muscle-toggle');
await page.locator('.routine-muscle-toggle').first().click(); await page.waitForTimeout(300); out.musclesOn = await page.locator('.routine-muscle-toggle').first().getAttribute('aria-pressed'); await page.locator('.routine-muscle-toggle').first().click();
await page.locator('.split-plan-exercises > summary').first().evaluate((e) => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300); await page.screenshot({ path: name('split-library-plan') });
out.sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
console.log(device, state, account, scheme, JSON.stringify(out), 'problems', JSON.stringify(s.problems)); await s.close();
