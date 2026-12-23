# Challenge 2: experience, seen from performance and features

By a-challenger-2. Base `6b2d36a1`. I did not write the proposal. Paths are under `frontend/src/` and `backend/app/` unless given in full. "Ran" means I executed it; "read" means I only followed the code. I read challenge 1 before finishing: where I agree I only say so, and I spend the space on what it does not have.

**In short.** Of what I could measure, only 16 is clearly slower; 12's glide looks more expensive but the ranges overlap. Two plans fail as written: **14** (Finish would refuse the very workout it is about) and **4** ("no keyboard" is false, and the row is not needed). **10 needs no new queue at all**: I sent a cardio session through the finished-workout queue in today's app, offline, and it worked. Four groups of changes should each be one pull request.

| # | Change | Verdict | The one thing that must change |
| --- | --- | --- | --- |
| 1 | Superset, undo | Keep (being built) | Challenge 1's correction |
| 2 | Set row | **Keep** | One pull request with 4 |
| 3 | Back | **Keep, split** | A set editor is not a Back layer |
| 4 | ±2.5 kg | **Keep, but no extra row** | Put the steps in the line that is already there |
| 5 | Small wraps | **Keep, three pull requests** | Picker part after performance 3 |
| 6 | Half-width cards | Keep | - |
| 7 | Back-off sets | Keep (being built) | - |
| 8 | Unsaved changes | Keep | Build before 3's Home edit mode |
| 9 | Errors, loading | **Split** | Colours go with 11; the rest after performance 1 |
| 10 | Cardio offline | **Keep, much smaller** | Use the finished-workout queue itself |
| 11 | Contrast | Keep, drop the calendar row | One pull request with 9's errors |
| 12 | Keeps your place | **Comments keep, glide drop** | Glide adds a height measurement to every draw |
| 13 | Popups wait | **Keep, move up** | Also not after the first tap |
| 14 | Missed day | **Change the plan** | Three faults, see below |
| 15 | Body history, menus | Keep, two pull requests | - |
| 16 | Closing motion | **Drop** | Every close takes 0.14 to 0.2 s longer |
| 17 | Unlikely weigh-in | **Drop here** | Features C13 already contains it |
| 18 | Cardio editing | Keep | After 2+4, before C8 |

---

## 1. What it costs on a slow phone

One build with switches, so old and new share everything else. Chromium, `sample-heavy`, processor slowed 4x, through the timing lane, old and new taking turns. **The machine was at load 38 to 64, so read direction, not milliseconds.** Median (lowest to highest).

| Change | Now | With it | Reading |
| --- | --- | --- | --- |
| **2**: BW line under the last set. Tick answered | 409 ms (248-558) | 453 (340-966), n 12 | No clear difference |
| **2**: how far other set rows move on a tick | 12 px (0-24) | **1 px (0-1)** | The claim holds |
| **3**: extra history entry. Tap Training | 664 ms (584-976) | 796 (520-936), n 6 | No clear difference |
| **3**: tap Home, with the step back | 624 ms (576-896) | 752 (480-1,112), n 6 | No clear difference |
| **3**: until the step back lands | - | **77 ms (25-216)** | That is how long a fast second tap can collide |
| **12**: glide. Style work when opening a session | 106 ms (85-402) | 172 (85-239), n 5 | Median up, ranges overlap |
| **12**: layouts when opening | 36 (16-152) | 54 (20-86) | Median up, ranges overlap |
| **12**: tap to close, answered | 216 ms (184-384) | 304 (152-312) | Median up, ranges overlap |
| **16**: a popup is gone after × | 303 ms (246-597) | **481 (431-549)**, n 5 | About 180 ms later at the median; 140 of it is the fade |

Not measured: 4's extra controls, 11, 15. No layer in 3 costs anything per draw if it registers in an effect **only while it is open**.

**What could make things faster instead**
- **10** done my way: a cardio save stops going through the slow route that works out every record again (performance 7: 428-989 ms on `sample-heavy`), because workout saves already do only their own exercise.
- **2** and performance 2 help the same tap. Build both; measure 2+4 again after performance 2.
- **Rule for every builder:** no layout effect without a dependency list. That pattern is part of why taps are slow now (`b-browser` 3), and `useHeightAnimation` has it.

## 2. Clutter: added against removed

