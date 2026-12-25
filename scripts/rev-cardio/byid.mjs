export async function openById(s, name) {
  const p = s.page;
  await p.locator('.app-tab', { hasText: 'Training' }).first().click();
  await p.getByText(name).locator('visible=true').first().click({ timeout: 15000 });
  await p.locator('.workout-actions button', { hasText: 'Edit' }).locator('visible=true').last().click({ timeout: 15000 }).catch(async e => { await p.screenshot({ path: '/tmp/relay-review/rev-cardio/fail.png' }); throw e; });
  await p.locator('.logger-screen').waitFor();
  await p.waitForTimeout(150);
}
