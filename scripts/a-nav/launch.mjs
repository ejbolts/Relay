import { open as rawOpen } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
for(const a of process.argv[2].split(',')){
 const {page,close}=await rawOpen({port:8112,account:a,device:'390x844',prompts:true});const t0=Date.now();let last='',n=0;console.log('##',a);
 for(let k=0;k<110;k++){const d=await page.evaluate(()=>[...document.querySelectorAll('dialog[open],[role=dialog]')].filter(d=>d.checkVisibility()&&!d.closest('[hidden]')).map(d=>(d.querySelector('h2')?.textContent||d.getAttribute('aria-label')||'')+(d.querySelector('.unlock-stage h3,.unlock-name')?.textContent??'')).join(' + ')).catch(()=>last);
  if(d!==last){console.log(`${((Date.now()-t0)/1000).toFixed(1)}s [${d}]`);last=d;if(d){n++;await page.waitForTimeout(900);await page.screenshot({path:`shots/a-launch-${a}-${n}.png`,scale:'css'});await page.locator('dialog[open] .popup-dialog-close, dialog[open] button:has-text("Done")').last().click({timeout:2500}).catch(e=>console.log('  close failed',e.message.split('\n')[0]));}}
  await page.waitForTimeout(200);}
 console.log('count',n);await close();}
