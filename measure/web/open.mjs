// Opening the web app: `node open.mjs --app 8101 --link poor --visit first --runs 5`.
// A first visit is signed in with nothing cached; a returning one has opened the app before.
import { parseArgs } from "node:util";
import { LINKS, startEdge } from "./edge.mjs";
import {
  homeReady,
  launch,
  median,
  phone,
  settled,
  signIn,
  spread,
} from "./phone.mjs";

const { values: options } = parseArgs({
  options: {
    app: { type: "string", default: "8101" },
    link: { type: "string", default: "poor" },
    visit: { type: "string", default: "first" },
    runs: { type: "string", default: "5" },
    label: { type: "string", default: "" },
    shot: { type: "string" },
    trace: { type: "boolean", default: false },
  },
});
const appPort = Number(options.app);
const cookie = await signIn(appPort);
const browser = await launch();
const runs = [];
for (let run = 0; run < Number(options.runs); run += 1) {
  const edge = await startEdge({ appPort, link: LINKS.none });
  let url = edge.url;
  let measured = edge;
  let context;
  if (options.visit === "first") {
    measured = await startEdge({ appPort, link: LINKS[options.link] });
    url = measured.url;
    context = await phone(browser, url, cookie);
  } else {
    // Prime over the same address, then slow the link down: a cache belongs to its address.
    await edge.close();
    // At full speed, or saving everything for offline use takes longer than the wait below.
    const link = { ...LINKS.fast };
    measured = await startEdge({ appPort, link });
    url = measured.url;
    context = await phone(browser, url, cookie);
    const primer = await context.newPage();
    await primer.goto(url);
    await homeReady(primer, 90_000);
    await primer.waitForFunction(
      () => navigator.serviceWorker?.controller,
      null,
      {
        timeout: 90_000,
      },
    );
    await settled(measured, 3000, 90_000);
    await primer.close();
    Object.assign(link, LINKS[options.link]);
    measured.requests.length = 0;
  }
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const started = performance.now();
  await page.goto(url, { waitUntil: "commit" });
  const ready = await homeReady(page);
  const readyAt = performance.now();
  const before = measured.requests.filter((r) => r.at < readyAt);
  if (options.shot) await page.screenshot({ path: options.shot });
  await page.waitForTimeout(1500);
  const shift = await page.evaluate(() => window.__measure.shift);
  runs.push({
    ...ready,
    shift,
    requests: before.length,
    kilobytes: before.reduce((sum, r) => sum + r.bytes, 0) / 1024,
    staticKilobytes:
      before
        .filter((r) => !r.path.startsWith("/api/"))
        .reduce((sum, r) => sum + r.bytes, 0) / 1024,
    errors: errors.length,
  });
  if (options.trace)
    for (const r of measured.requests)
      console.log(
        `${Math.round(r.at - started)}`.padStart(6),
        `${Math.round(r.ms ?? -1)}`.padStart(6),
        `${(r.bytes / 1024).toFixed(1)}`.padStart(7),
        r.status,
        r.encoding ?? "-",
        r.method,
        r.path.slice(0, 90),
      );
  await context.close();
  await measured.close();
  if (measured !== edge) await edge.close().catch(() => {});
}
await browser.close();
const pick = (key) => runs.map((run) => run[key]);
console.log(
  JSON.stringify({
    label: options.label,
    link: options.link,
    visit: options.visit,
    runs: runs.length,
    home: spread(pick("home")),
    fcp: spread(pick("fcp")),
    shift: Number(median(pick("shift")).toFixed(3)),
    requestsBeforeHome: median(pick("requests")),
    kilobytesBeforeHome: Math.round(median(pick("kilobytes"))),
    staticKilobytesBeforeHome: Math.round(median(pick("staticKilobytes"))),
    errors: pick("errors").reduce((a, b) => a + b, 0),
  }),
);
