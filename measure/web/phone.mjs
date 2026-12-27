// A phone-sized Chromium signed in to the sample account, and the page probes the suites share.
import { createRequire } from "node:module";
import { CERTIFICATE_KEY } from "./edge.mjs";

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
    args: [
      `--ignore-certificate-errors-spki-list=${CERTIFICATE_KEY}`,
      "--disable-background-networking",
    ],
  });

/** The sign-in cookie, got straight from the app so signing in is not part of a measurement. */
export async function signIn(appPort, username = ACCOUNT.username) {
  const response = await fetch(`http://127.0.0.1:${appPort}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...ACCOUNT, username }),
  });
  if (!response.ok) throw new Error(`Sign-in failed: ${response.status}`);
  const [pair] = response.headers.getSetCookie()[0].split(";");
  const at = pair.indexOf("=");
  await showEveryCard(appPort, pair);
  return { name: pair.slice(0, at), value: pair.slice(at + 1) };
}

/** Home as accounts from before the shorter default have it: every card but the opt-in ones. The
 * probes read the profile card, and every build then draws the same amount. */
async function showEveryCard(appPort, cookie) {
  const url = `http://127.0.0.1:${appPort}/api/home-layout`;
  const layout = await (await fetch(url, { headers: { cookie } })).json();
  const response = await fetch(url, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({
      ...layout,
      hidden: [
        "body-goal",
        "exercise-spotlight",
        "muscle-freshness",
        "cardio-distance",
        "friends-week",
      ],
    }),
  });
  if (!response.ok) throw new Error(`Home layout: ${response.status}`);
}

/** The server as an account's other device sees it, past any simulated link. */
export async function account(appPort, username) {
  const cookie = await signIn(appPort, username);
  const call = async (method, path, body) => {
    const json = body && !(body instanceof FormData);
    const response = await fetch(`http://127.0.0.1:${appPort}${path}`, {
      method,
      headers: {
        cookie: `${cookie.name}=${cookie.value}`,
        ...(json && { "content-type": "application/json" }),
      },
      body: json ? JSON.stringify(body) : body,
    });
    const text = await response.text();
    if (!response.ok)
      throw new Error(`${method} ${path}: ${response.status} ${text}`);
    return text ? JSON.parse(text) : null;
  };
  const get = (path) => call("GET", path);
  const workouts = async () => (await get("/api/workouts/snapshot")).workouts;
  const shared = () => get("/api/active-workout");
  const seeded = new Set((await workouts()).map((workout) => workout.id));
  return {
    cookie,
    call,
    get,
    workouts,
    live: async () => (await shared()).draft,
    /** Back to the workouts it had, with none live, so every run is offered the same workout. */
    async restore() {
      const { revision, draft } = await shared();
      if (draft)
        await call("PUT", "/api/active-workout", {
          revision,
          base: draft,
          draft: null,
        });
      for (const { id } of await workouts())
        if (!seeded.has(id)) await call("DELETE", `/api/workouts/${id}`);
    },
  };
}

/** What an app sends to replace a saved workout with `changes`. */
export const asInput = (workout, changes) => ({
  ...workout,
  workout_type_id: workout.workout_type?.id ?? null,
  base_revision: workout.revision,
  movements: workout.movements.map((movement) => ({
    exercise_id: movement.exercise.id,
    notes: movement.notes,
    machine_photo_ids: movement.machine_photos.map((photo) => photo.id),
    machine_settings: movement.machine_settings,
    superset_key: movement.superset_group?.id ?? null,
    sets: movement.sets,
  })),
  ...changes,
});

export async function phone(browser, url, cookie) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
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
        name: /^(Got it|Skip for now|Skip guide|Not now|Skip all|Continue|Done)$/,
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
