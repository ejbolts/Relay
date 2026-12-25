import { guard, open, api, exercises, make, set, get, edit, vals, OUT } from './lib.mjs';
const port = 8401;
const s = await open({ port, account: 'sample-regular', device: '390x844' });
const p = s.page; await guard(s);
const ex = await exercises(s); const E = (n) => ex.find(e => e.name === n);
const name = 'Typ ' + Date.now();
const w = await make(s, { name, duration_minutes: 30, movements: [{ exercise_id: E('Running').id, sets: [set({ duration_seconds: 1800, distance_km: 5 })] }] });
await edit(s, name);
const T = p.locator('.movement-card [aria-label="Duration minutes"]').first();
const L = p.locator('[aria-label="Workout duration minutes"]'), H = p.locator('[aria-label="Workout duration hours"]');
for (const text of ['7:30', '7.5', '7,5', '1:05:00', '0', '0:45', 'abc', '7:99', '7:', ':30', '1:2:3:4', '1,000', '90:00', '1:60:00', '12.345', '-5', '1e3', '99999999999999999999', '007', '7.5.5', '1:7.5', ' 8 ']) {
  await T.click(); await T.press('ControlOrMeta+a'); await T.press('Delete');
  await p.keyboard.type(text);
  const typed = await T.inputValue(); const len = `${await H.inputValue()}h${await L.inputValue()}`;
  await T.press('Tab'); await p.waitForTimeout(40);
  console.log(JSON.stringify(text), 'shown', JSON.stringify(typed), 'len', len, 'after blur', JSON.stringify(await T.inputValue()));
}
// save while focused, with half-typed time
await T.click(); await T.press('ControlOrMeta+a'); await p.keyboard.type('33:07');
await T.press('Enter'); await p.waitForTimeout(300);
console.log('Enter keeps editor', await p.locator('.logger-screen').count());
await p.locator('.logger-screen button', { hasText: /^Save$/ }).first().click(); await p.waitForTimeout(900);
const a = await get(s, w.id); console.log('saved', a.duration_minutes, a.movements[0].sets[0].duration_seconds);
// distance/other fields odd
await edit(s, name);
await p.locator('[aria-label="Active calories"]').fill('12.7'); await p.locator('[aria-label="Average heart rate"]').fill('300');
await p.locator('.logger-screen button', { hasText: /^Save$/ }).first().click(); await p.waitForTimeout(700);
console.log('err', await p.locator('.logger-screen [role=alert]').allInnerTexts(), 'in view', await p.locator('.logger-screen [role=alert]').first().evaluate(e => { const r = e.getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; }).catch(() => null));
await p.screenshot({ path: OUT + 'e1-err.png' });
// bottom save button
await p.locator('button', { hasText: 'Save workout' }).click(); await p.waitForTimeout(700);
await p.screenshot({ path: OUT + 'e1-err2.png' });
await p.locator('[aria-label="Average heart rate"]').fill('150'); 
await p.locator('.logger-screen button', { hasText: /^Save$/ }).first().click(); await p.waitForTimeout(700);
console.log('err', await p.locator('.logger-screen [role=alert]').allInnerTexts());
// Back with unsaved
await p.locator('[aria-label="Go back"]').first().click(); await p.waitForTimeout(500);
console.log('back', await p.locator('dialog[open]').allInnerTexts());
await p.screenshot({ path: OUT + 'e1-back.png' });
console.log(s.problems);
await s.close();
