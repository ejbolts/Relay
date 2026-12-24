import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from '../unsaved/ready.mjs';
const [port, tag, scheme = 'light', account = 'sample-edge'] = process.argv.slice(2);
const s = await open({ port, account, device: '390x844', context: { colorScheme: scheme } }); const { page } = s; await ready(page);
await page.locator('.app-tab').first().click(); await page.getByRole('button', { name: /^Edit split$/ }).first().click();
const ed = page.locator('dialog.routine-editor-screen'); await ed.waitFor(); await page.waitForTimeout(700);
const hits = (sel) => page.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + r.height / 2; const ok = [[-21, 0], [21, 0], [0, -21], [0, 21]].map(([a, b]) => { const h = document.elementFromPoint(x + a, y + b); return h === e || e.contains(h) ? 1 : 0; }).join(''); return `${e.getAttribute('aria-label') ?? e.textContent.trim().slice(0, 18)} ${Math.round(r.width)}x${Math.round(r.height)} hits ${ok}`; }), sel);
await page.setViewportSize({ width: 390, height: 1400 }); await ed.evaluate((e) => (e.scrollTop = 0)); console.log(tag, 'help', JSON.stringify(await hits('.split-volume .auth-help-button')));
await page.getByRole('button', { name: /All splits/ }).click(); await page.waitForTimeout(900);
for (const w of [320, 360, 390, 440, 1440]) { await page.setViewportSize({ width: w, height: 1400 }); await page.waitForTimeout(250);
  console.log(tag, w, JSON.stringify(await hits('.split-preview-controls button, .split-plan-exercises > summary')), await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]));
  const h = page.locator('.split-preview-heading'); if (await h.count()) await h.first().locator('xpath=..').screenshot({ path: `lib-${tag}-${w}.png` }); await page.screenshot({ path: `libs-${tag}-${w}.png` }); }
await s.close();
