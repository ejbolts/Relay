# Challenge 1: features and engagement

By c-challenger-1. Base `6b2d36a1`. I did not write the proposal. Paths are under `frontend/src/` and `backend/app/` unless given in full.

**In short.** No change is wrong at its core. Two need a real correction before anyone builds them (2 and 7), one part contradicts a pending release note (5), and one fix would create a new mismatch (8). One claim, "nobody loses anything", holds for borders and worn state but **not for dates**, in one case that `AGENTS.md` names.

| # | Change | Verdict | The one thing that must change |
| --- | --- | --- | --- |
| 1 | Weekly streak | **Change** | Cap the pauses: two weeks off in any eight, not two after every single week |
| 2 | Rewards that allow rest | **Change** | Keep the original date for holders with no stored row. Same cap. Names and season numbers are the owner's call |
| 3 | No reward lost | **Keep**, small corrections | The "New" chip must not depend on the date earned |
| 4 | Finish popup | **Change** | Say what was beaten, not "last time". Keep "in this block" |
| 5 | Next reward, first look | **Change** | Keep the four slots. Choose the next reward by what is left, not by share |
| 6 | Autumn, seven levels | **Keep** | Owner agrees names |
| 7 | First workout | **Change** | **Drop the 1:30 rest default.** Keep sets and high reps |
| 8 | One number | **Change** | Count Reps like Sets. Do not cut block totals |
| 9 | Exercise list and blocks | **Keep** | none |
| 10 | Repeat | **Keep** | Same label and name handling as native |
| 11 | Warn before an edit | **Change** | Ask only when the edit lowers something |
| 12 | Fair weekly review | **Keep**, one correction | A deload must end on its planned day |
| 13 | Search sessions | **Keep, build last** | none |
| 14 | Weight goal | **Change** | Words only; the toast must keep Undo |

---

## "Nobody loses a reward": what I tested

I applied the patch in a throwaway worktree. The proposer's checks recompute awards after deleting the stored unlocks, or compare only yes/no, so **stored dates and worn borders were never tested**. I did that: 70 random accounts, written and read by the **old** code so that it stored its own unlock rows, each reading day inside 2026-2029 (year ends, seasons, breaks), 49 of them wearing a border whose rule changes. Then the **new** code read the same database.

| Check | Result |
| --- | --- |
| Borders held under the old rules | 931 |
| Lost | **0** |
| Original date changed, stored row present | **0** |
| Worn border taken off | **0** |
| Same check with my capped rule (change 1) | 0 lost, 0 moved, 0 taken off |
| Full-screen moments on the first open after shipping | 53 accounts none, 13 one, 4 two. No flood |
| **Same accounts with no stored border rows** | 0 lost, but **435 of 931 dates move earlier** (median 5 days, most 741) |

**The last row is a real fault.** The design knows about it (part B) and says "nothing visible changes". `AGENTS.md` says otherwise: a holder is an account that met the old rule "whether or not it has opened its collection since", and must show "its original date". Few accounts are affected, because Relay stores the row each time the app opens (`/api/profile/unlocks`), but it is the repository's rule, and "no old-rule code" is therefore not available. The correction is under change 2.

**Older clients**, tried with today's web build (develop, not a deployed release) against the patched server, `sample-heavy`:
- A single border becoming a family, and a sixth level, do not break anything. The level button reads "6" instead of "VI", on a second row.
- A border the build has no drawing for shows the plain photo, also in the Collection and when worn. No console errors.
- From the code only, not run: native prints the level as a number and also falls back to the plain photo.
- If the server is ever rolled back, the old code deletes newly granted rows and takes those borders off. Say so in the PR.

**Not covered:** imported workouts (the rules for them are not touched) and badges (no badge rule changes).

---

## 1. Weekly streak: change

**Right idea.** Daily streaks fail for anyone with rest days. Nothing in `docs/FEATURE-DECISIONS.md` speaks against it.

**Too generous as written.** Two weeks off are allowed after *every* trained week, without limit. One year each, run through `week_streak.py` and through a capped version:

| Person | Workouts | Proposed | At most 2 off in any 8 |
| --- | --- | --- | --- |
| Once every third week | 18 | **18-week streak** | 2 |
| 1st and 15th of each month | 24 | **24-week streak** | 2 (best 3) |
| 3 a week, never away | 156 | 52 | 52 |
| 3 a week, seven weeks off (2+2+2+1) | 135 | 45 | 45 |
| 3 a week, two weeks away, then ill five weeks later | 147 | 49 | 49 |
| 3 a week, one three-week holiday | 147 | 19 (best 30) | 19 (best 30) |

The cap costs a regular person nothing and removes the hollow streak. Friends see this number on the profile, so it should mean something.

**Corrections**
1. `week_streak.py`: a run holds at most two missed weeks in any eight weeks in a row. Tried version: `/tmp/relay-review/c-challenger-1/next/ws2.py` (`runs`, `new`).
2. Add `this_week: bool` to the response. Without it `pendingWorkoutPreview.ts:386` can't tell whether a workout waiting to send adds a week or falls in one already counted.
3. Accept days up to today + 1. Home counts to the phone's date, the profile to the server's (`date.today()`), so someone ahead of the server sees two numbers on a Monday.
4. Tests: edit a workout to another week, delete the only one in a week, cardio-only week, Sunday start, changed week start.
5. Show nothing below 2 weeks. Parity line for native, which keeps days.

