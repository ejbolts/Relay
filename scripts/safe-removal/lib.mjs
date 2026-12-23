import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
export { clearDialogs };
export const KEY = 'gym-video-logger.active-workout.v1';
export async function go(o) {
  const r = await open({ port: 8277, account: 'sample-regular', device: '390x844', ...o });
  r.page.setDefaultTimeout(60000);
  r.saves = [];
  r.page.on('response', async (q) => {
    const m = q.request().method();
    if (/\/api\/workouts(\/|$|\?)/.test(q.url()) && m !== 'GET')
      r.saves.push([m, q.status(), (await q.text().catch(() => '')).slice(0, 140)]);
  });
  await clearDialogs(r.page, 900);
  return r;
}
export async function press(page, sel, wait = 350) {
  const l = typeof sel === 'string' ? page.locator(sel).first() : sel;
  await l.waitFor({ state: 'attached' });
  // A click on a node that has just left the page does nothing and says nothing: fail instead.
  await l.evaluate((e) => { if (!e.isConnected) throw new Error(`DETACHED before the click: ${e.textContent.slice(0, 30)}`); e.click(); });
  await page.waitForTimeout(wait);
}
export async function logger(page) {
  for (let i = 0; i < 80; i++) {
    if (await page.locator('.live-workout-sheet:not([hidden])').count()) break;
    const a = page.locator('.app-tab[aria-label="Resume active workout"]');
    if (await a.count()) { await a.evaluate((e) => e.click(), null, { timeout: 5000 }).catch(() => {}); await page.waitForTimeout(500); continue; }
    const b = page.locator('.next-session button', { hasText: 'Start workout' });
    if (await b.count()) { await press(page, b.first()); break; }
    await page.waitForTimeout(300);
  }
  await page.locator('.live-workout-sheet:not([hidden]) .movement-card').first().waitFor();
  await page.waitForTimeout(1200);
  await clearDialogs(page, 400);
}
export const cards = (page) => page.locator('.live-workout-sheet .movement-card');
export const draft = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
export const brief = (d) => d?.movements.map((m) => `${m.exerciseId.slice(0, 18)}[${m.supersetKey ? m.supersetKey.slice(0, 4) : '-'}] ${m.sets.filter((s) => s.completed).length}/${m.sets.length}`);
export async function menu(page, i, label) {
  const c = cards(page).nth(i);
  await press(page, c.locator('.movement-overflow summary'));
  await press(page, c.locator('.movement-overflow button', { hasText: label }));
}
export async function tick(page, i, s) {
  await press(page, cards(page).nth(i).locator('.row-complete-button').nth(s));
}
export async function group(page, i, partners) {
  await menu(page, i, /superset/);
  const d = page.locator('dialog[open].superset-picker');
  for (const p of partners) await press(page, d.locator('.superset-option input:not(:disabled)').nth(p));
  await press(page, d.locator('.save-superset-button'));
  await page.waitForTimeout(500);
}
export async function finish(page) {
  await press(page, page.locator('.live-workout-sheet button', { hasText: /^\s*Finish/ }).first());
  await page.waitForTimeout(700);
  const b = page.locator('dialog[open] button', { hasText: /^Finish (workout|anyway)$/ });
  if (await b.count()) await press(page, b.last());
}

/** Waits for the toast and holds it (hovering pauses its countdown), so a busy machine cannot miss it. */
export async function holdToast(page) {
  const t = page.locator('.toast').last();
  await t.waitFor({ timeout: 30000 }).catch(() => {});
  if (!(await t.count())) return 'no toast';
  const b = await t.boundingBox(); if (b) await page.mouse.move(b.x + 20, b.y + b.height / 2);
  await t.locator('.toast-close').focus({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(300);
  return (await t.innerText().catch(() => 'gone')).replace(/\n+/g, ' | ');
}
export const letGo = (page) => page.mouse.move(2, 2);
