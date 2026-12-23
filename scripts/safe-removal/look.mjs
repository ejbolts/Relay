import { go, press } from './lib.mjs';
const r = await go({ port: +process.argv[2], account: 'sample-regular' }); const { page } = r;
await page.waitForTimeout(1500);
console.log((await page.locator('main:visible, .next-session:visible').first().innerText().catch((e) => String(e))).slice(0, 500));
console.log('buttons', await page.locator('.next-session-actions button').allInnerTexts(), await page.locator('dialog[open]').allInnerTexts());
await page.screenshot({ path: 'look1.png' });
const live = await (await r.context.request.get(`${r.base}/api/active-workout`)).json(); console.log('live', live.revision, !!live.draft);
const b = page.locator('.next-session-actions .primary').first(); if (await b.count()) { await press(page, b); await page.waitForTimeout(4000); await page.screenshot({ path: 'look2.png' }); console.log('after', await page.locator('dialog[open]').allInnerTexts(), await page.evaluate(() => location.hash), await page.locator('.live-workout-sheet').count()); }
for (let i = 0; i < 4 && await page.locator('dialog[open]').count(); i++) { await press(page, page.locator('dialog[open] button', { hasText: /^Got it$/ }).first()).catch(() => {}); await page.waitForTimeout(800); }
await page.waitForTimeout(3000); await page.screenshot({ path: 'look3.png' }); console.log('cards', await page.locator('.live-workout-sheet .movement-card').count(), await page.locator('.live-workout-sheet').first().evaluate((e) => e.outerHTML.slice(0, 300) + ' TEXT ' + e.innerText.slice(0, 300)));
console.log(r.problems); await r.close();
