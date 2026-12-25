// skip.mjs: the skip link on every screen, by real keys.
import { open } from './tools/relay.mjs';
const [port='8451', account='sample-admin', device='390x844'] = process.argv.slice(2);
const { page, close, problems } = await open({ port, account, device });
const k = async (key, wait=0) => { await page.keyboard.press(key); if (wait) await page.waitForTimeout(wait); };
const top = () => page.evaluate(() => { const m=document.createElement('button'); document.body.prepend(m); m.focus(); m.remove(); });
const what = () => page.evaluate(() => { const a=document.activeElement; const r=a.getBoundingClientRect(); return `${a.tagName.toLowerCase()}.${String(a.className).split(' ').slice(0,2).join('.')} "${(a.getAttribute('aria-label')||a.textContent.trim()).replace(/\s+/g,' ').slice(0,40)}" top ${Math.round(r.top)} outline ${getComputedStyle(a).outlineStyle}`; });
const esc = async () => { for (let i=0;i<5 && await page.locator('dialog[open]').count();i++){ await k('Escape',450);} };
async function run(name) { await esc(); await top(); await k('Tab',60); const link = await what(); await k('Enter',150); const to = await what(); await k('Tab',60); console.log(name.padEnd(16), link.includes('Skip to content')?'link first':'LINK NOT FIRST: '+link, '->', to, '| then', await what()); }
const tab = async (t) => { await esc(); await page.locator('.app-tab',{hasText:t}).click(); await page.waitForTimeout(1100); };
await page.waitForTimeout(1000);
await run('Home'); await tab('Training'); await run('Training'); await page.locator('button:visible',{hasText:/^Exercises$/}).first().click(); await page.waitForTimeout(900); await run('Exercises');
await tab('Social'); await run('Social'); await page.locator('button:visible',{hasText:/^Friends/}).first().click(); await page.waitForTimeout(700); if (await page.locator('.friend-open:visible').count()) { await page.locator('.friend-open:visible').first().click(); await page.waitForTimeout(1500); await run('Friend profile'); }
await tab('Body'); await run('Body'); await tab('Home');
await page.getByRole('button',{name:/^Profile/}).first().click(); await page.waitForTimeout(1200); await run('Own profile'); await tab('Home');
await page.getByRole('button',{name:'Video logger'}).first().click().catch(()=>{}); await page.waitForTimeout(900); await run('Videos'); await tab('Home');
await page.getByRole('button',{name:'Settings'}).first().click(); await page.waitForTimeout(900); await run('Settings'); const ad=page.locator('main button:visible',{hasText:/^Admin/}).first(); if (await ad.count()) { await ad.click(); await page.waitForTimeout(1200); await run('Admin'); }
await tab('Home'); await esc();
const empty = page.getByRole('button',{name:/^(Start empty workout|Empty)/}).first(); if (await empty.count()) await empty.click(); else await page.locator('.app-tab-start').click(); await page.waitForTimeout(1500);
console.log('live sheet, focus:', await what()); await run('Live sheet'); 
let out=0; for (let i=0;i<60;i++){ await k('Tab'); if (!(await page.evaluate(()=>!!document.activeElement.closest('.live-workout-sheet')))) out++; } console.log('Tab 60 times inside the sheet, outside it:', out);
// a pop-up keeps the focus as well
await k('Escape',700); await tab('Training'); await page.locator('button:visible',{hasText:/^Sessions$/}).first().click(); await page.waitForTimeout(700); await page.locator('.history-calendar-panel [data-date].past').last().click(); await page.waitForTimeout(700); out=0; for (let i=0;i<25;i++){ await k('Tab'); if (await page.evaluate(()=>document.activeElement.className.includes?.('skip-link'))) out++; } console.log('pop-up open, 25 Tabs, skip link reached:', out);
console.log('problems', problems); await close();
