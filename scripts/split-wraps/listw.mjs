import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from '../unsaved/ready.mjs';
const [port, tag, scheme = 'light'] = process.argv.slice(2);
const s = await open({ port, account: 'sample-edge', device: '390x844', context: { colorScheme: scheme } }); const { page } = s; await ready(page);
await page.locator('.app-tab').first().click(); await page.getByRole('button', { name: /^Edit split$/ }).first().click();
await page.locator('dialog.routine-editor-screen').waitFor(); await page.waitForTimeout(900); await page.locator('.split-volume-row').first().click(); await page.locator('.split-muscle-list').waitFor(); await page.waitForTimeout(400);
for (const w of [320, 344, 360, 375, 390, 402, 412, 440, 1440]) { await page.setViewportSize({ width: w, height: 1000 }); await page.waitForTimeout(200);
  console.log(tag, w, JSON.stringify(await page.locator('.split-muscle-list').evaluate((u) => { const lines = (x) => { const g = document.createRange(); g.selectNodeContents(x); return new Set([...g.getClientRects()].map((q) => Math.round(q.top / 6))).size; }; return { list: u.clientWidth, height: Math.round(u.getBoundingClientRect().height), names: [...u.querySelectorAll('strong')].map((e) => lines(e)), days: [...u.querySelectorAll('small')].map((e) => Math.round(e.getBoundingClientRect().height)) }; })));
  if ([320, 360, 390, 440].includes(w)) await page.locator('.split-muscle-sheet').screenshot({ path: `sheet-${tag}-${w}.png` }); }
await s.close();
