// How wrap-check.mjs reaches every screen, sheet, popup, menu and form.
// A step that finds nothing to press is skipped and listed under "Not reached": a new account has no
// workouts to open, for example. Add a screen by adding a step to its group in SCREENS.

/** Closes whichever popups are open. Returns once none has shown for a moment. */
export async function clearDialogs(page, wait = 700) {
  let quiet = Date.now() + wait;
  for (let i = 0; i < 40 && (i === 0 || Date.now() < quiet); i += 1) {
    const dialog = page.locator("dialog[open]").last();
    if (await dialog.count()) {
      const close = dialog.locator(
        '.popup-dialog-close, button[aria-label^="Close"], button[aria-label^="Dismiss"]',
      );
      // A form with changes asks first; its own Close would only bring the form back. "Discard this workout?" is closed as usual.
      const discard = dialog
        .filter({ hasText: "Discard changes?" })
        .locator("button")
        .filter({ hasText: /^Discard( changes)?$/ });
      if (await discard.count())
        await discard
          .first()
          .evaluate((el) => el.click())
          .catch(() => {});
      else if (await close.count())
        await close
          .first()
          .evaluate((el) => el.click())
          .catch(() => {});
      else await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
      quiet = Date.now() + Math.max(400, wait / 2);
    }
    await page.waitForTimeout(80);
  }
}

export class Tour {
  constructor(session) {
    Object.assign(this, session, { missed: [], loading: 0, at: Date.now() });
    this.page.on("request", () => (this.loading += 1));
    for (const over of ["requestfinished", "requestfailed"])
      this.page.on(over, () => (this.loading = Math.max(0, this.loading - 1)));
  }
  /** Something happened: wrap-check.mjs closes a screen that has been silent for minutes. */
  alive() {
    this.at = Date.now();
  }
  /** `.card`, or 'Exact label', or /label/ (visible buttons, tabs, links and menu items). */
  find(target, within = "") {
    if (typeof target !== "string") {
      if (!(target instanceof RegExp)) return target;
      return this.page
        .locator(
          `${within} :is(button,a,summary,[role=tab],[role=menuitem],label):visible`,
        )
        .filter({ hasText: target });
    }
    return this.page.locator(`${within} :is(${target}) >> visible=true`);
  }
  async press(target, within) {
    this.alive();
    const found = this.find(target, within).first();
    // Gives up once the page has been quiet for a while, so a slow machine only makes this slower.
    let last = "";
    for (let quiet = 0, i = 0; !(await found.count()); i += 1) {
      if (quiet > 7 || i > 120) throw new Error(`nothing to press: ${target}`);
      await this.page.waitForTimeout(180);
      const now = await this.page
        .evaluate(() => document.body.querySelectorAll("*").length)
        .catch(() => last);
      quiet = now === last && !this.loading ? quiet + 1 : 0;
      last = now;
    }
    // The page's own click, not a simulated tap: it needs no frames, so a busy machine cannot stall it.
    if (!(await found.evaluate((el) => Boolean(el.closest("dialog")))))
      await clearDialogs(this.page, 0);
    await found.evaluate((el) => el.click());
    await this.rest();
  }
  /** Until lazily loaded parts and requests have settled. */
  async rest(ms = 250) {
    await this.page.waitForTimeout(ms);
    await this.page
      .waitForFunction(
        () =>
          !document.querySelector(
            '[aria-busy="true"]:not(button), .app-loader, .skeleton, .loading-state',
          ),
        null,
        { timeout: 3000, polling: 100 },
      )
      .catch(() => {});
  }
  /** Until the page has stopped growing: late cards would otherwise be missing at the first widths. */
  async still() {
    const size = () =>
      this.page.evaluate(
        () =>
          `${document.body.innerText.length}/${document.body.querySelectorAll("*").length}`,
      );
    let last = await size();
    for (let same = 0, i = 0; same < 4 && i < 60; i += 1) {
      await this.page.waitForTimeout(120);
      const now = await size();
      same =
        now.split("/")[1] === last.split("/")[1] && !this.loading
          ? same + 1
          : 0;
      last = now;
    }
  }
  async tab(label) {
    await this.press(
      this.page.locator(".app-tab:visible").filter({ hasText: label }),
    );
    await this.rest(500);
    await clearDialogs(this.page, 250);
  }
  /** Loads the app again, for steps that navigate away from the screen being checked. */
  async reload() {
    await this.page.goto(`${this.base}/`);
    await this.page.reload();
    await this.page.locator(".app-tab").first().waitFor({ timeout: 60000 });
    await clearDialogs(this.page, 900);
    await this.still();
  }
  /** Measures what is on screen now under a name; `again` puts back what a resize closes. */
  async check(name, again) {
    await this.still();
    // The weekly review and unlock popups open by themselves, and on a slow machine at any moment.
    if (!/^(prompts|inbox|settings-popups)$/.test(this.screen)) {
      const uninvited = this.page.locator(
        "dialog[open]:is(.weekly-review-popup, .unlock-spotlight)",
      );
      for (let i = 0; i < 6 && (await uninvited.count()); i += 1) {
        await uninvited
          .last()
          .locator('.popup-dialog-close, button[aria-label^="Close"]')
          .first()
          .evaluate((el) => el.click())
          .catch(() => {});
        await this.page.waitForTimeout(500);
      }
    }
    await this.sweep(this, name, again);
  }
  /** One step of a visit: whatever goes wrong is noted and the next step still runs. */
  async step(name, work, { keep = false } = {}) {
    try {
      await work();
    } catch (error) {
      this.missed.push({
        screen: `${this.screen}/${name}`,
        why: error.message.split("\n")[0].slice(0, 160),
      });
      await this.failed?.(name);
    }
    if (!keep) await clearDialogs(this.page, 120);
  }
  /** Opens something by pressing a control, checks it, and closes it. */
  async popup(name, target, within, more) {
    await this.step(name, async () => {
      await this.press(target, within);
      await this.check(name);
      if (more) await more();
    });
  }
}

