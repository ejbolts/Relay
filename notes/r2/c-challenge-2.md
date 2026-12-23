# Challenge 2: features and engagement, seen from performance and experience

By c-challenger-2. Base `6b2d36a1`. I did not write the proposal. Paths are under `frontend/src/` and `backend/app/` unless given in full. I read `c-challenge-1.md` before writing the verdicts; where we differ I say so.

**In short.** Home and a normal save of a new workout get no real extra work from this list. I did not measure the download; the additions are text, small functions and some drawings. The trouble is in four places:

1. **The finish popup gets too long and part of it comes late.** Worst case at 320 x 568: 282 px below the fold, including the third record and both rewards.
2. **Change 11 would add about 225 ms of processor time to every edit** on the heavy account when no border is worn. With a gate it costs nothing for most edits.
3. **Change 3 as written clears the server's kept answers once per reward shown.** I ran it: one "seen" save made the next Collection read go from 20 ms to 1,488 ms.
4. **Rewards would speak in nine places.** Three is enough.

And one find that makes change 4 better and quicker: **the logger already knows the records, and what each one beat, before Finish is tapped.** The popup does not have to wait for the server.

| # | Change | Verdict | What a builder must do differently |
| --- | --- | --- | --- |
| 1 | Weekly streak | **Keep, small change** | Send `this_week`. Let the text wrap at large text sizes. Say it in two places only |
| 2 | Rewards that allow rest | **Keep** | Build on category B's rewrite of `profile_borders.py` |
| 3 | No reward lost | **Change** | One "seen" save when the popup closes, not one per reward. Ask for rewards while the finish popup is open. Drop the "New" chip |
| 4 | Finish popup | **Change** | Take records from the logger at once. Three lift lines, not four |
| 5 | Next reward, first look | **Split** | Keep the profile and Collection parts. In the finish popup drop "2 rewards unlocked" and the strength standard row |
| 6 | Autumn, seven levels | **Keep** | Know the one-off cost: about 0.9 s of processor time on the heaviest account |
| 7 | First workout | **Keep**, without the 1:30 default | After sign-up and experience fixes |
| 8 | One number | **Keep** | Nothing from my side; fits at 320 px |
| 9 | Exercise list and blocks | **Keep** | none |
| 10 | Repeat | **Keep** | none |
| 11 | Warn before an edit | **Change** | Ask only when the edit makes something smaller; reuse the history read that is already there. Drop the weigh-in half |
| 12 | Fair weekly review | **Keep, cut one line** | No streak in its header |
| 13 | Search sessions | **Keep, change** | Not a fourth header icon: it breaks the header at 350 px and narrower. Leave out set notes |
| 14 | Weight goal | **Keep**, words only | Keep Undo, as challenge 1 says |

---

## The finish popup: worst and best case

I put the proposed lines into the real popup in the running app and measured it.

| Case | Words | 390 x 844 | 320 x 568 | 390, text at 200% |
| --- | --- | --- | --- | --- |
| Today, 3 PRs | 76 | 475 px, all visible | 36 px hidden | 290 px hidden |
| **Proposed worst:** welcome back, 3 PRs, 2 rewards, strength standard, machine step | **102** | 689 px, all visible | **282 px hidden** | **786 px hidden, one record visible** |
| **My cut:** 3 PRs, one step | 79 | 517 px, all visible | 93 px hidden | 396 px hidden |
| Proposed best: no record, next reward bar | - | 350 px | all visible | all visible |
| First workout, First Steps | - | 365 px | all visible | 27 px hidden |

Pictures: `/tmp/relay-review/c-ch2/s1.png` (390), `s2.png` (320), `s3.png` (200%).

**Can a tired person read it in two seconds?** The best case, yes. The worst case, no: seven different things in five styles. A PR, "heaviest yet", "rewards unlocked", "welcome back" and "choose your strength standard" all ask for the first look.

**The worst case in the task can't happen exactly.** A first workout can't set a record. The real worst case is a new person's **second** workout (records, First PR and a second reward, strength standard row) or a return after a break.

### Rule for what may appear (replaces the popup parts of 4 and 5)

1. Title and the three tiles, as today.
2. **One** short greeting at most: "Your first workout" or "Welcome back". One line at 320 px. No second sentence. The proposed "Welcome back. Your first workout in 3 weeks." leaves "weeks." alone on its own line at 390 px.
3. **At most three** lift lines, records first, then "and 2 more".
4. **At most one** more row, in this order: Compare machines, Set rep range, next reward. The first that applies.
5. Nothing that comes from a later server answer may add a row.

If there are records, the next reward is not shown. The record is the news.

