import { start } from './lib.mjs';
const [port, device = '390x844'] = process.argv.slice(2);
const h = await start({ port, account: 'sample-regular', device }); const { page, wait, editor, q } = h;
const toLib = async () => { await h.openEditor(); await editor.locator('.split-editor-all').click(); await wait(800); };
const cardEdit = async () => { await page.locator('.routine-card').first().evaluate((c) => { if (!c.open) c.querySelector('summary').click(); }); await wait(300); await page.locator('.routine-card[open] .routine-actions button', { hasText: 'Edit split' }).first().click(); await editor.waitFor(); await wait(500); };
try {
await toLib(); await h.st('library');
// leave the library to a place that pushes, then Back so Forward exists
const hb = page.locator('header button:visible'); console.log((await hb.evaluateAll((x) => x.map((b) => b.getAttribute('aria-label') || b.innerText))).join(' / ')); await page.locator('header button[aria-label="Settings"]:visible').first().click(); await wait(1000); await h.st('settings');
await h.back(2500); await h.st('Back to library');
if (!(await editor.count())) await cardEdit(); await h.st('card editor'); await h.fwd(); await h.st('A Forward, unchanged');
await h.back(2500); await h.st('A Back');
if (!(await editor.count())) await cardEdit(); await h.plus(); await h.st('B changed');
await h.fwd(); await h.st('B Forward'); 
await h.keep(); await h.st('B Keep');
await h.back(1500); await h.st('B Back'); await page.screenshot({path:'fwd-1.png'}); await h.discard(); await wait(800); await h.st('B Discard, expected home'); await page.screenshot({path:'fwd-2.png'});
await h.back(2000); await h.st('then Back 1'); await h.back(2000); await h.st('then Back 2');
} catch (e) { console.log('FAILED', e.message.split('\n')[0], e.stack.match(/a3.mjs:\d+/g)); await page.screenshot({ path: 'fail-a3.png' }); }
console.log('problems', JSON.stringify(h.s.problems)); await h.s.close();