## 2. Rewards that allow rest: change

**Corrections**
1. **Original dates.** In `sync_unlock_dates`, when a changed border has no stored row and the **old** rule is also met, date it by the old rule. The parts exist: `streak_runs(off=0)`, `log_streak` (still computed), a month gap of 1, and the old event numbers. Test it with an account that has **no** row, for each changed border. If the owner prefers the simpler code, that is an exception to `AGENTS.md` and must be asked, not assumed.
2. **Same cap as change 1** for Monday Club, Iron Habit and Iron Legion. As written, 16 weeks can be spread over 46, and 26 over 76. In my 70 accounts the cap still gives Monday Club to 10 more people instead of 21, Iron Habit to 8 instead of 9. For Four Seasons, "missing no more than one in a row" lets every other month count; use at most two months off in any twelve. I did not run the month cap.
3. Say "within the last 90 days" beside the bar of a **locked** Locked In or Hundred Days. These bars can now fall as days leave the window, and nothing explains it.
4. **Hundred Days is still out of reach for three workouts a week:** at most 86 of 100. In the simulations neither 3-a-week lifter earned it in five years. It needs about 3.5 days a week. Fine for an Epic, but do not tell the owner it fits "normal training".
5. "Holders lose no detail" is true only in native. The web hides streak lines on earned borders (`ProfileBorderPicker.tsx`). Drop the claim.

**Is renaming and lowering season targets the owner's call? Yes.** He has set these numbers himself, and recently: New Year became 12 "as Christmas does" on 12 December 2026 (`1b58b94c`), after PR #350 raised rare and epic targets on purpose. So:
- **PR A:** rest rules and their wording, names unchanged. "Never Miss a Monday" and "Seven Straight" then read a little wrong; that is the argument for the names.
- **Separate commit or PR B:** the two names, the season numbers (New Year 12 to 10, Winter 36 to 24, Halloween 13 to 10, Christmas 12 to 8), marked as a question with the reason in one line.
- Border keys must never change.

## 3. No reward lost: keep

The fault is real and the plan fits the code. Corrections:
1. **The "New" chip** uses the date earned in the last 7 days. Rewards granted quietly on shipping day carry old dates, so they get no moment *and* no chip. Use the day the row was stored (`ProfileBorderUnlock.created_at`), sent as an added optional field.
2. Five popups at most is deliberate and tested. Keep it, with the rest in the toast.
3. Each "seen" save changes the key that lets unlock reads be skipped (comment in `accounts.py`, `profile_unlocks`). Send them together when the popup closes or the app is hidden, plus one per step as a safety net.

## 4. Finish popup: change

Right problem. The copy is not right yet:

| Proposed | Why it fails | Use |
| --- | --- | --- |
| "102.5 kg × 5 · last time 100 kg × 5" | A record beats the **best**, which may be months old. If last time was 85 × 5 and the record set is 80 × 10, it reads as a drop | "102.5 kg × 5 · beat 100 kg × 5", from `strength_best`, already on the device. If missing, leave it out |
| Nothing about scope | A record inside a block or fresh start would read as an all-time one | Add "· best in this block" |
| Only weight and rep records | Cardio and estimated 1RM records have no line | Keep today's text for them |
| "best for your body weight" | Two lines at 320 px, "weight" alone on the second | "best at this body weight" only if it fits, else "best for body weight" |
| "Welcome back. Your first workout in 3 weeks." | "weeks." alone on a second line at 320 px | "Welcome back. First workout in 3 weeks." |

**Room, tried in the running app at 320 × 568 and 390 × 844** by adding the lines to the real popup: one greeting and three lifts fill the small screen, and anything after them is below the fold. Names as long as "Single Arm Cable Lateral Raise" and lines in pounds fit.

**Corrections**
1. At most **three** lift lines, then "and 2 more". Exercises without a record and without "heaviest yet" get no line.
2. "Heaviest yet" needs strictly more than `best_weight_kg`, and a known earlier weight. Never on an exercise's first time, or every line of a first workout says it.
3. Offline: records arrive only after sending, so show greeting and "heaviest yet" at once, and turn that line into the record later instead of adding a second line for the same exercise.
4. A deload or lighter day shows nothing extra. Keep it so.

## 5. Next reward, first look: change

**Four slots stay.** The dashed slots are a decision made ten days ago (`0225e993`) and are in the **pending 1.5.0 notes** ("empty pin slots show as outlines on profiles"). Put the count on the new line under the row: "25 collected · Next: Regular, 43 / 50 workouts". That also solves the lack of room at 320 px.

**Ranking by share gives dead ends.** I replayed the rule every 14 days for the simulated man who lifts three times a week:
- "Hundred Days" was the next reward in 19 of 130 checks, stuck between 76 and 81 of 100, sometimes falling, **never earned**.
- "Twenty Seasons, 47 / 60" stayed for about a year, moving once a month.

