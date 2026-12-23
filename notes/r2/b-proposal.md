# Performance: what I propose to build

Round 2, category B. Base `6b2d36a1`. Frontend paths are under `frontend/src/`, server paths under `backend/app/`, unless written out. I built nearly all of these as a prototype in a throwaway worktree (`/home/user/wt/b-proposer`, uncommitted) and measured them. Scripts and logs: `/tmp/relay-review/b-proposer/`.

**How far to trust the numbers.** Same machine, old and new taking turns. Phone figures are Chromium on `sample-heavy` with the processor slowed 4x, on a machine that was also busy with other work (load about 30). So compare old with new, and don't read the milliseconds as a real phone's. "Range" is lowest to highest.

| # | Change | Who feels it | Before → after | Size | Risk |
| --- | --- | --- | --- | --- | --- |
| 1 | The app never says you are empty before it knows | Everyone who reopens; anyone with poor signal | False "Log your first session" on a slow phone: 9 of 18 reopenings → 0 of 18 | M | Medium |
| 2 | Faster taps in a live workout | Everyone, every set | Add set 527 → 234 ms; tick 564 → 410 | M | Medium |
| 3 | The exercise picker opens at once | Everyone, most workouts | Open 1,147 → 543 ms; per letter 400 → 212 | M | Low |
| 4 | Same rings and dots, no work | Everyone, whenever Home is open | 2,071 → 69 ms of work per 5 s | S-M | Low |
| 5 | An import no longer freezes everyone | All members, during any import | Others wait 2.9 s → 0.15 s | S | Low |
| 6 | Nothing unchanged is downloaded again | Everyone, first opening each day | 338 → 0 KB (heavy), 127 → 0 (regular) | S | Low |
| 7 | Only the exercise that changed is worked out | Cardio; opening an exercise | 428-989 → 7-16 ms; 414 → 29 ms | S | Low |
| 8 | Awards read a long history once | Long histories, every opening | One of two loads gone (est. 0.4-0.5 s server) | M | Medium |
| 9 | Shorter "Checking awards…" | Anyone deleting a workout | 1,244 → 664 ms | S | Low |
| 10 | Small photos for small faces | Anyone with friends | 306 → about 25 KB (est.) | S | Low |
| 11 | Lighter first install and sign-in | New members, new releases | about 480 KB less | S | Low |
| 12 | The phone's own copy shows sooner | Everyone who reopens | Small alone; measured only with 1 | S | Low |
| 13 | A new day or a friend's action doesn't clear your numbers | Everyone, daily; busy server | Server work 3.0 → about 1.75 s (est.) | M | **Highest** |

Two extras of a few lines follow after 13.

**If only five:** 1, 2, 3, 5, 6. **Build 13 last, or not at all**, if you don't want the risk.

---

## 1. The app never says you are empty before it knows

**What a user notices.** Home no longer flashes "Ready when you are / Log your first session" at someone with years of training. With no signal, Home, Training and Body say they couldn't load, with **Try again**, instead of "0 workouts logged" and "Your log is empty". "Start a block" stops blinking.

**One cause or several? (your question)** One change. The flash, "Training days 0" and the false-empty screens share one missing idea: *the app has no way to say "I don't know yet"*. It has one `loading` flag, and an empty list means both "none" and "not loaded". Three things trigger it:

| Seen | Trigger |
| --- | --- |
| Flash on reopening | `App.tsx` end of `refreshData`: when the server says "nothing changed" quickly, `setLoading(false)` runs urgently and overtakes the low-priority `setDashboard`. Home draws with no data for about 1.2-2.2 s |
| "Training days 0" | `App.tsx:1398-1400` marks failed reads as shown |
| "0 workouts logged", "Your log is empty", "Your first check-in will appear here" | `HistoryScreen.tsx:736`, `BodyCompositionScreen.tsx:619`, `TodayScreen.tsx:517, 591` test only for an empty list |

The blinking "Start a block" card has a **different** cause (`TrainingBlocksProvider.tsx:18` sets `loading` on every refresh), but it's a one-line fix on the same screen, so I put it here as its own commit.

**Evidence.** `b-network` 2, `b-browser` 8a and 8c, `a-visual`. Reproduced here, 9 reopenings per account and build:

