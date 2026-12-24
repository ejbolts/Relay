// node lab.mjs port account mode(default|compact|third|half:a,b) widths out-prefix [css-file] [selector] [extra json]
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import fs from 'node:fs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,, port, account, mode, widths, out, css, selector, extra='{}'] = process.argv;
const x = JSON.parse(extra);
const HOME_CARDS = ['next-workout','this-week','training-block','muscle-sets','combined-check-in','friends','profile','workouts','cardio-sessions','weekly-bodyweight','zone2','bodyweight-trend','records','body-goal','exercise-spotlight','muscle-freshness','cardio-distance','friends-week'];
const s = await open({ port:+port, account, device:'390x844', context:{ deviceScaleFactor: x.scale ?? 2, ...(x.dark?{colorScheme:'dark'}:{}) } });
const { page, context, base } = s;
const ready = async () => { await page.waitForFunction(()=>!document.querySelector('.today-loading-skeleton') && !!document.querySelector('.today-screen .pulse-card'), null, {timeout:60000}).catch(()=>console.log('not ready')); await page.waitForLoadState('networkidle',{timeout:20000}).catch(()=>{}); await page.waitForTimeout(700); };

const l0 = await (await context.request.get(`${base}/api/home-layout`)).json();
if (mode !== 'default') {
  const w = mode.startsWith('half:') ? Object.fromEntries(mode.slice(5).split(',').map(i=>[i,'compact'])) : mode==='all' ? {} : Object.fromEntries(HOME_CARDS.map(i=>[i,mode]));
  const order=[...HOME_CARDS,...l0.order.filter(i=>!HOME_CARDS.includes(i))];
  const r = await context.request.put(`${base}/api/home-layout`,{data:{...l0,order:mode.startsWith('half:')?l0.order:order,hidden:mode.startsWith('half:')?l0.hidden:l0.hidden.filter(i=>!HOME_CARDS.includes(i)),widths:w}});
  if(!r.ok()) console.log(await r.text());
}
if (x.streak) await context.route(/\/api\/dashboard/, async (route) => { const h={...route.request().headers()}; delete h['if-none-match']; const r = await route.fetch({headers:h}); let j; try { j = await r.json(); } catch { return route.fulfill({response:r}); } if (j && 'week_streak' in j) { j.week_streak = {...j.week_streak, ...x.streak}; console.log('streak set', JSON.stringify(j.week_streak)); } await route.fulfill({response:r, json:j}); });
await page.reload(); await page.locator('.app-tab').first().waitFor(); await ready(); await dismissPrompts(page, 2500); await clearDialogs(page, 900); await page.waitForTimeout(800); await clearDialogs(page, 500);
if (css && css!=='-') await page.evaluate((c)=>{const e=document.createElement('style');e.textContent=c;document.body.append(e)}, fs.readFileSync(css,'utf8'));
if (x.root) { const c = await context.newCDPSession(page); await c.send('Page.setFontSizes',{fontSizes:{standard:16*x.root/100,fixed:13*x.root/100}}); await page.waitForTimeout(600); console.log('root', await page.evaluate(()=>getComputedStyle(document.documentElement).fontSize+' '+matchMedia('(max-width: 17.5rem)').matches)); }
if (x.text) await page.addStyleTag({ content: `html{font-size:${x.text}%!important}` });
if (x.click) for (const c of [].concat(x.click)) { await page.locator(c).first().evaluate(e=>e.click()); await page.waitForTimeout(900); }
if (x.names) await page.evaluate((n)=>{const l=document.querySelector('.next-session-exercises'); while(l.children.length<n.length) l.append(l.children[0].cloneNode(true)); [...l.children].forEach((li,i)=>{li.querySelector('span').textContent=n[i][0]; li.querySelector('b').textContent=n[i][1];});},x.names);
for (const w of widths.split(',')) {
  const [ww,hh]=w.split('x'); await page.setViewportSize({width:+ww,height:+(hh??844)}); await page.waitForTimeout(400); if(!x.keep) await clearDialogs(page, 200);
  const sel = selector && selector!=='-' ? selector : null;
  if (sel) { const els = await page.locator(sel).all(); let i=0; for (const e of els) { await e.screenshot({path:`${out}-${ww}${els.length>1?'-'+i:''}.png`}).catch(e=>console.log(e.message.split('\n')[0])); i++; } }
  else await page.screenshot({ path:`${out}-${ww}.png`, fullPage:true, animations:'disabled' });
  const sw = await page.evaluate(()=>document.documentElement.scrollWidth);
  if (sw>+ww) console.log('PAGE SCROLL',ww,sw);
}
await context.request.put(`${base}/api/home-layout`,{data:l0});
if (s.problems.length) console.log(s.problems.slice(0,5));
await s.close();
