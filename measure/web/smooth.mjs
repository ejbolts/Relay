// Moving between tabs: Training → Social → Body → Home, twice, with the CPU slowed.
// `node smooth.mjs --app 8101 --runs 5 --cpu 4`. Reports frames, worst frame and long tasks per
// circuit, and an idle reference: ignore a session whose idle frame rate is well under 60.
import { parseArgs } from "node:util";
import { LINKS, startEdge } from "./edge.mjs";
import {
  clearPrompts,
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
    runs: { type: "string", default: "5" },
    cpu: { type: "string", default: "4" },
    label: { type: "string", default: "" },
  },
});
const appPort = Number(options.app);
const cookie = await signIn(appPort);
const browser = await launch();
const edge = await startEdge({ appPort, link: LINKS.none });
const context = await phone(browser, edge.url, cookie);
const page = await context.newPage();
await page.goto(edge.url);
await homeReady(page);
await settled(edge, 2500);
await clearPrompts(page);
const devtools = await context.newCDPSession(page);
await devtools.send("Emulation.setCPUThrottlingRate", {
  rate: Number(options.cpu),
});

/** Frames drawn while `action` runs, from requestAnimationFrame. */
async function frames(action) {
  await page.evaluate(() => {
    const record = (window.__frames = {
      times: [],
      tasks: window.__measure.longTasks.length,
    });
    const tick = (time) => {
      record.times.push(time);
      if (window.__frames === record) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await action();
  return page.evaluate(() => {
    const { times, tasks } = window.__frames;
    window.__frames = undefined;
    const gaps = times.slice(1).map((time, index) => time - times[index]);
    return {
      fps: (gaps.length * 1000) / (times.at(-1) - times[0]),
      worst: Math.max(...gaps),
      long: window.__measure.longTasks
        .slice(tasks)
        .reduce((sum, [, ms]) => sum + ms, 0),
    };
  });
}
const tab = async (name) => {
  // A real tap needs the element's box from Playwright, which runs its own scripts in the page.
  await page.evaluate((label) => {
    [...document.querySelectorAll(".app-tab")]
      .find((item) => item.textContent.trim() === label)
      .click();
  }, name);
  await page.waitForTimeout(700);
};
const circuit = async () => {
  for (const name of ["Training", "Social", "Body", "Home"]) await tab(name);
};
const idle = await frames(() => page.waitForTimeout(2000));
await circuit(); // The first pass opens each screen; it is reported on its own.
const runs = [];
for (let run = 0; run < Number(options.runs); run += 1)
  runs.push(await frames(circuit));
await browser.close();
await edge.close();
console.log(
  JSON.stringify({
    label: options.label,
    suite: "tabs",
    cpu: Number(options.cpu),
    runs: runs.length,
    idleFps: Number(idle.fps.toFixed(1)),
    fps: Number(median(runs.map((run) => run.fps)).toFixed(1)),
    worstFrame: spread(runs.map((run) => run.worst)),
    longTasks: spread(runs.map((run) => run.long)),
  }),
);