| | Flash | Home with figures | Layout shift |
| --- | --- | --- | --- |
| heavy | 5/9 → 0/9 | 2,701 (858-4,512) → 1,693 ms (1,258-2,460) | 0.288 → 0.001 |
| regular | 4/9 → 0/9 | 1,983 (857-2,739) → 1,368 ms (761-1,797) | - |

At full speed with a slow link the flash came 0 of 9 times in either build: it needs a slow phone, not a long history as `b-network` thought. The prototype also held change 12, so the time gain belongs to both; the flash fix is this change's.

**Plan.**
1. `homePendingReads.ts` (pure, shared): each read is `waiting`, `shown` or `failed`. A failed read never replaces one already shown. Figures use the placeholder for both waiting and failed.
2. `App.tsx` `refreshData`: end with `startTransition(() => setLoading(false))`. Show the first dashboard answer urgently and later ones in a transition (a ref, set also when the saved copy fills Home). Mark undelivered reads `failed`.
3. `TodayScreen.tsx`: the "first session" words need a dashboard that has answered. If it failed, the Up next card says so with **Try again**. **Never replace the whole of Home:** Start must stay reachable without signal.
4. `HistoryScreen.tsx` and `BodyCompositionScreen.tsx`: take "known / waiting / failed". Waiting shows the loading state, failed shows `LoadProblem` (`SharedProfiles.tsx:149`; move it to its own file). Counts show the placeholder, not 0. Body counts as known when the phone has a saved copy or waiting check-ins.
5. `TrainingBlocksProvider.tsx`: set `loading` only while `known.current` is false.

**Untouched.** Requests, saved copies, and what a truly new account sees (its dashboard answers with zero workouts).

**Judge by.** `flash.mjs`/`opencmp.mjs` (9 rounds, both accounts); a block-every-request run on the three tabs; a new sample account. Tests: "copies arrive after the 304", "workouts fail, then succeed", "blocks refresh keeps the offer".

**Can go wrong.** A new member could see the loading state for longer than now: check the first minute of an account. An offline phone with saved copies must show those copies, never the problem card.

**Mobile.** Already right: Training, Body and Up next each have loading and error states (`SessionsSection.tsx:175-187`, `BodyScreen.tsx:203`, `UpNextCard.tsx:78-97`). No parity gap opens.

---

## 2. Faster taps in a live workout

**What a user notices.** Ticking a set, adding one and tapping a weight answer sooner.

**Evidence.** `b-browser` 2, 3 and 4. Mine, 6 rounds each, 4x (ms until the answer is on screen):

| | heavy: now | this change (and 4) | regular: now | with 2, 3 and 4 |
| --- | --- | --- | --- | --- |
| Add set | 527 (410-656) | 234 (205-651) | 492 (425-992) | 224 (190-429) |
| Tick a set | 564 (433-755) | 410 (341-515) | 506 (394-991) | 373 (321-558) |
| Tap a weight | 323 (274-368) | 189 (125-226) | 346 (313-878) | 213 (147-329) |
| Work after typing a digit | 267 | 90 | 231 | 164 |

The reply to a typed digit itself did not change (152 → 172, ranges overlap). Changes 2 and 4 were in the same build; I did not separate them.

**Plan.** Five independent commits:
1. `activeWorkoutSync.ts:136`: App only reads `conflict`, so keep the old state object unless `conflict` changed.
2. `useLiveMuscleSets.ts`: replace the draft only when what it counts changed (exercise, completed working sets, name, date, session).
3. `WorkoutReactionControl.tsx:66`: give the layout effect its dependencies; it now measures on every render.
4. `workoutDraft.ts`: `readActiveWorkoutDraft` parses the draft on every App render (`App.tsx:930`). Remember the last string and its result. *Not in the prototype.* Callers must not mutate the result: check each.
5. Four `:has()` rules become classes: `body:has(.app-guide[open])` (`appGuide.css`; set from `AppGuide.tsx` while mounted), the pager rule in `FollowNotifications.css`, and two in `homeLayout.css` (`:has(> .pulse-card-header)`; the keyboard-focus pause, set on focus only when `:focus-visible` matches and `data-quiet-focus` is absent).

**The prototype changed the CSS but does not set those classes yet.** The builder must, and must compare Home, Edit Home with a keyboard, the guide and paged notifications by eye.

**Can go wrong.** A class someone forgets on a new card: the header no longer centres. A state skipped that something else reads: search all uses of `status` and `error` from the sync hook before commit 1.

**Judge by.** `live.mjs` on both accounts.

