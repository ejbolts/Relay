import {go,logger,press,S} from './lib.mjs';
const V={
 H0:{css:'',js:()=>{}},
 H1:{css:`.movement-card>header{display:grid!important;grid-template-columns:auto 1fr auto!important;row-gap:4px}.movement-card>header>.movement-header-actions{grid-column:1/-1;justify-content:flex-end}`,js:()=>{}},
 H2:{css:`.set-grid-head{position:relative}.set-grid-head .plate-calculator-button{position:absolute;right:10px;top:50%;transform:translateY(-50%);height:32px!important;width:86px!important}.set-grid-head{min-height:44px}`,js:()=>{document.querySelectorAll('.movement-card').forEach(c=>{const b=c.querySelector('.plate-calculator-button'),h=c.querySelector('.set-grid-head');if(b&&h)h.append(b);});}},
};
const account=process.argv[2]??'sample-regular';
const r=await go({account,context:{colorScheme:'light'}});const {page}=r;
await logger(page);
console.log(await page.evaluate(()=>[...document.querySelectorAll('.movement-card')].map(c=>c.querySelector('h2')?.textContent)));
for(const k of Object.keys(V)){
  if(k!=='H0'){await page.reload();await logger(page).catch(()=>{});}
  await page.evaluate(()=>document.querySelectorAll('.movement-card').forEach((c,i)=>{if(!c.classList.contains('is-collapsed')&&i>2)c.querySelector('.movement-expand-toggle')?.click()}));
  await page.waitForTimeout(500);
  await page.addStyleTag({content:V[k].css+'.weekly-sets-shelf,.workout-timer-dock{display:none!important}.set-grid>*:not(.set-grid-head){display:none!important}.movement-card-footer{display:none!important}'});
  await page.evaluate(V[k].js);
  for(const [w,h] of [[320,900],[360,900],[390,900]]){await page.setViewportSize({width:w,height:h});await page.waitForTimeout(350);
    const st=page.locator('.movement-stack').first();const b=await st.boundingBox();
    await page.screenshot({path:`${S}hd-${account}-${k}-${w}.png`,clip:{x:0,y:Math.max(0,b.y-4),width:w,height:Math.min(560,900-Math.max(0,b.y-4))}});}
}
await r.close();
