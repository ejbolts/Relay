import {go,press,S,clearDialogs} from './lib.mjs';
const V={base:'',
X1:`.exercise-list-copy small time,.exercise-list-copy small{overflow-wrap:normal}
.exercise-list-rows{grid-template-columns:2.3rem minmax(0,1fr) 2.75rem max-content !important;column-gap:.5rem !important}
.exercise-list-rows>li>.exercise-list-spark{grid-column:4;grid-row:1;align-self:end;justify-self:end;height:1.1rem;width:3.5rem}
.exercise-list-rows>li>.exercise-list-value{grid-column:4;grid-row:1;align-self:start}
.exercise-list-rows>li{grid-template-rows:auto;position:relative}
.exercise-list-value{padding-bottom:1.25rem}`,
X2:`.exercise-list-rows{column-gap:.5rem !important;grid-template-columns:2.3rem minmax(0,1fr) 2.75rem 2.25rem max-content !important}
.exercise-list-spark{width:2.25rem}
.exercise-list-copy{display:contents !important}
.exercise-list-name{grid-column:2;grid-row:1;align-self:end}
.exercise-list-copy small{grid-column:2 / 5;grid-row:2;align-self:start;white-space:nowrap}
.exercise-list-rows>li>:first-child{grid-row:1 / 3}
.exercise-list-rows>li>.exercise-muscle-help{grid-column:3;grid-row:1}
.exercise-list-rows>li>.exercise-list-spark{grid-column:4;grid-row:1}
.exercise-list-rows>li>.exercise-list-value{grid-column:5;grid-row:1 / 3}`};
const r=await go({account:'sample-heavy',device:'390x844'});const {page}=r;
await press(page,page.locator('.app-tab',{hasText:'Training'}));await page.waitForTimeout(1500);
await press(page,page.locator('.segmented-control button:visible, [role=tab]:visible').filter({hasText:/^Exercises$/}).first());await page.locator('.exercise-list-rows > li').first().waitFor();await page.waitForTimeout(2500);await clearDialogs(page,800);
const li=await page.locator('.exercise-list-rows > li').nth(1).evaluate(e=>[...e.children].map(c=>c.tagName+'.'+(c.className.baseVal??c.className)));console.log(li.join(' | '));
for(const w of [320,360,390]){await page.setViewportSize({width:w,height:844});
 for(const k in V){const h=await page.addStyleTag({content:V[k]||'/**/'});await page.waitForTimeout(350);
  const o=await page.evaluate(()=>{const R=[...document.querySelectorAll('.exercise-list-rows > li')].filter(e=>e.offsetWidth);const lines=e=>{const g=document.createRange();g.selectNodeContents(e);return new Set([...g.getClientRects()].map(q=>Math.round(q.top))).size};return {rows:R.length,h:Math.round(R.reduce((s,e)=>s+e.offsetHeight,0)/R.length),nameW:Math.round(R[0].querySelector('strong').parentElement.getBoundingClientRect().width),name2:R.filter(e=>lines(e.querySelector('strong'))>1).length,name3:R.filter(e=>lines(e.querySelector('strong'))>2).length,meta2:R.filter(e=>lines(e.querySelector('small'))>1).length,over:document.documentElement.scrollWidth>innerWidth}});
  console.log(w,k,JSON.stringify(o));await page.screenshot({path:`${S}ex-${k}-${w}.png`});await h.evaluate(e=>e.remove());}
}
await r.browser.close();