| | Added | Removed |
| --- | --- | --- |
| Questions | 1 (exercise with ticked sets), 3 (Home edits), 8 (split edits), C13 (weigh-in): **four, each only when something would be lost or looks like a typing slip** | None |
| Popups | None | 13: the review over your work |
| Rows and boxes | 4: a row in every open set; 10: a strip | 11: the grey picker boxes |
| Time on a common path | 16: about 0.2 s per close | 2: no moving rows |

That is acceptable **if** 4's row, 10's strip and 16 go. No other change makes a common path longer. The guard in 2 costs only people who really want to untick within half a second.

---

## 3. The changes

### 1 and 7. Being built
I agree with challenge 1. One fit remark: 1 changes `workoutFinish.ts` `finishedWorkoutInput`, and so does 14. Different lines, so either order.

### 2. Set row: keep
- Moving the BW line works (table above). It also stops two rows moving when a heavier set is ticked, because the line jumps between rows today (`heaviestLoggedSetKey`).
- `checkSet(item, index)` gets no event. Pass `event.timeStamp` from the button. The guard is only for done → undone of the same folded set.
- `measure/web` and the bench find the tick by "Complete set". "Complete set 1, Back Squat" still matches; other wording breaks them.

### 3. Back: keep, split as challenge 1 says
- **Take "set editor" off the layer list.** A set without a last time (every set of a new exercise, every set of a new member) is open **by default** (`isSetOpen`, `WorkoutLoggerScreen.tsx:3042`, read; sets with a last time start folded, ran). Back would close them one by one before it minimises.
- **The second fast tap must not wait.** Show the new tab at once and replace the entry, as today. Mark the step back that is under way. When it lands and the tab on screen is not Home, push that tab again and return, instead of restoring Home. This keeps the test "commits the selected tab with the click, including on a return visit" (read, not run).
- (b) pages and (c) Home stop belong in **one** pull request: same state type, same two functions, same test file.

### 4. ±2.5 kg: keep the steps, not the row
- **"No keyboard" is false.** Ran: tap 50 kg, and the weight field has focus with the number keyboard type. So the gain is "no typing": 2 to 4 characters become one tap.
- **It does not deserve a row.** An open set is already 171 px against 49 px folded; the row makes it about 223. For a new exercise, every set is open, so three sets grow by about 156 px.
- **The space exists.** The line under the fields holds "Rest after set" and "Delete set". When rest times are shown, the row directly below shows **the same rest time again** (`/tmp/relay-review/a-ch2/f-weight.png`). So: rest row shown → the line reads `− 2.5` `+ 2.5` ... `Delete`. Rest rows hidden → rest select stays, steps go on their own line. That is less than E3, which overflowed because it kept all three. Not built by me: check at 320.
- Exercises with a rep range already start at the raised weight and say "try 82.5 kg". So this helps mostly those without one. Useful, not urgent.
- Hide the steps when the weight is empty. Use `preventDefault` on pointer down so the field keeps focus and the keyboard doesn't jump. Going down stops at 0.

### 5. Wraps: keep
- **Picker:** performance 3 moves the whole row into a new component (`ExercisePicker.tsx:207-291`). The "dot belongs to the item before" fix edits that same code. Do it **after**, or as a commit in theirs. Their text says "either first"; I disagree for this one line.
- **"React to…" title** (`WorkoutReactionControl.tsx:282`) is next to 12's `show('comments')` (`:291`). Put both in one pull request.

### 9 and 11. One pull request for reading, one for loading
- 11 and 9's error colours, Retry and words: same files, same contrast check. One pull request.
- 9's outlines and kept heights: after performance 1, which rewrites those states. Measure first whether anything is left.
- 11's calendar row: drop, as challenge 1 says. It also redraws a calendar that performance 4 is changing.
- Look at the coming days again after performance 4: same cells, different rules (`pulse.css:1863` and `:1894-1981`).

### 10. Cardio without signal: no new queue
**Is it duplicate machinery?** Yes. The app has four waiting lists already (workouts, weigh-ins, comments, reactions). A fifth would be about 500 lines nearly copied.

**A cardio session already is a workout.** The form demands an exercise, and `create_cardio_session` (`tracker.py:2253`) stores a cardio-only workout. So send it as one.

