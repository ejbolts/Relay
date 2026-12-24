import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from './ready.mjs';
const s = await open({ port: 8284, account: 'sample-regular', device: '320x568' }); const { page } = s; await ready(page);
await page.goto(`${s.base}/#settings`); await page.reload(); await page.locator('.settings-category-card').first().waitFor();
await page.locator('.settings-category-card:visible').filter({ hasText: 'Account' }).click(); await page.locator('.sharing-visibility').waitFor(); await page.waitForTimeout(400);
await page.locator('.sharing-visibility input[value="private"]').check(); await page.waitForTimeout(300);
for (const w of [320, 330, 340]) { await page.setViewportSize({ width: w, height: 568 }); await page.waitForTimeout(200);
console.log(w, await page.evaluate(() => { const e = document.querySelector('.profile-sharing > p[role=status]'); e.textContent = 'Not changed yet. Your profile is still friends only.'; const n = e.firstChild, words = []; let last; for (const m of n.data.matchAll(/\S+/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const t = Math.round(r.getBoundingClientRect().top); if (t !== last) words.push([]); last = t; words.at(-1).push(m[0]); } return words.map((x) => x.join(' ')); })); }
await s.close();
