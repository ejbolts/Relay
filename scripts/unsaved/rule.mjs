import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from './ready.mjs';
const s = await open({ port: 8284, account: 'sample-regular', device: '390x844' }); const { page } = s; await ready(page);
await page.goto(`${s.base}/#settings`); await page.reload(); await page.locator('.settings-category-card').first().waitFor();
await page.locator('.settings-category-card:visible').filter({ hasText: 'Account' }).click(); await page.locator('.sharing-visibility').waitFor(); await page.waitForTimeout(400);
await page.locator('.sharing-visibility input[value="private"]').check(); await page.waitForTimeout(300);
console.log(await page.evaluate(() => { const e = document.querySelector('.sharing-unchanged'); const out = [getComputedStyle(e).fontSize, getComputedStyle(e).margin, getComputedStyle(document.documentElement).fontSize, e.parentElement.className]; for (const sheet of document.styleSheets) { const walk = (rules) => { for (const r of rules) { if (r.cssRules?.length && !r.selectorText) walk(r.cssRules); else if (r.selectorText && r.style && (r.style.fontSize || r.style.margin) && e.matches(r.selectorText)) out.push(r.selectorText + ' {' + r.style.cssText + '}'); } }; try { walk(sheet.cssRules); } catch {} } return out; }));
await s.close();
