import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { calm } from './calm.mjs';
const { page, close } = await open({ port: 8271, account: 'sample-heavy', device: '320x568' });
page.setDefaultTimeout(90000);
await page.locator('.week-card').waitFor(); await calm(page);
await page.evaluate(() => document.querySelector('.week-card-switch').click()); await page.waitForTimeout(1500);
console.log(JSON.stringify(await page.evaluate(() => { const s = [...document.querySelectorAll('.consistency-stats')].find((e) => e.checkVisibility()); const kids = [...s.children]; const need = (t, l) => { kids[0].querySelector('b').firstChild.textContent = t; kids[0].querySelector('span').textContent = l; return kids.map((k) => +k.getBoundingClientRect().width.toFixed(1)); }; return { room: s.getBoundingClientRect().width, w270: need('270 ', 'Streak'), best: need('270 ', 'Best streak'), w1040: need('1040 ', 'Best streak'), w9: need('9 ', 'Best streak') }; })));
await close();
