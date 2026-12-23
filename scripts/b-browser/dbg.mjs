import { launch, phone, clearPrompts, settle, tap } from './lib.mjs';
const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && (text === undefined || (e.getAttribute('aria-label') ?? '').includes(text) || e.textContent.includes(text)));
const b=await launch(); const p=await phone(b,8121,'sample-regular',{}); const {page,cdp}=p; await page.goto(p.base+'/'); await page.waitForSelector('.next-session h2, .live-session'); await clearPrompts(page,4000);
const T=(sel,text,after=1500)=>tap(page,cdp,byText,()=>true,{arg:[sel,text],after});
await T('.app-tab','Social'); console.log('rail',await page.evaluate(()=>[...document.querySelectorAll('[class*=friends-rail]')].slice(0,8).map(e=>e.className+' '+e.checkVisibility()+' '+e.textContent.slice(0,30)))); await page.screenshot({path:'shots/d1.png'});
await T('.app-tab','Home'); await T('.next-session-actions .primary','Start workout'); await clearPrompts(page,1500); await T('.workout-browser .row-complete-button:not(.done)','Complete set'); await T('.live-workout-finish','Finish',2000); await page.screenshot({path:'shots/d2.png'});
console.log(await page.evaluate(()=>[...document.querySelectorAll('.popup-dialog button')].map(x=>x.textContent.trim()+' '+x.checkVisibility())));
await b.close();
