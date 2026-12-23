import {go,S,clearDialogs} from './lib.mjs';
const ids=['workouts','next-session'];
const FIX=`
.home-section-content > .pulse-card{align-content:start !important}
.home-section-content > .week-card{display:flex !important;flex-direction:column;justify-content:flex-start}
.home-section-content > .pulse-card:has(> .pulse-card-header) > :last-child{margin-block:0 !important}
@container (max-width: 290px){
 .home-section-content > .pulse-card{overflow-wrap:break-word}
 .home-section-content .next-session-top{flex-wrap:wrap;row-gap:0}
 .home-section-content .next-session-tag{flex:1 0 100%;white-space:nowrap}
 .home-section-content .next-session-links{margin-inline:-.375rem;justify-content:space-between;flex:1 1 100%}
 .home-section-content .next-session-links button{white-space:nowrap}
 .home-section-content .week-strip{gap:.25rem}
}
@container (max-width: 180px){
 .home-section-content .week-strip{grid-template-columns:repeat(4,minmax(0,1fr));gap:.5rem .375rem}
}
@container (max-width: 130px){
 .home-section-content .next-session-links{flex-direction:column;align-items:flex-start;gap:0}
 .home-section-content .next-session-exercises li{flex-direction:column;gap:0}
 .home-section-content .next-session h2{font-size:1.125rem}
}`;
const r=await go({account:'sample-heavy',device:'390x844'});
const {page,context}=r; const base='http://127.0.0.1:8251';
const layout=await (await context.request.get(base+'/api/home-layout')).json();
console.log(JSON.stringify(layout).slice(0,900));
const vis=layout.order.filter(i=>!layout.hidden.includes(i));
console.log(vis);
for(const [name,w] of [['half','compact'],['third','third']]){
 const res=await context.request.put(base+'/api/home-layout',{data:{...layout,widths:Object.fromEntries(vis.map(i=>[i,w]))}});console.log(name,res.status());
 await page.reload();await page.waitForSelector('.home-sections');await page.waitForTimeout(3500);await clearDialogs(page,1500);
 for(const k of ['base','fix']){
  if(k==='fix')await page.addStyleTag({content:FIX});
  for(const wd of [320,360,390,440]){await page.setViewportSize({width:wd,height:900});await page.waitForTimeout(500);
   await page.screenshot({path:`${S}home-${name}-${k}-${wd}.png`,fullPage:true});}
 }
}
await context.request.put(base+'/api/home-layout',{data:layout});
await r.browser.close();
