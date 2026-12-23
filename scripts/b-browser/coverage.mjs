// How much of the opening JS and CSS Home uses, by source file. node coverage.mjs 8123 account
import { launch, phone, clearPrompts, settle } from './lib.mjs'; import fs from 'node:fs';
const [port=8123,account='sample-heavy']=process.argv.slice(2);
const browser=await launch(); const p=await phone(browser,port,account,{}); const {page}=p;
await page.coverage.startJSCoverage({resetOnNavigation:false}); await page.coverage.startCSSCoverage({resetOnNavigation:false});
await page.goto(p.base+'/'); await page.waitForSelector('.next-session h2'); await page.waitForTimeout(4000);
const js=await page.coverage.stopJSCoverage(), css=await page.coverage.stopCSSCoverage();
const used=(text,fns)=>{const m=new Uint8Array(text.length).fill(1);const rs=[];for(const f of fns)for(const r of f.ranges)rs.push(r);rs.sort((a,b)=>(b.endOffset-b.startOffset)-(a.endOffset-a.startOffset));for(const r of rs)m.fill(r.count?1:0,r.startOffset,r.endOffset);return m;};
let tot=0,u=0;const out=[];
for(const e of js){if(!e.url.includes('/assets/')&&!e.source)continue;const m=used(e.source,e.functions);const n=m.reduce((a,b)=>a+b,0);out.push([e.source.length,n,e.url.split('/').pop()]);tot+=e.source.length;u+=n;fs.writeFileSync('an/cov-'+e.url.split('/').pop().replace(/[^\w.-]/g,'_').slice(0,60)+'.bin',m);}
out.sort((a,b)=>b[0]-a[0]);console.log('JS total',tot,'used',u);for(const o of out.slice(0,45))console.log(o[0],o[1],(100*o[1]/o[0]).toFixed(0)+'%',o[2]);
for(const e of css){const n=e.ranges.reduce((a,r)=>a+r.end-r.start,0);console.log('CSS',e.url.split('/').pop()||'(inline)',e.text.length,n,(100*n/e.text.length).toFixed(1)+'%');}
await browser.close();
