# Challenge 1: experience

By a-challenger-1. Base `6b2d36a1`. I did not write the proposal. Paths are under `frontend/src/` and `backend/app/` unless given in full. "Ran" means I executed it; "read" means I only followed the code.

**In short.** The proposal finds the right problems. Three plans would ship a new fault if built as written: **1** (a finished workout that is sent twice is refused), **3** (tapping Home can land you on Profile, and can close a popup nobody saw) and **7** (it fails the proposal's own test). Each has a small, exact correction below. **16** and the calendar part of **11** should go.

| # | Change | Verdict | The one thing that must change |
| --- | --- | --- | --- |
| 1 | Superset, undo | **Keep, change the plan** | Clean the lone superset in the schema, not when storing. Undo must put back only the removed exercise |
| 2 | Set row | **Keep layout A, corrections** | Real sizes differ from the text; rest must not overlap; the BW line must name its set |
| 3 | Back | **Keep the Home stop, change the plan; split in three** | Step back only when the entry below really is the target |
| 4 | ±2.5 kg, header | **Keep, corrections** | It is not "no keyboard"; the step must be the step on the button |
| 5 | Small wraps | **Keep, split in three** | X2 still breaks names; two visible places on the most used screens are missing |
| 6 | Half-width cards | **Keep, small** | Finish the edges visible in its own picture |
| 7 | Back-off sets | **Change the rule** | No percentage: a set that was lighter last time keeps its own weight |
| 8 | Unsaved changes | **Keep** | Reuse the dialog as a component |
| 9 | Errors, photos, loading | **Split** | Error part joins 11. A failed photo must not shrink |
| 10 | Cardio offline | **Keep, smaller plan** | Copy the finished-workout queue, not the weigh-in one. Look for the repeat before the limits |
| 11 | Contrast | **Keep; drop the calendar row** | It adds the page jump that 9 removes |
| 12 | Keeps your place | **Comments: keep. Glide: only if it measures well** | Scroll after the glide |
| 13 | Popups wait for Home | **Keep**, after features 3 | Must survive 3's step back |
| 14 | Missed day | **Split, change the time rule** | Compare with the day it started, not today |
| 15 | Body history, menus | **Split; colour rule on Home too, or not at all** | Two pull requests |
| 16 | Closing motion | **Drop** | |
| 17 | Unlikely weigh-in | **Keep** | Compare with another day, both sides |
| 18 | Cardio editing | **Keep** | Say what still can't be edited |

---

## 1. Superset and undo: keep, change the plan

**The fault is real.** API: a lone `superset_key` gives 422 on create, on retry and on edit (3 of 3). In the app: remove one of two paired exercises, finish, and the server answers 422 "A superset must contain at least two exercises." The other exercise keeps `supersetKey: 'pair'` in the draft.

**The server plan breaks the retry.** I built it as written (drop the group in `replace_workout_contents`, `tracker.py:834`). The first save works. If the answer is lost and the phone sends the same workout again, it is refused with **409**: "This workout was already saved on another device…". The repeat check (`already_saved`, `active_workouts.py:465`) compares the sent key with the stored empty one. 2 of my 3 tests failed. This is a gym with bad signal: the exact case the queue exists for.

**Correct fix (ran: 29 tests pass, mine plus `test_active_workouts`, `test_workout_save_sessions`, `test_finished_workout_drafts`).** Clean it in `TrainingWorkoutCreate` (`tracker_schemas.py:342`), before anything compares or stores it:

```python
@model_validator(mode="after")
def end_lone_supersets(self) -> TrainingWorkoutCreate:
    sizes = Counter(item.superset_key for item in self.movements)
    for item in self.movements:
        if item.superset_key is not None and sizes[item.superset_key] < 2:
            item.superset_key = None
    return self
```

It covers create, edit, retry and, from reading, the server's automatic save, which validates with the same model and today would drop such a workout without a word.

**For the builder**
- Server tests: lone key on POST and PUT; the **same POST twice** with `active_workout_revision`; the **same PUT twice** with `base_revision`.
- Keep the client fix in `finishedWorkoutInput` too. Two phones that each remove a different exercise of a group of three can merge into a lone key.
- **Undo contradicts itself.** "Keep the exercises as they were, the way `swapUndo` does" restores the *whole* list and throws away sets ticked since (`undoSwap`, `WorkoutLoggerScreen.tsx:1168`; swap has this fault today). Follow `undoLastDeletion` (`:1207`) instead: put back only the removed exercise at its place. Restore its group, and its partner's, only if the partner is still there and has no new group. Do nothing if the exercise is already back.
- Toast length `important` (5 s), not `quick` (2.5 s).
- Minimising clears toasts (`:1843`), so Undo is gone then. Acceptable: a dialog asked first when sets were ticked. Ask only then, in native's words (`WorkoutSheet.tsx:468`).
- Imports never set supersets, so they are not affected (read). A re-added exercise after a sync counts as new in the server's `merge()` (read).

## 2. Set row: keep layout A, with corrections

I ran A in dark, Stained and light at 360 with every set type (`/tmp/relay-review/a-challenger-1/shots/sheet-row.png`). Done rows are clear, unticked rows keep their coloured number. OLED was not run.

**It does not break an owner decision, but the PR must say so.** `494c1952` kept "the standard set row tint". Native already draws plain rows and green only when logged (`fe48808c`), so A brings the web in line.

**Sizes are not what the text says.** Measured boxes, width x height:

| Width | Weight | Reps | RPE | Tick | Handle |
| --- | --- | --- | --- | --- | --- |
| 320 | 61x48 | **36x48** | **34x48** | 40x40 | **38x34** |
| 360 | 80x48 | 47x48 | 44x48 | 40x40 | **38x34** |
| 390 | 94x48 | 56x48 | 52x48 | 40x40 | **38x34** |

- "Every control 44 px or more at 360" is false for the handle and insert. The handle is 38 wide and 34 high: use the row's full 48 px height and let it reach the card's edge. Do not claim 44 at 320.
- **Rest:** 44 px in a 36 px row reaches 4 px into the weight and reps above and below. A tired thumb would open the wrong one. Use the row's full 36 px and the whole width of pill plus "REST", or make the row higher. No overlap.
- **BW line:** a rule and test say the ratio sits on the heaviest logged set (`WorkoutLoggerScreen.tsx:2982`; `AppWorkoutControls.test.tsx`, `AppWorkoutRecovery.test.tsx:540`). Under the last set it is unclear which set it means. Write "Heaviest 82.5 kg · 0.99× BW". Moving it is right: rows no longer shift under the thumb. "+ Add set" still moves once, at the first tick.
- **Plain rows need a solid card colour**, not `transparent`: the red Delete behind a swipe would show through (native fixed exactly this).
- **Tick guard: keep, but 500 ms.** 700 ms starts to hit people who really want to correct it. (Double-tap time is 300 to 500 ms on common systems: my reasoning, not measured.) It must only stop done → undone of the same folded set, never the tick that ends an edit of an open set (`checkSet`). No undo needed: a wrong untick costs one tap.
- Tests that tick and untick at once (`AppWorkoutRecovery.test.tsx:777, 1375, 1395, 4731`) must let time pass, not check less. Native has no guard: parity line.
- **Add here** (`a-nav` 14): the "···" that holds rename, type, pause and discard is three dots of about 1.35 px. Draw it like the exercise "⋮". One rule.

## 3. Back: the Home stop is right, the plan is not safe yet

**Is it wanted?** Yes. `3b0b250f` removed replaying every tab, and the app's own back (`navigateBack`, the edge swipe) already goes from a tab to Home. The browser's Back is the odd one out.

**What I broke (Chromium, throwaway build).** The plan says "replaces that entry with Home at once and then steps back over it" and names no condition.

| Sequence | Result |
| --- | --- |
| Home → Training → Social → Back → Back | Home, then leaves. Good |
| **Home → Profile → Training → tap Home** | **Lands on Profile.** The entry below was never Home |
| Open the app on `#training`, tap Home | Nothing below in the app: a step back would leave Relay. Needs the guard |
| **A popup opens as Home appears** (jsdom) | **The app's own step back closes it.** With 13, the weekly review would close and be marked as seen |
| Home then Training, fast | Naive in jsdom: one dead Back press. With the guard: Training, Back, Home |
| Reload on Training, tap Home | Fine |
| Home, then browser Forward | Stays on Home; later one extra press. Harmless |

No sequence lost a workout: the draft does not depend on history.

**With this one mechanism the failing cases passed** (popup in jsdom; Profile, fast taps, reload and the normal path in Chromium):
1. `AppHistoryState` gets an optional `below?: AppTab`: the tab of the entry underneath. Set on push, **kept on replace**.
2. One helper: *if `below` is the target, step back; else replace.* Use it for the Home tap, minimise, the exercise and settings arrows, **and finish or discard**. `saveWorkout` replaces the logger with Home on top of Home today, so each finished workout leaves a dead Back press. The plan misses this.
3. Mark the app's own step back in a ref. The `popstate` handler then skips `closeTopOverlay()`, the edit guard and the animation.
4. The screen changes at once. Only the *history write* of a tap that arrives meanwhile waits. Holding the tap itself fails the test "commits the selected tab with the click, including on a return visit".
5. The two places that push an entry again after closing a sheet or asking about an edit (`App.tsx` ~1709) must keep `below` and `view`.
6. `view` on reload: restore the exercise or strip `view`. On browser Forward the handler returns early when the tab is the same: handle it.
7. "Back to exercises" only when the list is below. An exercise opened from Home, the feed or the finish popup needs another word.

**Not shown:** Chrome on Android may skip entries added without a tap when the real Back button is used; Playwright's `goBack` does not test that. "Suggestion, not tested on Android/iOS": try it on a phone, with the iPhone edge swipe.

**Split:** (a) menus close first, on Back and Escape: small, safe, felt every workout. (b) exercise and settings pages. (c) the Home stop and the helper. If time runs out, ship (a) and (b).
**Fold into (b):** Settings pages are headed "All settings" instead of their own name (`a-visual` 13, `a-nav` 40). Nobody covers it, and it is the same header.

## 4. Change a weight in one tap: keep, corrections

- **"No keyboard" is wrong.** `openSet(key, 'weight')` focuses the field in the tap on purpose (iPhone rule, `:3056`), so the keyboard opens. Claim "no typing". The buttons must sit above the keyboard and must not take focus from the field.
- **"187.4 → 190" under "+5 lb"** is a step of 2.6. Add the exact step, then round to the nearest 0.5: 187.4 → 192.5; 81.25 + 2.5 → 83.75.
- The plate button in the column head is about 34 px high and reads like the tick column's title. It needs a 44 px touch area.
- In the proposal's own picture (`ed-cmp.png`) at 320, the note field and "Delete" run out of the card.

## 5. Wraps: keep, split, and add what is missing

**Split:** exercise list; picker; the small labels. Three quick reviews instead of one long one.

**Exercise list, X2 is not good enough yet.** In `ex-cmp.png` the name sits about 20 px below the "?", chart and number, and "Seated Cable / Row" and "Barbell / Bench Press" still break at 360: one short word alone, which is on the owner's list. Names on two or more lines at 390 / 360 / 320: X2 2 / 4 / 8, X1 0 / 1 / 4. Try X3 first: name and "?" on line one with the full width, grey line on line two, number and chart right of the grey line. Not tried by me.

**Missing, and seen by everyone** (measured on `sample-regular`; picture `/tmp/relay-review/a-challenger-1/shots/wraps.png`):

| Where | What | Fix, in the owner's order |
| --- | --- | --- |
| Workout "···" menu, 390 and 360 | "Workout / type" beside "Upper b…" | More room: wider menu, or the value under the label |
| Home, Recent Friends Activity | "Yesterday · 5:15 PM · …" at 390, "Yesterday · 5:15…" at 360, on any card with reactions: the sets are cut | More room: the reactions go on the name's line, or the grey line runs under them |
| Settings, Training, 390 (sweep) | "Your / split"; "Default weekly sets per muscle" alone on its row | Rearrange |
| New border screen, 390 (sweep) | "…7 days in a / row" | Balance the lines (features 3 has this file open now) |

`a-wrap` was not finished when I wrote this. Run its last list against this table before building.

## 6. Half-width cards: keep, small

In its own picture (`home-half.png`): "This week" keeps a large empty gap (give it the same "stay together at the top" rule), "Skip / Edit split" sticks out about 5 px at 390 and 320, and "29-/day streak" breaks at the hyphen (features 1 owns that header).

## 7. Back-off sets: right problem, wrong rule

I simulated the start and the carry-over with real functions and 14 histories.

**Today is worse than reported.** 40x8, 35x10, 35x10 comes back as 40x8, **40x10, 40x10**: the light set's reps at the heavy weight. A planned drop set of 60 becomes 80. 60/70/80 becomes 80/80/80.

**The 10% rule**

| Last time | Proposal | Own weight (below) |
| --- | --- | --- |
| 40/35/35 | 40/35/35 | 40/35/35 |
| 60/70/80 | 60/70/80 | 60/70/80 |
| 70/75/80 | **70/80/80** | 70/75/80 |
| 100/95/95 (5% back-off) | **100/100/100** | 100/95/95 |
| 40/35/35, plan has 4 sets | **40/35/35/40** | 40/35/35/35 |
| 80/80, drop 60 | 80/80/60 | 80/80/60 |
| 80/80/77.5 (tired) | 80/80/80 | 80/80/77.5 |

- **It fails its own test.** Straight 40x3, raise set 1 to 42.5, tick set 2 as shown: set 3 stays **40**. "Do not carry when left as suggested" breaks the chain.
- "Exactly 10%" misses some pound weights by rounding (75, 150, 300 lb).
- "Keeps a light set once" is false. After one bad day 100/100/85 stays until changed. True of the simpler rule too, so say it.
- Exercises added by hand get no mark, so 42.5 on top still overwrites their 35.

**Simpler rule, no percentage.** *A blank working or drop row takes the target weight only if its matching set last time was at that day's heaviest weight, or there is none. Otherwise it keeps its own last weight and reps.* When last time had fewer sets, use the last of that kind, as `withLastSessionValues` does.

I put the start rule into `templateMovement`: `workoutStartMovements`, `lastSessionSet`, `repProgression`, `workoutSets` and `AppRepTarget` tests all pass (71). The price is 80/80/77.5 no longer becoming 80/80/80. That is what an exercise added by hand already does, and it is what the person lifted.

**Carry-over.** Remember on each draft row what was suggested: optional `suggested: { weight_kg, reps }`, set by every way a row is made (plan, history, machine). Ticking passes weight or reps to the next row only when **both rows were suggested the same value**. Missing means today's behaviour, so old drafts work. In the simulation: +2.5 kg reaches all three sets; 40/**37.5**/35 passes 37.5 on; 10/6/6 reps stay; hand-added exercises work.
Update `TECHNICAL-REFERENCE.md` (~442). Both apps change: check native's screen.

## 8. Unsaved changes: keep

- Take the dialog out of `WorkoutEditGuard.tsx` as a component with a message, and use it here and in 3's Home edit mode. Don't copy it.
- Compare content with `JSON.stringify` against the start, as `editorBack` already does (`RoutinePanel.tsx:1367`), plus `inUse` and `startDate`. The guide's own exit must not ask.
- Private line: use the saved choice's label ("friends only" or "public"), not always "public".

## 9. Errors, loading, photos: split

- **Error colours, real Retry, plain words:** the valuable part. Put it in one PR with 11: same files, same check.
- `api.ts:372` also catches a proxy's 413 or 404. "On our side" only for 500 and up; otherwise "Something went wrong. Try again." **Keep the code in the text**, for example "(500)": nobody can open the console on a phone, and feedback needs it.
- **Failed photo: do not shrink to 96 px.** That moves everything below it by about 310 px while you read. Keep the size, put icon, words and "Try again" inside. Less code too.
- Outlines and the cardio height: after performance 1, which rewrites those loading states. Check then what is left.

## 10. Cardio without signal: keep, smaller plan

- **Copy `finishedWorkoutQueue`/`finishedWorkoutSend`, not the weigh-in queue.** Weigh-ins replace each other per day and can be deleted while waiting; cardio is only added. `finishedSaveFailure` and `finishedSaveRetryDelayMs` can be used as they are.
- **Show it in `OfflineNotice`**, which already counts waiting workouts and check-ins. No new strip. Only a refused session needs its own line.
- Server: look for the repeat **before** `check_account_total`, or someone at the limit gets a refusal for a session that was saved. Handle two sends at once as `create_workout` does (`IntegrityError`, `tracker.py:3305`).
- A repeat returns the cardio session of that workout. If the workout was edited since and has none, still answer with success, or it is sent for ever.
- The id is stored on the workout, which exists only when `exercise_id` is sent. The web always sends it. Say so in the schema.
- It also ends a duplicate today: the save arrives, the answer is lost, the person taps Save again (read, not run).

Size M. Sending it as a normal workout would be simpler, but loses watts, METs and climb.

## 11. Contrast: keep. Drop the calendar row

- Grey `#636c74`: I get 4.85 to 4.90 on the page and 5.35 on cards. Good.
- **Sixth calendar row: drop.** Six rows are deliberate in three places (`calendarRange.test.ts`, native's `calendarModel.ts`, and `89b23791` from last week, "Keep the Training calendar at its final height from the first frame"). Changing height 200 ms after a swipe moves the sessions under your thumb, for 55 px. Put it in the backlog for the owner.

## 12. Keeps your place: comments yes, glide only if it measures well

Comments in view: keep, small, clearly felt. `useHeightAnimation` already runs there for 340 ms, so scroll when it ends or to the final height. `WorkoutComments.tsx:165` already scrolls to a comment: use that path. The unfold glide is a second commit; drop it if frames are worse than logger cards on `sample-edge`.

## 13. Popups wait for Home: keep, after features 3

- Features 3 is being built now in the same lines of `App.tsx`. Start from its result. The proposal is right that the review checks neither the tab nor Home's edit mode (`App.tsx:2566`). It already stays open once shown (`WeeklyReviewPrompt.tsx`, `openedWeek`), so only `enabled` changes.
- `'unlock'` must hold back only the *automatic* review, never a border after finishing a workout.
- The review counts as seen the moment it opens. Without 3's step-back mark, tapping Home could open it and close it at once, and it would not come back.

## 14. Missed day: split, and change the time rule

- **"No times when the date isn't today" breaks a tested case** (`workoutResume.test.ts:92`): dated 26 November, finished 00:20 on the 27th, keeps 23:50 to 00:20. Correct rule: **keep times when the workout's date is the day it was started** (`startedAt`), or within the existing 6-hour window after midnight.
- **Duration:** `completedWorkoutDurationMinutes` never returns less than 1, and its types allow no empty value. Without changing both, a missed day still says "1 min". A set override always wins.
- **"Only by-date splits have a plan" is partly wrong.** The server sends `missed_days` with their types for both kinds (`training_split.py`, `split_read`). Offer the exercises from that type's day in both.
- `calendarCreatePrompt` and `plannedDayOn` are used by native: only add optional parameters.
- Times first (S, protects data), plan second (M).

## 15. Body history and menus: two pull requests

The table restyle is worth it. **The colour rule is a change of behaviour and is not only here:** Home shows "−1.2 kg in 30 days" in green for any loss (`TodayScreen.tsx:801`, seen). Fix both with one shared rule, or leave both. Menus: second PR, after 3(a), which touches the same menus.

## 16. Closing motion: drop

The proposer calls it the weakest. 86 files use `PopupDialog`, 55 test files touch dialogs, and it slows every close to fix one frame. Backlog.

## 17 and 18: keep both, small

- **17.** Compare with the nearest check-in on **another day, before and after**. Otherwise correcting today's 38.1 back to 83.3 asks again. Shared module, one parity line.
- **18.** The set editor has calories, heart rate, speed or steps, and incline. Watts, METs and climb can be logged but not edited there; the server keeps the old values. Say so in the PR; backlog.

---

## Round 1 findings nobody covers

| Finding | Do |
| --- | --- |
| Workout menu and friend card cut off (section 5) | Add to 5 |
| "···" nearly invisible (`a-nav` 14) | Add to 2 |
| Settings pages headed "All settings" (`a-nav` 40, `a-visual` 13) | Add to 3(b) |
| Picker search has no name for screen readers; exercise headings read "View full history for…" (`a-nav` 24, 27) | One line each: 5 (picker) and 2 |
| Undo after swapping an exercise throws away sets ticked since (new, read) | Same function as 1: fix there |
| Workout time is a 63x14 target (`a-nav` 12) | Backlog; the "···" menu has it |
| No "mark all read" in Notifications (`a-nav` 35) | Backlog |

F7 and F18 are covered by features 9 and 8; the false "empty account" by performance 1.

## Order I would build

1. **1**, **7**, **14 (times)**: they protect training data.
2. **3(a)**, **2**, **5**, **8**: felt every workout.
3. **11 with 9's error part**, **6**, **17**, **18**, **4**, **3(b)**, **3(c)**.
4. **10**, **13**, **12 (comments)**, **15 (table)**, **14 (plan)**.
5. Only with time left: 9's photo and loading, 15's menus. Not: 16, the calendar row.

## What I ran and what I did not

- **Ran:** superset fault in the API and the app; both server fixes; row layout A with measurements; Back in jsdom and Chromium with a throwaway prototype; the 7 simulation and related tests; menu and friend card at 390 and 360. Scripts and pictures: `/tmp/relay-review/a-challenger-1/`.
- **Not run:** OLED; a real fast double tap (the machine was too loaded to send one); the automatic save with a lone superset; offline cardio; missed days in the app; the full existing Back tests against the corrected mechanism (three failed in my run, partly because of my test switch). No phone, no Android or iOS.
- Performance numbers are the proposal's: the machine was at load 30 to 60, so I measured none.