| Test (ran, `sample-regular`) | Result |
| --- | --- |
| `POST /api/workouts` with a cardio set, twice, same `client_session_id` | 201, 201, same id, **one** workout, **one** cardio session |
| Four at once, same id | 201 four times, one saved |
| `POST /api/cardio` twice (today's route) | **Two** sessions: a lost answer and a second tap doubles it today |
| The saved workout, new route against old | Identical, apart from ids and times |
| The saved cardio session | Identical, except `intensity` ("Imported from workout"), which I found shown nowhere |
| Offline: one item put into the finished-workout queue of **today's app** | Within 4 s on the calendar, in Home's week ("1 cardio") and in the session list. After reconnecting: queue empty, exactly one more workout and one more session |

Pictures: `/tmp/relay-review/a-ch2/inj-home.png`, `inj-training.png`.

**So the plan is**
1. One pure shared function: cardio form → `WorkoutInput` (category `cardio`, name "Cycling cardio", one exercise, one completed set, note on the exercise, a new `client_session_id`) plus the small draft the queue wants (`isActiveWorkoutDraft`, `workoutDraft.ts:185`).
2. New sessions: `POST /api/workouts`. If the server is not reached, `addFinishedWorkout` with **the same id**. Never `moveDraftToFinishedQueue`: that one takes the live workout.
3. Watts, average MET and climb have no place in a set (challenge 1's objection, and right). Add one optional field to the exercise in the payload and use it as the starting `manual_metrics` in `sync_workout_cardio_sessions` (`tracker.py:941`). Additive, no migration.
4. The share card needs the cardio session: take it from the cardio read by `source_workout_id`.
5. Edits stay as they are.

Then account change, waiting times, refusal, review, discard and other tabs are the tested code of today. No new strip, no Retry/Discard words, no change to `/api/cardio`. A refused one opens in the logger, which 18 makes readable. **Size S-M.**
Not checked: the Cardio card's own weekly minutes while waiting, and which popup appears when it is sent.

### 12. Comments yes, glide no
- Comments into view: keep, small, felt.
- **Glide: drop.** `useHeightAnimation` (`motionHooks.ts:224`) has no dependency list and reads the height after **every** draw. On five cards per page that is the pattern performance 2 is removing. If wanted later: read the height in the tap handler and animate from there, never on every draw.

### 13. Popups wait for Home: keep, build earlier
- It hit me. Twice the review opened by itself under my script's tap: once a tap on a session and once the tap on **Start workout** opened an exercise from the review instead. A third time it stood in front instead of the workout I had tapped Start for. The account was marked as having seen it. In three later openings it did not appear, which fits "only when the answer is late".
- **The Home rule alone doesn't fix the second case: I was on Home.** Home was ready 5.3 to 6.4 s after opening on this loaded machine; people tap before a popup is ready. Add: *the review doesn't open by itself once the screen has been touched in this visit.* The bell still has it.
- After C3 (being built, same lines of `App.tsx`).

### 14. Missed day: right problem, three faults
1. **Finish would fail.** "The duration is left empty": the finished-workout check demands a whole number of at least 1 (`isPendingSave`, `workoutDraft.ts:99`). Ran `moveDraftToFinishedQueue`: with 45 it is stored; with an empty duration it throws "Your workout could not be stored on this device. Keep it open and free some storage before trying again." **Allow `null` there first,** and in `durationMinutes` (`workoutFinish.ts:59, 223`) and `completedWorkoutDurationMinutes`. Logged cardio or a typed duration still counts. The server accepts an empty duration (ran: 201) and history shows "–" (`utils.ts:39`).
2. **It leaves out almost everybody.** "Only by-date splits have a fixed plan." Following your workouts is the default everywhere, and **all three sample accounts with a split use it**. Their calendars already draw the missed days with a coloured ring (15, 12 and 1 of them). Use `missed_days` from the server for both kinds.
3. **By-date steps can be wrong.** The phone gets only the *latest* skip (`shifts[-1]`), the server counts with all of them. Take the **types** from `missed_days`; use the routine day only if its type matches, else the type's saved exercises or last session.

**Is it safe with split rules?** Yes. Ran: logging Upper on Monday 21 December moved the following split from step 3 to step 5 and removed only that missed day; deleting it put everything back.
**Time zones and midnight:** the phone sends its own date, so both sides agree on "today". The time rule must compare the workout's date with **the day it was started**, not today (challenge 1 has the failing test). If a flight changes the date, it saves no times, which is the safe side.
**Also:** pass the missed date, not today, to the template: otherwise "last session" may be one done after that day. Native asks with a two-button alert (`mobile/src/features/home/calendarActions.ts`) and needs the third button, or a parity line.
**Split:** times and empty duration first (protects data), plan second. Features C4's popup must cope with no duration.

### 16. Drop
A closing popup stays in front until it is gone, so a quick next tap is lost during the fade. Full-screen editors have a solid backdrop, so sliding out shows a blank page, not the app behind (read). 86 files use the component. If anything, do the toast alone.

### 6, 8, 15, 18. Keep
- **8** takes the question out of `WorkoutEditGuard.tsx` as a component; 3's Home edit mode uses it. So 8 first.
- **15** menus after 3's menus and after 2+4 (same exercise menu).
- **18** edits the same block as 4 (`WorkoutLoggerScreen.tsx:3413-3660`) and the same card lines as C8.

---

## 4. Merging: what fights, and what does not

**Checked with Git:** `App.tsx` of C3 and of performance's prototype merge cleanly; so does `homeLayout.css` of C1 and performance's prototype. Two lines added after *different* neighbouring lines merge cleanly; after the *same* line they always conflict.

**A conflict that exists today:** `feature/two-step-sign-up` and `feature/kinder-weekly-review` both add a line in `mobile/PARITY.md` right after "## Known gaps", and `feature/weekly-streak` is about to. **Give each builder its own anchor line in PARITY.md**, as you do for the release notes (35 bullets there: enough anchors).

### These should be ONE pull request

| Together | Why |
| --- | --- |
| **2 + 4 + 11's logger shades + the "···" dots** | Folded and open state of the same row, same 44 test names, same pictures |
| **11 + 9's error part** | Same style files, same contrast check |
| **3(b) + 3(c)** | Same history state and functions |
| **5's small labels + 12's comments** | Neighbouring lines in `WorkoutReactionControl.tsx` |

Keep apart: 5's exercise list, 5's picker, 14's times and plan, 15's two halves.

### Real order rules (everything else can go in any order)

| File | Order |
| --- | --- |
| `WorkoutLoggerScreen.tsx` | 1 and 7 now → **2+4** → 18 → C7 (its high-rep question sits next to `checkSet`) → C8. 3(a) fits anywhere: one line per menu |
| `App.tsx` | C3 → performance 1 → 3(b+c) → 13 → 14's plan, C9. Parts far apart, so build side by side and rebase |
| `workoutSets.ts` | 7 → C7 |
| `workoutFinish.ts` | 1, 14's times → C4 |
| `ExercisePicker.tsx` | performance 3 → 5's picker |
| `HistoryWorkoutCard.tsx` | 5's units → 18 → C8 → C9 (the buttons at the bottom, no clash) |
| `WorkoutReactionControl.tsx` | performance 2 (`:65-77`) and 5+12 (`:282-303`): any order |
| `exerciseList.css` and the list | 5's list → C8's "Not in this block" |
| `homeLayout.css` | C1, performance 2 and 6 are three separate places: any order |
| `pulse.css` | 2+4 (4155), 11 (1863), 5 (5224), performance 4 (815, 1897): any order |
| `styles.css` | 11+9 (839, 4805), 15 (1467, 4512, 6134, 6363, 6620): any order |

### Three waves

1. **Now, side by side:** 1, 7, 14's times, 8, 6, 3(a), and the running S1, C1, C3, C11, with performance 2, 4, 5.
2. **When C3 is in:** 2+4, 11+9, 13, 10, 5's list, 5's labels +12, performance 1 and 3. Then 3(b+c).
3. **Last:** 18, 5's picker, 14's plan, 15, C7, C8, C9, C4.

**If time is short, in this order:** 1, 7, 14's times, 2+4, 13, 10, 3(a), 8, 11+9, 5's list.

---

## 5. What is missing

- **No speed limit for the logger.** Every pull request that touches the set row should show tick and add-set before and after with the same script (`/tmp/relay-review/b-browser/bench.mjs`), old and new taking turns.
- **Who tests the whole.** Nobody checks one workout after 1, 7, 2+4, 18, C7, C8 and C4 are all merged. Plan one walk on the combined branch: missed day, superset, back-off sets, cardio, finish offline, reconnect.
- **Undo after a swap** drops sets ticked since (challenge 1). Same place as 1.

## 6. What I ran and what I did not

- **Ran:** the timing table; tapping a weight; adding a known exercise to an empty workout; the cardio tests above; `moveDraftToFinishedQueue` with and without a duration; the missed-day save, the split before and after, and its removal; merging the four running branches in pairs (committed parts only; two still had uncommitted work).
- **Not run:** my own corrections for 3, 4 and 10's extra field; the full test files for Back; dark theme; any phone, Safari, Android or iOS.
- No test, type check or lint result is claimed for my throwaway build. It is deleted. Scripts and logs: `/tmp/relay-review/a-ch2/`.