### Records can be there at once

Today the popup opens and the records come later, so the sheet grows. Measured on the unchanged app with the browser's processor slowed 4 times:

| Milliseconds after tapping Finish | Popup | Records | Collection answered |
| --- | --- | --- | --- |
| Regular account | 1,919 | 2,595 | 4,595 |
| Heavy account | 1,491 | 2,352 | 5,292 |
| Regular, simulated small server | 3,346 | 4,007 | 6,494 |
| Heavy, simulated small server | 4,888 | **8,785** | (an earlier read) |

The machine was busy (load 25-40), and each row is one run, so compare within a row only.

- **The proposal says "bring the reward line in with the records, once". That can't be done** without holding the records back 2 seconds or more: the Collection is only asked for 1.5 s after all other reads have answered (`SAVED_PREFETCH_DELAY_MS`).
- **The logger already has the records.** `WorkoutLoggerScreen.tsx:987` keeps `prBadges` current while you train, and `draftPrDetail` (`workoutPr.ts:547`) already works out the set that was beaten, its date and whether it is a block or all-time best. Hand these to `buildFinishSummary` on save.
- When the server's records arrive, replace lines only where they differ. If the older history has not loaded, wait for the server as today.
- This also works offline, and solves challenge 1's points about "last time" (say "beat 100 kg × 5") and "in this block".
- **Not tested:** how often phone and server disagree. Machine adjustment is not among the inputs of the phone's calculation, so test that case. The server is right when they differ.

---

## Change by change

### 1. Weekly streak: keep, small change

**Cost: confirmed small.** Home needs no new query; `dashboard()` already loads all workout and cardio dates. On the heavy account (1,652 workouts, 377 cardio) the rule takes 1.2 ms in a read that costs about 265 ms. The profile's extra date read takes 0.4 ms.

**Corrections**
1. The answer can't tell "trained this week" from "last trained last week": `weeks_off` is 0 for both. So the phone can't know whether a workout still waiting to send adds a week. Add `this_week: true/false`. Challenge 1 found the same.
2. `ConsistencyStats` shows "0" until Home's data has loaded. The new line must be empty until then, never "0 weeks".
3. The two-line header fits at 320, 390 and 440 px (33 px high). **At 200% text with `nowrap` it runs 16 px past the card and 65 px over the calendar button.** Allow a break at the "·" (then 122 px high, inside the card). Do not use `nowrap` on the counts.
4. Show it on Home and the profile only. Not in the weekly review (see 12).

I agree with challenge 1's cap on pauses. It costs the server nothing.

### 2. Rewards that allow rest: keep

**Cost.** Ordinary read on the heavy account: 26 ms before, 30 ms after, with change 6 included. History loading is the large part (170-350 ms) and does not change.

**Collision.** Category B is rewriting `load_border_history` and `compute_border_stats` in the same file. The proposer's patch still applied to B's working copy when I checked, but `BorderHistory.sets` is renamed there. **B first, then 2, then 6.** If challenge 1's "date it by the old rule" is built, the old rule must run only when a row is missing, not on every read.

### 3. No reward lost: change

**One save per reward is not "tiny".** Any save to the account's reward rows clears its kept answers on the server. Tried on the running server, heavy account:

| Read | Before | After one "seen" save |
| --- | --- | --- |
| Personal records | 36 ms | 233 ms |
| Collection | 20 ms | 1,488 ms |

(One run on a busy machine. The step is the point, not the exact figure.) Five rewards would do that up to five times, just after the slowest moment in the app.

**Corrections**
1. Keep the list of rewards already shown **on the phone**, per account. Send it **once**: when the popup closes, or when the app is hidden. If it was never sent, send it at the next opening and leave those rewards out of the queue. This gives the same promise. Challenge 1 suggests one save per step as a safety net; the list on the phone does that without the cost.
2. Do **not** solve it by telling the server's cache to ignore `celebrated_at`. The unlock read depends on that change (comment at `accounts.py:827`).
3. **Fetch earlier.** Rewards are only asked for after you tap Done, so the reward comes 1.8-2.3 s later, and 13.3 s later on the heavy account with the simulated small server. In `UnlockCelebrations`, split "may ask" from "may show": ask while the finish popup is open, after the save has answered, and show after Done.
4. **Drop the "New" chip.** The popup, the toast and the profile count already say it. If it stays, use the day the row was stored, as challenge 1 says.
5. Toast "4 more rewards in your Collection": keep.

The cheaper Aurora effect: keep.

### 4. Finish popup wording: change

The clearest gain in the category. "102.5 kg × 5" fits on one line at 320 and 390 px, where today's text takes two.

