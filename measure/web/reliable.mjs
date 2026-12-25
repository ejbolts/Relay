// What a person must never see on a bad link: lost, doubled, stale or somebody else's data.
// `node reliable.mjs --app 8101 --only offline-close,lost-edit --runs 2 [--shots folder]`
// Each scenario starts from whatever the last one left and compares the screen with the server.
import { mkdirSync } from "node:fs";
import { parseArgs } from "node:util";
import { LINKS, startEdge } from "./edge.mjs";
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
    runs: { type: "string", default: "1" },
    only: { type: "string", default: "" },
    link: { type: "string", default: "4g" },
    label: { type: "string", default: "" },
    shots: { type: "string" },
  },
});
const appPort = Number(options.app);
const browser = await launch();
if (options.shots) mkdirSync(options.shots, { recursive: true });

const open = [];
/** A phone with its own link and storage. */
async function device(cookie) {
  const edge = await startEdge({ appPort, link: LINKS[options.link] });
  const context = await phone(browser, edge.url, cookie);
  const item = { edge, context, page: null, errors: [] };
  item.offline = async (offline) => {
    edge.state.offline = offline;
    await context.setOffline(offline);
  };
  item.start = async (hash = "") => {
    item.page = await context.newPage();
    item.page.setDefaultTimeout(15_000);
    item.page.on("pageerror", (error) => item.errors.push(error.message));
    await item.page.goto(`${edge.url}/${hash}`);
    return item.page;
  };
  open.push(item);
  return item;
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, timeout = 30_000, every = 250) {
  const from = performance.now();
  for (;;) {
    const value = await check();
    if (value || performance.now() - from > timeout) return value;
    await pause(every);
  }
}
function expect(value, message) {
  if (!value) throw new Error(message);
}
/** Closes the summary a finished workout opens over Home, as a person does before moving on. */
async function closeSummary(page) {
  const done = page
    .locator("dialog", { hasText: "Workout finished" })
    .getByRole("button", { name: "Done", exact: true });
  if (!(await done.isVisible())) return;
  await done.click();
  await done.waitFor({ state: "hidden" });
}
async function tab(page, name) {
  await closeSummary(page);
  await page.locator(".app-tab", { hasText: name }).first().click();
}
const text = (page) => page.evaluate(() => document.body.innerText);
/** The number of workouts on Home's profile card. */
const homeTotal = async (page) =>
  Number(
    /Workouts\s*(\d+)\s*Cardio/.exec(
      await page.evaluate(() => document.body.innerText),
    )?.[1],
  );

async function opened(phoneDevice) {
  await homeReady(phoneDevice.page);
  await settled(phoneDevice.edge, 1500, 20_000);
  await clearPrompts(phoneDevice.page);
  // The offline worker must be in charge before the link goes.
  await phoneDevice.page.evaluate(() => navigator.serviceWorker.ready);
}
// A logged set's tick; builds up to 1.4 called it "Mark set 1 incomplete".
const ticked = (number) =>
  new RegExp(`^(Complete set ${number}|Mark set ${number} incomplete)$`);
