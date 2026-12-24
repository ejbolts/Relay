// node warm.mjs port : answers each account's first-open pop-ups (weekly review, tips) once
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
for (const account of ['sample-regular','sample-heavy','sample-edge','sample-new']) { const s = await open({port:+process.argv[2],account,device:'390x844'}); const {page}=s; const seen=[]; let quiet=0;
 for (let i=0;i<30&&quiet<7;i++) { const d=page.locator('dialog[open]:visible, [role=dialog]:visible'); if (await d.count()) { quiet=0; seen.push((await d.last().innerText()).slice(0,30).replace(/\n/g,'/')); const got=d.last().getByRole('button',{name:/^(Got it|Skip|Not now|Close.*|Done)$/}); if (await got.count()) await got.last().click({timeout:3000}).catch(()=>{}); else await page.keyboard.press('Escape'); } else quiet++; await page.waitForTimeout(1200); }
 console.log(account, seen); await s.close(); }