**Corrections** beyond the rule above
1. "Heaviest yet" only when **all** of these hold: no record on that exercise; an earlier weight is known; older history has loaded, or there is none; same machine as before; machine adjustment is off. The logger's `best_weight_kg` covers only what is **older** than the loaded window, so compare with the loaded workouts too. Otherwise it will be wrong.
2. If anything still uses "last time", look only at sessions inside the loaded window. The list can also hold a single old day that someone opened, so a session from 2022 could be called "last time".
3. "Your first workout" and "Welcome back" need the same care about failed loads. The proposal says so for the first; the second needs it too.

### 5. Next reward, first look: split

**Keep:** the count and one next line on your own profile; First Steps as the first look; "Next: ..." under an earned level; the strength standard line in the Collection.

**Drop from the finish popup:**
- **"2 rewards unlocked".** It comes 2 to 3 seconds after the records, moves the sheet, and is said again at once by the reward popup after Done. The numbers can also disagree: the reward popup groups levels and looks at the last 30 days; the proposal compares two copies of the Collection, and the older copy can be missing or from another device.
- **The strength standard row.** It asks for a permanent choice about your sex in a moment of success, in the workouts where the popup is already fullest. Challenge 1 says the same.

**Change: the next reward bar.** Only when there is no record and no other row. Work it out on the phone, before the popup opens, from the kept Collection copy **plus this workout**: one more workout, its hours, its tonnes. Leave out every other measure. No copy: show nothing. Never wait for the server. So it works offline, does not jump, and does not depend on category B's award reads.

I agree with challenge 1 on when: only if this workout moved it and it is at least 80% done. On the sample data `sample-regular` (Regular, 43 / 50) would see it; `sample-heavy` has nothing close, and gets no line, which is right.

**Four slots or one:** challenge 1 is right that the dashed slots are in the pending notes. The count belongs on the new line, not on the button.

### 6. Autumn and seven levels: keep

**One-off cost, measured with the proposer's patch.** The first read after shipping has to find the date for each reward already reached. Heavy account: 934 ms of processor time once, for nine new rewards, on top of the usual read; then 30 ms. Regular account: 7 ms. On a quarter-core server I would expect 3-4 s once (calculated, not run). It happens on the reward check after opening, not on Home. Acceptable. Do not add a migration that does it for everyone at once.

### 7. First workout: keep, without the 1:30 default

No cost to speed. Challenge 1's evidence that "None" was decided on purpose is enough to leave the default alone.

Order: the open sign-up branch edits `accounts.py`, and the experience fixes edit `workoutSets.ts` and `WorkoutLoggerScreen.tsx`. Both go first. The third dialog button must be stacked, as the proposal says.

### 8. One number: keep

"1,652 workouts · 214 cardio logged" fits on one line in the Training header at 320 px. At 200% text it is cut to "1,652 wor...", as any long line there is today. That is the experience category's header to fix.

### 9. Exercise list and blocks: keep

The chip sits in a row that already scrolls sideways, so it adds no height.

### 10. Repeat: keep

No server work and no new row at 390 px, provided Repeat and Resume never show together, as planned. With both, five buttons need two rows at 390 px and three at 320 px (measured).

### 11. Warning before an edit: change

**Measured, processor time, heavy account, edits rolled back:**

| | Edit today | Extra for the check | Extra if it reuses the history already read |
| --- | --- | --- | --- |
| No border worn | 138 ms | 203 + 21 ms | not possible |
| Border worn | 366 ms | 331 + 22 ms | **22 ms** |

Regular account: 24-38 ms today, about 20 ms extra. All of it happens while other saves wait.

The proposal does not mention that `reconcile_profile_awards` (`profile_badges.py:625`) **already reads the whole history inside every save when a border is worn or a badge pinned**. Reuse that one.

**Its fallback is not safe.** "Check only when stored dates show this workout unlocked something" misses real losses: a total or a count can drop below its target because of any workout.

**Exact correction**
1. New pure shared function, for example `editCanCostAwards(before, after)`. True only if something got **smaller or went away**: a set removed, unticked, lighter, with fewer reps or turned into a warm-up; an exercise removed; cardio distance or time; duration; or a changed date or start time. False for notes, names, photos and added sets.
2. Send `check_awards=true` only then. Most edits cost nothing extra.
3. The server loads the history **once** and gives it to both the check and `reconcile_profile_awards`. Compare stored rewards with what still holds. If something would go: roll back, 409 `awards_at_stake`.
4. Never call `sync_unlock_dates` here: it commits.
5. **Drop the weigh-in half.** After change 2, one weigh-in rarely decides a reward, and weigh-in saves are already among the slow ones (0.5-0.7 s on the heavy account, `b-server.md`).
6. Known gap to write in the PR: making an **early** set heavier can take away later records, and this would not ask.

