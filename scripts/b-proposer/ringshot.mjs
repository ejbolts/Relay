// Looping animations as shipped, and the same look drawn with transform/opacity only: main-thread ms in 5 s, and frames at fixed times.
import { launch, phone, clearPrompts, settle } from '/tmp/relay-review/b-browser/lib.mjs';
const [port=8221,account='sample-heavy',cpu=4,shots='']=process.argv.slice(2);
const CSS=`
.calendar-today-ring::after{content:none!important}
.calendar-today-ring>.rip{position:absolute;inset:-7px;border-radius:calc(var(--today-ring-radius) + 7px);overflow:visible;
 -webkit-mask:linear-gradient(#000 0 0),linear-gradient(#000 0 0);padding:7px;
 -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.calendar-today-ring>.rip::before{content:'';position:absolute;inset:0;border-radius:inherit;background:var(--day-ring,var(--p-accent));animation:xrip 2.4s ease-out infinite}
@keyframes xrip{0%,100%{transform:scale(var(--s,.78));opacity:.9}70%,80%{transform:scale(1);opacity:0}90%{transform:scale(var(--s,.78));opacity:0}}
.presence-dot.workout{animation:none!important;isolation:isolate;border-color:transparent!important;background:none!important}
.presence-dot.workout::before,.presence-dot.workout::after{content:'';position:absolute;inset:-2.5px;border-radius:50%}
.presence-dot.workout::before{z-index:1;border:2.5px solid var(--p-surface);background:var(--p-accent);background-clip:border-box}
.presence-dot.workout::after{inset:-8.5px;background:var(--p-accent);animation:xpulse 1.8s ease-out infinite}
@keyframes xpulse{0%{transform:scale(.52);opacity:.6}70%,100%{transform:scale(1);opacity:0}}
.friend-activity-kind.live::before{will-change:opacity}
`;
const browser=await launch(); const p=await phone(browser,port,account,{}); const {page,cdp}=p; await page.goto(p.base+'/'); await page.waitForSelector('.next-session h2, .live-session'); await clearPrompts(page,6000); await page.waitForTimeout(3000); await p.throttle(+cpu); await cdp.send('Performance.enable');
const m=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
const five=async()=>{const a=await m();await page.waitForTimeout(5000);const b=await m();return `${Math.round((b.TaskDuration-a.TaskDuration)*1000)} ms (style ${b.RecalcStyleCount-a.RecalcStyleCount}, layout ${b.LayoutCount-a.LayoutCount})`;};
const names=()=>page.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running').map(a=>(a.animationName||'t')+a.effect.pseudoElement));
const on=()=>page.evaluate((css)=>{const s=document.createElement('style');s.id='xx';s.textContent=css;document.head.append(s);for(const r of document.querySelectorAll('.calendar-today-ring')){const e=document.createElement('i');e.className='rip';const w=r.offsetWidth;e.style.setProperty('--s',(w/(w+14)).toFixed(3));r.append(e);}return [...document.querySelectorAll('.calendar-today-ring')].map(r=>[r.offsetWidth,r.offsetHeight]);},CSS);
const off=()=>page.evaluate(()=>{document.getElementById('xx')?.remove();document.querySelectorAll('.rip').forEach(e=>e.remove());});
if(shots){ const at=async(tag)=>{for(const t of [100,500,1000,1500]){await page.evaluate((t)=>document.getAnimations().forEach(a=>{a.pause();a.currentTime=t;}),t);const r=await page.evaluate(()=>{const e=[...document.querySelectorAll('.calendar-today-ring')].find(e=>e.checkVisibility());e.scrollIntoView({block:'center',behavior:'instant'});return 1});await page.waitForTimeout(700);const r2=await page.evaluate(()=>{const e=[...document.querySelectorAll('.calendar-today-ring')].find(e=>e.checkVisibility());const b=e.getBoundingClientRect();return{x:b.x-30,y:b.y-20,width:b.width+60,height:b.height+40}});await page.waitForTimeout(200);await page.screenshot({path:`look/ring-${tag}-${t}.png`,clip:r2});
  const q=await page.evaluate(()=>{const e=[...document.querySelectorAll('.presence-dot.workout')].find(e=>e.checkVisibility());if(!e)return null;e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect();return{x:b.x-24,y:b.y-24,width:60,height:60}});if(q){await page.waitForTimeout(150);await page.screenshot({path:`look/dot-${tag}-${t}.png`,clip:q});}}};
 await at('old'); console.log(await on()); await at('new'); await browser.close(); process.exit(); }
console.log('running',await names());
for(let i=0;i<3;i++){console.log('shipped',await five());console.log('sizes',JSON.stringify(await on()));await settle(page,400);console.log('new    ',await five());await page.evaluate(()=>document.getAnimations().forEach(a=>a.pause()));console.log('paused ',await five());await page.evaluate(()=>document.getAnimations().forEach(a=>a.play()));await off();await settle(page,400);}
await browser.close();
