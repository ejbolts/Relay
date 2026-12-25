import { open, at, J, top, clear, goTab } from './lib.mjs';
const mode=process.argv[2]; const { page, close, problems } = await open({ port:8451, account: mode==='admin'?'sample-admin':'sample-regular', device:'390x844' });
const k=async(x,w=0)=>{await page.keyboard.press(x); if(w) await page.waitForTimeout(w);};
const s=async()=>page.evaluate(()=>{const a=document.activeElement; const r=a.getBoundingClientRect(); return `${a.tagName}.${String(a.className).slice(0,50)} txt="${(a.getAttribute('aria-label')||a.innerText||'').replace(/\s+/g,' ').slice(0,50)}" top=${Math.round(r.top)} h=${Math.round(r.height)} sy=${Math.round(scrollY)} hist=${history.length} ${location.hash} dlg=${document.querySelectorAll('dialog[open]').length}`});
const skipHere=async(label)=>{ await top(page); await k('Tab'); const f=await s(); await k('Enter',150); const t=await s(); await k('Tab'); J(label, '\n   first '+f+'\n   target '+t+'\n   next '+await s()); };
await clear(page);
if (mode==='admin') { for (const n of [/^Admin/, /Administration/, /Manage/]) { }
 await page.locator('button[aria-label="Settings"]').locator('visible=true').first().click(); await page.waitForTimeout(900); const all=await page.locator('main button').locator('visible=true').allInnerTexts(); J('all', all.map(x=>x.split('\n')[0]).join('|'));
 const b=page.locator('main button',{hasText:/admin/i}).locator('visible=true'); J('n', String(await b.count())+' '+(await b.allInnerTexts()).join('|').replace(/\n/g,'/')); await b.last().click(); await page.waitForTimeout(1200); await skipHere('admin'); await page.screenshot({path:'px/admin.png'}); }
else { await goTab(page,'Training'); const ed=page.getByRole('button',{name:/edit/i}).locator('visible=true'); J('edit btns', (await ed.evaluateAll(b=>b.map(x=>x.getAttribute('aria-label')||x.innerText))).slice(0,6).join('|'));
 await page.locator('.calendar-scroll .trained').locator('visible=true').last().click(); await page.waitForTimeout(700); J('dlg btns',(await page.locator('dialog[open] button').allInnerTexts()).join('|').slice(0,200)); const e=page.locator('dialog[open] button',{hasText:/edit/i}).first(); if(await e.count()){ await e.click(); await page.waitForTimeout(1500); await skipHere('editing'); await page.screenshot({path:'px/editing.png'}); } }
J('problems', JSON.stringify(problems)); await close();
