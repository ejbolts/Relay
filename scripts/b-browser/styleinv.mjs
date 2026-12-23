// Why the browser re-works styles for the whole page: node styleinv.mjs port account action
import { launch, phone, clearPrompts, settle, tap } from './lib.mjs';
const [port=8121,account='sample-heavy',action='open']=process.argv.slice(2);
const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && (text === undefined || (e.getAttribute('aria-label') ?? '').includes(text) || e.textContent.includes(text)));
const browser=await launch(); const p=await phone(browser,port,account,{}); let {page,cdp}=p;
await page.goto(p.base+'/'); await page.waitForSelector('.next-session h2, .live-session'); await clearPrompts(page,4000); await settle(page,1500);
const bc=await browser.newBrowserCDPSession(); const events=[]; bc.on('Tracing.dataCollected',e=>events.push(...e.value));
const T=(sel,text)=>tap(page,cdp,byText,()=>true,{arg:[sel,text],after:500});
if(action==='type'||action==='tick'){ if(await page.evaluate(()=>!!document.querySelector('.live-session'))) await T('.live-session button','Resume'); else await T('.next-session-actions .primary','Start workout'); await clearPrompts(page,1500); if(action==='type') await T('.workout-browser .completed-set-weight','Edit weight'); await settle(page,1500);}
await bc.send('Tracing.start',{transferMode:'ReportEvents',traceConfig:{includedCategories:['devtools.timeline','disabled-by-default-devtools.timeline','disabled-by-default-devtools.timeline.invalidationTracking','blink.user_timing']}});
if(action==='open'){await page.reload();await page.waitForTimeout(6000);} else if(action==='type'){await page.keyboard.press('8');await page.waitForTimeout(2000);} else if(action==='tick'){await T('.workout-browser .row-complete-button:not(.done)','Complete set');await page.waitForTimeout(1500);} else if(action==='picker'){await T('.next-session-actions .primary','Start workout');} else {await T('.app-tab',action);await page.waitForTimeout(1500);}
const done=new Promise(r=>bc.once('Tracing.tracingComplete',r)); await bc.send('Tracing.end'); await done; events.sort((a,b)=>a.ts-b.ts);
const t0=events.find(e=>e.name==='navigationStart')?.ts??events.find(e=>e.ts>0).ts; let inv=[];
for(const e of events){ if(/InvalidationTracking/.test(e.name)){const d=e.args.data||{}; inv.push(`${e.name.replace('InvalidationTracking','')}|${d.reason||d.invalidationSet||''}|${d.extraData||''}|${(d.nodeName||'').slice(0,60)}|${d.changedClass||d.changedAttribute||d.changedPseudo||d.changedId||''}${(d.invalidationList||[]).map(x=>x.classes||'').join(' ').slice(0,60)}`);}
 if(e.name==='UpdateLayoutTree'){ if((e.args.elementCount??0)>60){const c={};for(const i of inv)c[i]=(c[i]||0)+1;console.log(Math.round((e.ts-t0)/1000),'recalc',e.args.elementCount,(e.dur/1000).toFixed(1)+'ms');for(const [k,v] of Object.entries(c).sort((a,b)=>b[1]-a[1]).filter(([k])=>/Recalc|StyleRecalc|Schedule/.test(k)).slice(0,+(process.env.N||6)))console.log('     ',v,k);} inv=[];}
 if(e.name==='Layout'&&e.dur>4000){const d=e.args.beginData||{};console.log(Math.round((e.ts-t0)/1000),'  layout',(e.dur/1000).toFixed(1)+'ms','dirty',d.dirtyObjects,'of',d.totalObjects);}
}
await browser.close();
