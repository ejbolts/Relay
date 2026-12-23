// Does "Training days" ever read 0 (or another wrong figure) while Home opens? node tdays.mjs port account cpu cold|warm runs [slowApiMs]
import { launch, phone, clearPrompts } from './lib.mjs';
const [port=8121,account='sample-heavy',cpu=6,kind='cold',runs=3,slow='0',route='']=process.argv.slice(2);
const init=()=>{try{localStorage.setItem('gym-logger-week-card-view','calendar')}catch{};const log=window.__td=[];let last='';const read=()=>{const st=document.querySelector('.consistency-stats');const pend=document.querySelectorAll('.pending-value').length;const all=[...document.querySelectorAll('.consistency-stats > div, .pulse-kpis > *, .today-screen .week-card header, .week-card-summary')].map(e=>e.textContent.trim().replace(/\s+/g,' ')).join(' | ');const s=(st?'vis='+st.checkVisibility()+' ':'')+all+' pend='+pend;if(s!==last){last=s;log.push([Math.round(performance.now()),s.slice(0,420)]);}};new MutationObserver(read).observe(document,{subtree:true,childList:true,characterData:true,attributes:true});};
const browser=await launch(); let p=await phone(browser,port,account,{});
if(kind==='warm'){await p.page.goto(p.base+'/');await p.page.waitForFunction(()=>navigator.serviceWorker?.controller,null,{timeout:60000});await clearPrompts(p.page,3000);await p.page.waitForTimeout(7000);await p.page.close();}
for(let i=0;i<+runs;i++){ if(kind==='cold'&&i){await p.context.close();p=await phone(browser,port,account,{});}
 const page=await p.context.newPage(); await page.addInitScript(init); const c=await p.context.newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate',{rate:+cpu});
 if(+slow) await page.route(u=>u.pathname.startsWith('/api/')&&(!route||u.pathname.includes(route)),async r=>{await new Promise(f=>setTimeout(f,+slow));await r.continue();});
 await page.goto(p.base+'/',{waitUntil:'commit'}); await page.waitForTimeout(9000+ +slow); console.log('\n--- run',i,kind,'cpu',cpu,'slow',slow,route); for(const [t,s] of await page.evaluate(()=>window.__td)) console.log(t,s); await page.close(); }
await browser.close();
