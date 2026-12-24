// What is on top after the "own rep range" step has closed its popups? Six times over.
import { start, editor } from '/tmp/relay-review/review-split-wraps/lib.mjs';
import { clearDialogs } from '/tmp/relay-review/split-wraps/tools/wrap-screens.mjs';
const port = process.argv[2];
const s = await start(port, 'sample-edge', 'light', '390x844', '100', 3000); const { page } = s;
const top = () => page.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((d) => (d.querySelector('h1,h2,h3')?.textContent ?? d.className).slice(0, 40)));
const ed = await editor(page); const select = page.locator('.routine-exercise-plan select:visible').first();
await select.selectOption({ index: (await select.locator('option').count()) - 1 }); await page.waitForTimeout(300);
console.log(port, 'changed, open:', JSON.stringify(await top()));
for (let i = 0; i < 6; i++) { const t = Date.now(); await clearDialogs(page, 700); console.log(port, 'after closing all', i + 1, JSON.stringify(await top()), Date.now() - t, 'ms'); if (!(await top()).length) break; }
await s.close();
