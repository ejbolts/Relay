import {go,startNext,press,S} from './lib.mjs';
const r=await go({context:{colorScheme:'light'}});const {page}=r;
await startNext(page);
console.log(await page.evaluate(()=>{const q=[...document.querySelectorAll('.movement-card')][0];const o=[];q.querySelectorAll('.set-grid,.set-grid-head span,.set-grid button,.set-grid select,.rest-between,.set-insert-row').forEach(e=>{const b=e.getBoundingClientRect();o.push([e.tagName,e.className.toString().slice(0,50),e.getAttribute('aria-label'),b.x,b.y,b.width,b.height].map(v=>typeof v==='number'?Math.round(v):v).join(' '))});return o.join('\n')}));
await page.screenshot({path:S+'row-base-light-390x844.png'});
await press(page,'.row-complete-button');await page.waitForTimeout(800);
await page.screenshot({path:S+'row-base-light-1tick-390x844.png'});
await r.close();
