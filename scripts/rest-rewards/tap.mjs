import { start } from './lib.mjs';
const [port, account, wait = 0] = process.argv.slice(2);
const s = await start({ port: +port, account, device: '390x844', goto: false }); const { page } = s;
await page.goto(`${s.base}/`); await page.locator('button[aria-label^="Profile"]:visible').first().click(); const c = page.locator('.profile-collection-button:visible').first(); await c.waitFor(); await page.waitForTimeout(+wait);
await page.evaluate(() => { window.L = []; for (const t of ['pointerdown','click']) document.addEventListener(t, (e) => L.push([t, Math.round(performance.now()), e.target.className?.baseVal ?? e.target.className]), true); new MutationObserver((m) => m.forEach((x) => x.removedNodes.forEach((n) => n.querySelector?.('.profile-collection-button') && L.push(['removed', Math.round(performance.now())])))).observe(document.body, { childList: true, subtree: true }); });
await c.click(); const open = await page.locator('dialog.border-picker[open]').waitFor({ timeout: 8000 }).then(() => true, () => false);
console.log(port, account, wait, open, JSON.stringify(await page.evaluate(() => L))); await s.close();
