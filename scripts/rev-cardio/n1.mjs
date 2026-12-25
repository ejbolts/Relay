import { guard, open, api, exercises, make, set, get, edit, vals, OUT } from './lib.mjs';
const port = 8401;
const s = await open({ port, account: 'sample-regular', device: '390x844' });
const p = s.page; await guard(s);
const ex = await exercises(s); const E = (n) => ex.find(e => e.name === n);
const w = await make(s, { name: 'Back ' + Date.now(), duration_minutes: 30, movements: [{ exercise_id: E('Running').id, sets: [set({ duration_seconds: 1800, distance_km: 5 })] }] });
await edit(s, w.name); const T = p.locator('[aria-label="Duration minutes"]').first(); await T.fill('31'); await T.fill('30');
await p.locator('[aria-label="Go back"]').first().click(); await p.waitForTimeout(700); console.log('changed and changed back: asks', await p.locator('dialog[open]').allInnerTexts(), 'editor', await p.locator('.logger-screen').count());
// Browser back while the time has the focus and is half typed
await edit(s, w.name); await T.click(); await T.press('ControlOrMeta+a'); await p.keyboard.type('7:'); await p.goBack(); await p.waitForTimeout(700); console.log('browser back, half typed: asks', await p.locator('dialog[open]').allInnerTexts());
await p.locator('dialog[open] button', { hasText: 'Keep editing' }).click(); await p.waitForTimeout(400); console.log('kept', await T.inputValue());
// half typed and saved by tap
await T.click(); await T.press('ControlOrMeta+a'); await p.keyboard.type('0:90'); await p.locator('.logger-screen button', { hasText: /^Save$/ }).first().click(); await p.waitForTimeout(900);
const a = await get(s, w.id); console.log('0:90 then Save:', a.movements[0].sets[0].duration_seconds, 's, length', a.duration_minutes);
// two pinned machines keep rows? + stepping in the time field
console.log(s.problems); await s.close();
