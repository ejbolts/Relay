# B-browser: where a phone still waits or judders in the web app

Round 1, facts only. Code read and built from `/home/user/relay-base` at `6b2d36a1` (develop after PR #675). File references are under `frontend/src` unless a path is given.

## Short answer

- A slow phone is **busy while nobody touches it**. Looping CSS animations keep the main thread 54-59% busy on Home and Training, and 71-76% on the live-workout screen (4x slower CPU). Social and Body are idle, as they should be. Everything a person does on those screens competes with that work.
- **Every action in a live workout redraws the whole app 4 to 8 times**, including Home hidden behind the sheet, and a single tick makes the browser restyle about 2,900 elements. Ticking a set takes about 0.3-0.4 s, starting a workout 0.5-0.6 s, the exercise picker 0.75-0.9 s, finishing 1.1-1.5 s (4x slower CPU).
- **Opening the app is not faster the second time**: Home's figures appear at about 1.5-1.7 s warm against 1.4-1.8 s cold. At 6x slowdown the returning open is the slower one (2.6 s against 2.1 s).
- **"Training days 0" is real and reproduced**: it appears whenever the workouts request fails on a first open, and stays until a retry succeeds (finding 8a).
- For people without a training block, a card on Home **disappears and returns at every data refresh**, moving the page twice (finding 8c).
- Sub-screens, history, the exercise list, scrolling and memory are in good shape.

## Method, so it can be repeated

- Production build served on loopback by `tools/serve.sh` with the sample data (`sample-regular`: 43 workouts; `sample-heavy`: 1,652; `sample-edge`: a live workout). Chromium headless, 390x844 at 3x, touch, Android user agent. CPU slowed through DevTools: 4x, and 6x where stated.
- Bench: `python3 /home/user/Relay/measure/server/lock.py node /tmp/relay-review/b-browser/bench.mjs --port 8121 --account sample-heavy --runs 5 [--cpu 6] [--only open,tabs,screens,workout,finish,scroll,idle,memory] [--keep-live]`. One JSON line per metric: median, min, max, n. The header of the file explains every suffix. It puts prompts and any left-over live workout away first and deletes the workouts it finishes.
- A full run with every section takes much longer than a few minutes (roughly 20). `--only open,tabs` or `--only workout` takes 4 to 5 minutes with 5 runs; use `--only` for before/after comparisons, or fewer `--runs`.
- **`env.fixed-work`** times a fixed sum at the start and end of every run. At 4x it was 626-1,020 ms in the runs below, with medians of 666-813; at 6x, medians of 1,092-1,111. Compare two builds only when their medians agree within a few percent.
- *ready* is from the finger lifting to the frame that first shows the finished screen. *INP* is the browser's own input-to-next-paint. *Long tasks* are main-thread tasks over 50 ms until the page is quiet. Times are milliseconds unless stated. Cells are median (min-max); n is 5 unless shown.
- Attribution (which code) used an unminified profiling build of the same source on another port, with a React commit log and browser traces. Those runs shared busy cores, so **their times are inflated and only their counts are used**, unless marked "timing lane".

Limits: this is a desktop CPU slowed down, with software drawing instead of a phone's graphics chip. Script, style and layout costs carry over; the cost of painting, blur (`backdrop-filter`) and frame rate on a real phone was **not** measured. The machine was heavily shared (load 6-38), which widens the ranges.

## Measurements

### Opening
| Metric | regular 4x | heavy 4x | edge 4x | heavy 6x |
|---|---|---|---|---|
| Cold: first paint (splash) | 324 (280-344) | 200 (152-240) | 280 (208-308) | 344 (300-444) |
| Cold: Home with real data | 1785 (1595-2291) | 1381 (1073-1853) | 1221 (1084-1755) | 2131 (1566-3023) |
| Cold: last visible change on Home | 5393 (4977-6170) | 4737 (4282-5696) | 4222 (3309-7280) | 6497 (6116-7592) |
| Cold: main thread quiet | 6118 (5489-7559) | 5411 (4630-6290) | 6194 (4140-11777) | 10903 (8368-12975) |
| Cold: long tasks, total | 2697 (2549-3855) | 2286 (1684-2825) | 2066 (1587-3353) | 3712 (3586-4090) |
| Cold: longest task | 573 (503-1165) | 560 (171-673) | 437 (230-761) | 435 (400-667) |
| Cold: layout shift (score) | 0.096 (0.096-0.096) | 0.066 (0.002-0.066) | 0.219 (0.119-0.351) | 0.066 (0.002-0.066) |
| Cold: API requests (count) | 39 (38-40) | 38 (38-38) | 40 (39-40) | 38 (37-38) |
| Warm: first paint | 304 (200-324) | 220 (208-356) | 252 (236-328) | 356 (320-428) |
| Warm: Home with real data | 1670 (1367-2186) | 1497 (1448-2017) | 1510 (1266-2117) | 2618 (2423-2932) |
| Warm: main thread quiet | 3630 (2958-5328) | 3107 (2738-3950) | 4149 (3621-4958) | 6403 (5155-9526) |
| Warm: long tasks, total | 1460 (1082-1599) | 955 (746-1637) | 1649 (1148-2130) | 2823 (2143-3007) |
| Warm: layout shift (score) | 0 (0-0) | 0 (0-0) | 0.132 (0-0.172) | 0 (0-0) |
| Warm: API requests (count) | 36 (36-37) | 35 (35-36) | 37 (37-38) | 36 (35-36) |
| Return after 3 s hidden: long tasks | 61 (0-132) | 56 (0-80) | 51 (0-62) | 153 (0-352) |
| Return after 3 s hidden: API requests (count) | 9 (9-9) | 9 (9-9) | 9 (9-9) | 9 (9-9) |

### Switching tabs
| Metric | regular 4x | heavy 4x | edge 4x | heavy 6x |
|---|---|---|---|---|
| Training, first: ready | 292 (270-301) n3 | 257 (226-323) n3 | 245 (240-258) n3 | 622 (472-750) n3 |
| Social, first: ready | 331 (267-424) n3 | 270 (215-271) n3 | 290 (240-347) n3 | 582 (294-758) n3 |
| Body, first: ready | 367 (292-605) n3 | 366 (341-445) n3 | 427 (333-609) n3 | 702 (677-723) n3 |
| Home, first: ready | 186 (146-198) n3 | 219 (180-310) n3 | 254 (221-293) n3 | 362 (348-405) n3 |
| Training, repeat: ready | 207 (164-274) | 202 (168-247) | 252 (232-553) | 336 (289-486) |
| Social, repeat: ready | 209 (196-282) | 205 (189-240) | 204 (173-290) | 387 (292-518) |
| Body, repeat: ready | 213 (188-241) | 139 (117-169) | 238 (207-724) | 250 (238-350) |
| Home, repeat: ready | 165 (151-221) | 216 (179-239) | 240 (196-309) | 334 (179-373) |
| Training, repeat: worst frame gap | 167 (117-183) | 150 (100-200) | 133 (117-367) | 250 (217-383) |
| Social, repeat: worst frame gap | 133 (117-200) | 133 (133-133) | 133 (117-150) | 283 (200-400) |
| Body, repeat: worst frame gap | 167 (133-183) | 100 (83-133) | 150 (117-467) | 200 (167-267) |
| Home, repeat: worst frame gap | 133 (133-200) | 167 (117-200) | 150 (100-183) | 250 (150-300) |

No layout shift on any tab switch.

### Live workout
| Metric | regular 4x | heavy 4x | regular 6x |
|---|---|---|---|
| Start workout: ready | 476 (448-598) | 581 (395-923) | 905 (669-1253) n4 |
| Start workout: long tasks | 545 (492-929) | 698 (522-1741) | 1553 (757-2283) |
| Tick a set: ready | 307 (212-445) n10 | 355 (256-671) n10 | 709 (286-1058) n8 |
| Tick a set: INP | 340 (248-440) n10 | 388 (288-720) n10 | 748 (336-1128) n8 |
| Add set: ready | 359 (283-421) | 346 (291-652) | 697 (521-795) n4 |
| Add set: long tasks | 587 (159-713) | 733 (418-1432) | 1644 (1208-2298) n4 |
| Open the weight field: ready | 238 (178-440) | 304 (181-412) | 636 (511-789) n4 |
| Type a digit: INP | 128 (80-536) n10 | 104 (72-144) n10 | 248 (112-728) n8 |
| Exercise picker open: ready | 753 (614-994) | 900 (749-1219) | 1765 (1646-2940) n4 |
| Exercise picker open: long tasks | 867 (699-1327) | 1143 (960-1469) | 3387 (2504-4427) n4 |
| Type a letter in the picker: INP | 344 (248-696) n15 | 352 (240-616) n15 | 524 (312-872) n12 |
| Exercise picker close: ready | 775 (609-833) | 828 (754-982) | 1082 (1003-1425) n4 |
| Minimise: ready | 92 (72-143) | 91 (90-129) | 130 (121-146) n4 |
| Resume: ready | 453 (407-693) | 432 (370-450) | 701 (670-799) n4 |
| Tap Finish until the question: ready | 470 (470-1853) n3 | 579 (490-600) n3 | - |
| Confirm Finish until Home: ready | 1466 (1139-2733) n3 | 1110 (1050-1485) n3 | - |
| Confirm Finish: long tasks | 1476 (1402-2715) n3 | 1390 (1270-1802) n3 | - |

### Sub-screens (ready unless stated)
| Metric | regular 4x | heavy 4x |
|---|---|---|
| Settings, first | 215 (180-219) n3 | 337 (209-348) n3 |
| Settings group | 81 (71-109) n3 | 95 (69-101) n3 |
| Own profile, first | 368 (304-369) n3 | 326 (294-516) n3 |
| Own profile, first: long tasks | 325 (220-340) n3 | 527 (481-667) n3 |
| Collection, first | 477 (463-519) n3 | 531 (468-557) n3 |
| Collection, first: long tasks | 358 (355-466) n3 | 390 (372-527) n3 |
| Exercise list, first | 195 (195-195) n1 | 207 (207-207) n1 |
| Exercise progress open | 162 (112-206) n4 | 184 (109-225) n4 |
| Exercise progress close | 134 (128-144) | 174 (146-224) |
| History card expand | 162 (108-192) | 173 (127-307) |
| History next page | 122 (94-150) | 117 (103-155) |
| Calendar load earlier | 229 (229-229) n1 | 249 (249-249) n1 |
| Friend profile open | 245 (167-392) | 349 (222-532) |
| Friend profile open: long tasks | 255 (147-822) | 605 (218-701) |

### Scrolling (touch scroll 2,400 px down and back)
| Metric | regular 4x | heavy 4x |
|---|---|---|
| Home: frames/s | 55 (54-58) | 53.7 (40.7-57.1) |
| Home: worst frame | 33 (33-50) | 50 (33-67) |
| Home: style + layout in the scroll | 189 (181-200) | 235 (211-276) |
| Training: frames/s | 57.9 (53.5-58.3) | 54.9 (53.3-58.3) |
| Training: worst frame | 33 (33-50) | 50 (33-50) |
| Training: style + layout in the scroll | 155 (152-165) | 187 (173-199) |
| Social: frames/s | 60 (57.9-60) | 60 (58.7-60) |
| Social: worst frame | 17 (17-67) | 17 (17-50) |
| Social: style + layout in the scroll | 0 (0-0) | 0 (0-0) |
| Body: frames/s | 60 (57.8-60) | 60 (58.7-60) |
| Body: worst frame | 17 (17-50) | 17 (17-50) |
| Body: style + layout in the scroll | 0 (0-30) | 0 (0-37) |
| Own profile: frames/s | 50.7 (28.7-53.7) | 47 (43.6-50.5) |
| Own profile: worst frame | 50 (33-100) | 33 (33-50) |
| Own profile: style + layout in the scroll | 154 (145-171) | 187 (176-194) |

### Left alone (nobody touches the phone; workout started from Home's plan)
| Metric | regular 4x | heavy 4x |
|---|---|---|
| Home: main thread busy, % | 53.5 (47.4-56.8) | 56.3 (55-62.6) |
| Training: main thread busy, % | 59.3 (55.2-66.8) | 56.3 (52-65.4) |
| Social: main thread busy, % | 0.9 (0.7-11.2) | 0.7 (0.6-6.6) |
| Body: main thread busy, % | 1.5 (0.6-2.6) | 0.9 (0.8-5.6) |
| Home, workout live: main thread busy, % | 57.1 (53.7-61.3) | 60.4 (58.9-64.8) |
| Live workout screen: main thread busy, % | 70.7 (65.3-75.5) | 75.9 (73.7-79.2) |
| Home: style passes/s | 57.8 (39.8-62.2) | 57 (51.8-57.2) |
| Social: style passes/s | 0 (0-0) | 0 (0-0) |
| Live workout screen: style passes/s | 54.1 (48-58.3) | 48.4 (45.3-50.9) |

### Memory (n1, CPU not slowed): a cycle is Training, Social, Body, Home, own profile, Settings, a friend's profile
| | Home | after 1 cycle | after 20 cycles |
|---|---|---|---|
| regular: heap MB / elements / listeners | 11.5 / 3,506 / 1,226 | 19.3 / 9,363 / 2,363 | 28.4 / 6,822 / 2,146 |
| heavy: heap MB / elements / listeners | 11.3 / 2,374 / 923 | 16.8 / 6,736 / 1,835 | 24.4 / 13,704 / 3,498 |

## Findings, by how much a person feels them

### 1. Looping animations keep the phone working on Home, Training and the live workout
**What happens.** The ripple around "today" animates `inset`, `border-width` and `border-radius`, so the browser redoes style, layout and paint on every frame, forever. The "working out" dots animate `box-shadow`, which repaints every frame. They run even when scrolled out of view, and Home's keep running behind the live-workout sheet, because Home counts as shown there.
**Where.** `pulse.css:1924-1950` (`calendar-today-ring-ripple`), `pulse.css:1969` (`calendar-today-ripple`), `pulse.css:816` (`pulse-live`), `sharing.css:1953` (`presence-pulse`), `sharing.css:2002` (`presence-blink`); `App.tsx:2799` (`active={tab === 'dashboard' || liveSheetOpen}`).
**Evidence.** See the "left alone" table. Pausing them one at a time (`animexp.mjs`, heavy, 4x, timing lane, main-thread ms in 5 s):
| Screen | as shipped | ring paused | + presence dot | + presence blink | + live dot |
|---|---|---|---|---|---|
| Home | 2,560 and 2,692 | 1,543 | 388 | 33 | - |
| Training | 2,570 and 2,582 | 212 | - | - | - |
| Live workout | 3,451 and 3,444 | 1,718 | 1,441 | 1,305 | 169 |

Social and Body have none running and are about 1% busy.
**Who.** Everyone with today's calendar on screen; worse with a friend training or a workout live. Also costs battery.
**Status.** Confirmed for main-thread work. Battery use and the exact share on a real phone were not measured.

### 2. Each action in a live workout redraws the whole app several times
**What happens.** Starting causes 8 passes over the whole app, a tick 6, an added set 5 and one typed digit 4 (each about 313-328 components, plus one pass of the logger alone for an added set or a digit). Nearly all change nothing on screen. Home behind the sheet, every exercise card and the logger are redrawn each time.
**Where.** The state lives in `AppContent`, one component of about 3,000 lines (`App.tsx:358`), so any change there redraws everything below it:
- `activeWorkoutSync.ts:136`: every sync step sets a new object ("syncing", "syncing", "synced"). `App.tsx` only reads `conflict` and `resolve` from it (`App.tsx:755, 847, 3424-3434`), so these three passes show nothing.
- `useLiveMuscleSets.ts:30-38` via `App.tsx:746`: re-reads the draft on every draft write, for Home's muscle card behind the sheet.
- `App.tsx:3046-3055`: the logger reports its summary, rest timer and "rest done" upwards.
- `App.tsx:927-938`: the stored draft is parsed and rebuilt on every pass.
- Only three components in the whole app are memoised (`PulseCharts.tsx:927, 1066`, `WorkoutCalendar.tsx:372`), out of 239 component files, and the exercise cards (`WorkoutLoggerScreen.tsx:2824`) get 21 changed properties each pass, mostly handlers made anew.
**Evidence.** `why.mjs` (state behind every commit, `why-log.log`) and `flow.mjs` (`flow-workout.log`): of the 8 passes for starting, 6 change no element at all; of the 6 for a tick, 5; of the 5 for a digit, all 5 (the typed character itself is the input's own).
**Who.** Everyone who logs a workout, on every set.
**Status.** Confirmed.

### 3. Those passes force the browser to style and lay out the page on the spot
**What happens.** Layout effects without a dependency list measure the page after every render, so the browser must finish style and layout inside the tap.
**Where.** `WorkoutReactionControl.tsx:68-77` calls `getComputedStyle` after every render. On the logger these are the reaction buttons of Home's friends card, hidden behind the sheet, and they were the largest single cost there. Also `motionHooks.ts:68` (`useFlipAnimation`, used once by the logger and once per exercise at `WorkoutLoggerScreen.tsx:595, 3658`), which measures every card and set row on every render, and `motionHooks.ts:224` (`useHeightAnimation`).
**Evidence.** Browser trace with stacks (`forced.mjs`, regular, CPU not slowed, busy cores): style and layout forced by script against done normally: start 505 / 96 ms, tick 98 / 78, picker open 505 / 69, picker close 465 / 89, resume 165 / 57. In a CPU profile on heavy, the reaction-button effect had the largest self time of any app function for both starting a workout and ticking a set.
**Who.** Everyone who logs a workout; the reaction control also sits on every Social feed card.
**Status.** Confirmed.

### 4. Four CSS rules make every small change restyle the whole visible page
**What happens.** `:has()` rules that end in "any element" make the browser recheck every visible element whenever something is added or removed anywhere. One of them only serves the first-run tour.
**Where.** `appGuide.css:21`, `FollowNotifications.css:14`, `homeLayout.css:51` and `homeLayout.css:54`. `homeLayout.css:214` (only for editing Home) doubles the work when a dialog opens or closes. There are 66 `:has(` in the bundle; I tested them one by one; the others cost far less (the largest, `.set-add-rest:has(...)`, 878 elements against about 3,000).
**Evidence.** Adding one set row restyles 3,053 elements; with all `:has()` rules out, 52. In the logger, with all of them out, a tick went from 2,872 elements to 373, an added set from 8,251 to 249, opening the picker from 17,116 to 4,461 (`hasexp.mjs`, `hasadd.mjs`). On the production build at 4x in the timing lane (`animtap.mjs`, heavy, n5, variants alternated), ticking a set:
| | ready | INP |
|---|---|---|
| as shipped | 524 (478-820) | 560 (440-744) |
| animations stopped | 456 (290-592) | 352 (296-640) |
| the rules above taken out | 447 (312-548) | 408 (344-496) |
| both | 386 (244-538) | 376 (200-456) |

The ranges overlap, so read this as "roughly a quarter to a third of the tap", not as an exact figure.
**Who.** Everyone, on every screen; most in the live workout.
**Status.** Cause confirmed; the size of the gain is approximate.

### 5. The exercise picker is the slowest thing in a workout
**What happens.** Opening takes 0.75-0.9 s, each typed letter about 0.35 s, closing about 0.8 s until it is gone. It draws the full catalogue at once (95-100 rows, about 1,800 new elements) and redraws every row for each letter, then triggers findings 2-4. Opening and closing any dialog also restyles the whole page (about 4,700 elements with the picker open), which is how the browser handles modal dialogs.
**Where.** `ExercisePicker.tsx:88` (filters on every render), `:205` (`renderExercise`, no separate row component), `:424` (all sections, no windowing); `PopupDialog.tsx` (open, focus and close each force layout).
**Evidence.** Workout table; opening commit 542 components and 1,817 new elements, followed by six more passes of 304-634 components.
**Who.** Anyone who adds or swaps an exercise. It grows with the catalogue.
**Status.** Confirmed.

### 6. Finishing a workout keeps you waiting 1.1-1.5 s
**What happens.** The question takes 0.5-0.6 s to appear and Home 1.1-1.5 s after confirming. Home is then redrawn 10 more times in about 2 s as each answer arrives.
**Where.** `App.tsx:1743` onwards (queue, summary and Home in one update), dialog close and removal of the sheet each forcing layout (finding 3), then `refreshData` setting each read separately (`App.tsx:1294-1395`).
**Evidence.** Workout table (n3) and `flow-finish.log`: after the pass that shows Home (55 element changes), passes of 83-171 components with 0-1 element changes, until one that changes 17.
**Who.** Everyone, at the end of every workout.
**Status.** Waits confirmed. The split between the causes is my reading of one profile.

### 7. A returning open is no faster than a first one
**What happens.** The app has everything on the device, but Home shows it only at about 1.5-1.7 s. It waits for all saved copies together. The check-ins copy is read last, one at a time behind a lock, after an earlier read of the same record. Several copies are read, decrypted, unpacked and parsed twice, including 1 MB of workouts.
**Where.** `App.tsx:1615-1632` (`Promise.all` of dashboard and all copies), `api.ts:681-688` (waits for `localBodyMeasurements()`), `bodyMeasurementStore.ts:51, 130` (the queue), `useBodyMeasurementSync.ts:25` (queues another read first), `offlineStore.ts:254` (the device key is only fetched after the first record arrives: 84-154 ms).
**Evidence.** `waterfall.mjs`, heavy, 4x, 5 of 5 runs (`wf1-5.log`): the splash is gone at 0.87-1.02 s, the workouts are parsed at 0.87-1.12 s, and the second read of the check-ins ends 0.28-0.36 s after that (1,145-1,471 ms). Dashboard, home layout, workouts and records are each read twice.
**Who.** Everyone who comes back to the app.
**Status.** Order of events confirmed. That Home waits for exactly this read follows from the code (`Promise.all`); I did not remove the wait to measure the gain.

### 8. Home shows a wrong 0 and moves under the finger
**8a. "Training days 0".** If the workouts request fails on a first open, Home says "Training days 0" and "Avg / week 0.0" above a calendar that shows 22 trained days.
**Where.** `App.tsx:1398-1400`: once all reads have ended, reads that failed are also marked as shown, so "Loading" becomes a 0 worked out from an empty list (`TodayScreen.tsx:373-376, 756`, `ConsistencyCard.tsx:27`).
**Evidence.** `tzero.mjs`, heavy, Home set to its calendar view. First workouts request failed, the next allowed: 0 from 8.9 to 14.6 s, then 72. Every request failed: 0 until the test ended at 30 s, while the hidden copy on another screen already said 72. Screenshot `shots/tzero-0-99.png`. When the request is only slow (0.8-1.5 s later, 6 cold opens) the placeholder says "Loading", which is right.
**Who.** New devices or cleared storage on a patchy connection.
**Status.** Confirmed. It is the only route to a 0 that I found; I cannot tell whether it is the one in the original report.

**8b. Late changes on a first open.** Home looks ready at 1.4-1.8 s, but at about 4.7-5.4 s "Up next" switches from the plan's target ("3x8-12") to last time's weight ("122.5x6") and the week gains its workout count. In between, the training-block card is inserted and pushes the rest down.
**Where.** `App.tsx:1257-1262` waits until the first dashboard is on screen before it asks for the workouts, and `App.tsx:1360-1367` shows them in a low-priority update. `TodayScreen.tsx:385` (`latestTopSets` needs the workouts), `TodayScreen.tsx:349` (`homeBlockCard`, nothing shown while blocks load).
**Evidence.** Layout shift 0.066 (heavy) and 0.096 (regular) in the median run; warm opens of these two accounts have 0. `cold.mjs`, 4x, timing lane, 3 runs: the workouts were asked for 0.6-2.9 s after Home first showed, answered 0.2-0.9 s later, and only then shown another 1.4-1.7 s later (`cold1-3.log`).
**Who.** New devices, people who sign in again, and anyone whose browser cleared its storage.
**Status.** Confirmed.

**8c. The "Start a block" card blinks on every refresh.** For someone without a training block, Home's "No block running" card disappears each time training data is refreshed and comes back when the answer arrives. Everything below jumps up 109 px and back down.
**Where.** `TrainingBlocksProvider.tsx:16-18, 51`: every `training-data-refreshed` event (sent by `App.tsx:1421` after a refresh) sets `loading` again, and `trainingBlockHome.ts:29` hides the card while loading.
**Evidence.** `blockcard.mjs` on edge, CPU not slowed, one event on a settled Home: gone for 168 ms with an instant answer and 476 ms with a 0.3 s slower one, two layout shifts of 0.066 each. It also explains the 0.132 shift of edge's warm opens above (`edgeshift.log`, seen in 1 of 5 there and in most of the bench's 5 runs).
**Who.** Anyone with at least four trained weeks who never made a training block.
**Status.** Confirmed.

### 9. Switching tabs redraws both screens although nothing changed
**What happens.** A repeat switch takes 0.14-0.22 s. The page being left and the page being opened are both redrawn (147-277 components) to change one attribute. Social then redraws its whole feed again when the same feed comes back from the server.
**Where.** `CachedTabPanel.tsx:20-23` (the visible screen always gets new properties; the leaving screen is redrawn once more), `App.tsx:2797-3290` (new inline handlers every pass), `timeline.ts:100-107` (`setItems` always builds a new list, even for identical data).
**Evidence.** Tab table; `why.mjs tabs`.
**Who.** Everyone. Below the 0.1 s that feels instant only on faster phones.
**Status.** Confirmed.

### 10. A profile with years of training rebuilds its whole calendar on every visit
**What happens.** The own profile first appears in about 0.35 s, then keeps drawing for about 2 s: a five-year calendar in ten batches, ending at about 12,000 elements that stay in the page. Going back redraws all 63 months once more, and opening it again three times.
**Where.** `SharedProfiles.tsx:1175`: `builtinTypeColors(...)` makes a new object each render, which defeats the memoised months (`WorkoutCalendar.tsx:372`). `WorkoutCalendar.tsx:158-162` draws every month as soon as the screen is shown.
**Evidence.** `whyprofile.log`: of those 252 month redraws, 189 happened only because `categoryColors` was a new object.
**Who.** People with long histories; friends who open their profile.
**Status.** Confirmed.

### 11. Every open does work for screens nobody asked for
**What happens.** 35-40 API requests per open. The own profile is downloaded each time (395 KB plus 143 KB of its workouts for heavy) with `no-store`, so nothing is reused, and is then drawn hidden. Training blocks and weight goals are asked for twice. The check-ins come back in full (118 KB) each time.
**Where.** `App.tsx:3262-3280` (`ProfileScreen` mounted with `preloadReady`), `App.tsx:3249-3261` (`SocialScreen preload`), `useTrainingDataSync.ts`.
**Evidence.** Request list of a warm open (`reqs.mjs`); sizes from the local server, which does not compress. Whether the live server compresses was not checked.
**Who.** Everyone; most with long histories or a slow connection.
**Status.** Confirmed locally. A friend coming online redraws the hidden Social feed too (210 components, no change; `presence.log`): small, confirmed.

### 12. Far more code and styling is loaded than Home uses
| Loaded by a few seconds after opening | size | used at Home |
|---|---|---|
| JavaScript (entry, app and all preloaded screens) | 1,592 KB | 433 KB (27%) |
| `index.js` (half of it React) | 416 KB | 38% |
| `App.js` | 383 KB | 34% |
| Main stylesheet | 687 KB | 6% |

`index.html` is 250 KB (54 KB gzipped) because 216 KB of Home's CSS is written into it; all 1,949 of those rules are then downloaded again in the main stylesheet (`frontend/homeStyles.ts:101`, `screenStyles.ts`), and replacing one with the other restyles the page once more.
**Evidence.** `coverage.mjs`; sizes uncompressed. Running and compiling scripts at open cost about 25 ms each at full speed, so this is mostly a download and memory cost, not a felt wait on a returning open.
**Status.** Confirmed.

## Checked and already good

- Hidden tabs cost nothing in style, layout or paint, and their clocks tick only every 30 s. No tab uses endless `requestAnimationFrame`.
- Scrolling: Social and Body 60 frames/s, Home and Training 54-58, worst gap 50 ms (medians). History is paginated (page change 0.12 s), so 1,650 workouts do not slow it.
- The exercise list, exercise progress (0.16-0.18 s), history cards, Settings and minimising a workout are quick.
- While resting or simply leaving a workout open, React only redraws the small timer.
- Memory: elements and listeners level off for regular. The heavy account's page grew from 6,736 to 13,704 elements between cycle 1 and 20; I take that to be its profile calendar filling in once (guess, not checked). Heap grew 8-9 MB over 19 cycles while the page's nodes did not (regular); I did not run it longer to see whether that levels off.
- Returning from the background: 9 requests, about 60 ms of long tasks.
- No heavy third-party libraries: React is half of the entry file and the rest is the app's own code.
- Tabs keep their scroll position, and switching shifts nothing.

## Not covered

A real phone, blur and GPU cost, Safari, taps while the network is slow (see b-network), and Train Together.

## Files

Bench: `/tmp/relay-review/b-browser/bench.mjs` (with `benchlib.mjs`). Attribution scripts and raw output are in the same folder: `why.mjs`, `flow.mjs`, `forced.mjs`, `has*.mjs`, `animexp.mjs`, `animtap.mjs`, `waterfall.mjs`, `whyprofile.mjs`, `coverage.mjs`, `res-*.log`. This report's tables are rebuilt with `python3 report.py`.
