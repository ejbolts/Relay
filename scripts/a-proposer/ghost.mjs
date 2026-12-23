import {go,press,clearDialogs} from './lib.mjs';
const r=await go({account:'sample-heavy',device:'390x844'});const {page}=r;
const cdp=await r.context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
const m=async(name)=>console.log(name,JSON.stringify(await page.evaluate(()=>{const d=[...document.querySelectorAll('dialog[open]')].at(-1);if(!d)return null;const n=d.querySelectorAll('*').length;const t=[];for(let i=0;i<7;i++){const a=performance.now();const g=d.cloneNode(true);const h=document.createElement('div');h.inert=true;h.style.cssText='position:fixed;inset:0;z-index:9999;pointer-events:none';h.append(g);document.body.append(h);g.getBoundingClientRect();t.push(+(performance.now()-a).toFixed(1));h.remove();}return {n,ms:t.sort((a,b)=>a-b)};})));
await press(page,'button[aria-label*="otification"]');await page.waitForTimeout(1500);await m('notifications');
await page.keyboard.press('Escape');await page.waitForTimeout(800);
await press(page,'button[aria-label="Edit Home layout"]').catch(()=>{});
await r.browser.close();
