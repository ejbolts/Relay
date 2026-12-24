import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [, , side, port] = process.argv; const { page, context, base, close } = await open({ port: Number(port), account: 'sample-heavy', device: '390x844' }); page.setDefaultTimeout(60000);
await page.addLocatorHandler(page.locator('dialog.weekly-review-popup[open], dialog.unlock-spotlight[open]'), async () => { await page.keyboard.press('Escape'); });
await page.locator('.next-session-actions button').first().waitFor(); await dismissPrompts(page, 5000); await page.waitForTimeout(3000);
await page.locator('.next-session-actions button').first().click(); await page.locator('.movement-card').first().waitFor(); await page.waitForTimeout(2500);
const card = page.locator('.movement-card').nth(1); const row = () => page.evaluate(() => JSON.parse(localStorage.getItem('gym-video-logger.active-workout.v1')).movements[1].sets.map((s) => `${s.weight_kg}x${s.reps}${s.completed ? '*' : ''}`).join(' '));
console.log(side, 'suggested', await row());
if (side === 'base') { await card.getByRole('button', { name: 'Edit weight for set 2' }).click(); for (const [f, v] of [['weight', '95'], ['reps', '12']]) { const i = card.locator(`.set-editor [data-set-field="${f}"]`); await i.fill(v); await i.press('Tab'); } }
await card.getByRole('button', { name: 'Complete set 2', exact: true }).click(); let text = ''; for (let i = 0; i < 20 && !text; i += 1) { await page.waitForTimeout(200); text = (await page.locator('.toast-viewport').allInnerTexts()).join(' ').replace(/\s+/g, ' ').trim(); }
console.log(side, 'ticked', await row(), '| popup:', text || 'none'); await close();
