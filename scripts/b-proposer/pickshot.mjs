import { launch, phone, clearPrompts, settle, tap } from '/tmp/relay-review/b-browser/benchlib.mjs';
const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && (text === undefined || (e.getAttribute('aria-label') ?? '').includes(text) || e.textContent.includes(text)));
const b=await launch();
for(const port of [8222]){const p=await phone(b,port,'sample-heavy',{});const {page}=p;await page.goto(p.base+'/');await page.waitForSelector('.next-session h2, .live-session');await clearPrompts(page,6000);await page.evaluate(()=>[...document.querySelectorAll('dialog[open] button')].find(b=>/Got it/.test(b.textContent))?.click());await page.waitForTimeout(6000);for(let k=0;k<3;k++){await page.evaluate(()=>[...document.querySelectorAll('dialog[open] button')].find(b=>/Got it/.test(b.textContent))?.click());await page.waitForTimeout(800);}
const T=(sel,text,ready=()=>true)=>tap(page,p.cdp,byText,ready,{arg:[sel,text],after:300});
try{if(await page.evaluate(()=>!!document.querySelector('.live-session')))await T('.live-session button','Resume');else await T('.next-session-actions .primary','Start');}catch(e){console.log(port,String(e).slice(0,120));await page.screenshot({path:`look/pick-${port}-err.png`});continue;}
await clearPrompts(page,1500);await page.waitForSelector('.workout-browser .add-set-button',{timeout:15000}).catch(async()=>{await page.screenshot({path:`look/pick-${port}-err.png`});});await T('.workout-browser button','Add exercise',()=>!!document.querySelector('.exercise-option'));
console.log(port,'rows soon',await page.evaluate(()=>document.querySelectorAll('.exercise-picker .exercise-option').length));await page.waitForTimeout(1500);
console.log(port,'rows later',await page.evaluate(()=>document.querySelectorAll('.exercise-picker .exercise-option').length));
await page.screenshot({path:`look/pick-${port}.png`});}
await b.close();
