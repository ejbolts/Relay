import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { calm } from './calm.mjs';
const { page, close } = await open({ port: Number(process.argv[2]), account: 'sample-regular', device: '320x568' });
page.setDefaultTimeout(60000);
await page.waitForFunction(() => /workout/.test(document.querySelector('.week-card header')?.textContent ?? '')); await calm(page);
console.log(process.argv[2], JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.week-strip-type')].map((e) => [e.textContent, e.clientWidth, e.scrollWidth, +e.closest('.week-strip-day').getBoundingClientRect().width.toFixed(1)]))));
await close();
