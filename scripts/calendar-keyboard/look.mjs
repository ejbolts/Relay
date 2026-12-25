import { open, dismissPrompts } from './tools/relay.mjs';
const { page, close } = await open({ port:'8451', account:'sample-heavy', device:'390x844' }); page.setDefaultTimeout(6000); await dismissPrompts(page);
const st = async (l) => console.log(l, await page.evaluate(()=>JSON.stringify({ hash:location.hash, dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.className+':'+d.innerText.slice(0,60).replace(/\n/g,'|')), head:[...document.querySelectorAll('.overlay-screen-header')].filter(e=>e.getClientRects().length).map(e=>e.innerText.slice(0,40)+(e.closest('main')?' in main':' outside')), buttons:[...document.querySelectorAll('main button')].filter(b=>b.getClientRects().length).slice(0,14).map(b=>(b.getAttribute('aria-label')||b.innerText).slice(0,28).replace(/\n/g,'/')) })));
await page.locator('main button',{hasText:/^Edit split$/}).locator('visible=true').first().click(); await page.waitForTimeout(2500); await st('Edit split'); await page.screenshot({ path:'px/look-split.png' });
await page.goto('http://127.0.0.1:8451/#settings'); await page.reload(); await page.waitForTimeout(2500); await dismissPrompts(page); await st('Settings');
await close();