---

## 3. The exercise picker opens at once

**What a user notices.** **Add exercise** opens in half the time, and letters appear as you type.

**Evidence.** `b-browser` 5 (slowest thing in a workout). Mine, on top of 2 and 4:

| | now | with 2 and 4 | with this |
| --- | --- | --- | --- |
| Open, heavy | 1,147 (976-1,323) | 914 (791-1,086) | **543 (465-611)** |
| Per letter, heavy | 400 (288-816) | 288 (200-944) | **212 (128-576)** |
| Open, regular | 1,092 (872-2,741) | not run | **607 (525-1,095)** |

Closing also got faster (894 → 638 ms), but from changes 2 and 4, not this one.

**Plan.** `ExercisePicker.tsx` only. Turn `renderExercise` into a memoised `ExerciseRow` with plain props and stable handlers. Draw the first 16 rows, then the rest 250 ms later in a transition. Read the search through `useDeferredValue`. Filters, order, counts and machines stay as they are.

**Checked.** The finished screen is identical to the pixel (heavy). `ExercisePicker.test.tsx` and `WorkoutCalendar.test.tsx` pass (28 tests).

**Can go wrong.** A fast flick in the first 250 ms ends early; a search or scroll in that time should draw all rows at once. A row that misses a prop looks stale: add a test for choosing, unchoosing, favourite and machine.

**Same file:** experience 5 (filter widths, "Add 2 exercises"). Theirs is small: either first.

---

## 4. Same rings and dots, no work

**What a user notices.** A cooler phone and smoother scrolling. The look stays.

**Evidence.** `b-browser` 1. Home left alone for 5 s, 4x: **2,071-2,142 → 69-86 ms** of main-thread work. Everything paused: 28-222. So nothing needs pausing when hidden.

**Plan.** The loops animate `inset`, `border-width` and `box-shadow`, which restyle the page every frame. Animate only `transform` and `opacity`:
- `pulse.css`, `WorkoutCalendar.tsx` (~500, ~633): the ring's ripple becomes a child element with a fixed mask and a scaled shape inside. The week strip's tile is 48 x 83, so it needs its own vertical scale or the top and bottom look thin.
- The live dot's ripple becomes a `::before` (needs `isolation: isolate`, and `styles.css:6263` adds a fixed shadow to cancel).
- `sharing.css`: the same for the online dot.
- *Not converted yet:* the ripple of a today without a ring (`pulse.css` ~1969). Always draw the ring element, in the default colour.

**Judge by.** `ring.mjs`, and frames side by side at 100, 500, 1,000 and 1,500 ms (`look/ring-cmp.png`: same to my eye apart from a slightly thinner band early on). Reduced motion must stay still.

**Follow-up, not now.** `PARITY.md` line 62 says the native app keeps the ring still because of its cost. That stays true for the app.

---

## 5. An import no longer freezes everyone

**What a user notices.** Others can keep using Relay while someone imports.

**Evidence.** `b-server` 3. Longest wait of *another* member while a file imports (timing lane):

| | now | after | The import itself |
| --- | --- | --- | --- |
| Full speed, 365 days | 1,953-1,977 ms | 143-153 ms | 1.97 → 2.28 s |
| Simulated small server, 90 days | 2,835-2,852 ms | 91-150 ms | 2.86 → 3.12 s |

A year on the small server froze everyone for 7.6 s in Round 1.

**Plan.** `tracker.py`: `import_body_measurement_csv`, `preview_workout_csv`, `import_workout_csv` and `read_workout_csv` are `async def` but do all their work on the server's one loop. Make them plain `def` and read with `file.file.read`. FastAPI then runs them in a worker thread, like the other endpoints.

**Honest limit.** The import still holds the database's one write lock, so others' **saves** wait (up to 8 s). Reads don't. Shortening it means bulk inserts: left out below.

**Judge by.** `importblock.py`; the CSV and import tests pass on the prototype.

---

## 6. Nothing unchanged is downloaded again

**What a user notices.** The first opening of a day uses almost no data and doesn't wait for downloads.

**Evidence.** `b-network` 1. The 14 opening reads, compressed:

| When | heavy | regular |
| --- | --- | --- |
| Next day | 338 → 0 KB | 127 → 0 KB |
| After a restart | 338 → 0 | - |
| Again right after the first opening | 118 → 0 | 13 → 0 |
| After a weigh-in | 338 → 150 | 127 → 86 |

