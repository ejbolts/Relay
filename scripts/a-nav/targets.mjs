import { open,wait,settle } from './lib.mjs';
import { SCREENS } from './screens.mjs';
import fs from 'fs';
const [names,dev='390x844',port='8112']=process.argv.slice(2);
const { page, close, base } = await open({ port:+port, account: 'sample-regular', device: dev });
const js=fs.readFileSync('hit.js','utf8');
for(const n of names.split(',')){
  try{await SCREENS[n](page);await page.evaluate(js);
  const dlg=await page.locator('dialog[open]').count();
  const res=await page.evaluate((s)=>window.__hits(s),dlg?'dialog[open]':null);
  const bad=res.filter(r=>r.hw<44||r.hh<44).sort((a,b)=>Math.min(a.hw,a.hh)-Math.min(b.hw,b.hh));
  console.log(`=== ${n} ${dev} kinds=${res.length} under44=${bad.length} under24=${bad.filter(b=>b.hw<24||b.hh<24).length}`);
  for(const b of bad)console.log(`${b.hw}x${b.hh}\tvis ${b.vis}\tx${b.n}\tgap ${b.gap}\t"${b.name}" .${b.cls} ~${b.near.slice(0,30)}`);
  }catch(e){console.log('!!! '+n+' '+e.message.split('\n')[0]);}
  await page.goto(base+'/#dashboard');await page.reload();await page.locator('.app-tab').first().waitFor();await settle(page);
}
await close();
