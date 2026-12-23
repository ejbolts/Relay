import { launch, phone, clearPrompts, settle, tap, centre } from './lib.mjs';
const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && (text === undefined || (e.getAttribute('aria-label') ?? '').includes(text) || e.textContent.includes(text)));
const b=await launch(); const p=await phone(b,8121,'sample-regular',{}); const {page,cdp}=p; await page.goto(p.base+'/'); await page.waitForSelector('.next-session h2, .live-session'); await clearPrompts(page,4000);
const T=(sel,text,after=1000)=>tap(page,cdp,byText,()=>true,{arg:[sel,text],after});
await T('.app-tab','Training'); await T('button','Load earlier months'); console.log(await page.evaluate(()=>[scrollY,document.activeElement?.className,[...document.querySelectorAll('.app-tab')].map(e=>JSON.stringify(e.getBoundingClientRect()).slice(0,60)+e.textContent)]));
const at=await centre(page,byText,['.app-tab','Social']); console.log(at,await page.evaluate(({x,y})=>{const e=document.elementFromPoint(x,y);return e.outerHTML.slice(0,200);},at));
await T('.app-tab','Social'); console.log(await page.evaluate(()=>[location.hash,scrollY])); await page.waitForTimeout(1500); console.log(await page.evaluate(()=>[location.hash,scrollY])); await b.close();