I also found what `b-network` could not: a first reopening downloads again because reading the awards *stores* new unlocks, and that counts as a change.

**Plan.** `read_cache.py` only. The label becomes `W/"<key>-<content>"`. If the key half matches, answer 304 without any work, exactly as today. Otherwise work out the answer, and if the content half matches, still answer 304. Hash the account and address into the content half, so one account's label never matches another's.

**Server cost.** One hash per answer. It saves download, not server work: 7, 8 and 13 do that.

**Compatible.** Labels are opaque to web and mobile. A client that keeps an old label still gets a 304. Optional web line: take the new label from a 304 (`api.ts` ~395-435).

**Tests.** Three in `test_read_cache.py` fail on the prototype. Two use the cache's inner shape. The third, "the query and the account are part of the key", is a **real guard**: the account hash above answers it. Don't loosen it. Conditional-read, sharing and awards tests pass.

---

## 7. Only the exercise that changed is worked out

**What a user notices.** Cardio saves and opening an exercise stop lagging for long histories.

**Evidence.** `b-server` 4. Results are identical to today's in every check:

| | now | after | Checks |
| --- | --- | --- | --- |
| Save cardio, heavy | 428-989 ms | 7-16 | 18, 3 accounts |
| Save cardio, regular | 33-35 | 7-8 | in the above |
| One exercise's records, heavy | 414 (292-622) | 29 (26-63) | up to 14 lifts x 3 accounts |

**Plan.** An exercise's records come from its own sets alone, and saving a strength workout already uses that.
- `create_cardio_session`: `rebuild_personal_records(db, user.id, {exercise.id})`.
- `personal_records()`: pass `exercise_ids` to `replay_workouts` when one exercise or one workout is asked for.
- *Not in the prototype, same idea, prove each first:* cardio calories and metrics (2394, 2487), photo merge and delete (1677, 1763).

**Leave as full rebuilds:** unit switch, weigh-in CSV, imports, archive.