const HOME_CARDS = [
  "next-workout",
  "this-week",
  "training-block",
  "muscle-sets",
  "combined-check-in",
  "friends",
  "profile",
  "workouts",
  "cardio-sessions",
  "weekly-bodyweight",
  "zone2",
  "bodyweight-trend",
  "records",
  "body-goal",
  "exercise-spotlight",
  "muscle-freshness",
  "cardio-distance",
  "friends-week",
];
/** Shows every Home card, at its usual width or as small as it goes. */
async function everyCard(t, width) {
  const answer = await t.context.request.get(`${t.base}/api/home-layout`);
  if (!answer.ok()) throw new Error(`home layout: ${answer.status()}`);
  const layout = await answer.json();
  const widths = width
    ? Object.fromEntries(HOME_CARDS.map((id) => [id, width]))
    : {};
  const order = [
    ...HOME_CARDS,
    ...layout.order.filter((id) => !HOME_CARDS.includes(id)),
  ];
  const hidden = layout.hidden.filter((id) => !HOME_CARDS.includes(id));
  await t.context.request.put(`${t.base}/api/home-layout`, {
    data: { ...layout, order, hidden, widths },
  });
  await t.reload();
  return () =>
    t.context.request.put(`${t.base}/api/home-layout`, { data: layout });
}

const training = async (t, section) => {
  await t.tab("Training");
  if (section) await t.press(new RegExp(`^${section}$`));
  await t.rest(500);
};
const openProfile = async (t) => {
  await t.press('button[aria-label^="Profile"]');
  await t.rest(700);
  await clearDialogs(t.page, 250);
};
const openSettings = async (t, section) => {
  await t.press('button[aria-label="Settings"]');
  await t.rest(300);
  if (section)
    await t.press(
      t.page
        .locator(".settings-category-card:visible")
        .filter({ hasText: section }),
    );
  await t.rest(400);
};
/** Opens the live workout, starting an empty one with a few exercises when there is none. */
const openLogger = async (t) => {
  const resume = t.find('.app-tab[aria-label="Resume active workout"]');
  if (await resume.count()) await t.press(resume);
  else {
    await t.press(".app-tab-start");
    const next = t.find('.start-menu-option[aria-label^="Up next"]');
    await t.press(
      (await next.count())
        ? next
        : '.start-menu-option[aria-label="Empty workout"]',
    );
  }
  await t.page.locator(".live-workout-sheet").waitFor({ timeout: 20000 });
  await t.rest(900);
  await clearDialogs(t.page, 400);
};
const SHEET = ".live-workout-sheet";

