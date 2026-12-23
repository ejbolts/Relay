import {go,logger,press,S} from './lib.mjs';
const A=`
.weekly-sets-shelf,.workout-timer-dock{display:none!important}
.logger-screen .set-grid{--set-cols:1.875rem minmax(0,1.35fr) minmax(0,.8fr) minmax(0,.75fr) 2.5rem 2.375rem!important}
.logger-screen .set-grid .completed-set-summary{padding-top:0!important;padding-bottom:0!important}
.logger-screen .set-grid .completed-set-summary>.completed-set-value{min-height:48px!important}
.logger-screen .set-grid .completed-summary-actions{width:2.375rem!important}
.row-complete-button{width:2.5rem!important;height:2.5rem!important}
.logger-screen .set-grid .set-details[data-set-type]:not(.completed):not(.is-open){background:transparent!important;border-color:var(--p-line)!important}
.logger-screen .set-grid .set-details.completed:not(.is-open){background:rgb(var(--set-type-rgb) / 16%)!important}
.logger-screen .set-grid .set-details.is-open{background:var(--p-accent-soft)!important;border-color:color-mix(in srgb,var(--p-accent) 28%,transparent)!important}
.logger-screen .set-number-cell.set-number-normal{background:rgb(35 166 62 / 14%);color:var(--p-ink-2)}
.logger-screen .set-details.previous-set-details>.completed-set-summary .completed-set-value{color:var(--p-ink-2)!important}
.completed-set-bodyweight{display:none!important}
.logger-screen .set-editor>input,.logger-screen .set-editor>select{height:2.75rem!important}
.xs{grid-column:2/-1;display:flex;gap:8px;margin:0}
.xs button{flex:1;height:44px;border:1px solid var(--p-line-strong);border-radius:12px;background:var(--p-surface-2);color:var(--p-accent-text);font:650 15px Inter,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap}
.set-editor-rest{white-space:nowrap}.set-editor-delete{white-space:nowrap}
`;
const V={
 E1:{css:A,js:()=>{const e=document.querySelector('.set-editor');const x=document.createElement('div');x.className='xs';x.innerHTML='<button>− 2.5 kg</button><button>+ 2.5 kg</button>';e.querySelector('.set-editor-extras').before(x);}},
 E2:{css:A+`.set-editor{grid-template-areas:none}.set-editor>input[data-set-field=weight]{grid-column:3/5!important;grid-row:1;text-align:center!important}.x2{height:44px;border:1px solid var(--p-line-strong);border-radius:12px;background:var(--p-surface-2);color:var(--p-accent-text);font:650 15px Inter,sans-serif}.x2.m{grid-column:2;grid-row:1}.x2.p{grid-column:5/7;grid-row:1}.set-editor>input[data-set-field=reps]{grid-row:2;grid-column:2}.set-editor>select{grid-row:2;grid-column:3/5}.set-editor>.row-complete-button{grid-row:2}.set-editor>.set-actions-menu{grid-row:2}.set-editor-extras{grid-row:3}`,js:()=>{const e=document.querySelector('.set-editor');for(const [c,t] of [['m','−2.5'],['p','+2.5']]){const b=document.createElement('button');b.className='x2 '+c;b.textContent=t;e.append(b);}}},
 E3:{css:A+`.x3{height:40px;border:1px solid var(--p-line-strong);border-radius:12px;background:var(--p-surface-2);color:var(--p-accent-text);font:650 14px Inter,sans-serif;padding:0 10px;white-space:nowrap}`,js:()=>{const t=document.querySelector('.set-editor-tools');const b=document.createElement('button');b.className='x3';b.textContent='+2.5 kg';t.prepend(b);}},
};
const r=await go({context:{colorScheme:'light'}});const {page}=r;
await logger(page);
const card=page.locator('.movement-card').first();
for(const k of Object.keys(V)){
  await page.reload();await logger(page).catch(()=>{});
  await page.locator('.set-grid .completed-set-weight').nth(2).evaluate(e=>e.click());await page.waitForTimeout(700);
  await page.addStyleTag({content:V[k].css});
  await page.evaluate(()=>{const l=document.querySelector('.set-editor-rest');l.firstChild.data='Rest after';const d=document.querySelector('.set-editor-delete');d.lastChild.data='Delete';document.querySelector('.set-grid-head span:nth-child(2)').textContent='KG';});
  await page.evaluate(V[k].js);
  for(const [w,h] of [[320,740],[360,780],[390,844]]){await page.setViewportSize({width:w,height:h});await page.waitForTimeout(350);await page.locator('.set-grid').first().screenshot({path:`${S}ed-${k}-${w}.png`});}
}
await r.close();
