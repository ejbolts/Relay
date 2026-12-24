// node share-sizes.mjs <port> <account> <scheme> : the waiting line with its longest sentence at every size
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from './ready.mjs';
const [port, account, scheme] = process.argv.slice(2);
const sizes = ['320x568', '344x882', '375x667', '384x832', '393x852', '402x874', '412x915', '466x678', '669x951', '690x829', '1440x900', ...Array.from({ length: 13 }, (_, i) => `${320 + i * 10}x780`)];
const s = await open({ port, account, device: '390x844', context: { colorScheme: scheme } }); const { page } = s; await ready(page);
const wait = (ms) => page.waitForTimeout(ms);
const pick = (value) => page.locator(`.sharing-visibility input[value="${value}"]`).check();
try {
  await page.goto(`${s.base}/#settings`); await page.reload(); await page.locator('.settings-category-card').first().waitFor();
  await page.locator('.settings-category-card:visible').filter({ hasText: 'Account' }).click(); await page.locator('.sharing-visibility').waitFor(); await wait(400);
  const start = await page.locator('.sharing-visibility input:checked').getAttribute('value');
  if (start !== 'followers') { await pick('followers'); await page.locator('.sharing-start').click(); await wait(1200); }
  await pick('private'); await wait(300);
  for (const size of sizes) {
    const [width, height] = size.split('x').map(Number); await page.setViewportSize({ width, height }); await wait(250);
    const r = await page.evaluate(() => { const e = document.querySelector('.sharing-unchanged'), b = document.querySelector('.sharing-start').getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(e); const q = e.getBoundingClientRect(); return { text: e.innerText, lines: new Set([...g.getClientRects()].map((x) => Math.round(x.top))).size, inside: q.left >= 0 && q.right <= innerWidth, gap: Math.round(b.top - q.bottom), button: `${Math.round(b.width)}x${Math.round(b.height)}`, wide: document.documentElement.scrollWidth - innerWidth, color: getComputedStyle(e).color, size: getComputedStyle(e).fontSize }; });
    console.log(account, scheme, size, JSON.stringify(r));
  }
  if (start !== 'followers' && start !== 'private') { await pick(start); await page.locator('.sharing-start').click(); await wait(1000); }
} catch (e) { console.log('FAILED', e.message.split('\n')[0], e.stack.match(/share-sizes.mjs:\d+/g)); }
console.log('problems', JSON.stringify(s.problems)); await s.close();
