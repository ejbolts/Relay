// walk.mjs: Skip to content on every screen: the next Tab must be the first control of main after the screen's own header.
import { open, dismissPrompts } from './tools/relay.mjs';
const [port='8451', part='a', device='390x844'] = process.argv.slice(2);
const account = { a:'sample-heavy', b:'sample-regular', c:'sample-admin', d:'sample-new' }[part];
const { page, close, problems } = await open({ port, account, device }); page.setDefaultTimeout(6000);
const k = async (key, w=0) => { await page.keyboard.press(key); if (w) await page.waitForTimeout(w); };
const esc = async () => { for (let i=0;i<6 && await page.locator('dialog[open]').count();i++) await k('Escape',450); };
const vis = (sel, o) => page.locator(sel, o).locator('visible=true').first();
let bad=0;
async function run(name) {
  await esc();
  await page.evaluate(() => { const m=document.createElement('button'); document.body.prepend(m); m.focus(); m.remove(); }); await k('Tab',60);
  const first = await page.evaluate(()=>document.activeElement.textContent.trim()); await k('Enter',200);
  const target = await page.evaluate(()=>{ const a=document.activeElement; return a.tagName.toLowerCase()+'.'+String(a.className).split(' ').slice(0,2).join('.'); });
  const want = await page.evaluate(()=>{ const ok=e=>e.tabIndex>=0&&!e.disabled&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&!e.closest('[inert]')&&!e.closest('.page-header,.overlay-screen-header'); const all=[...document.querySelectorAll('main a[href],main button,main input,main select,main textarea,main summary,main [tabindex]')].filter(ok); window.__want=all[0]; const own=[...document.querySelectorAll('main .page-header, main .overlay-screen-header')].filter(e=>e.getClientRects().length&&!e.closest('[inert]')).map(e=>e.className.split(' ')[0]); return own.join('+')||'no header in main'; });
  await k('Tab',80);
  const got = await page.evaluate(()=>{ const a=document.activeElement, n=e=>e?(e.getAttribute('aria-label')||e.textContent||e.placeholder||e.name||'').trim().replace(/\s+/g,' ').slice(0,34):'-'; return { ok:a===window.__want, got:n(a), want:n(window.__want) }; });
  const ok = got.ok && first==='Skip to content'; if (!ok) bad++;
  console.log(ok?'ok  ':'BAD ', name.padEnd(24), want.padEnd(22), target.slice(0,44).padEnd(45), '"'+got.got+'"', ok?'':'wanted "'+got.want+'"'+(first==='Skip to content'?'':' FIRST '+first));
}
const step = async (name, f) => { try { await esc(); await f(); await page.waitForTimeout(1200); await run(name); } catch (e) { console.log('MISS', name, String(e.message).split('\n')[0].slice(0,110)); } };
const tab = async (t) => { await esc(); await page.locator('.app-tab',{hasText:t}).click(); await page.waitForTimeout(1000); await esc(); };
const back = async () => { await esc(); await vis('.overlay-header-back').click(); await page.waitForTimeout(800); };
await page.waitForTimeout(1200); await dismissPrompts(page);
if (part==='a') {
  await step('Home', async()=>{}); await step('Home, editing', ()=>vis('button[aria-label="Edit Home layout"]').click()); await vis('button[aria-label="Save Home layout"]').click().catch(()=>{}); await page.waitForTimeout(700);
  await vis('main button',{hasText:/^Edit split$/}).click(); await page.waitForTimeout(2200); let out=0; for (let i=0;i<30;i++) { await k('Tab'); if (!(await page.evaluate(()=>!!document.activeElement.closest('dialog[open]')))) out++; } console.log('split editor (a full-screen pop-up): 30 Tabs, outside it', out); await esc(); await page.waitForTimeout(700);
  await tab('Training'); await step('Training, Sessions', async()=>{});
  await step('Cardio trend', ()=>vis('main button',{hasText:'Cardio trend'}).click()); await back();
  await step('Log cardio', ()=>vis('main button',{hasText:'Log cardio'}).click()); await back();
  await step('Exercises', ()=>vis('.segmented-control button',{hasText:'Exercises'}).click());
  await step('Exercise page', ()=>vis('main button',{hasText:/Bench Press|Squat/}).click()); await back();
  await vis('.segmented-control button',{hasText:'Sessions'}).click(); await page.waitForTimeout(700);
  await step('Edit saved workout', async()=>{ await vis('.calendar-scroll .trained:not(.today)').last?.(); await page.locator('.calendar-scroll .trained').locator('visible=true').last().click(); await page.waitForTimeout(700); await page.locator('dialog[open] .edit-workout-button, dialog[open] button',{hasText:/^Edit/}).first().click(); });
} else if (part==='b') {
  await tab('Social'); await page.waitForTimeout(2500); await dismissPrompts(page); await step('Social, Feed', async()=>{}); await step('Social, Friends', ()=>vis('button',{hasText:/^Friends/}).click());
  await step("Friend's profile", ()=>vis('.friend-open').click()); await step('Body', ()=>tab('Body')); await tab('Home');
  await step('Own profile', ()=>page.getByRole('button',{name:/^Profile/}).first().click()); await tab('Home').catch(back); 
  await step('Settings', ()=>page.getByRole('button',{name:'Settings'}).first().click());
  await step('Settings, a group', ()=>vis('main .settings-category-card').click());
  await page.goto(`http://127.0.0.1:${port}/#split`); await page.reload(); await page.waitForTimeout(2500); await dismissPrompts(page); await step('Your splits (#split)', async()=>{});
  } else if (part==='c') {
  for (const h of ['videos','admin']) { await page.goto(`http://127.0.0.1:${port}/#${h}`); await page.reload(); await page.waitForTimeout(2500); await dismissPrompts(page); await step(h, async()=>{}); }
  await tab('Home').catch(back); await step('Live workout', async()=>{ const e=vis('main button',{hasText:/^Empty$|^Start empty workout$/}); if (await e.count()) await e.click(); else await page.locator('.app-tab-start').click(); await page.waitForTimeout(900); const s=page.locator('dialog[open] button',{hasText:/Empty|empty/}).first(); if (await s.count()) await s.click(); });
  await step('Behind a minimised workout', ()=>vis('button[aria-label="Minimise workout"]').click());
} else { await step('Home, new account', async()=>{}); await step('Training, new account', ()=>tab('Training')); await step('Exercises, new account', ()=>vis('.segmented-control button',{hasText:'Exercises'}).click()); await step('Social, new account', ()=>tab('Social')); await step('Body, new account', ()=>tab('Body')); }
console.log('bad', bad, 'problems', JSON.stringify(problems).slice(0,300)); await close();
