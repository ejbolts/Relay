// A phone-sized Chromium signed in to the sample account, and the page probes the suites share.
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
export const ACCOUNT = {
  username: "bench-main",
  password: "sample-data-only-1",
};
/** Home's profile card with the main account's total (372, plus any a test saved): only there
 * once Home has real data. */
const READY = "Workouts\\s*3\\d\\d\\s*Cardio";

export const launch = () =>
  chromium.launch({
    args: ["--ignore-certificate-errors", "--disable-background-networking"],
  });

/** The sign-in cookie, got straight from the app so signing in is not part of a measurement. */
export async function signIn(appPort) {
  const response = await fetch(`http://127.0.0.1:${appPort}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(ACCOUNT),
  });
  if (!response.ok) throw new Error(`Sign-in failed: ${response.status}`);
  const [pair] = response.headers.getSetCookie()[0].split(";");
  const at = pair.indexOf("=");
  return { name: pair.slice(0, at), value: pair.slice(at + 1) };
}

export async function phone(browser, url, cookie) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    ignoreHTTPSErrors: true,
  });
  await context.addCookies([{ ...cookie, url, httpOnly: true }]);
  await context.addInitScript(probe, READY);
  return context;
}

function probe(ready) {
  const pattern = new RegExp(ready);
  const seen = { shift: 0, longTasks: [] };
  window.__measure = seen;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      if (!entry.hadRecentInput) seen.shift += entry.value;
  }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      seen.longTasks.push([entry.startTime, entry.duration]);
  }).observe({ type: "longtask", buffered: true });
  const look = () => {
    const text = document.body?.textContent ?? "";
    if (seen.home === undefined && pattern.test(text))
      requestAnimationFrame(() => (seen.home ??= performance.now()));
    else if (seen.home === undefined) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

export async function homeReady(page, timeout = 60_000) {
  await page.waitForFunction(() => window.__measure?.home !== undefined, null, {
    timeout,
  });
  return page.evaluate(() => ({
    home: window.__measure.home,
    fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
  }));
}

/** Waits until no request has started or finished for `quiet` ms. */
export async function settled(edge, quiet = 2000, limit = 60_000) {
  const from = performance.now();
  for (;;) {
    const now = performance.now();
    const last = Math.max(0, ...edge.requests.map((r) => r.at + (r.ms ?? 0)));
    const busy = edge.requests.some((r) => r.status === undefined);
    if ((!busy && now - last > quiet) || now - from > limit) return last;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** Closes the prompts a returning account may be shown, so they cover nothing being measured. */
export async function clearPrompts(page) {
  for (let quiet = 0; quiet < 3;) {
    const button = page
      .getByRole("button", {
        name: /^(Got it|Skip for now|Skip guide|Not now|Skip all|Continue)$/,
      })
      .first();
    if (await button.isVisible()) {
      await button.click();
      quiet = 0;
    } else quiet += 1;
    await page.waitForTimeout(400);
  }
}

export const median = (values) => {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
};
export const spread = (values) =>
  `${Math.round(median(values))} (${Math.round(Math.min(...values))}–${Math.round(Math.max(...values))})`;