async function startWorkout(page, sets = 3) {
  await page
    .getByRole("button", { name: /^Start .*workout$/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Complete set 1" }).first().waitFor();
  await pause(800);
  for (let number = 1; number <= sets; number += 1) {
    await page
      .getByRole("button", { name: `Complete set ${number}` })
      .first()
      .click();
    await pause(300);
  }
}
async function finish(page) {
  await page.getByRole("button", { name: "Finish workout" }).first().click();
  const keep = page.getByRole("button", { name: "Keep working out" });
  await keep.waitFor();
  await keep
    .locator("xpath=..")
    .getByRole("button", { name: "Finish workout" })
    .click();
}

const sentTo = (edge, method, path) =>
  edge.requests.filter(
    (request) => request.method === method && request.path === path,
  ).length;
/** Loses the answers to the next `times` such requests: the server acts, the phone never hears. */
function loseAnswers(edge, method, path, times = 1) {
  let left = times;
  edge.state.fault = (request) =>
    left > 0 &&
    request.method === method &&
    request.url.startsWith(path) &&
    left--
      ? "lost"
      : undefined;
}
async function openLatest(page) {
  await tab(page, "Training");
  await page.locator(".history-card-summary").first().click();
}
async function edit(page, notes) {
  await openLatest(page);
  await page.locator(".edit-workout-button").first().click();
  const field = page.getByRole("textbox", { name: "Workout notes" });
  await field.fill(notes);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  return field;
}
/** Saves another workout today, like the account's newest, from another device. */
async function save(owner, changes) {
  const [latest] = await owner.workouts();
  return owner.call("POST", "/api/workouts", {
    ...asInput(latest),
    workout_date: new Date().toISOString().slice(0, 10),
    ...changes,
    client_session_id: crypto.randomUUID(),
    base_revision: null,
  });
}
async function openThread(page) {
  await page.evaluate(() => (window.location.hash = "#social"));
  await tab(page, "Social");
  await page
    .getByRole("button", { name: /^\d+ comments? on Gray/ })
    .first()
    .click();
  await page.getByRole("textbox", { name: "Comment" }).first().waitFor();
  await pause(1500);
}
async function comment(page, body) {
  await page.getByRole("textbox", { name: "Comment" }).first().fill(body);
  await page.getByRole("button", { name: "Send", exact: true }).first().click();
}
/** How many times `body` was posted on Gray's newest workout. */
async function posted(me, body) {
  const { items } = await me.get("/api/sharing/timeline");
  let found = 0;
  for (const item of items.filter(
    ({ member }) => member.display_name === "Gray",
  )) {
    const page = await me.get(
      `/api/sharing/workouts/${item.workout.id}/comments`,
    );
    found += page.items.filter((row) => row.body === body).length;
  }
  return found;
}
async function signInOnScreen(page, username) {
  await page.getByRole("textbox", { name: "Username" }).fill(username);
  await page.locator("input[name=password]").fill("sample-data-only-1");
  await page.locator(".auth-submit").first().click();
}
async function signOut(page) {
  await closeSummary(page);
  await page.evaluate(() => (window.location.hash = "#settings"));
  await page.getByRole("button", { name: /Account & privacy/ }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
}
/** Everything this browser keeps, as text, to look for another account in it. */
const kept = (page) =>
  page.evaluate(async () => {
    const records = await new Promise((resolve) => {
      const request = indexedDB.open("gym-video-logger-cache");
      request.onsuccess = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("snapshots"))
          return resolve([]);
        const all = database
          .transaction("snapshots")
          .objectStore("snapshots")
          .getAll();
        all.onsuccess = () => {
          database.close();
          resolve(all.result.map((row) => row?.owner).filter(Boolean));
        };
      };
    });
    const cached = [];
    for (const name of await caches.keys())
      for (const request of await (await caches.open(name)).keys())
        if (new URL(request.url).pathname.startsWith("/api/"))
          cached.push(request.url);
    return {
      owners: [...new Set(records)],
      cached,
      local: Object.fromEntries(Object.entries(localStorage)),
    };
  });

const scenarios = {
  /** Finish offline, close the app, open it offline, then get the link back. */
  async "offline-close"(me) {
    const before = (await me.workouts()).length;
    const a = await device(me.cookie);
    await a.start();
    await opened(a);
    await startWorkout(a.page);
    await pause(1500);
    await a.offline(true);
    await finish(a.page);
    await pause(1500);
    await a.page.close();
    await a.start();
    const shown = await until(
      async () => (await homeTotal(a.page)) === before + 1,
      10_000,
    );
    expect(shown, `offline Home shows ${await homeTotal(a.page)}`);
    expect((await me.workouts()).length === before, "sent while offline");
    await a.offline(false);
    await until(async () => (await me.workouts()).length > before);
    await pause(5000);
    expect((await me.workouts()).length === before + 1, "not exactly one save");
    expect(!(await me.live()), "a live copy is left");
    expect(
      (await homeTotal(a.page)) === before + 1,
      `Home shows ${await homeTotal(a.page)} after syncing`,
    );
  },

  /** An edit whose answer is lost was still this device's own: nothing to choose between. */
  async "lost-edit"(me) {
    const a = await device(me.cookie);
    await a.start();
    await opened(a);
    loseAnswers(a.edge, "PUT", "/api/workouts/");
    const notes = `Edited ${Date.now()}`;
    const field = await edit(a.page, notes);
    const closed = await until(async () => !(await field.isVisible()), 12_000);
    const [latest] = await me.workouts();
    expect(latest.notes === notes, "the edit was not saved");
    expect(
      !(await text(a.page)).includes("another device"),
      "a false 'changed on another device'",
    );
    expect(closed, "the editor stayed open");
  },

  /** The same edit refused for real: another device saved the workout meanwhile. */
  async "real-edit-conflict"(me) {
    const a = await device(me.cookie);
    await a.start();
    await opened(a);
    await openLatest(a.page);
    await a.page.locator(".edit-workout-button").first().click();
    const field = a.page.getByRole("textbox", { name: "Workout notes" });
    await field.fill("From phone A");
    const [latest] = await me.workouts();
    await me.call(
      "PUT",
      `/api/workouts/${latest.id}`,
      asInput(latest, { notes: "From phone B" }),
    );
    await a.page.getByRole("button", { name: "Save", exact: true }).click();
    await a.page
      .getByRole("button", { name: "Keep my version" })
      .waitFor({ timeout: 8000 });
    expect((await me.workouts())[0].notes === "From phone B", "B's edit went");
  },

  /** A deletion whose answer is lost still happened. */
  async "lost-delete"(me) {
    // On a day already trained, so deleting it costs no award and is not asked about twice.
    const { workout_date } = (await me.workouts())[0];
    await save(me, { workout_date });
    const a = await device(me.cookie);
    await a.start();
    await opened(a);
    const before = await me.workouts();
    loseAnswers(a.edge, "DELETE", "/api/workouts/");
    await openLatest(a.page);
    await a.page.locator(".delete-workout").first().click();
    await a.page
      .getByRole("button", { name: /Confirm delete|Delete workout/ })
      .first()
      .click();
    const gone = await until(
      async () => (await me.workouts()).length < before.length,
      20_000,
    );
    expect(gone, "the workout was not deleted");
    const listed = async () =>
      (await a.page.locator(".tracker-content").innerText()).includes(
        `${before.length} workouts logged`,
      );
    const left = await until(async () => !(await listed()), 20_000);
    expect(left, "the deleted workout is still counted 20 s later");
    expect(
      (await me.workouts()).length === before.length - 1,
      "more than one workout went",
    );
  },

  /** B's change shows on A; an edit A never saw must stop A's finish. */
  async "two-devices"(me) {
    const a = await device(me.cookie);
    const other = await account(appPort);
    const b = await device(other.cookie);
    await a.start();
    await b.start();
    await opened(a);
    await opened(b);
    const before = (await me.workouts()).length;
    await startWorkout(a.page, 2);
    await until(async () => (await me.live())?.movements?.length);
    await b.page
      .getByRole("button", { name: /Resume/ })
      .first()
      .click();
    await b.page
      .getByRole("button", { name: "Complete set 3" })
      .first()
      .click();
    const seen = await until(
      async () =>
        await a.page
          .getByRole("button", { name: ticked(3), pressed: true })
          .first()
          .isVisible(),
      15_000,
    );
    expect(seen, "B's set did not reach A");
    // A goes offline and finishes; B changes the workout after the copy A holds.
    await pause(2500);
    await a.offline(true);
    await b.page
      .getByRole("button", { name: ticked(1), pressed: true })
      .first()
      .click();
    await pause(3000);
    await finish(a.page);
    await pause(1500);
    await a.offline(false);
    const asked = await until(
      async () =>
        await a.page
          .getByRole("button", { name: "Review workout" })
          .isVisible(),
      25_000,
    );
    expect((await me.workouts()).length === before, "A saved over B's edit");
    expect(asked, "A was not asked to review");
    expect(await me.live(), "B's live workout was ended");
  },

  /** The same with A's own last live save unanswered: B's edit is still not A's. */
  async "two-devices-lost"(me) {
    const a = await device(me.cookie);
    await a.start();
    await opened(a);
    const before = (await me.workouts()).length;
    await startWorkout(a.page, 1);
    await pause(3000);
    loseAnswers(a.edge, "PUT", "/api/active-workout", 9);
    await a.page
      .getByRole("button", { name: "Complete set 2" })
      .first()
      .click();
    await until(() => a.edge.requests.some(({ status }) => status === "lost"));
    await a.offline(true);
    await pause(500);
    const shared = await me.get("/api/active-workout");
    const draft = { ...shared.draft, notes: "From phone B" };
    await me.call("PUT", "/api/active-workout", {
      revision: shared.revision,
      base: shared.draft,
      draft,
    });
    await finish(a.page);
    await pause(1500);
    a.edge.state.fault = () => undefined;
    await a.offline(false);
    const asked = await until(
      async () =>
        await a.page
          .getByRole("button", { name: "Review workout" })
          .isVisible(),
      25_000,
    );
    expect((await me.workouts()).length === before, "A saved over B's edit");
    expect(asked, "A was not asked to review");
  },

  /** Two more workouts from another device, the second while A is still reading for the first. */
  async "change-while-busy"(me) {
    const before = (await me.workouts()).length;
    const a = await device(me.cookie);
    await a.start();
    await opened(a);
    a.edge.state.fault = (request) =>
      request.url.startsWith("/api/dashboard") ? 3000 : undefined;
    await save(me);
    await pause(1500);
    await save(me);
    const shown = await until(
      async () => (await homeTotal(a.page)) === before + 2,
      40_000,
    );
    expect(shown, `Home still shows ${await homeTotal(a.page)} after 40 s`);
  },

  /** Another device's workout, with A's first try at reading it dropped by the link. */
  async "failed-refresh"(me) {
    const before = (await me.workouts()).length;
    const a = await device(me.cookie);
    await a.start();
    await opened(a);
    let left = 1;
    a.edge.state.fault = (request) =>
      request.url.startsWith("/api/dashboard") && left-- > 0
        ? "reset"
        : undefined;
    await save(me);
    const shown = await until(
      async () => (await homeTotal(a.page)) === before + 1,
      40_000,
    );
    expect(shown, `Home still shows ${await homeTotal(a.page)} after 40 s`);
  },

  /** Finish, then straight to every tab and back, and a reload: only new totals. */
  async totals(me) {
    const before = (await me.workouts()).length;
    const a = await device(me.cookie);
    await a.start();
    await opened(a);
    for (const name of ["Training", "Social", "Home"]) {
      await tab(a.page, name);
      await pause(2500);
    }
    await startWorkout(a.page);
    await finish(a.page);
    await a.page
      .getByRole("button", { name: "Finish workout" })
      .first()
      .waitFor({ state: "hidden" });
    const wrong = [];
    const total = async (when) => {
      const shown = await homeTotal(a.page);
      if (shown && shown !== before + 1) wrong.push(`${when}: ${shown}`);
    };
    await pause(100);
    await total("at once");
    await tab(a.page, "Training");
    await a.page
      .getByText(`${before + 1} workouts logged`)
      .waitFor({ timeout: 4000 });
    await tab(a.page, "Home");
    await total("back on Home");
    await until(async () => (await me.workouts()).length > before);
    for (let look = 0; look < 40; look += 1) {
      await total(`${look * 0.1} s after the save`);
      await pause(100);
    }
    await a.page.reload();
    await until(async () => await homeTotal(a.page), 20_000, 20);
    await total("first after a reload");
    for (let look = 0; look < 40; look += 1) {
      await pause(100);
      await total(`${look * 0.1} s after a reload`);
    }
    expect(!wrong.length, `old totals: ${wrong.slice(0, 4).join(", ")}`);
  },

  /** A friend's workout reaches an open app and one opened again. */
  async "friend-workout"(me) {
    const a = await device(me.cookie);
    await a.start();
    await opened(a);
    await tab(a.page, "Social");
    await pause(2000);
    const gray = await account(appPort, "bench-gray");
    const name = `Shared ${Date.now()}`;
    await save(gray, { name });
    try {
      // Every opened tab stays in the page, so only what is on screen counts.
      const shows = () =>
        a.page.getByText(name).filter({ visible: true }).count();
      await tab(a.page, "Home");
      await pause(2000);
      await tab(a.page, "Social");
      const open = await until(shows, 60_000);
      await a.page.reload();
      const again = await until(shows, 15_000);
      expect(again, "not on Social after opening it again");
      await tab(a.page, "Home");
      expect(await until(shows, 15_000), "not on Home's friends card");
      expect(open, "not on Social within a minute of it being open");
    } finally {
      await gray.restore();
    }
  },

  /** Written offline, sent once, whether the app stays open or not. */
  async "offline-comment"(me) {
    const a = await device(me.cookie);
    await a.start();
    await opened(a);
    await openThread(a.page);
    await a.offline(true);
    const body = `Offline ${Date.now()}`;
    await comment(a.page, body);
    await pause(800);
    await a.page.close();
    await a.start();
    await until(async () => await homeTotal(a.page));
    await a.offline(false);
    await until(async () => await posted(me, body), 45_000);
    await pause(4000);
    expect((await posted(me, body)) === 1, `posted ${await posted(me, body)}×`);
  },

  /** The app is closed while a waiting comment is being sent, after the server got it. */
  async "comment-closed-sending"(me) {
    const a = await device(me.cookie);
    await a.start();
    await opened(a);
    await openThread(a.page);
    await a.offline(true);
    const body = `Closing ${Date.now()}`;
    await comment(a.page, body);
    await pause(800);
    // The server has it but its answer takes too long: the person has put the phone away.
    a.edge.state.fault = (request) =>
      request.method === "POST" && request.url.endsWith("/comments")
        ? "unanswered"
        : undefined;
    await a.offline(false);
    await until(async () => await posted(me, body), 40_000, 50);
    await a.page.close();
    a.edge.state.fault = () => undefined;
    await a.start();
    await opened(a);
    await pause(4000);
    expect((await posted(me, body)) === 1, `posted ${await posted(me, body)}×`);
  },

  /** A comment sent online whose answer is lost waits, and is found rather than sent again. */
  async "lost-comment"(me) {
    const a = await device(me.cookie);
    await a.start();
    await opened(a);
    await openThread(a.page);
    loseAnswers(a.edge, "POST", "/api/sharing/workouts/");
    const body = `Lost ${Date.now()}`;
    await comment(a.page, body);
    await pause(1500);
    await a.page.reload();
    await pause(3000);
    await settled(a.edge, 3000, 30_000);
    expect((await posted(me, body)) === 1, `posted ${await posted(me, body)}×`);
  },

  /** Another account signs in on the same browser: nothing of the first may show or be sent. */
  async accounts(me) {
    const id = (await me.get("/api/auth/me")).id;
    const avery = await account(appPort, "bench-avery");
    const before = (await me.workouts()).length;
    const averys = (await avery.workouts()).length;
    const other = await account(appPort);
    const a = await device(other.cookie);
    await a.start();
    await opened(a);
    for (const name of ["Training", "Social", "Body", "Home"]) {
      await tab(a.page, name);
      await pause(1500);
    }
    await startWorkout(a.page);
    await pause(1500);
    // Finished, but its saves never arrive: it must wait for its own account.
    a.edge.state.fault = (request) =>
      request.method === "POST" && request.url === "/api/workouts"
        ? "reset"
        : undefined;
    await finish(a.page);
    await pause(1500);
    await signOut(a.page);
    await a.page
      .getByRole("button", { name: /^Sign out/ })
      .last()
      .click();
    await a.page
      .getByRole("textbox", { name: "Username" })
      .waitFor({ timeout: 15_000 });
    a.edge.state.fault = () => undefined;
    const watched = [];
    await a.page.exposeFunction("sawFirstAccount", (what) =>
      watched.push(what),
    );
    await a.page.evaluate(() => {
      new MutationObserver(() => {
        const text = document.body.textContent;
        // Their name as this account's, and their total. (Avery sees main as a friend.)
        if (/@bench-main ·|Workouts\s*37\d\s*Cardio/.test(text))
          window.sawFirstAccount(text.slice(0, 80));
      }).observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    });
    await signInOnScreen(a.page, "bench-avery");
    const total = await until(async () => await homeTotal(a.page), 20_000);
    await settled(a.edge, 1500, 20_000);
    await clearPrompts(a.page);
    expect(total === averys, `Avery's Home shows ${total} of ${averys}`);
    for (const name of ["Training", "Body", "Home"]) {
      await tab(a.page, name);
      await pause(1500);
    }
    expect(!watched.length, `the first account showed: ${watched[0]}`);
    const averyId = (await avery.get("/api/auth/me")).id;
    const stored = await kept(a.page);
    expect(
      stored.owners.every((owner) => owner === averyId),
      "saved copies of the first account are kept",
    );
    expect(!stored.cached.length, `API answers cached: ${stored.cached[0]}`);
    const named = Object.entries(stored.local)
      .filter(([key]) => !key.includes("held") && !key.includes(id))
      .filter(([, value]) => value.includes(id))
      .map(([key]) => key);
    expect(!named.length, `first account's id is in ${named}`);
    await a.offline(true);
    await a.page.reload();
    await until(async () => await homeTotal(a.page), 20_000);
    await pause(1500);
    expect(
      (await homeTotal(a.page)) === averys,
      "offline total is not Avery's",
    );
    await a.offline(false);
    await pause(3000);
    expect((await avery.workouts()).length === averys, "sent to Avery");
    expect(
      (await me.workouts()).length === before,
      "sent as the wrong account",
    );
    await signOut(a.page);
    await a.page
      .getByRole("textbox", { name: "Username" })
      .waitFor({ timeout: 15_000 });
    await signInOnScreen(a.page, "bench-main");
    await until(async () => (await me.workouts()).length > before, 20_000);
    await pause(4000);
    expect((await me.workouts()).length === before + 1, "not exactly one save");
    expect((await avery.workouts()).length === averys, "sent to Avery");
  },
};

const wanted = options.only ? options.only.split(",") : Object.keys(scenarios);
const results = [];
const base = await account(appPort);
for (let run = 0; run < Number(options.runs); run += 1)
  for (const name of wanted) {
    const result = { name, ok: true };
    const from = performance.now();
    try {
      const me = await account(appPort);
      await base.restore();
      await scenarios[name](me);
      const errors = open.flatMap((item) => item.errors);
      if (errors.length) throw new Error(`page error: ${errors[0]}`);
    } catch (error) {
      Object.assign(result, {
        ok: false,
        why: error.message.split("\n").slice(0, 3).join(" "),
      });
      if (options.shots)
        for (const [index, item] of open.entries())
          await item.page
            ?.screenshot({
              path: `${options.shots}/${name}-${run}-${"AB"[index]}.png`,
            })
            .catch(() => undefined);
    }
    result.seconds = Math.round((performance.now() - from) / 1000);
    for (const item of open.splice(0)) {
      await item.context.close();
      await item.edge.close();
    }
    results.push(result);
    console.error(JSON.stringify(result));
  }
await browser.close();
console.log(
  JSON.stringify({
    label: options.label,
    suite: "reliable",
    ok: `${results.filter((r) => r.ok).length}/${results.length}`,
    failed: results.filter((r) => !r.ok).map((r) => `${r.name}: ${r.why}`),
  }),
);
process.exitCode = results.every((r) => r.ok) ? 0 : 1;
