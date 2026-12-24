// node media.mjs port state(before|after) : pictures at the three core sizes, DPR 3
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,, port, state, account='sample-regular', only=''] = process.argv; const out='/tmp/relay-review/media/home-wraps';
const HALF=['next-workout','this-week','training-block','muscle-sets','combined-check-in','friends','profile','records'];
const s = await open({ port:+port, account, device:'390x844', context:{deviceScaleFactor:3} }); const { page, context, base } = s;
const ready = async () => { await page.waitForFunction(()=>!document.querySelector('.today-loading-skeleton') && !!document.querySelector('.today-screen .pulse-card'), null, {timeout:60000}).catch(()=>console.log('not ready')); await page.waitForLoadState('networkidle',{timeout:20000}).catch(()=>{}); await page.waitForTimeout(700); };

const l0 = await (await context.request.get(`${base}/api/home-layout`)).json();
const sizes=[[360,780],[390,844],[440,956]]; const want=(n)=>!only||only.split(',').includes(n);
const load = async () => { await page.reload(); await page.locator('.app-tab').first().waitFor(); await ready(); await dismissPrompts(page, 2500); await clearDialogs(page, 900); await clearDialogs(page, 700); await page.waitForTimeout(1200); };
const shot = async (cat, name, prep) => { for (const [w,h] of sizes) { await page.setViewportSize({width:w,height:h}); await page.waitForTimeout(500); if (prep) await prep(w,h); await page.screenshot({path:`${out}/${cat}-${name}-${state}-${w}x${h}.png`}); } };
const centre = (sel) => async () => { await page.locator(sel).filter({visible:true}).first().evaluate((e)=>window.scrollBy({top:e.getBoundingClientRect().top-90,behavior:'instant'})); await page.waitForTimeout(400); };
if (want('home')) { await load(); await shot('home','full-width'); await shot('home','friends', centre('.friends-activity')); }
if (want('half')) {
  await context.request.put(`${base}/api/home-layout`,{data:{...l0,order:[...HALF,...l0.order.filter(i=>!HALF.includes(i))],hidden:l0.hidden.filter(i=>!HALF.includes(i)),widths:Object.fromEntries(HALF.map(i=>[i,'compact']))}});
  await load(); await page.evaluate(()=>scrollTo(0,0)); await shot('home','half-width'); await shot('home','half-width-friends', centre('.friends-activity'));
  await context.request.put(`${base}/api/home-layout`,{data:l0});
}
if (want('block')) { await load(); await page.locator('.training-block-home').first().evaluate(e=>e.click()); await page.waitForTimeout(900); if (await page.locator('.training-block-new').count()) { await page.locator('.training-block-new').first().evaluate(e=>e.click()); await page.waitForTimeout(900);} await shot('dialog','training-block', async()=>{await page.locator('.training-block-starts:visible').last().evaluate(e=>e.scrollIntoView({block:'end'})); await page.waitForTimeout(300);}); }
if (want('legend')) { await load(); await page.locator('.app-tab:visible').filter({hasText:'Training'}).evaluate(e=>e.click()); await page.waitForTimeout(2000); await clearDialogs(page,600); await shot('calendar','sessions-legend', async(w,h)=>{await page.locator('.category-legend:visible').first().evaluate((e,h)=>window.scrollBy({top:e.getBoundingClientRect().bottom-(h-160),behavior:'instant'}),h); await page.waitForTimeout(300);}); }
if (want('reaction')) { await load(); await page.locator('.friend-activity-session-row .friend-react-button').first().evaluate(e=>e.click()); await page.locator('dialog[open]').first().waitFor({timeout:20000}); await page.waitForTimeout(900); await shot('dialog','reaction-title'); }
console.log(state, s.problems.slice(0,4)); await context.request.put(`${base}/api/home-layout`,{data:l0}); await s.close();
