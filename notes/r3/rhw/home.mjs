// node home.mjs port tag account layout(full|half|third|keep) widths theme font
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs')('playwright');
const [,, port, tag, account, layout='full', widths='320,360,390,412,440', theme='light', font='16', H='2600'] = process.argv;
const browser = await chromium.launch({ args: font!=='16'?[`--blink-settings=defaultFontSize=${font}`]:[] });
const s = await open({ browser, port:+port, account, device:'390x844', context:{ deviceScaleFactor:1.5, colorScheme: theme } });
const { page, context, base } = s;
const url=`${base}/api/home-layout`; const l0 = await (await context.request.get(url)).json();
if (process.env.DUMP) console.log(JSON.stringify(l0));
const W={half:'compact',third:'third'}[layout];
const all=[...new Set([...l0.order,...(l0.hidden||[])])];
if (layout!=='keep') { const r=await context.request.put(url,{data:{...l0,order:all,hidden:layout==='full'?l0.hidden:[],widths:W?Object.fromEntries(all.map(i=>[i,W])):{}}}); if(!r.ok()) console.log('layout',r.status(),(await r.text()).slice(0,300)); }
if (theme==='dark') await page.evaluate(()=>{ for (const k of Object.keys(localStorage)) if (/theme/i.test(k)) console.log(k,localStorage[k]); });
await page.reload(); await page.locator('.app-tab').first().waitFor();
await page.waitForFunction(()=>!document.querySelector('.today-loading-skeleton') && !!document.querySelector('.today-screen .pulse-card'),null,{timeout:45000}).catch(()=>console.log('not ready'));
await page.waitForFunction(()=>!document.querySelector('.friends-activity') || document.querySelector('.friends-activity .friend-activity-list > *, .friends-activity .pulse-empty-line'),null,{timeout:20000}).catch(()=>console.log('friends?')); await page.waitForLoadState('networkidle',{timeout:15000}).catch(()=>{}); await dismissPrompts(page,1500); await clearDialogs(page,600);
await page.evaluate(()=>setInterval(()=>{const d=document.querySelector('dialog[open]'); if(d){(d.querySelector('button[aria-label^=Close]')||[...d.querySelectorAll('button')].at(-1))?.click();}},150)); await page.waitForTimeout(1500);
for (const w of widths.split(',').map(Number)) {
  await page.setViewportSize({width:w,height:+H}); await page.waitForTimeout(700);
  const info=await page.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:innerWidth,h:Math.round(document.querySelector('.today-screen').getBoundingClientRect().height),cards:[...document.querySelectorAll('.home-section')].map(e=>`${e.dataset.homeSection}:${Math.round(e.getBoundingClientRect().height)}`).join(' ')}));
  console.log(tag,account,layout,w,theme,font,JSON.stringify(info));
  await page.screenshot({path:`shots/${tag}-${account.slice(7)}-${layout}-${w}-${theme}-${font}.png`});
}
console.log('problems',s.problems.slice(0,4)); await browser.close();