If time is short, build this one last. It is rare. B's work on `border_impact.py` and the save path must land first.

### 12. Fair weekly review: keep, cut one line

Grey instead of red, and the deload line: yes. Leave out "9-week streak" beside the dates. Home shows it on the screen underneath.

### 13. Search sessions: keep, change

**On the phone or the server?** The server. The phone holds about three months of workouts.

**Cost, plain text search in the database, 1,652 workouts, processor time:**

| | Common word | Nothing found |
| --- | --- | --- |
| Workout name and notes, exercise names and notes | 0.3-2 ms | 15-23 ms |
| The same plus notes on single sets | - | 67-106 ms |
| Regular account | - | 3 ms or less |

So: leave out set notes, ask after a 250-300 ms pause, cancel the earlier request. Opening an old result loads only that one day, so it is cheap.

**Place.** A fourth header icon pushes the icons onto their own row at **350 px and narrower**: the header grows from 77 to 133 px, on a screen where no past session is visible at 390 x 844 as it is. From 360 px it fits. **Put it beside "This week", at the head of the session list**, or beside the calendar's filter button. Then it costs no height and sits by the thing it searches. I did not draw that version.

### 14. Weight goal: keep, words only

No cost. Agree with challenge 1: the toast's one action must stay Undo.

---

## Too many ways to hear about a reward

If all is built, rewards speak in: the finish popup line, the reward popup, the "4 more" toast, the "New" chip, the profile count, the profile's next line, the Collection's next line, the weekly review's earned list and the strength standard row. That is nine.

| Job | One place |
| --- | --- |
| The moment | Reward popup (and its toast) |
| Where they live | Profile line and Collection |
| Looking back | Weekly review, as today |

The finish popup is about **the workout**: records, and the next reward only when it would otherwise have nothing to say. Streaks stay out of it.

---

## Files that will be fought over

`r2/a-proposal.md` and `r2/b-proposal.md` had not appeared when I finished. This comes from B's and the sign-up branch's working copies and from the round 1 reports; A had no edits to look at.

| File | Who | Order |
| --- | --- | --- |
| `profile_borders.py` | B (rewriting history loading), C 2 and 6 | B, 2, 6 |
| `border_impact.py`, `tracker.py` saves | B, C 11 | B, 11 |
| `App.tsx` | B, experience, C 3, 4, 5, 10, 11 | small commits; 11 last |
| `WorkoutLoggerScreen.tsx`, `workoutSets.ts` | experience (data faults), C 4, 7, 8 | experience, 7, 8, 4 |
| `FinishedWorkoutPopup.tsx`, `finishedWorkout.css` | experience (look, Back, closing), C 4, 5 | **one builder for 4 and 5** |
| `HistoryScreen.tsx`, `HistoryWorkoutCard.tsx` | experience, C 8, 10, 13 | experience, 8, 10, 13 |
| `homeLayout.css`, `pulse.css` | B's copy has edits, C 1 | check before 1 |
| `ExercisePicker.tsx` | B's copy has large edits; C does not need it | keep out |
| `accounts.py`, `types.ts`, `api.ts` | sign-up branch, C 1, 3, 7, 11 | sign-up first |
| `release.json`, `RELEASE-NOTES.md`, `PARITY.md` | everyone | one person at the end |

## If only some are built

3, 4, 1, 2, 6, 8, 12, 7. Then the kept parts of 5, 9, 10, 14. Last 13 and 11.

## What I ran and did not run

- **Ran:** the finish moment on the unchanged app, two accounts, with and without a simulated small server (**one run each**: my script's repeat run timed out in all four cases while waiting for the first set of a second workout; I did not find out why, so there is no spread for these times); the popup cases as drawn text in the real popup; the week card and Training header at 320, 390, 440 px and 390 at 200%, header also at 330-375 px; processor time of edits and of the check; reward reads with and without the proposer's rules; search in the database; what a "seen" save does to kept answers.
- **From the code only:** order of reads after a save; that the logger's record details can feed the popup; the reward popup's grouping; that `sync_unlock_dates` commits.
- **Not run:** any built version of a change, dark mode, a real phone, native, test suites. Popup texts were tried in English and kg.
- All timing on a busy shared machine. Processor times are steadier than waiting times, but not exact.
- Scripts, logs and pictures: `/tmp/relay-review/c-ch2/`. My server is stopped and my worktree and branch are removed.
