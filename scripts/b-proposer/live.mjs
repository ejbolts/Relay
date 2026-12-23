// The live workout on several builds, a round each in turn: node live.mjs ports account rounds cpu
import { launch, phone, clearPrompts, settle, tap, stat } from '/tmp/relay-review/b-browser/benchlib.mjs';
const [ports,account,rounds,cpu]=process.argv.slice(2);
const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && (text === undefined || (e.getAttribute('aria-label') ?? '').includes(text) || e.textContent.includes(text)));
const browser=await launch(); const S=[];
for(const port of ports.split(',')){const p=await phone(browser,port,account,{});const {page}=p;await page.goto(p.base+'/');await page.waitForSelector('.next-session h2, .live-session');await clearPrompts(page,6000);await page.evaluate(()=>[...document.querySelectorAll('dialog[open] button')].find(b=>/Got it/.test(b.textContent))?.click());await page.waitForTimeout(4000);
 const T=(sel,text,ready=()=>true,readyArg)=>tap(page,p.cdp,byText,ready,{arg:[sel,text],after:500,readyArg});
 if(await page.evaluate(()=>!!document.querySelector('.live-session')))await T('.live-session button','Resume');else await T('.next-session-actions .primary','Start workout');await clearPrompts(page,1500);await page.waitForSelector('.workout-browser .add-set-button');S.push({port,p,page,T,out:{}});}
const add=(s,k,r)=>{for(const m of ['ready','inp','long'])(s.out[k+'.'+m]??=[]).push(r[m]);};
const type=async(s,k,key)=>{await s.page.evaluate(()=>{window.__m.events.length=0;window.__m.tasks.length=0;});await s.page.keyboard.press(key);await s.page.waitForTimeout(700);const r=await s.page.evaluate(()=>({inp:Math.max(0,...window.__m.events.map(e=>e[2])),long:window.__m.tasks.reduce((a,x)=>a+x[1],0)}));(s.out[k+'.inp']??=[]).push(r.inp);(s.out[k+'.long']??=[]).push(r.long);};
for(let i=0;i<=+rounds;i++)for(const s of S){const {page,T}=s;await page.bringToFront();await s.p.throttle(+cpu);await settle(page,500);if(!i)s.keep=s.out,s.out={};
 try{
 const n=await page.evaluate(()=>document.querySelectorAll('.workout-browser .row-complete-button').length);
 add(s,'add-set',await T('.add-set-button','Add set',(n)=>document.querySelectorAll('.workout-browser .row-complete-button').length>n,n));
 const d=await page.evaluate(()=>document.querySelectorAll('.workout-browser .row-complete-button.done').length);
 add(s,'tick',await T('.workout-browser .row-complete-button:not(.done)','Complete set',(n)=>document.querySelectorAll('.workout-browser .row-complete-button.done').length>n,d));
 add(s,'edit-weight',await T('.workout-browser .completed-set-weight','Edit weight',()=>document.activeElement?.tagName==='INPUT'));
 for(const k of '87')await type(s,'type-weight',k);await page.evaluate(()=>document.activeElement.blur());await settle(page,500);
 add(s,'picker-open',await T('.workout-browser button','Add exercise',()=>document.querySelectorAll('.exercise-picker .exercise-option').length>5&&document.querySelector('.exercise-option').checkVisibility()));await page.waitForTimeout(600);
 await page.evaluate(()=>document.querySelector('.exercise-picker input')?.focus());await settle(page,400);
 for(const k of 'cur')await type(s,'picker-type',k);
 add(s,'picker-close',await T('.exercise-picker button','Close',()=>!document.querySelector('.exercise-picker')?.checkVisibility()));
 }catch(e){console.log(s.port,'round',i,String(e).slice(0,160));}
 if(!i)s.out={};await s.p.throttle(1);}
for(const k of Object.keys(S[0].out))console.log(k.padEnd(20),S.map(s=>{const x=stat(s.out[k]??[NaN]);return `${s.port}: ${x.median} (${x.min}-${x.max}) n${x.n}`}).join('   '));
await browser.close();
