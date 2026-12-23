// Logging and finishing a workout on an unreliable link, and opening offline.
// `node flaky.mjs --app 8101 --runs 6 --seed 1000 --mode flaky|dropped|lost-answer`
//   flaky: 20 % of API requests are reset and 20 % stall for 2–5 s, from the first set on.
//   dropped: no connection from before Finish until 6 s after it.
//   lost-answer: the server gets the first save but its answer never arrives.
// Every run must end with exactly one saved workout and no live copy.
// `--machine "Back Squat"` first saves a machine on that exercise's last workout, so the app fills
// it in as the workout starts; the saved workout must keep it.
import { parseArgs } from "node:util";
import { LINKS, random, startEdge } from "./edge.mjs";
import {
  account,
  asInput,
  clearPrompts,
  homeReady,
  launch,
  phone,
  settled,
} from "./phone.mjs";

const { values: options } = parseArgs({
  options: {
    app: { type: "string", default: "8101" },
    runs: { type: "string", default: "6" },
    seed: { type: "string", default: "1000" },
    mode: { type: "string", default: "flaky" },
    link: { type: "string", default: "4g" },
    label: { type: "string", default: "" },
    shot: { type: "string" },
    machine: { type: "string" },
  },
});
const appPort = Number(options.app);
const me = await account(appPort);
const browser = await launch();
const server = async () => {
  const [saved, live] = await Promise.all([me.workouts(), me.live()]);
  return { saved: saved.length, live: Boolean(live) };
};

/** Gives the exercise a saved machine, used in every set of its last workout. */
async function saveMachine(name) {
  const last = (await me.workouts()).find((workout) =>
    workout.movements.some(({ exercise }) => exercise.name === name),
  );
  const input = asInput(last);
  const movement =
    input.movements[
      last.movements.findIndex(({ exercise }) => exercise.name === name)
    ];
  const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
  const form = new FormData();
  form.append("file", new Blob([await page.screenshot()]), "machine.png");
  form.append("caption", "Sample rack");
  await page.close();
  const photo = await me.call(
    "POST",
    `/api/exercises/${movement.exercise_id}/machine-photos`,
    form,
  );
  movement.machine_photo_ids = [photo.id];
  movement.sets = movement.sets.map((set) => ({
    ...set,
    machine_photo_id: photo.id,
  }));
  await me.call("PUT", `/api/workouts/${last.id}`, input);
}
if (options.machine) await saveMachine(options.machine);

const results = [];
for (let run = 0; run < Number(options.runs); run += 1) {
  const seed = Number(options.seed) + run;
  const next = random(seed);
  await me.restore();
  const edge = await startEdge({ appPort, link: LINKS[options.link] });
  const context = await phone(browser, edge.url, me.cookie);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const before = await server();
  const result = { seed, errors };
  try {
    await page.goto(edge.url);
    await homeReady(page);
    await settled(edge, 1500, 20_000);
    await clearPrompts(page);
    await page
      .getByRole("button", { name: /^Start .*workout$/ })
      .first()
      .click();
    await page
      .getByRole("button", { name: "Complete set 1" })
      .first()
      .waitFor();
    await page.waitForTimeout(800);
    if (options.mode === "flaky")
      edge.state.fault = () => {
        const roll = next();
        if (roll < 0.2) return "reset";
        if (roll < 0.4) return 2000 + next() * 3000;
      };
    for (const number of [1, 2, 3]) {
      await page
        .getByRole("button", { name: `Complete set ${number}` })
        .first()
        .click();
      await page.waitForTimeout(300);
    }
    if (options.mode === "dropped") await context.setOffline(true);
    if (options.mode === "lost-answer") {
      let lost = false;
      await page.route("**/api/workouts", async (route) => {
        if (lost || route.request().method() !== "POST")
          return route.fallback();
        lost = true;
        await route.fetch();
        await route.abort("connectionreset");
      });
    }
    await page.getByRole("button", { name: "Finish workout" }).first().click();
    const keep = page.getByRole("button", { name: "Keep working out" });
    await keep.waitFor();
    await keep
      .locator("xpath=..")
      .getByRole("button", { name: "Finish workout" })
      .click();
    const finished = performance.now();
    await page.waitForTimeout(3000);
    result.falseBanner = await page
      .getByText("updated from another device")
      .isVisible();
    if (options.mode === "dropped") {
      await page.waitForTimeout(3000);
      await context.setOffline(false);
    }
    // The queue may need a few tries; a person would still be holding the phone.
    for (;;) {
      const now = await server();
      Object.assign(result, {
        saved: now.saved - before.saved,
        live: now.live,
      });
      if (
        (result.saved === 1 && !now.live) ||
        performance.now() - finished > 60_000
      )
        break;
      await page.waitForTimeout(500);
    }
    result.seconds = Number(((performance.now() - finished) / 1000).toFixed(1));
    edge.state.fault = () => undefined;
    // Anything still queued would arrive now and show up as a duplicate.
    await page.waitForTimeout(4000);
    Object.assign(result, { saved: (await server()).saved - before.saved });
    if (options.machine)
      result.machineLost = !(await me.workouts())[0].movements.some(
        (item) =>
          item.exercise.name === options.machine && item.machine_photos.length,
      );
  } catch (error) {
    result.failed = error.message.split("\n")[0];
  }
  result.ok =
    result.saved === 1 &&
    !result.live &&
    !result.falseBanner &&
    !result.machineLost &&
    !errors.length;
  if (options.shot && !result.ok)
    await page.screenshot({ path: `${options.shot}-${seed}.png` });
  results.push(result);
  if (!result.ok) console.error(JSON.stringify(result));
  await context.close();
  await edge.close();
}
await browser.close();
console.log(
  JSON.stringify({
    label: options.label,
    suite: "finish",
    mode: options.mode,
    link: options.link,
    ok: `${results.filter((r) => r.ok).length}/${results.length}`,
    lost: results.filter((r) => !r.saved).length,
    duplicated: results.filter((r) => r.saved > 1).length,
    leftLive: results.filter((r) => r.live).length,
    falseBanner: results.filter((r) => r.falseBanner).length,
    machineLost: results.filter((r) => r.machineLost).length,
    secondsToSave: results.map((r) => r.seconds),
  }),
);
process.exitCode = results.every((r) => r.ok) ? 0 : 1;
