// Two ways to show the best streak and the rule, on one build: A as built, B rearranged in the page.
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { calm } from './calm.mjs';
import { mkdirSync } from 'node:fs';
mkdirSync('shots/layouts', { recursive: true });
const { page, close, problems } = await open({ port: 8271, account: 'sample-oneweek', device: '390x844' });
page.setDefaultTimeout(40000);
await page.locator('.week-card').waitFor(); await calm(page);
await page.locator('.week-card-switch').click(); await page.waitForTimeout(900);
const measure = (tag) => page.evaluate((tag) => { const s = document.querySelector('.week-card .consistency-stats'); const t = (e) => e.getBoundingClientRect(); const q = s.querySelector('.auth-help-button'); return { tag, w: innerWidth, statsHeight: Math.round(t(s).height), rows: new Set([...s.children].map((d) => Math.round(t(d).top))).size, tops: [...s.querySelectorAll(':scope>div>b')].map((b) => +t(b).top.toFixed(1)), help: q && [t(q).width, t(q).height], note: document.querySelector('.try-note') && Math.round(t(document.querySelector('.try-note')).height), side: document.documentElement.scrollWidth > innerWidth }; }, tag);
for (const variant of ['a', 'b']) {
  if (variant === 'b') await page.evaluate(() => { const s = document.querySelector('.week-card .consistency-stats'); s.querySelector('.help-popup').style.display = 'none'; const small = s.querySelector(':scope>div>small'); small.style.display = 'none'; s.style.marginBottom = '0.375rem'; const p = document.createElement('p'); p.className = 'try-note'; p.textContent = 'Best streak 32 weeks. A streak allows two weeks off in any eight.'; p.style.cssText = 'margin:0 0 0.875rem;color:var(--p-muted);font-size:0.75rem;line-height:1.4'; s.after(p); });
  for (const w of [320, 360, 390, 440]) { await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(300); console.log(JSON.stringify(await measure(variant))); await page.locator('.week-card').screenshot({ path: `shots/layouts/${variant}-${w}.png` }); }
  if (variant === 'a') { await page.setViewportSize({ width: 390, height: 844 }); await page.locator('.week-card .auth-help-button').click(); await page.waitForTimeout(700); await page.screenshot({ path: 'shots/layouts/a-popup-390.png' }); await page.keyboard.press('Escape'); await page.waitForTimeout(500); }
}
console.log(problems); await close();
