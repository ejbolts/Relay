import { launch, phone, clearPrompts, settle } from '/tmp/relay-review/b-browser/benchlib.mjs';
const b = await launch(); const p = await phone(b, 8267, 'sample-regular', { init: `localStorage.setItem('x','h12')` });
await p.page.goto(p.base); await p.page.waitForSelector('.app-tab'); await clearPrompts(p.page, 2500);
await p.page.evaluate(() => { [...document.querySelectorAll('.app-tab')].find((b) => b.textContent.trim() === 'Training').click(); }); for (let i=0;i<12;i++){ await p.page.waitForTimeout(1000); console.log(i, await p.page.evaluate(() => [document.querySelectorAll(".history-card-summary").length, document.querySelectorAll(".history-card").length, [...document.querySelectorAll(".history-card-summary")].filter((e) => e.checkVisibility()).length])); }
console.log(await p.page.evaluate(() => [...document.querySelectorAll('.history-card-summary')].map((e) => [e.checkVisibility(), e.textContent.slice(0, 40)])));
await p.page.screenshot({ path: 'dbg.png' }); console.log(p.errors, await p.page.evaluate(() => location.hash)); await b.close();
