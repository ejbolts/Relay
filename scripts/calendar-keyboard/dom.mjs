import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, account='sample-heavy', device='390x844'] = process.argv.slice(2);
const { page, close } = await open({ port, account, device });
await page.waitForTimeout(1500);
const dump = () => page.evaluate(() => { const vis=e=>e.getClientRects().length>0; const lines=[]; const walk=(e,d)=>{ if(d>6) return; for(const c of e.children){ if(!vis(c)) continue; lines.push('  '.repeat(d)+c.tagName.toLowerCase()+(c.id?'#'+c.id:'')+'.'+String(c.className.baseVal??c.className).slice(0,60)+(c.getAttribute('aria-label')?` [${c.getAttribute('aria-label').slice(0,30)}]`:'')); if(d<4 && !['BUTTON','SVG','svg','NAV'].includes(c.tagName) && lines.length<60) walk(c,d+1);} }; walk(document.querySelector('.tracker-app')?.parentElement??document.getElementById('root'),0); return lines.join('\n'); });
for (const t of [null,'Training','Social','Body']) { if(t){ await page.locator('.app-tab',{hasText:t}).click(); await page.waitForTimeout(1200);} console.log('=====',t??'Home'); console.log(await dump()); }
await page.getByRole('button',{name:'Settings'}).first().click(); await page.waitForTimeout(1000); console.log('===== settings'); console.log(await dump());
await close();