**Overturned.** Limiting a **weigh-in** the same way gains little (heavy median 501 → 478 ms, today's 471 → 350), because a weigh-in reaches most exercises. I leave it out.

**Judge by.** `cardio.py`, `onelift.py`; keep the comparison as a test ("scoped equals full").

---

## 8. Awards read a long history once

**What a user notices.** With long histories, awards and the collection arrive sooner after opening.

**Evidence.** `b-server` 6. One loaded history is shared by two reads, but only if it's under 3 MB. Heavy counts as 10.85 MB, so it's loaded twice and never kept. The limit bites from about 470 workouts.

| | now | after |
| --- | --- | --- |
| Heavy, as counted today | 10.85 MB | 5.08 MB |
| Heavy, each object counted once, equal values shared | - | **1.93 MB** |
| One load | 209-234 ms | 180-208 ms |

So the load itself barely gets faster. My guess of 150 ms was wrong. The gain is that the **second** load goes (collection was 445 ms).

**Plan.** `profile_borders.py`: `BorderHistory.sets` keeps every set only to add up kilos. Replace it with kilos per day, summed in SQL, and drop `set_sources`, which nothing reads. Fetch single sets only for the lifts the standards use. `profile_history_cache.py` `_size`: count each object once; share equal dates and ids. **Don't raise the limit** (a test guards it).

**Checked.** Stats, streaks and badges are identical for 68 account-and-day pairs. Border, badge, history and cache tests pass. *The sharing of equal values is measured, not built into the prototype.*

**Can go wrong: this one touches earned rewards.** Adding kilos in another order can change the last digit, and `sync_unlock_dates` deletes an unlock that no longer qualifies. `is_unlocked` allows 1e-9, which may be too tight for millions of kilos. Round the total to a gram before comparing, and test a holder exactly on a target.

**Same file:** features 2 and 6 (`profile_borders.py`). Build after features 2.

---

## 9. Shorter "Checking awards…"

**Evidence.** `b-server` 7. Heavy 1,244 → **664 ms**, regular 56 → 48, edge 47 → 39. Same answers. The prototype also held 8.

**Plan.** `border_impact.py` `records_without`: use `replay_workouts(exercise_ids=…)` plus a set of sample workout ids, instead of loading whole workouts. The dialog stays as it is.

**Leave out.** Showing the delete button before the answer: the warning exists to be read first.

**Same file:** features 11 uses this check for edits, so build this first. It makes theirs cheaper.

---

## 10. Small photos for small faces

**What a user notices.** Opening an exercise uses far less data on a phone.

**Evidence.** `b-network` 3: 306 KB of friends' photos drawn at 36 px (heavy), 142 KB (regular). The 192 px copy is 2-3 KB instead of about 28. My estimate: about 25 and 10 KB. *Not built.*

**Plan.** `ProfileAvatar.tsx:16-34` assumes 4.5rem unless told otherwise. Pass the drawn size in `LiftComparison.tsx` (145-522; 36 and 20 px), `FollowNotifications.tsx:77` (32), `FriendQrCode.tsx:158` (40), `WorkoutReactionPeople.tsx:100` and `WorkoutComments.tsx`. Animated photos must stay animated.

**Judge by.** Bytes per screen, and the photos at 3x by eye.

---

## 11. Lighter first install and sign-in

**Evidence.** `b-network` 4 and 12.

| File | now | after |
| --- | --- | --- |
| 512 px and maskable launcher icons, in the offline set | 370 KB | 0 (the system still fetches them to install) |
| `relay-logo.png`, on sign-in | 81 KB | 10.6 KB as WebP |
| Import source logos (Hevy, Strong) | 42 KB | 2-4 KB at 120 px (est.) |

**Plan.** `vite.config.ts`: `includeManifestIcons: false`, keeping `icon-192.png` in the offline set. A WebP logo in `AuthBrand.tsx`. `workoutCard.ts` insists on `image/png` for the share card: allow WebP there and check an exported card, or leave it on the PNG and out of the offline set. *The logo was compared by eye at 432 px: no difference I could see. The build was not made.*

**Don't** reduce the icons' colours: visible bands.

---

## 12. The phone's own copy shows sooner

**Evidence.** `b-browser` 7. Home waits for all copies, and the check-ins copy waits behind a lock held by another read.

**Plan.** `bodyMeasurementStore.ts`: `savedBodyMeasurements()` reads the waiting changes first, then the copy, without the lock. `api.ts` `savedStartupData` uses it. `offlineStore.ts` `ownRecord` fetches the device key at the same time as the record.

**Expected.** Modest. Without slowing, copies were ready at 179 instead of 197 ms and Home at 218 instead of 255 (ranges overlap). At 4x it was only measured together with 1. **Measure it alone after 1, and drop it if it doesn't show.**

**Can go wrong.** A check-in missing or doubled while a sync ends: reading waiting changes first avoids it. Test it.

---

## 13. A new day or a friend's action doesn't clear your numbers

**What a user notices.** Mostly people opening at the same time on the small server.

**Evidence.** `b-server` 1, 2 and 8. Today one counter for the account, one for social actions and the date decide every read. I traced which reads need them:

| Read | Uses today's date | Reads social tables |
| --- | --- | --- |
| Records, baselines, exercises, check-ins, blocks | no | no |
| Snapshot | no | yes |
| Library, cardio, dashboard | yes | no |
| Unlocks, collection | yes | yes |

Next-day server work, heavy: 3,047 → about 1,750 ms, or about 1,250 with 8. Regular: 437 → 300-350. **Worked out, not measured.**

**Plan.** `conditional_read(..., scope=PRIVATE_TRAINING)` for the first row only. Its key leaves out the date and the social counter. Reactions, comments and stored unlocks move their own counter, which those reads ignore. **Any new read keeps the full key unless someone opts in.**

**Can go wrong.** A read that later starts using the date or a friend's data would show **old numbers**. Two guards, required: a test that makes `date.today()` fail inside these reads, and a test that lists the tables each one touches. Without both, don't build it.

**After 6** (same file).

---

## Extras (a few lines each)

- **Friends' calendars redraw less.** `SharedProfiles.tsx:1175` makes a new colour object on every render, so 189 of 252 month redraws are wasted (`b-browser` 10). Wrap it in `useMemo`. Fits in 10.
- **Honest byte counts.** `measure/web/phone.mjs:15, 118` ignores all certificate errors, so Chromium keeps no cache and first visits read 2,913 instead of 2,158 KB. Trust just the test certificate's key, as in `/tmp/relay-review/b-network/journeys.mjs:112-125`. Tooling only, own PR, **before** the final measurements.

---

## Your question: which server option wins?

| Option | Verdict |
| --- | --- |
| (a) Clear less | Biggest saving, and the biggest risk of stale numbers. Only for the plainest reads: change 13 |
| (b) Share one loaded history | Already exists; broken by size for long histories. Change 8 repairs it |
| (c) Compact history | Yes, as the way to get (b) |
| (d) Store summaries per workout | No: every edit, import, undo, merge and unit switch must keep them right. Stale awards are worse than slow ones |
| (e) Baselines in SQL | Not tried. The rules live in Python and are shared with records; two versions could disagree |

**Least risk for the gain: 7, 6, 8, then 13.**

---

## Building in parallel

| Lane | In order | Files |
| --- | --- | --- |
| A | 1, then 12 | `App.tsx`, `homePendingReads.ts`, `TodayScreen.tsx`, `HistoryScreen.tsx`, `BodyCompositionScreen.tsx`, `TrainingBlocksProvider.tsx`; then `api.ts`, `offlineStore.ts`, `bodyMeasurementStore.ts` |
| B | 2 | `activeWorkoutSync.ts`, `useLiveMuscleSets.ts`, `workoutDraft.ts`, `WorkoutReactionControl.tsx`, `appGuide.css`, `FollowNotifications.*`, `homeLayout.css` |
| C | 3 | `ExercisePicker.tsx` |
| D | 4 | `pulse.css`, `sharing.css`, `WorkoutCalendar.tsx` |
| E | 5, then 7 | `tracker.py`, in separate functions |
| F | 6, then 13 | `read_cache.py`; 13 also adds to calls in `tracker.py` |
| G | 9, then 8 | `border_impact.py`; `profile_borders.py`, `profile_history_cache.py` |
| H | 10, 11 | `ProfileAvatar.tsx` and its users; `vite.config.ts`, `public/`, `AuthBrand.tsx` |

**With the other proposals**

| Mine | Theirs | Order |
| --- | --- | --- |
| 1 | Experience 9 (loading outlines), 3 (Back) | Theirs 3, mine, theirs 9 |
| 1 | Features 1, 8, 10, 13, 14 on the same screens | Mine first: small lines, wide effect |
| 2 | Experience 6 (`homeLayout.css`), 5 (`FollowNotifications.*`) | Either; second one rebases |
| 3 | Experience 5 | Either |
| 4 | Experience 1, 2, 4 (`pulse.css`, other rules) | Any |
| 8 | Features 2, 6 | Features 2 first |
| 9 | Features 11 | Mine first |

I don't propose splitting `App.tsx` or `WorkoutLoggerScreen.tsx`, so their order is free. `frontend/release.json` and `docs/RELEASE-NOTES.md` belong to one person. No plan needs a database change.

---

## Leave out

| Finding | Why |
| --- | --- |
| A release downloads 530 KB again | Vite 6.4.6 has no setting for stable file names across a release. It needs a custom plugin or a major upgrade |
| Shorter friends list | `b-network` says both apps use only the workout's id. **Not so:** mobile shows it while a workout opens (`mobile/src/features/social/socialQueries.ts:570-573`). Removing it breaks installed apps |
| Weigh-in outside the write lock; bulk import inserts | Real, but they change how data is saved. Inserts are 1.8 of about 2.2 s of an import: the next step if saves are seen waiting |
| Finish takes 1.1-1.5 s | Features 4 rebuilds that popup. Measure after it |
| Tab switches redraw both screens | No small safe fix found |
| First open: figures change late (`b-browser` 8b) | Real, but I have no tested plan. Look again after 1 |
| "What's new" pictures (677 KB) | Published media; seen once per release |
| Friends' photos offline; profiles read again; release check each minute | Small, or a privacy decision |
| 30 s of start-up on a release; sign-in hashing | Rare; the second is security on purpose |
| Code and styles Home doesn't need | A wide change with a small felt gain |

---

## What I ran and what I did not

- **Ran:** all "before → after" numbers above unless marked estimate; changed and related tests only. All 371 server tests for awards, records, cardio and imports pass, plus the cache tests apart from the three named in 6.
- **Not run:** real iPhones or Android phones, Safari, the native app, the full test suites, and anything marked "not built".
- **Partly mixed:** 1 with 12, 2 with 4, and 9 with 8 were measured in one build. Measure each alone when building.
- **A false lead:** once, a tap on Home opened Edit Home. My script had lifted the finger late on the busy machine. The shipped app did not do it in six direct tries.
