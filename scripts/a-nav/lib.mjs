export * from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { open as rawOpen, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
export const S='/tmp/relay-review/a-nav/shots/';
export async function settle(page,first=false){ // clear all start-up popups, wait quiet
  let quiet=0;
  for(let i=0;i<90&&quiet<(first?14:6);i++){
    const d=page.locator('dialog[open]').last();
    if(await d.count()){quiet=0;const c=d.locator('.popup-dialog-close,button[aria-label^="Close"],button:text-matches("^(Got it|Skip|Not now|Done|Next)$","i")');
      if(await c.count())await c.first().click({timeout:800}).catch(()=>{});}
    else quiet++;
    await page.waitForTimeout(200);
  }
}
import { createRequire } from 'node:module';
export const { chromium } = createRequire('/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs')('playwright');
export async function open(o){
  const browser=o.browser??await chromium.launch();
  const wrap={newContext:async(c)=>{const x=await browser.newContext(c);x.setDefaultTimeout(15000);await x.addInitScript((ls)=>{try{const set=localStorage.setItem.bind(localStorage);
    for(const k in ls)set(k,ls[k]);
    const get=Storage.prototype.getItem;Storage.prototype.getItem=function(k){return /^gym-logger-weekly-review:/.test(k)?'2026-12-21':get.call(this,k)};}catch{}},o.ls??{});return x;}};
  const r=await rawOpen({...o,browser:wrap});await settle(r.page,true);
  return {...r,browser,close:async()=>{await r.context.close();if(!o.browser)await browser.close();}};}
export const wait=(p,ms=700)=>p.waitForTimeout(ms);
export const snap=async(page,n,o={})=>{await page.screenshot({path:`${S}${n}.png`,scale:'css',...o});};
export const inter=(page,root='body')=>page.evaluate((root)=>[...document.querySelector(root).querySelectorAll('button,a[href],input,select,textarea,[role=button],summary,[role=menuitem],[role=tab],[role=switch]')].filter(e=>{const r=e.getBoundingClientRect();return e.checkVisibility({opacityProperty:true,visibilityProperty:true})&&!e.closest('[inert]')&&r.width}).map(e=>{const r=e.getBoundingClientRect();return `${e.tagName.toLowerCase()}${e.getAttribute('role')?'['+e.getAttribute('role')+']':''} "${(e.getAttribute('aria-label')||e.textContent||e.placeholder||'').trim().replace(/\s+/g,' ').slice(0,70)}" ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)} .${(e.className?.baseVal??e.className??'').toString().split(' ').slice(0,2).join('.')}`}),root);
export const state=(page)=>page.evaluate(()=>({hash:location.hash,idx:history.state?.index,len:history.length,scroll:Math.round(scrollY),dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.querySelector('h2')?.textContent),live:!!document.querySelector('.live-workout-sheet:not([hidden])'),focus:(()=>{const a=document.activeElement;return a?`${a.tagName}.${(a.className?.baseVal??a.className??'').toString().slice(0,40)}|${(a.getAttribute('aria-label')||a.textContent||'').trim().slice(0,40)}`:null})()}));
