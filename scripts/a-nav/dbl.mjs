import { open,wait,snap,state,inter,chromium } from './lib.mjs';
import { SCREENS } from './screens.mjs';
const browser=await chromium.launch();const l=console.log;
const T={
 async start(p,dt){const b=p.locator('.pulse-button.primary',{hasText:/Start workout|Resume/}).first();await dt(b);await wait(p,1800);l(JSON.stringify(await state(p)));await snap(p,'a-dbl-start');},
 async checkin(p,dt){const b=p.locator('.quick-check-in-save');await b.scrollIntoViewIfNeeded();await p.locator('.stepper').nth(1).click();await wait(p,300);await dt(b);await wait(p,2500);l(await p.locator('.toast').allTextContents());await snap(p,'a-dbl-checkin');},
 async weighin(p,dt){await SCREENS.body(p);await p.locator('button',{hasText:'Log weigh-in'}).click();await wait(p,900);await snap(p,'a-weighin');l((await inter(p,'dialog[open]')).join('\n'));const i=p.locator('dialog[open] input').first();if(!(await i.inputValue()))await i.fill('82.9');const b=p.locator('dialog[open] .popup-dialog-actions button').last();await dt(b);await wait(p,2500);l(await state(p),await p.locator('.toast').allTextContents());},
 async accept(p,dt){await SCREENS.friends(p);await dt(p.locator('button[aria-label^="Accept"]').first());await wait(p,2500);await snap(p,'a-dbl-accept');l(await p.locator('.toast').allTextContents());},
 async comment(p,dt){await SCREENS.social(p);await p.locator('.discussion-comments-button:visible').first().click();await wait(p,1200);await snap(p,'a-comments');const t=p.locator('textarea:visible').first();await t.fill('double tap test');await wait(p,300);const b=t.locator('xpath=ancestor::form[1]').locator('button[type=submit],button').last();l('send button',await b.getAttribute('aria-label'),await b.textContent());await dt(b);await wait(p,2500);l('shown',await p.locator('text=double tap test').count());await snap(p,'a-dbl-comment');},
 async cardio(p,dt){await SCREENS.training(p);await p.locator('button',{hasText:'Log cardio'}).click();await wait(p,1200);await snap(p,'a-cardio');l(JSON.stringify(await state(p)));l((await inter(p)).slice(0,30).join('\n'));},
};
for(const k of process.argv[2].split(',')){const o=await open({port:8111,account:'sample-regular',device:'390x844',browser});const p=o.page;l('## '+k);const reqs=[];p.on('request',r=>{if(!['GET','OPTIONS'].includes(r.method()))reqs.push(r.method()+' '+r.url().split('/api/')[1])});
 const dt=async(loc)=>{const r=await loc.boundingBox();const x=r.x+r.width/2,y=r.y+r.height/2;reqs.length=0;await p.touchscreen.tap(x,y);await wait(p,90);await p.touchscreen.tap(x,y);};
 try{await T[k](p,dt)}catch(e){l('ERR',e.message.split('\n')[0]);await snap(p,'x-dbl-'+k).catch(()=>{});}l('requests',reqs);await o.close();}
await browser.close();
