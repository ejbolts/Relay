// How many elements get new styles per action, with and without groups of :has() rules. node hasexp.mjs account variant
import { launch, phone, clearPrompts, settle, tap } from './lib.mjs';
const [account='sample-regular',...variants]=process.argv.slice(2);
const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && (text === undefined || (e.getAttribute('aria-label') ?? '').includes(text) || e.textContent.includes(text)));
const browser=await launch(); const p=await phone(browser,8122,account,{}); let {page,cdp}=p;
await page.goto(p.base+'/'); await page.waitForSelector('.next-session h2, .live-session'); await clearPrompts(page,4000); await settle(page,1500);
const bc=await browser.newBrowserCDPSession(); let events=[]; bc.on('Tracing.dataCollected',e=>events.push(...e.value));
const T=(sel,text)=>tap(page,cdp,byText,()=>true,{arg:[sel,text],after:400});
if(await page.evaluate(()=>!!document.querySelector('.live-session'))) await T('.live-session button','Resume'); else await T('.next-session-actions .primary','Start workout'); await clearPrompts(page,1500);
const drop=(src)=>page.evaluate((src)=>{const re=new RegExp(src);let n=0;const walk=(o)=>{for(let i=o.cssRules.length-1;i>=0;i--){const r=o.cssRules[i];if(r.selectorText&&re.test(r.selectorText)){o.deleteRule(i);n++;}else if(r.cssRules?.length)walk(r);}};for(const s of document.styleSheets)walk(s);return n;},src);
for(const v of variants){ let n=0; if(v!=='all-rules'){n=await drop({root:'^(html|body)[^ ]*:has\\(',sheet:'live-workout-sheet:has|movement-card:has',has:':has\\('}[v]);} await settle(page,800);
 console.log('\n## '+v,'rules removed',n);
 for(const [name,act] of [['tick',()=>T('.workout-browser .row-complete-button:not(.done)','Complete set')],['add',()=>T('.add-set-button','Add set')],['picker',()=>T('.workout-browser button','Add exercise')],['pickerclose',()=>T('.exercise-picker button','Close')]]){
  events=[]; await bc.send('Tracing.start',{transferMode:'ReportEvents',traceConfig:{includedCategories:['devtools.timeline']}}); await act(); await page.waitForTimeout(700); const done=new Promise(r=>bc.once('Tracing.tracingComplete',r)); await bc.send('Tracing.end'); await done;
  const u=events.filter(e=>e.name==='UpdateLayoutTree'); console.log(name.padEnd(12),'style',(u.reduce((s,e)=>s+(e.dur||0),0)/1000).toFixed(0)+'ms','elements',u.reduce((s,e)=>s+(e.args.elementCount||0),0),'big ones',u.filter(e=>(e.args.elementCount||0)>800).map(e=>e.args.elementCount).join(','));
 }}
await browser.close();
