// Which code makes the browser lay out inside a tap (forced layout), with sizes. node forced.mjs account action...
import { launch, phone, clearPrompts, settle, tap } from './lib.mjs';
const [account='sample-regular',...actions]=process.argv.slice(2);
const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && (text === undefined || (e.getAttribute('aria-label') ?? '').includes(text) || e.textContent.includes(text)));
const browser=await launch(); const p=await phone(browser,8122,account,{}); let {page,cdp}=p;
await page.goto(p.base+'/'); await page.waitForSelector('.next-session h2, .live-session'); await clearPrompts(page,4000); await settle(page,1500);
const bc=await browser.newBrowserCDPSession(); let events=[]; bc.on('Tracing.dataCollected',e=>events.push(...e.value));
const T=(sel,text)=>tap(page,cdp,byText,()=>true,{arg:[sel,text],after:500});
const A={start:()=>T('.next-session-actions .primary','Start workout'),tick:()=>T('.workout-browser .row-complete-button:not(.done)','Complete set'),add:()=>T('.add-set-button','Add set'),edit:()=>T('.workout-browser .completed-set-weight','Edit weight'),key:()=>page.keyboard.press('8'),picker:()=>T('.workout-browser button','Add exercise'),pickerclose:()=>T('.exercise-picker button','Close'),min:()=>T('.workout-sheet-grab','Minimise'),resume:()=>T('.live-session button','Resume'),Training:()=>T('.app-tab','Training'),Social:()=>T('.app-tab','Social'),Body:()=>T('.app-tab','Body'),Home:()=>T('.app-tab','Home'),profile:()=>T('.profile-button','Profile')};
for(const a of actions){ events=[]; await bc.send('Tracing.start',{transferMode:'ReportEvents',traceConfig:{includedCategories:['devtools.timeline','disabled-by-default-devtools.timeline','disabled-by-default-devtools.timeline.stack']}});
 await A[a](); await page.waitForTimeout(1500); if(a==='start')await clearPrompts(page,1200); const done=new Promise(r=>bc.once('Tracing.tracingComplete',r)); await bc.send('Tracing.end'); await done;
 const agg={}; const tot={forced:0,own:0,js:0}; for(const e of events){ if(e.name!=='Layout'&&e.name!=='UpdateLayoutTree')continue; const st=e.args?.beginData?.stackTrace; const d=(e.dur||0)/1000; if(!st?.length){tot.own+=d;continue;} tot.forced+=d; const k=e.name+' < '+st.slice(0,4).map(f=>f.functionName+'@'+f.url.split('/').pop().slice(0,24)+':'+f.lineNumber).join(' < '); const o=agg[k]??=[0,0,0]; o[0]+=d;o[1]++;o[2]=Math.max(o[2],e.args.elementCount||e.args.beginData?.dirtyObjects||0);}
 console.log(`\n=== ${a}: forced ${tot.forced.toFixed(0)}ms, normal ${tot.own.toFixed(0)}ms`); for(const [k,v] of Object.entries(agg).sort((x,y)=>y[1][0]-x[1][0]).slice(0,7)) console.log('  ',v[0].toFixed(1)+'ms',v[1]+'x','n='+v[2],k);
}
await browser.close();
