import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from './ready.mjs';
const s = await open({ port: process.argv[2], account: 'sample-regular', device: '390x844' });
await ready(s.page);
console.log(JSON.stringify(await s.page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /Resume|Start workout/.test(b.textContent)).map((b) => [b.textContent, b.className, b.getBoundingClientRect().width, b.closest('main') !== null, b.parentElement.className])), null, 1));
await s.close();
