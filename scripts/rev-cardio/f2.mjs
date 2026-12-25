import { guard, open, api, exercises, make, set, get, edit, vals, OUT } from './lib.mjs';
const port = Number(process.argv[2]);
for (const device of ['390x844', '360x780', '440x956']) {
  const s = await open({ port, account: 'sample-regular', device });
  const p = s.page; await guard(s);
  const ex = await exercises(s); const E = (n) => ex.find(e => e.name === n);
  const fresh = async (tag) => { const name = tag + ' ' + Date.now(); const w = await make(s, { name, duration_minutes: 30, movements: [{ exercise_id: E('Running').id, sets: [set({ duration_seconds: 1800, distance_km: 5, average_heart_rate_bpm: 150 })] }] }); await edit(s, name); return w; };
  const bottom = () => p.locator('button', { hasText: 'Save workout' }).click();
  const report = async (label) => {
    const a = p.locator('.logger-screen [role=alert]:visible');
    const box = (await a.count()) ? await a.first().boundingBox() : null;
    const head = await p.locator('.logger-screen .overlay-header, .logger-screen header').first().boundingBox();
    console.log(port, device, label, (await a.allInnerTexts()).join('|').slice(0, 130), 'scrollY', await p.evaluate(() => Math.round(scrollY)), 'alert top/bottom', box && [Math.round(box.y), Math.round(box.y + box.height)], 'header bottom', head && Math.round(head.y + head.height), 'logger open', await p.locator('.logger-screen').count());
  };
  await fresh('Bad');
  if (port === 8402) { await p.locator('[aria-label^="Edit time and distance"]').first().click(); }
  await p.locator('[aria-label="Average heart rate"]').fill('300');
  await bottom(); await p.waitForTimeout(700); await report('invalid value');
  await p.screenshot({ path: OUT + `f2-${port}-${device}.png` });
  if (device === '390x844') {
    // refused by the server
    const w = await fresh('Ref');
    await p.route('**/api/workouts/' + w.id, r => r.request().method() === 'PUT' ? r.fulfill({ status: 422, contentType: 'application/json', body: '{"detail":"Refused for the test."}' }) : r.continue());
    await p.locator('.logger-screen textarea[placeholder="Workout notes…"]').fill('mine');
    await bottom(); await p.waitForTimeout(1200); await report('refused 422');
    await p.unroute('**/api/workouts/' + w.id);
    await p.locator('.logger-screen button', { hasText: /^Save$/ }).first().click(); await p.waitForTimeout(1000);
    const a = await get(s, w.id); console.log('  retried', a.revision, a.notes, a.movements[0].sets[0].duration_seconds);
  }
  await s.close();
}
