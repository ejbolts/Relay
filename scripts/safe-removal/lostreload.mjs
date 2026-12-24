// Removal stored, answer lost, Undo, and the app is reloaded before anything else reaches the server.
import { go, reset, logger, draft, brief, removeFast, tick, group, undoWhen, names } from './lib.mjs';
const [port] = process.argv.slice(2);
await reset(+port);
const r = await go({ port: +port }); const { page } = r;
let lose = 0, down = false; const log = [];
await page.context().route(/\/api\/active-workout$/, async (route) => {
  const q = route.request(); const m = q.method();
  if (down) { log.push(`${m} refused`); return route.abort('internetdisconnected'); }
  if (m !== 'PUT') { log.push('GET'); return route.continue(); }
  const answer = await route.fetch(); const j = await answer.json(); const b = q.postDataJSON();
  if (lose > 0 && b.base?.movements.length !== b.draft?.movements.length) { lose -= 1; down = true; log.push(`PUT rev ${b.revision} stored as ${j.revision}, answer LOST`); await route.abort('timedout'); await page.evaluate(() => { window.__lost = true; }); return; }
  log.push(`PUT rev ${b.revision} -> ${j.revision} conflict ${j.conflict}`); await route.fulfill({ response: answer });
});
await logger(page); await group(page, 0, [0]); await tick(page, 0, 0); await tick(page, 0, 1); await page.waitForTimeout(3000);
console.log('start ', brief(await draft(page))); lose = 1; log.length = 0;
await removeFast(page, 0); console.log('Undo', await undoWhen(page, 'window.__lost')); await page.waitForTimeout(1500);
console.log('undone', brief(await draft(page)), '| notes', await page.evaluate(() => { const n = JSON.parse(localStorage.getItem('relay.active-workout.unanswered.v1')); return n && [n.revision, n.signatures.length]; }));
await page.reload(); await page.waitForTimeout(1500); down = false; log.push('-- reloaded, back online'); await logger(page); await page.waitForTimeout(8000);
console.log('after ', brief(await draft(page)), (await names(page)).slice(0, 3));
const server = await page.evaluate(async () => (await (await fetch('/api/active-workout')).json())); console.log('server', server.revision, brief(server.draft)); console.log(log.join('\n')); await r.close();
