import {go,logger,press,S} from './lib.mjs';
const V={
base:``,
A:`/* same columns, whole-height targets, done = filled */
.logger-screen .set-grid{--set-cols:1.875rem minmax(0,1.35fr) minmax(0,.8fr) minmax(0,.75fr) 2.5rem 2.375rem!important}
.logger-screen .set-grid .completed-set-summary{padding-top:0!important;padding-bottom:0!important}
.logger-screen .set-grid .completed-set-summary>.completed-set-value{min-height:48px!important}
.logger-screen .set-grid .completed-summary-actions{width:2.375rem!important}
.row-complete-button{width:2.5rem!important;height:2.5rem!important}
.logger-screen .set-grid .set-details[data-set-type]:not(.completed):not(.is-open){background:transparent!important;border-color:var(--p-line)!important}
.logger-screen .set-grid .set-details.completed:not(.is-open){background:rgb(var(--set-type-rgb) / 16%)!important}
.logger-screen .set-number-cell.set-number-normal{background:rgb(35 166 62 / 14%);color:var(--p-ink-2)}
.logger-screen .set-details.previous-set-details>.completed-set-summary .completed-set-value{color:var(--p-ink-2)!important}
.completed-set-bodyweight{display:none!important}
.logger-screen .set-grid .rest-between,.set-insert-row{min-height:2.25rem!important;height:2.25rem!important}
.logger-screen .set-grid .rest-between select{height:2rem!important;min-height:2rem!important;width:4.25rem!important}
.logger-screen .set-grid .rest-between label::after{left:3.1rem!important}
`,
};
V.B=V.A+`/* the app's columns: no handle in the row, boxed values */
.logger-screen .set-grid{--set-cols:1.875rem minmax(0,1.15fr) minmax(0,.9fr) 2.75rem 2.75rem!important}
.logger-screen .set-grid .completed-summary-actions,.logger-screen .set-grid-head span:last-child{display:none!important}
.row-complete-button{width:2.75rem!important;height:2.5rem!important}
.logger-screen .set-grid .completed-set-summary>.completed-set-value:not(.completed-set-rpe){min-height:40px!important;margin:4px 0;background:var(--p-surface-3)!important;justify-content:center!important;text-align:center}
.logger-screen .set-grid-strength .set-grid-head span:nth-child(2){text-align:center!important;padding:0!important}
`;
const scheme=process.argv[2]??'light';
const r=await go({context:{colorScheme:scheme}});const {page}=r;
await logger(page);
for(const i of [0,1]){const b=page.locator('.set-grid .row-complete-button').nth(i);if(await b.getAttribute('aria-pressed')==='false')await press(page,b);}await page.waitForTimeout(1500);
await press(page,'.toast button[aria-label^="Dismiss"]').catch(()=>{});
let tag=null;
for(const [w,h] of [[320,568],[360,780],[390,844],[440,956]]) for(const k of ['base','A','B']){
  await page.setViewportSize({width:w,height:h});
  await page.evaluate(css=>{let s=document.getElementById('xv')??document.head.appendChild(Object.assign(document.createElement('style'),{id:'xv'}));s.textContent=css;document.querySelectorAll('.weekly-sets-shelf,.workout-timer-dock').forEach(e=>e.style.display='none')},V[k]);
  await page.waitForTimeout(350);
  const card=page.locator('.movement-card').first();
  await card.screenshot({path:`${S}row-${scheme}-${k}-${w}.png`});
  if(k!=='base'||w===360) console.log(w,k,await card.evaluate(c=>{const g=c.querySelectorAll('.completed-set-summary')[2];return [...g.querySelectorAll('button')].map(b=>{const x=b.getBoundingClientRect();return Math.round(x.width)+'x'+Math.round(x.height)}).join(' ')+' card '+Math.round(c.getBoundingClientRect().height)}));
}
await r.close();