**Corrections**
1. Leave out anything that can fall: the `streak` family, anything with a `streak`, and all windows. Leave out month counts unless under three months remain.
2. Rank by the time left at the person's own pace over the last 8 weeks, nearest first. If nothing is under about three months away, show only the count.
3. Finish popup: "2 rewards unlocked", or a next reward **only if this workout moved it and it is at least 80% done**. Not after every workout. The Collection copy refreshes about 1.5 s after the save, so reserve the line or let it arrive with the records.
4. Strength standard row in the finish popup: **drop**. It asks someone's sex, for good, in the middle of a success moment. The line in the Collection is enough.
5. First Steps as first look, and "Next" under an earned level: keep.

## 6. Autumn and seven levels: keep

Nothing in the code speaks against it, and the art fits the set. Autumn does most of the work (longest wait 201 to 105 days); the levels give long-time members a goal. Summer was removed on purpose (`a0717a38`), so mention that Autumn is new and why. Old Guard and Veteran look nearly alike at small sizes: change one ring detail. The owner agrees the names.

## 7. First workout: change

- **1:30 default rest: drop.** PR #425 (`dca3df0a`, 21 November 2026) says the default rest "is **None** for every account, including existing ones, until the user picks a time". The release notes and a test say the same. This is a decision, not an oversight. Keep only the explaining line under the setting, and list 1:30 as a question for the owner.
- **First set is a warm-up: deliberate.** Two tests state it (`workoutSets.test.ts:68`, `:75`). The proposal leaves it and changes only what "Add set" does after a lone warm-up on a new exercise. **Keep**, with the third button "Count as working sets". It must change only ticked sets.
- **"Add high rep set?": deliberate**, including the skip for one workout (`ae270fdc`). Comparing with the person's usual reps refines it. **Keep.**

## 8. One number: change

1. **Logger header:** Sets and Reps stand side by side. If Sets leaves out warm-ups, Reps must too, or a new mismatch appears.
2. **Finish question:** one existing test and native state "X of Y sets ticked". Restate the test and add a parity line.
3. **Block totals: do not cut them.** The technical reference says the planned end is "used only for the Home card's days left"; a block runs until the next one starts. `/api/training-blocks` counts the same way, so cutting only the summary gives **two different numbers for one block**. Fix the heading instead: "23 Nov - today · planned to 20 Dec".
4. Workouts and cardio in the Training header, `friendSession`, the tour text and Zone 2 minutes: keep.

## 9. Exercise list and blocks: keep

The plan fits the code. "Not in this block" is true both for never trained and for trained earlier.

## 10. Repeat: keep

Native calls it **"Repeat workout"**, reads out "Repeat Leg day", carries the name over, and turns into "Open current workout" while one is live. Do the same on the web. `App.tsx startWorkout` has no name parameter, so add one.

## 11. Warning before an edit: change

The harm is real, the plan is heavy: a full award check inside the write, about a third of a second on the heavy account, on **every** edit.
- Send `check_awards` only when the edit lowers something: weight, reps, ticked sets, duration, distance, a removed exercise, or a changed date. Fixing a note or adding a set stays as fast as now.
- A dropped connection between the question and the second save must leave the editor open with the changes.
- Must not collide with the existing 409 for "changed on another device".

## 12. Fair weekly review: keep, one correction

A deload block runs until the next block starts. Without a limit the review would say "Deload week" for every week after it. Show it only when most of the reviewed week lies between the start and `planned_end_date`. The colour rule is shared, so native changes too.

## 13. Search sessions: keep, build last

Useful with a long history, harmless otherwise. It is the only entirely new screen in the list, and exercises already have their own history, so it mainly adds names and notes. I did not measure it.

## 14. Weight goal: change

- The Home toast holds one action, and that is **Undo** (`TodayScreen.tsx:1479`). "Set a range" would remove it exactly when a typing slip announces a goal. Change the words only.
- When a goal is reached, Relay already shows a tip about a maintenance range (`homeTipList.ts:75`), so the second offer is not needed.

---

## What is missing

1. **Records for people who gain weight and get stronger.** The most valuable gap in this category, and rightly put to the owner. Put the question first, not at the end.
2. **Lighter weights after a break.** Change 4 greets someone after three weeks away while the logger still suggests the old weights. Even one line, "3 weeks since you last did this", would help more than the greeting. Needs its own small design.
3. **Telling people about the wider rules.** Long-time members get rewards quietly. One toast after the update, "6 rewards added to your Collection", would use change 3's toast.

## If only some are built

First 3, 1 and 2 (PR A). Then 4, 8, 10, 12 and the two kept parts of 7. Then 5, 6, 9, 11. Last 13 and 14.

## What I ran and did not run

- **Ran:** the holder test with and without stored rows and with the cap; first-open celebrations; both streak rules on seven patterns; the next-reward rule on simulated accounts; today's web build against the patched server; the finish popup copy at 320 and 390 px, by adding the lines to the page.
- **Not run:** native, dark mode, any built version of changes 3 to 14, test suites, the month cap.
- Scripts and screenshots: `/tmp/relay-review/c-challenger-1/`. Worktree and server removed.
