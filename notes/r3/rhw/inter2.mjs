import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,, port, size='390x844', only='ABCDE'] = process.argv; const [w,h]=size.split('x').map(Number);
const s = await open({ port:+port, account:'sample-regular', device:size, context:{deviceScaleFactor:1} });
const { page, context } = s; const cdp=await context.newCDPSession(page); await cdp.send('Animation.enable');
await page.locator('.app-tab:visible').filter({hasText:'Social'}).evaluate(e=>e.click()); await page.waitForTimeout(3500); await clearDialogs(page,900);
await page.evaluate(()=>{setInterval(()=>{const d=document.querySelector('dialog.unlock-spotlight[open]'); if(d){[...d.querySelectorAll('button')].at(-1)?.click();}},150);
 window.__l=[]; window.__t0=performance.now(); const log=(k,v='')=>window.__l.push(`${Math.round(performance.now()-window.__t0)}ms ${k}${v}`);
 const o=Element.prototype.scrollIntoView; Element.prototype.scrollIntoView=function(a){log('REVEAL '+this.className.slice(0,20)+' bottom=',Math.round(this.getBoundingClientRect().bottom));return o.call(this,a)};
 let tm=0; document.addEventListener('touchmove',()=>{ if(performance.now()-tm>300) log('touchmove'); tm=performance.now();},{passive:true});
 let sy=0; document.addEventListener('scroll',()=>{ if(performance.now()-sy>150) {log('y=',Math.round(scrollY)); sy=performance.now();}},{passive:true}); });
await page.waitForTimeout(1200);
const B=page.locator('.discussion-comments-button:visible');
const place=async(i)=>{await B.nth(i).evaluate((e,h)=>window.scrollBy({top:e.getBoundingClientRect().bottom-(h-95),behavior:'instant'}),h);await page.waitForTimeout(500);};
const start=()=>page.evaluate(()=>{window.__l=[`start y=${Math.round(scrollY)}`];window.__t0=performance.now();});
const end=async(n,ms=3500)=>{await page.waitForTimeout(ms);console.log(n,'|',await page.evaluate(()=>{const c=[...document.querySelectorAll('.comment-composer')].filter(e=>e.offsetWidth);return window.__l.join(' ; ')+` => y=${Math.round(scrollY)} open=${document.querySelectorAll('.discussion-comments-button[aria-expanded="true"]').length} composer bottom=${c.map(e=>Math.round(e.getBoundingClientRect().bottom))}`}));};
const closeAll=async()=>{for(const b of await page.locator('.discussion-comments-button[aria-expanded="true"]:visible').all()) await b.evaluate(e=>e.click()); await page.waitForTimeout(900)};
const drag=async(dy)=>{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:200,y:400}]});for(let k=1;k<=8;k++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:200,y:400+dy*k/8}]});await page.waitForTimeout(16);}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});};
if(only.includes('A')){await place(2);await start();for(const i of [2,3,2,3]){await B.nth(i).evaluate(e=>e.click());await page.waitForTimeout(130);}await end('A four quick taps on two cards',5000);await closeAll();
 await place(1);await start();await B.nth(1).evaluate(e=>e.click());await end('A2 open card 1',3000);await place(2);await start();await B.nth(2).evaluate(e=>e.click());await end('A2 then card 2 below it, card 1 closes',4000);await closeAll();}
if(only.includes('B')){await cdp.send('Animation.setPlaybackRate',{playbackRate:0.1});await place(3);await start();await B.nth(3).evaluate(e=>e.click());await page.waitForTimeout(900);await drag(150);await end('B drag during the glide (glide 10x slower)',5000);await cdp.send('Animation.setPlaybackRate',{playbackRate:1});await closeAll();}
if(only.includes('C')){await place(4);await start();await B.nth(4).evaluate(e=>e.click());await page.waitForFunction(()=>window.__l.some(x=>x.includes('REVEAL')),null,{polling:16,timeout:8000}).catch(()=>console.log('no reveal'));await drag(150);await end('C drag during the smooth scroll',3000);await closeAll();}
if(only.includes('D')){await place(4);await start();await B.nth(4).evaluate(e=>e.click());await page.waitForTimeout(120);await B.nth(4).evaluate(e=>e.click());await end('D open and close at once',2500);}
if(only.includes('E')){await page.route('**/comments?offset=*',async r=>{await new Promise(x=>setTimeout(x,2500));await r.continue();});await place(5);await start();await B.nth(5).evaluate(e=>e.click());await page.waitForTimeout(700);await drag(120);await end('E drag while loading',5000);await closeAll();
 await place(5);await start();await B.nth(5).evaluate(e=>e.click());await page.waitForTimeout(500);await page.keyboard.press('PageUp');await end('E2 PageUp key while loading',5000);}
console.log(s.problems.slice(0,4)); await s.close();
