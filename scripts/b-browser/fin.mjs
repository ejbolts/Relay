import { launch, phone, clearPrompts, settle, tap } from './lib.mjs';
const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && (text === undefined || (e.getAttribute('aria-label') ?? '').includes(text) || e.textContent.includes(text)));
const b=await launch(); const p=await phone(b,8122,'sample-regular',{}); const {page,cdp}=p; await page.goto(p.base+'/'); await page.waitForSelector('.next-session h2, .live-session'); await clearPrompts(page,5000);
const T=(sel,text,after=1500)=>tap(page,cdp,byText,()=>true,{arg:[sel,text],after});
if(await page.evaluate(()=>!!document.querySelector('.live-session'))) await T('.live-session button','Resume'); else await T('.next-session-actions .primary','Start workout'); await clearPrompts(page,1500); for(let i=0;i<3;i++)await T('.workout-browser .row-complete-button:not(.done)','Complete set'); await T('.live-workout-finish','Finish');
await T('.popup-dialog button','Finish workout',3000); await page.screenshot({path:'shots/fin2.png'}); console.log(await page.evaluate(()=>[location.hash,!!document.querySelector('.today-screen')?.checkVisibility(),!!document.querySelector('.workout-browser')?.checkVisibility(),[...document.querySelectorAll('[role=dialog],dialog[open]')].filter(x=>x.checkVisibility()).map(x=>x.className)]));
await b.close();
