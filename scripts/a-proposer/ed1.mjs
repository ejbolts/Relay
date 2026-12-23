import {go,logger,press,S} from './lib.mjs';
const r=await go({context:{colorScheme:'light'}});const {page}=r;
await logger(page);
await page.locator('.set-grid .completed-set-weight').nth(2).evaluate(e=>e.click());await page.waitForTimeout(900);
const card=page.locator('.movement-card').first();
console.log(await card.evaluate(c=>c.querySelector('.set-editor').outerHTML.slice(0,3500)));
for(const [w,h] of [[320,740],[360,780],[390,844]]){
  await page.setViewportSize({width:w,height:h});await page.waitForTimeout(300);
  await page.addStyleTag({content:'.weekly-sets-shelf,.workout-timer-dock{display:none!important}'});
  await card.screenshot({path:`${S}ed-base-${w}.png`});
}
await r.close();
