export * from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
export { clearDialogs };
export const S='/tmp/relay-review/a-proposer/shots/';
export const go=async(o)=>{const r=await open({port:8251,account:'sample-regular',device:'390x844',...o});r.page.setDefaultTimeout(20000);await clearDialogs(r.page,1200);return r;};
export const press=async(page,sel)=>{const l=typeof sel==='string'?page.locator(sel).first():sel;await l.waitFor({state:'attached'});await l.evaluate(e=>e.click());await page.waitForTimeout(500);};
export const startNext=async(page)=>{await press(page,page.locator('.next-session button',{hasText:'Start workout'}).first());await page.locator('.live-workout-sheet').waitFor();await page.waitForTimeout(1500);await clearDialogs(page,400);};
export const logger=async(page)=>{for(let i=0;i<60;i++){if(await page.locator('.live-workout-sheet:not([hidden])').count())break;const a=page.locator('.app-tab[aria-label="Resume active workout"]');if(await a.count()){await press(page,a);break;}const b=page.locator('.next-session button',{hasText:'Start workout'});if(await b.count()){await press(page,b.first());break;}await page.waitForTimeout(300);}await page.locator('.live-workout-sheet:not([hidden]) .movement-card').first().waitFor();await page.waitForTimeout(1500);await clearDialogs(page,400);};
