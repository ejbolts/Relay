/** Closes what a sample account opens with, also when it comes late: new borders, the weekly review, an unfinished workout. */
export async function ready(page, ms = 6000) {
  for (const popup of [
    page.locator('dialog[open].unlock-spotlight'),
    page.locator('dialog[open]').filter({ has: page.getByRole('heading', { name: /^(Weekly review|Unfinished workout)$/ }) }),
  ]) {
    const close = popup.locator('button[aria-label^="Close"]').first();
    await page.addLocatorHandler(close, () => close.evaluate((el) => el.click()).catch(() => {}), { noWaitAfter: true });
  }
  const until = Date.now() + ms;
  while (Date.now() < until) {
    await page.locator('dialog[open] button[aria-label^="Close"]').last().evaluate((el) => el.click(), null, { timeout: 200 }).catch(() => {});
    await page.waitForTimeout(400);
  }
}