export const SCREENS = [
  {
    id: "home",
    about: "Home as it opens, its cards’ sheets, and Edit Home",
    async visit(t) {
      await t.check("default");
      await t.step("week calendar", async () => {
        await t.press(".week-card-switch");
        await t.check("week calendar");
        await t.press(".week-card-switch");
      });
      await t.popup(
        "planned day",
        'button[aria-label^="Plan for"][aria-label$="planned"], button[aria-label*=" planned"][aria-label$="View plan"]',
      );
      await t.popup(
        "day with a workout",
        'button[aria-label*="View 2 workouts"], button[aria-label*="View 1 workout"]',
      );
      await t.popup(
        "past day",
        'button[aria-label*="Create workout for"], button[aria-label$="Create workout"]',
      );
      await t.popup("muscle sheet", ".muscle-name-button");
      await t.step("all muscles", async () => {
        await t.press(".muscle-sets-expand");
        await t.check("all muscles");
      });
      await t.step("tips popover", async () => {
        await t.press(".home-tip-button");
        await t.check("tips popover");
        await t.press(".home-tip-button");
      });
      await t.step("edit home", async () => {
        await t.press('button[aria-label="Edit Home layout"]');
        await t.check("edit home");
        await t.press('summary:has-text("Add sections")');
        await t.check("edit home, add sections");
        for (const [name, title] of [
          ["block", "Training block"],
          ["check-in", "Body weight check-in"],
        ])
          await t.popup(
            `customise ${name}`,
            `button[aria-label="Customise ${title}"]`,
          );
        await t.press('button[aria-label="Cancel layout changes"]');
      });
    },
  },
  {
    id: "home-all",
    about:
      "Home with every card, at full and at compact width, and their settings",
    order: 2,
    async visit(t) {
      const restore = await everyCard(t);
      try {
        await t.check("every card");
        await t.step("edit home", async () => {
          await t.press('button[aria-label="Edit Home layout"]');
          await t.check("every card, editing");
          for (const title of [
            "Workouts",
            "Cardio zone goals",
            "Exercise spotlight",
            "Cardio distance",
          ])
            await t.popup(
              `customise ${title.toLowerCase()}`,
              `button[aria-label="Customise ${title}"]`,
            );
          await t.press('button[aria-label="Cancel layout changes"]');
        });
        await everyCard(t, "compact");
        await t.check("every card, compact");
        await everyCard(t, "third");
        await t.check("every card, thirds");
      } finally {
        await restore();
      }
    },
  },
  {
    id: "split",
    about:
      "Training split: editor, exercise menus, rep range, muscle volume, all splits",
    async visit(t) {
      const editor = async () => {
        if (await t.find("dialog[open] .routine-editor").count()) return;
        await t.press(
          /^(Edit split|Set up split|Create split|Add a split|Choose a split)$/,
        );
        await t.rest(500);
        const day = t.page.locator(
          ".routine-editor .routine-day:not(.is-open) .routine-day-toggle:visible",
        );
        if (
          !(await t.find(".routine-exercise-head").count()) &&
          (await day.count())
        )
          await t.press(day);
      };
      await editor();
      await t.check("editor");
      await t.step(
        "exercise menu",
        async () => {
          const open = () => t.press(".routine-exercise-menu > summary");
          await open();
          await t.check("exercise menu", open);
          await open();
        },
        { keep: true },
      );
      await t.step("own rep range", async () => {
        const select = t.page
          .locator(".routine-exercise-plan select:visible")
          .first();
        await select.selectOption({
          index: (await select.locator("option").count()) - 1,
        });
        await t.check("own rep range");
      });
      await t.step("muscle volume", async () => {
        await editor();
        await t.press(".split-volume-row");
        await t.check("muscle volume");
      });
      await t.step("add exercise", async () => {
        await editor();
        await t.press(/^\W*Add exercise$/);
        const search = t.page
          .locator("dialog[open]")
          .last()
          .locator(".routine-exercise-search");
        await search
          .locator(".routine-exercise-search-results button")
          .first()
          .waitFor();
        await t.check("add exercise");
        if (!(await search.count()))
          throw new Error("the search was not on top");
      });
      await t.step("all splits", async () => {
        await t.reload();
        await editor();
        await t.press(/^All splits/);
        await t.check("all splits");
        await t.step(
          "new split",
          async () => {
            await t.press(/^\W*New split$/);
            await t.check("new split");
          },
          { keep: true },
        );
      });
      await t.step("use split", async () => {
        await t.reload();
        await editor();
        await t.press(/^All splits/);
        await t.press(/^(Change schedule|Use split)$/);
        await t.check("use split");
      });
    },
  },
  {
    id: "start",
    about: "The Start menu",
    async visit(t) {
      const open = () => t.press(".app-tab-start");
      await t.step("start menu", async () => {
        const live = await t
          .find('.app-tab[aria-label="Resume active workout"]')
          .count();
        if (live) return;
        await open();
        await t.check("start menu", open);
      });
    },
  },
  {
    id: "sessions",
    about:
      "Training > Sessions: cardio strip, calendar, workout cards, share menu",
    async visit(t) {
      await training(t);
      await t.check("list");
      await t.popup("machine filter", ".history-machine-filter");
      await t.popup(
        "day with two workouts",
        '.calendar-day[aria-label*="View 2"]',
      );
      await t.popup(
        "day with a workout",
        '.calendar-day[aria-label*="View 1"]',
      );
      await t.popup(
        "empty past day",
        '.calendar-day[aria-label*="Create workout"]',
      );
      await t.step("workout open", async () => {
        await t.press(t.page.locator(".history-card-summary:visible").first());
        await t.rest(700);
        await t.check("workout open");
        const share = () => t.press(".workout-share-trigger");
        await t.step("share menu", async () => {
          await share();
          await t.check("share menu", share);
          await t.press(/^Share card$/, ".workout-share-menu");
          await t.rest(800);
          await t.check("share card");
        });
        await t.step("delete workout", async () => {
          await t.press(".delete-workout");
          await t.rest(700);
          await t.check("delete workout");
        });
        await t.popup("edit workout", ".edit-workout-button");
      });
      await t.step("ordinary workout open", async () => {
        await t.reload();
        await training(t);
        await t.press(
          t.page
            .locator(".history-card-summary:visible")
            .filter({ hasText: /(Push|Pull|Legs|Lower|Upper) ?/ })
            .first(),
        );
        await t.rest(700);
        await t.check("ordinary workout open");
      });
    },
  },
  {
    id: "exercises",
    about: "Training > Exercises: list, filters, add, muscle credits",
    async visit(t) {
      await training(t, "Exercises");
      await t.check("list");
      await t.popup("list options", ".exercise-list-options");
      await t.popup("muscle credits", ".exercise-muscle-help-button");
      await t.step("add menu", async () => {
        const open = () => t.press(".exercise-library-add");
        await open();
        await t.check("add menu", open);
        const create = t.find(/create|custom|new exercise/i, "[role=menu]");
        if (await create.count()) await t.press(create);
        await t.check("new exercise");
      });
      await t.step("search", async () => {
        await t.page
          .locator('input[placeholder*="earch exercises"]:visible')
          .first()
          .fill("press");
        await t.rest(500);
        await t.check("search");
        await t.page
          .locator('input[placeholder*="earch exercises"]:visible')
          .first()
          .fill("zzzz");
        await t.rest(500);
        await t.check("search, nothing found");
      });
      await t.step("custom only", async () => {
        await t.page
          .locator('input[placeholder*="earch exercises"]:visible')
          .first()
          .fill("");
        await t.press(".exercise-custom-filter");
        await t.check("custom only");
      });
    },
  },
  {
    id: "exercise",
    about:
      "An exercise’s page: chart, ranges, metrics, bests, sessions, options, edit, merge",
    async visit(t) {
      const openOne = async (name) => {
        await training(t, "Exercises");
        const search = t.page
          .locator('input[placeholder*="earch exercises"]:visible')
          .first();
        await search.fill(name);
        await t.rest(500);
        await t.press(".exercise-list-open");
        await t.rest(900);
      };
      await openOne(
        t.account === "sample-edge" ? "Single-Arm Half" : "Bench Press",
      );
      await t.check("strength");
      await t.step("options menu", async () => {
        const open = () => t.press(".exercise-options-trigger");
        await open();
        await t.check("options menu", open);
        for (const [name, label] of [
          ["edit", /^Edit/],
          ["merge", /^Merge/],
        ])
          await t.step(name, async () => {
            if (!(await t.find(".exercise-options-menu").count())) await open();
            await t.press(label, ".exercise-options-menu");
            await t.check(name);
          });
      });
      await t.step("volume", async () => {
        await t.press(/volume/i, ".segmented-control");
        await t.check("volume");
      });
      await t.popup("machine weights", ".progress-machine-settings");
      await t.popup("session", ".progress-sessions button");
      await t.step("ordinary lift", async () => {
        await openOne("Deadlift");
        await t.check("ordinary lift");
      });
      await t.step("cardio", async () => {
        await openOne("Running");
        await t.check("cardio");
        await t.step("session open", async () => {
          await t.press(".cardio-history-row > summary");
          await t.check("session open");
          await t.step("share card", async () => {
            await t.press(/^Share card$/, ".cardio-session-actions");
            await t.rest(700);
            await t.check("share card");
          });
          await t.popup(
            "metrics",
            '.cardio-session-actions button[aria-label*="metrics"]',
          );
        });
      });
    },
  },
  {
    id: "cardio",
    about: "Cardio trend, zones and goals, log cardio",
    async visit(t) {
      await training(t);
      await t.step("trend", async () => {
        await t.press(".cardio-week-strip-trend");
        await t.rest(700);
        await t.check("trend");
        await t.popup("zones and goals", ".cardio-goals-edit");
        await t.step("all stats", async () => {
          await t.press(/^All stats/);
          await t.press(
            t.page
              .locator(
                ".range-chips [role=tab]:visible, .range-chips button:visible",
              )
              .last(),
          );
          await t.check("calories, all stats");
        });
      });
      await t.step("log cardio", async () => {
        await training(t);
        await t.press(/^\W*Log cardio$/);
        await t.check("log cardio");
      });
    },
  },
  {
    id: "blocks",
    about:
      "Training blocks: start, home card, year view, edit, finished summary. Adds blocks, then removes them",
    order: 2,
    async visit(t) {
      const url = `${t.base}/api/training-blocks`;
      const { blocks } = await (await t.context.request.get(url)).json();
      const day = (days) =>
        new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
      const form = async (name) => {
        await t.press(".training-block-home");
        if (await t.find(".training-block-new").count())
          await t.press(".training-block-new");
        await t.check(name);
        for (const group of await t.page
          .locator(".training-block-starts:visible")
          .all())
          await t.press(group.locator("[role=radio]").last());
        await t.check(`${name}, own dates`);
      };
      await t.step("new block", () => form("new block"));
      const added = [];
      const add = async (data) => {
        const answer = await t.context.request.post(url, { data });
        if (!answer.ok())
          throw new Error(
            `block: ${answer.status()} ${(await answer.text()).slice(0, 90)}`,
          );
        added.push(
          ...(await answer.json()).blocks
            .map((item) => item.id)
            .filter(
              (id) =>
                ![...added, ...blocks.map((item) => item.id)].includes(id),
            ),
        );
      };
      await t.step("blocks", async () => {
        if (!blocks.length) {
          await add({
            name: "Autumn hypertrophy and conditioning",
            start_date: day(-70),
            planned_end_date: day(-30),
          });
          await add({
            name: "Winter strength",
            start_date: day(-21),
            planned_end_date: day(28),
          });
        }
        await t.reload();
        await t.check("home card, running");
        await t.press(".training-block-home");
        await t.check("year");
        await t.step("edit block", async () => {
          await t.press(
            t.page
              .locator(
                'dialog[open] .popup-dialog-body button:visible, dialog[open] [class*="block-year"] button:visible',
              )
              .last(),
          );
          await t.check("edit block");
        });
      });
      await t.step("finished block", async () => {
        if (blocks.length) return;
        for (const id of added.splice(0))
          await t.context.request.delete(`${url}/${id}`);
        await add({
          name: "Autumn hypertrophy and conditioning",
          start_date: day(-40),
          planned_end_date: day(-2),
        });
        await t.reload();
        await t.check("home card, finished");
        await t.press(".training-block-home");
        await t.rest(700);
        await t.check("summary");
        await t.press(".popup-primary-action", "dialog[open]");
        await t.check("next block");
      });
      for (const id of added) await t.context.request.delete(`${url}/${id}`);
    },
  },
  {
    id: "feed",
    about: "Social > Feed: cards, reactions, comments, photos, head to head",
    async visit(t) {
      await t.tab("Social");
      await t.rest(800);
      await t.check("feed");
      await t.popup("comments", ".discussion-button");
      await t.popup("who reacted", ".discussion-reaction-count");
      await t.popup("reaction picker", ".friend-react-button", "", async () => {
        const more = t.find(
          'button[aria-label*="ore"]',
          ".reaction-picker, .friend-reaction-menu, [role=menu], dialog[open]",
        );
        if (await more.count()) {
          await t.press(more);
          await t.check("all emoji");
        }
      });
      await t.popup("photo", 'button[aria-label^="View photo"]');
      await t.popup("exercise", ".feed-exercise-link");
      await t.step("workout", async () => {
        await t.reload();
        await t.tab("Social");
        await t.press(".feed-card-title");
        await t.check("workout");
      });
    },
  },
  {
    id: "friends",
    about: "Social > Friends: requests, suggestions, search, QR code",
    async visit(t) {
      await t.tab("Social");
      await t.press(/^Friends/, "[role=tablist], .segmented-control");
      await t.rest(700);
      await t.check("friends");
      await t.popup("QR code", ".friend-invite-chip");
      await t.step("search", async () => {
        await t.page
          .locator(".people-search-form input:visible")
          .first()
          .fill("sample");
        await t.press(/^\W*Search$/);
        await t.rest(700);
        await t.check("search results");
        await t.page
          .locator(".people-search-form input:visible")
          .first()
          .fill("nobody at all");
        await t.press(/^\W*Search$/);
        await t.rest(500);
        await t.check("search, nobody found");
      });
    },
  },
  {
    id: "inbox",
    about: "The notifications inbox and the weekly review it reopens",
    async visit(t) {
      await t.popup("inbox", 'button[aria-label^="Notifications"]');
      await t.step("weekly review", async () => {
        await t.press('button[aria-label^="Notifications"]');
        const view = t.find('button[aria-label="View last week\'s review"]');
        // Newer notifications can push it to a later page.
        for (let i = 0; i < 6 && !(await view.count()); i += 1)
          await t.press(
            '.pagination-arrow[aria-label*="ext"]:enabled',
            "dialog[open]",
          );
        await t.press(view);
        await t.rest(600);
        await t.check("weekly review");
      });
    },
  },
  {
    id: "profile",
    about: "Your own profile, editing it, badges and the photo",
    async visit(t) {
      await openProfile(t);
      await t.check("own profile");
      await t.popup("badge", '.profile-badge-row button[aria-label$="badge"]');
      await t.step("edit profile", async () => {
        await t.reload();
        await openSettings(t);
        await t.press(".settings-profile-link");
        await t.rest(500);
        await t.check("account");
        await t.press('button[aria-label="Edit profile"]');
        await t.check("edit profile");
      });
    },
  },
  {
    id: "friend-profile",
    about: "A friend’s profile: tabs, menu, comparison, collection",
    async visit(t) {
      const names = {
        "sample-edge": "Indigo Castellanos",
        "sample-new": "Casey",
      };
      const go = async () => {
        await t.tab("Social");
        await t.press(/^Friends/, "[role=tablist], .segmented-control");
        await t.rest(600);
        const wanted = t.page
          .locator(
            `button[aria-label^="Open ${names[t.account] ?? ""}"]:visible`,
          )
          .first();
        await t.press((await wanted.count()) ? wanted : ".friend-open");
        await t.rest(1200);
      };
      await go();
      await t.check("profile");
      await t.step("menu", async () => {
        const open = () =>
          t.press(
            'button[aria-label^="More options for"], .profile-follow-menu-wrap > button',
          );
        await open();
        await t.check("menu", open);
        await t.page.keyboard.press("Escape");
      });
      await t.step("sections", async () => {
        const tabs = t.page.locator(
          "[role=tablist]:visible [role=tab]:visible",
        );
        const labels = [...new Set(await tabs.allInnerTexts())];
        for (const label of labels.slice(1, 8))
          await t.step(label.toLowerCase(), async () => {
            await t.press(tabs.filter({ hasText: label }));
            await t.rest(500);
            await t.check(label.toLowerCase());
          });
      });
      await t.popup(
        "lifts to compare",
        /^(Choose lifts|Edit lifts|Change lifts|Compare)/,
      );
      await t.popup("collection", ".profile-collection-button");
    },
  },
  {
    id: "collection",
    about: "Borders and badges, with details",
    async visit(t) {
      await openProfile(t);
      await t.press(/Collection/);
      await t.rest(900);
      await t.check("borders");
      await t.step(
        "border details",
        async () => {
          await t.press(
            t.page.locator("dialog[open] .border-group button:visible").nth(3),
          );
          await t.check("border details");
          await t.press(
            t.page
              .locator("dialog[open] .border-group button:visible")
              .filter({ hasText: "Bench Club" })
              .first(),
          );
          await t.check("border with five tiers");
          await t.press(
            t.page.locator("dialog[open] .border-group button:visible").last(),
          );
          await t.check("last border details");
        },
        { keep: true },
      );
      await t.step("badges", async () => {
        await t.press(/^Badges/, "dialog[open]");
        await t.rest(500);
        await t.check("badges");
        await t.press(
          t.page.locator("dialog[open] .border-group button:visible").nth(2),
        );
        await t.check("badge details");
        await t.press(
          t.page.locator("dialog[open] .border-group button:visible").last(),
        );
        await t.check("last badge details");
      });
    },
  },
  {
    id: "body",
    about:
      "Body: cards, ranges, weigh-in, goals, measurements, history and menus",
    async visit(t) {
      await t.tab("Body");
      await t.rest(900);
      await t.check("body");
      await t.popup("log weigh-in", /^Log weigh-in$/);
      await t.popup("new goal", /^(New goal|Add goal|Set goal|Set a goal)$/);
      await t.popup(
        "edit goal",
        ".body-goal-tile button, .body-goal-swipe button",
      );
      await t.popup("log measurements", ".body-sizes-add");
      await t.step("body fat", async () => {
        await t.press(/^Body fat$/, ".segmented-control");
        await t.check("body fat");
        await t.press(/^Weight$/, ".segmented-control");
      });
      for (const [name, label] of [
        ["weekly", /^Avg Week/],
        ["monthly", /^Avg Month/],
      ])
        await t.step(name, async () => {
          await t.press(label);
          await t.check(name);
        });
      await t.step("row menu", async () => {
        await t.press(/^Daily$/);
        const open = () => t.press('summary[aria-label^="Actions for"]');
        await open();
        await t.check("row menu", open);
        await t.press(/^\W*Edit/, "details[open]");
        await t.check("edit weigh-in");
      });
      await t.step("all time", async () => {
        await t.tab("Body");
        await t.press('button[aria-label="All time"]');
        await t.check("all time");
      });
      await t.popup("chart full screen", ".landscape-chart-toggle");
    },
  },
  {
    id: "settings",
    about:
      "The Settings hub, every section open, search, password and sign-out dialogs",
    async visit(t) {
      await openSettings(t);
      await t.check("hub");
      await t.step("search", async () => {
        await t.page
          .locator('input[placeholder^="Rest timer"]:visible')
          .fill("rest");
        await t.rest(400);
        await t.check("search");
        await t.page
          .locator('input[placeholder^="Rest timer"]:visible')
          .fill("");
      });
      for (const name of [
        "Training",
        "Appearance",
        "Notifications",
        "Account & privacy",
        "Data & connections",
        "Help & about",
      ])
        await t.step(name, async () => {
          await t.press(
            t.page
              .locator(".settings-category-card:visible")
              .filter({ hasText: name }),
          );
          await t.rest(500);
          await t.check(name.toLowerCase());
          // Everything folded away, opened together.
          const folds = t.page.locator(
            ".collapsible-toggle[aria-expanded=false]:visible, .content-page:visible details:not([open]) > summary:visible",
          );
          for (let i = 0, count = await folds.count(); i < count; i += 1)
            await folds
              .first()
              .evaluate((el) => el.click())
              .catch(() => {});
          await t.rest(500);
          await t.check(`${name.toLowerCase()}, open`);
          for (const button of await t.page
            .locator(".auth-help-button:visible")
            .all())
            await t.step(`${name} help`, async () => {
              await t.press(button);
              await t.check(
                `${name.toLowerCase()} help ${await button.getAttribute("aria-label")}`,
              );
            });
          await clearDialogs(t.page, 100);
          await t.press(".overlay-header-back");
        });
    },
  },
  {
    id: "settings-popups",
    about:
      "Dialogs opened from Settings: zones, split, imports, exports, backup, tips, guides, feedback",
    async visit(t) {
      const from = async (section, name, target, more) =>
        t.step(name, async () => {
          if (
            !(await t
              .find(".settings-category-card, .overlay-header-back")
              .count())
          )
            await openSettings(t);
          if (!(await t.find(".settings-category-card").count()))
            await t.press(".overlay-header-back");
          await t.press(
            t.page
              .locator(".settings-category-card:visible")
              .filter({ hasText: section }),
          );
          await t.rest(400);
          await t.press(target);
          await t.rest(500);
          await t.check(name);
          if (more) await more();
        });
      await from("Data", "import guide", /^Show guide$/);
      await from("Data", "import history", /^Import history$/);
      await from("Data", "export data", /Export data$/);
      await from("Account", "sign out everywhere", /^Sign out everywhere/);
      await from("Account", "delete account", /^Delete account/);
      await from("Help", "tips", /^Browse tips$/);
      await from("Help", "install steps", /^Show steps$/);
      await from("Help", "whats new", /^View changes$/, async () => {
        await t.step("earlier versions", async () => {
          await t.press(".release-history-toggle");
          await t.check("earlier versions");
        });
      });
    },
  },
  {
    id: "guides",
    about: "The app guide, step by step, and the setup guides",
    async visit(t) {
      const help = async () => {
        await openSettings(t, "Help");
        await t.rest(300);
      };
      await t.step("app guide", async () => {
        await help();
        await t.press(/^Replay guide$/);
        await t.rest(700);
        for (let i = 1; i < 14; i += 1) {
          await t.check(`app guide ${i}`);
          const next = t.find(/^(Next|Continue|Got it)$/);
          if (!(await next.count())) break;
          await t.press(next);
          await t.rest(400);
        }
      });
      for (const name of [
        "Compare machines",
        "Training blocks",
        "Splits and rep ranges",
      ])
        await t.step(
          name,
          async () => {
            await t.reload();
            await help();
            await t.press(new RegExp(`^${name}`));
            await t.rest(1200);
            await t.check(name.toLowerCase());
            for (let i = 2; i < 6; i += 1) {
              const field = t.page.locator(
                'dialog[open] input[placeholder^="e.g. Winter"]:visible',
              );
              if ((await field.count()) && !(await field.inputValue()))
                await field.fill("Winter strength and conditioning");
              const next = t.find(/^(Next|Continue)$/);
              if (!(await next.count()) || !(await next.first().isEnabled()))
                break;
              await t.press(next);
              await t.rest(600);
              await t.check(`${name.toLowerCase()} ${i}`);
            }
          },
          { keep: true },
        );
    },
  },
  {
    id: "prompts",
    about:
      "What opens by itself at an account\u2019s first sign-in on a fresh copy of the data (serve.sh); once only",
    prompts: true,
    order: 0,
    async visit(t) {
      for (let i = 1; i < 9; i += 1) {
        const dialog = t.page.locator("dialog[open]").last();
        // The dashboard has to load first, so the first one can take a while.
        await dialog
          .waitFor({ timeout: i === 1 ? 9000 : 1500 })
          .catch(() => {});
        if (!(await dialog.count())) break;
        const title = (
          await dialog
            .locator("h1,h2")
            .first()
            .innerText()
            .catch(() => `popup ${i}`)
        ).split("\n")[0];
        await t.check(
          /^\d|Version/.test(title)
            ? "whats new"
            : title.toLowerCase().slice(0, 40),
        );
        const next = dialog.locator('button:text-is("Next")');
        await t.press(
          (await next.count())
            ? next
            : dialog.locator(
                ".popup-dialog-close, .popup-primary-action, button",
              ),
        );
        await t.rest(900);
      }
    },
  },
  {
    id: "video",
    about: "The video logger",
    async visit(t) {
      await t.press('button[aria-label="Video logger"]');
      await t.rest(700);
      await t.check("video logger");
    },
  },
  {
    id: "admin",
    about: "The admin console",
    account: "sample-admin",
    once: true,
    async visit(t) {
      await openSettings(t, "Help");
      await t.press(/^Open admin console$/);
      await t.rest(900);
      await t.check("console");
      const folds = t.page.locator(
        ".collapsible-toggle[aria-expanded=false]:visible, details:not([open]) > summary:visible",
      );
      for (
        let i = 0, count = Math.min(12, await folds.count());
        i < count;
        i += 1
      )
        await folds
          .first()
          .evaluate((el) => el.click())
          .catch(() => {});
      await t.rest(500);
      await t.check("console, open");
    },
  },
  {
    id: "sign-in",
    about:
      "Sign in, create an account, help popups and the forgotten username and password forms",
    account: null,
    once: true,
    async visit(t) {
      await t.page.locator(".auth-card").waitFor();
      await t.check("sign in");
      await t.popup("forgot password", /forgot.*password|^Password\??$/i);
      await t.popup("forgot username", /forgot.*username|^Username\??$/i);
      await t.step("wrong password", async () => {
        const fields = t.page.locator(".auth-card input:visible");
        await fields.nth(0).fill("sample-regular-with-a-long-name");
        await fields.nth(1).fill("not-the-password");
        await t.page.keyboard.press("Enter");
        await t.rest(900);
        await t.check("wrong password");
      });
      await t.step("create account", async () => {
        await t.press(
          t.page
            .locator(".auth-tabs [role=tab]:visible, .auth-tabs button:visible")
            .last(),
        );
        await t.check("create account");
        for (const button of (
          await t.page.locator(".auth-help-button:visible").all()
        ).slice(0, 6))
          await t.step("account help", async () => {
            await t.press(button);
            await t.check(`help ${await button.getAttribute("aria-label")}`);
          });
        await t.press(".auth-card button[type=submit]");
        await t.check("create account, errors");
      });
    },
  },
  {
    id: "offline",
    about: "The offline notice on each tab",
    async visit(t) {
      await t.context.setOffline(true);
      await t.rest(1500);
      await t.check("home");
      for (const name of ["Training", "Body"])
        await t.step(name, async () => {
          await t.tab(name);
          await t.check(name.toLowerCase());
        });
      await t.context.setOffline(false);
    },
  },
  {
    id: "logger",
    about:
      "The live workout: sets, menus, dialogs, picker, swap, reorder, machine sheet, plates",
    order: 3,
    async visit(t) {
      await openLogger(t);
      await t.check("workout");
      const pick = async () => {
        await t.press(
          t.page
            .locator(`${SHEET} button:visible`)
            .filter({ hasText: /^\W*Add (first )?exercises?$/ })
            .last(),
        );
        await t.rest(700);
      };
      await t.step("picker", async () => {
        await pick();
        await t.check("picker");
        await t.step(
          "picker search",
          async () => {
            await t.page
              .locator('dialog[open] input[placeholder*="earch"]:visible')
              .first()
              .fill("press");
            await t.rest(500);
            await t.check("picker search");
          },
          { keep: true },
        );
        await t.step(
          "picker selected",
          async () => {
            for (const i of [0, 1])
              await t.page
                .locator("dialog[open] .exercise-option-select:visible")
                .nth(i * 2)
                .evaluate((el) => el.click());
            await t.check("picker selected");
            await t.press(/^\W*Add (selected|\d+ exercises?)/, "dialog[open]");
            await t.rest(600);
          },
          { keep: true },
        );
      });
      await t.step("new exercise", async () => {
        await pick();
        await t.press('button[aria-label="Create new exercise"]');
        await t.check("new exercise");
      });
      await t.step("details", async () => {
        await t.press(".workout-details-toggle");
        await t.check("details");
        await t.press(".workout-details-toggle");
      });
      const menu = () => t.press('button[aria-label="Workout options"]');
      await t.step("workout menu", async () => {
        await menu();
        await t.check("workout menu", menu);
      });
      for (const [name, label] of [
        ["rename", /^Rename/],
        ["adjust time", /^Adjust/],
        ["workout note", /^Add note|^Edit note/],
        ["train together", /^Train together/],
        ["discard", /^Discard/],
      ])
        await t.step(name, async () => {
          if (!(await t.find(".live-workout-menu").count())) await menu();
          await t.press(label, ".live-workout-menu");
          await t.rest(300);
          await t.check(name);
        });
      const exercise = () =>
        t.press(`${SHEET} summary[aria-label^="Actions for"]`);
      await t.step("exercise menu", async () => {
        await exercise();
        await t.check("exercise menu", exercise);
      });
      for (const [name, label] of [
        ["recent history", /Recent history/],
        ["note", /note$/],
        ["muscle credits", /Muscle credits/],
        ["machine sheet", /^Machine/],
        ["superset", /superset/i],
        ["swap", /Swap exercise/],
        ["reorder", /Reorder/],
        ["remove", /Remove exercise/],
      ])
        await t.step(name, async () => {
          if (!(await t.find(`${SHEET} details[open]`).count()))
            await exercise();
          await t.press(label, `${SHEET} details[open]`);
          await t.rest(500);
          await t.check(name);
        });
      await t.popup("plate calculator", ".plate-calculator-button");
      await t.popup("PR details", `${SHEET} .pr-badge`);
      await t.step("set type", async () => {
        const open = () => t.press(`${SHEET} .set-number-cell`);
        await open();
        await t.check("set type", open);
        await t.page
          .locator(`${SHEET} h2:visible`)
          .first()
          .dispatchEvent("pointerdown");
      });
      // A menu that is already closed leaves Escape and a tap to minimise the workout.
      const back = async () => {
        if (
          !(await t
            .find(`${SHEET} button[aria-label^="Finish workout"]`)
            .count())
        )
          await openLogger(t);
      };
      await t.step("resting", async () => {
        await back();
        await t.press(`${SHEET} button[aria-label^="Complete set"]`);
        await t.rest(800);
        await t.check("resting");
        await clearDialogs(t.page, 300);
        await t.press('button[aria-label="Minimise workout"]');
        await t.check("minimised, resting");
        await t.press('.app-tab[aria-label*="workout"], .app-tab-start');
      });
      await t.step("finish", async () => {
        await back();
        await t.press(`${SHEET} button[aria-label^="Finish workout"]`);
        await t.rest(500);
        await t.check("finish");
      });
    },
  },
  {
    id: "finished",
    about:
      "Finishing a workout: the summary popup. Saves a workout, so it runs last",
    order: 4,
    async visit(t) {
      await openLogger(t);
      for (let i = 0; i < 4; i += 1) {
        const set = t.find(`${SHEET} button[aria-label^="Complete set"]`);
        if (await set.count()) await t.press(set);
        await clearDialogs(t.page, 200);
      }
      await t.press(`${SHEET} button[aria-label^="Finish workout"]`);
      for (let i = 0; i < 4; i += 1) {
        await t.rest(700);
        const go = t.find(
          /^(Finish anyway|Finish workout|Finish|Save workout|Skip|Save as is|Keep split|Continue)$/,
          "dialog[open]",
        );
        if (
          !(await go.count()) ||
          (await t.find(".finished-workout-popup, .finished-workout").count())
        )
          break;
        await t.check(`question ${i + 1}`);
        await t.press(go.last());
      }
      await t.rest(1800);
      await t.check("summary");
    },
  },
  {
    id: "cardio-logger",
    about:
      "A cardio workout started from the Start menu (after the live one is finished)",
    order: 5,
    async visit(t) {
      await t.press(".app-tab-start");
      await t.press('.start-menu-option:has-text("Cardio")');
      await t.rest(600);
      await t.check("empty");
      await t.press(/Add exercise$/);
      await t.rest(500);
      await t.check("picker");
      await t.step("machine", async () => {
        await t.press(".exercise-option-select", "dialog[open]");
        const add = t.find(/^\W*Add (selected|\d+ exercises?)/, "dialog[open]");
        if (await add.count()) await t.press(add);
        await t.rest(600);
        await clearDialogs(t.page, 200);
        await t.check("machine");
      });
    },
  },
];
