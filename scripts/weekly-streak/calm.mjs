// Closes dialogs until none has opened for a while.
export async function calm(page, seconds = 5) {
  let quiet = 0;
  for (let k = 0; k < seconds * 4 && quiet < 6; k += 1) {
    await page.waitForTimeout(400);
    const n = await page.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].at(-1); const b = d && ([...d.querySelectorAll('button')].find((x) => /^(Close|Dismiss)/.test(x.getAttribute('aria-label') ?? '')) ?? [...d.querySelectorAll('button')].find((x) => /^(Got it|Done|Not now|Skip|Close)/.test(x.textContent.trim()))); if (b) b.click(); return d ? 1 : 0; });
    quiet = n ? 0 : quiet + 1;
  }
}
