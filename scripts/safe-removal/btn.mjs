import { go, logger, cards } from './lib.mjs';
const r = await go({ port: 8277 }); const { page } = r; await logger(page);
console.log(await cards(page).nth(0).evaluate((c) => [...c.querySelectorAll('button,[role=button],summary')].slice(0, 26).map((b) => `${b.className} | ${b.getAttribute('aria-label') ?? b.textContent.trim().slice(0, 30)} | ${b.getAttribute('aria-expanded')}`).join('\n')));
await r.close();
