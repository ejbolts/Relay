// Shared helpers for driving the locally running app as a phone would.
//   import { open, DEVICES } from './relay.mjs'
//   const { page, close } = await open({ port: 8110, account: 'sample-regular', device: '390x844' })
import { createRequire } from 'node:module';
const { chromium } = createRequire('/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs')('playwright');

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';

/** Layout size → density and browser identity. `core` sizes carry full workflows. */
export const DEVICES = {
  '320x568': { scale: 2, ua: IPHONE },
  '344x882': { scale: 2.625, ua: ANDROID },
  '360x780': { scale: 3, ua: ANDROID, core: true },
  '375x667': { scale: 2, ua: IPHONE },
  '384x832': { scale: 2.8125, ua: ANDROID },
  '390x844': { scale: 3, ua: IPHONE, core: true },
  '393x852': { scale: 3, ua: IPHONE },
  '402x874': { scale: 3, ua: IPHONE },
  '412x915': { scale: 2.625, ua: ANDROID },
  '440x956': { scale: 3, ua: IPHONE, core: true },
  '466x678': { scale: 3, ua: IPHONE },
  '669x951': { scale: 3, ua: IPHONE },
  '690x829': { scale: 2.625, ua: ANDROID },
  '1440x900': { scale: 1, desktop: true },
};
export const CORE = Object.keys(DEVICES).filter((key) => DEVICES[key].core);
export const PASSWORD = 'sample-data-only-1';

/** A device by layout size; any other WIDTHxHEIGHT (for width sweeps) is treated as an iPhone. */
export function contextOptions(device = '390x844', extra = {}) {
  const [width, height] = device.split('x').map(Number);
  const known = DEVICES[device] ?? { scale: 2, ua: IPHONE };
  return {
    viewport: { width, height },
    screen: { width, height },
    deviceScaleFactor: known.scale,
    ...(known.desktop ? {} : { isMobile: true, hasTouch: true, userAgent: known.ua }),
    ...extra,
  };
}

/**
 * Opens the app signed in as `account` (or signed out with account: null). Start-up prompts
 * (What's new, guides, weekly review) are put away unless `prompts: true`.
 */
export async function open({
  port,
  account = 'sample-regular',
  device,
  prompts = false,
  context: extra = {},
  hash = '',
  browser: shared,
  cpu,
} = {}) {
  const browser = shared ?? (await chromium.launch());
  const context = await browser.newContext(contextOptions(device, extra));
  const base = `http://127.0.0.1:${port}`;
  if (account) {
    const answer = await context.request.post(`${base}/api/auth/login`, {
      data: { username: account, password: PASSWORD },
    });
    if (!answer.ok()) throw new Error(`sign-in ${answer.status()} ${await answer.text()}`);
    if (!prompts) {
      // Marks What's new and the weekly review as seen, as an account that had closed them would be.
      const version = '99.0.0'; // Newer than any release, so What's new stays closed.
      await context.request.put(`${base}/api/app-notices`, {
        data: { release_seen: version, weekly_review_seen: new Date().toISOString().slice(0, 10) },
      });
    }
  }
  const page = await context.newPage();
  const problems = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text().slice(0, 300)}`);
  });
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  if (cpu) {
    const client = await context.newCDPSession(page);
    await client.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  }
  await page.goto(`${base}/${hash}`);
  if (account) {
    await page.locator('.app-tab').first().waitFor();
    if (!prompts) await dismissPrompts(page);
  }
  return {
    browser,
    context,
    page,
    problems,
    base,
    close: () => (shared ? context.close() : browser.close()),
  };
}

/** Closes whichever start-up popup shows; safe to call when none does. */
export async function dismissPrompts(page, wait = 1500) {
  const until = Date.now() + wait;
  while (Date.now() < until) {
    const dialog = page.locator(':is([role="dialog"], dialog[open]):visible').last();
    if (await dialog.count()) {
      const close = dialog.locator(
        'button[aria-label^="Close"], button[aria-label^="Dismiss"], button:text-matches("^(Got it|Skip|Not now|Close|Done|Maybe later|Continue|Exit guide)", "i")',
      );
      if (await close.count()) await close.first().click({ timeout: 1000 }).catch(() => {});
    }
    await page.waitForTimeout(150);
  }
}
