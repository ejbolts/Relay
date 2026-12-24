// The real touch area of the "?" beside Weekly volume: every point around it that presses it.
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from '../unsaved/ready.mjs';
const [port, tag] = process.argv.slice(2);
const s = await open({ port, account: 'sample-regular', device: '390x844' }); const { page } = s; await ready(page);
await page.locator('.app-tab').first().click(); await page.getByRole('button', { name: /^Edit split$/ }).first().click();
await page.locator('dialog.routine-editor-screen').waitFor(); await page.waitForTimeout(900);
for (const w of [320, 360, 390, 440]) { await page.setViewportSize({ width: w, height: 1000 }); await page.waitForTimeout(200);
  console.log(tag, w, JSON.stringify(await page.evaluate(() => { const e = document.querySelector('.split-volume .auth-help-button'); const r = e.getBoundingClientRect(); let a = 1e9, b = -1, c = 1e9, d = -1; for (let x = r.x - 30; x < r.right + 30; x += 1) for (let y = r.y - 30; y < r.bottom + 30; y += 1) if (e.contains(document.elementFromPoint(x, y))) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } const row = [...document.querySelectorAll('.split-volume-row')].slice(0, 2).map((q) => { const t = q.getBoundingClientRect(); return [Math.round(t.height), [t.y + 1, t.bottom - 2].map((y) => q.contains(document.elementFromPoint(t.right - 12, y)))]; }); return { touch: [Math.round(b - a) + 1, Math.round(d - c) + 1], row }; }))); }
await s.close();
