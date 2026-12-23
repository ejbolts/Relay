# a-workflows: walking Relay's main workflows as a person on a phone (Category A, Round 1)

Investigation only; nothing in the repository was changed. Base: `develop` 6b2d36a1 (v1.5.0), read-only checkout. Code paths are under `frontend/src/` unless they start with `backend/`. Scripts and pictures: `/tmp/relay-review/a-workflows/`; every picture named below, for example `ss-1`, is `/tmp/relay-review/a-workflows/shots/a-ss-1-390x844.png` (other sizes are written out).

**How it was checked.** Built web app in Chromium with touch, on private sample copies: `sample-regular` for almost everything at 390x844; a new account made with the sample invite code for the first run; `sample-heavy` at 360x780; `sample-edge` at 440x956. Offline used the browser's offline switch.

**Limits.** No real phone, no Safari, no real on-screen keyboard (I shrank the window instead). "Back" is the browser's Back. The machine was heavily loaded, so I give almost no times and none should be used as speeds. Tap counts start from Home and are the shortest path I found; typed characters exclude the keyboard's own taps. Light theme unless said. Anything about an installed app on Android or iOS is **Suggestion, not tested on Android/iOS**.

**Labels.** *Confirmed* = seen running. *Code* = read, not run. *Guess* = my inference. "Also" names a Round 1 report that found the same thing.

---

## 1. Workflow tables

### 1.1 Sign in and first run

| Step | Taps / typing | Problems |
| --- | --- | --- |
| Sign in | 1 tap + name and password | With the window at half height, Sign in is below the edge; Enter works (`signin-kb`) |
| Wrong password, offline | same | Clear text, fields kept; box is dark maroon on a white page (`signin-wrong`, `signin-offline`) |
| Forgot username or password | 2 taps + a name | Works, prefilled, retry works. Does not say who answers or how the answer arrives (`signin-forgotuser`, `signin-forgotpass-sent`). Back with this popup open leaves the app |
| First run | 12 screens before Home if nothing is skipped | 9 tour steps, install page, feedback form, import question (`first-tour1` to `first-tour9`, `first-homescreen`, `first-a11`, `first-a12`). "Skip guide" exists |
| First workout | about 6 taps + set values | Rest timer never starts (F6); first set is a warm-up and copies as one (also c-inventory); a machine set with no weight is accepted and shows "–" (`first-noweight`) |

### 1.2 Workout

| Step | Taps / typing | Problems |
| --- | --- | --- |
| Start Up next | 1 from Home; 2 from the + menu | First opening of the week cost 3 extra taps: weekly review, then 2 full-screen borders (`x2`). `sample-edge` had 5 in a queue (`g-celeb`, 440x956) |
| Start a planned day from the calendar | 2 | Good: sheet lists the exercises, then "Start now" (`t-8`) |
| Start a **missed** planned day | 2 | Plan is not loaded, wrong times saved (F5) |
| Start empty, add 1 exercise | 2, then 3 | Loose search matches; "Add selected exercises" wraps |
| **Same as last time but +2.5 kg, 5 exercises x 3 sets** | **24 taps, 15 characters, about 7 scrolls** | 15 ticks + 5 weight fields + start, finish, confirm, done. No plus/minus step. Later sets copy the first, which is why it is not 15 weights |
| Log a set as planned | 1 | Tick is drawn 36x36 (a-nav measured its touch area at 40x48) |
| Add RPE to a set | 3 more per set | Last time's RPE is shown in grey, but ticking does not save it |
| Warm-up or drop set type | 2 | 28x28 target |
| Superset | 4 | Label unreadable (`e-10`), F1 when one exercise is removed |
| Pause, minimise, resume, reload | 2, 1, 1, 0 | All correct, rest timer survives reload (`e-21`, `t-15`) |
| Swap, reorder, note | 3 to 4 | Good ranking and undo for swap |
| Remove an exercise | 2 | No question, no undo (F4) |
| Delete a set, undo | 2 to 3 | Undo stays about 2.6 s |
| Finish | 2 to 3 | "15 of 20 sets ticked" does not say what happens to the other 5 (`wo-9`) |
| Discard | 3 | Clear question |
| Edit a saved workout | open row, scroll about 900 px, Edit | Actions sit below every exercise (`t-3`). Leaving with changes asks first (good) |
| Delete a saved workout | 3 | Undo for about 5 s; still deleted if you reload within the undo time (good) |
| Repeat a past workout | not possible on web | also c-inventory |

### 1.3 Splits and training blocks

| Step | Taps / typing | Problems |
| --- | --- | --- |
| Create a split from a template | 1, then 3 taps + search per exercise | Templates are empty day skeletons; picker closes after each exercise; about 45 taps for a 3-day, 15-exercise split (*worked out from the per-exercise count, not walked in full*) |
| Edit a split | 2 to 3 | Leaving throws the changes away (F3) |
| Switch split, skip a day | 2 to 3, 1 | Clear; skip shows a toast |
| New block | 3 + name | "8 / weeks" and "No set / date" break over two lines (`bl-3`); a start date a year in the past is offered; Start is greyed without a reason |
| End a block | 5, with a long scroll | Edit, past 34 colour swatches, Ends, Custom date, Save (`bl-2`). No "End today" |

### 1.4 Exercises and progress

| Step | Taps | Problems |
| --- | --- | --- |
| Find one, see progress | 3 | Names break over 2 to 5 lines beside empty space (`x-1`; 360x780: "Dec / 22", `n-ex`) |
| Phone Back | 1 | Goes to Sessions, not the list (also a-nav) |
| Filter by block | 3 | Already on by default, hidden (F7) |

### 1.5 Cardio

| Step | Taps / typing | Problems |
| --- | --- | --- |
| Log by hand | 3 + values | Prefilled with a real "30" min and Incline Treadmill Walking, so an unwanted entry is one tap away (`c-1`). Back drops typed values without asking |
| Import a screenshot | 3 | Read every field of my synthetic picture correctly. Success text is pale green on pale green (`c-3`). Wrong pictures get clear errors (`c-4`, `c-5`) |
| Save offline | 3 | Fails (F10) |
| Edit | 3 | Opens the strength editor (F11) |
| Zone goals | 4 + max heart rate | Only through Cardio trend. Before that the card says "– / 150 min" with no reason (`c-12` to `c-14`) |

### 1.6 Body

| Step | Taps / typing | Problems |
| --- | --- | --- |
| Weigh-in | 3 + 4 characters | Good: weight field focused, comma accepted, offline is queued with "1 check-in saved locally" (`b-5`), same day opens as "Update". No check for an unlikely value (F13). Date, weight and body fat fill the half-height window; the note is hidden (`b-3`) |
| Body fat, measurements | same form; 3 + values | Old values are bold grey placeholders that look filled in (also a-visual). Back drops typed measurements without asking |
| Goal | 3 + target and date | Good message when "Lose" is higher than today's weight (`b-13`). The form shows the old goal's progress bar above a new goal (`b-12`) |
| Edit, delete a past entry | 4, 4 | Editor opens under the row; delete asks a second time inside the menu (`b-9`, `b-11`). I stopped at the question, so I cannot say whether there is an undo |

### 1.7 Friends

| Step | Taps / typing | Problems |
| --- | --- | --- |
| Find and ask | 5 + 3 letters | Partial names work. "UUID" in the search box, its hint, its empty result and the friend menu (`f-5`, `f-23`) |
| Accept | 3 | 1 tap once on Friends |
| QR code | 3 | Good. "No camera is available here." offers no other way in that sheet (`f-7`) |
| React | 2 from the feed | Good; heading breaks as "React to Hayden Heavy's Pull / A" (`f-9`) |
| Comment | From the feed: 1, scroll, type, 1 | F12. Draft survives changing tabs; offline comment waits and sends itself (`f-19`) |
| Edit or delete a comment | 2, 2 on an open thread | Asks before deleting. React, Reply, Edit, Delete are 16 px high, about 10 px apart |
| Notifications | 1 | Tapping one opens the right comment, highlighted (`f-22`). Each opening clears only the 10 on that page and there is no "mark all read": clearing 26 took a visit to all 4 pages |
| Block, unblock | 5, 1 | Very clear text. Block sits directly under Remove friend, 36 px rows with no gap (`f-23`) |
| Privacy | 4 | F14 |

### 1.8 Profile and Settings

| Step | Taps | Problems |
| --- | --- | --- |
| Change photo | 5 + the phone's own picker | Crop sheet has no hint that you can drag or pinch, and no zoom control (`p-19`); "Use crop" still needs "Save profile". Leaving and returning keeps the edit |
| Wear a border | 3 to 4 | Good (`p-23`) |
| Change units | 4 | Good: also mid-workout (`p-12`). Old weights become 187.4 and 99.2 lb, and the target says "stay at 187.4 lb" (`p-8`); the plate calculator explains it and offers 185 (`p-9`). Goal shows "176.37 lb" beside "183.2 lb" (`p-6`) |
| Settings search | 1 + word | 19 of 24 words I tried gave a result. Nothing for "warm up", "plates", "timer sound", "hevy", "language". "units" answers "Training preferences" without the word you typed (`p-2`) |
| Phone Back in a section | 1 | Skips the settings list (also a-nav) |
| Edit Home | 2 + changes | Tools are 30x30; phone Back walks away while still in edit mode, but the changes were kept when I came back |
| Export, backup, restore | 4, 3, 4 + picker | Good. Export says what is left out; restore compares backup with now (`p-32`). "Export data" drops alone onto its own row (`p-26`) |

---

## 2. Findings, by how often a regular user meets them x how much it hurts

### Serious: lost or wrong training data

**F1. Removing one exercise of a superset stops the workout from being saved.** The other exercise stays marked as a superset of one. Finish then shows "WORKOUT FINISHED", but the server refuses it: "A superset must contain at least two exercises." Home shows a card with Discard and Review workout; Review then Finish repeats the same error. Nothing says what to do. Offline it looks saved and only fails after reconnecting. **Way out, found by trying:** the exercise's menu, Edit superset, Remove superset; it then saves.
Where: `WorkoutLoggerScreen.tsx:1555` (`removeMovement` only filters), `workoutFinish.ts` (`superset_key` sent as is), `backend/app/tracker.py:836-841`. Evidence: `off-2`, `off-3`, `off-4`, `ss-1` to `ss-4`, `ss-7`, `ss-8`. Who: anyone who makes a superset and drops one half. Confirmed, twice; after "Remove superset" the workout saved. Finishing with one half unticked should be fine (Code). Editing a saved workout uses the same function (Code). Other ways to leave one behind are guarded: grouped exercises are greyed out in the picker.

**F2. Top set and back-off weights are not remembered.** I logged Overhead Press 40, 35, 35 kg; the next planned day suggested 40, 40, 40. Inside a workout, ticking a set also overwrites the next set's weight **and** reps: planned 10, 6, 6 became 10, 10, 6. The wrong numbers look like your plan.
Where: `workoutStartMovements.ts:166-215` (`templateMovement` gives every working set one target weight), `workoutSets.ts:53-80`. Evidence: `bo-1`, `bo-2`. Who: everyone who does not use one weight for all sets, every session. Confirmed. An exercise added by hand does copy last time set by set (`n-log4`, 360x780), so the two routes disagree.

**F3. Split changes vanish without a question.** In Edit split and New split, the arrow, "All splits" and phone Back all drop every change. No question, no draft. The workout editor does ask. Where: `RoutinePanel.tsx:976-993`. Evidence: `sp-4` (sets 3 to 4 lost, three times). Who: anyone editing a split; painful because building one is the longest typing job in the app. Confirmed.

**F4. "Remove exercise" deletes logged sets at once, with no question and no undo.** Deleting one set has Undo; swapping has Undo; removing a whole exercise does not. It is the last item of a menu used mid-workout. Where: `WorkoutLoggerScreen.tsx:1555`; undo exists only at `:2387-2406`. Evidence: `e-28`. Who: rare, but the loss is real. Confirmed.

**F5. A missed planned day starts empty and is saved at the wrong time.** Tapping it asks "Create a new workout?", then opens an empty "Other workout" with a live clock running. The planned exercises are not there. After finishing, Monday's workout was stored as 17:08 to 17:09, 1 minute: the time I typed it. Where: `workoutFinish.ts` (`liveWorkoutTimes` used for past dates). Evidence: `t-9`, `t-10`, `t-12`, `t-13`, and the saved record. Who: anyone logging after the fact. Confirmed.

### Met in almost every session

**F6. A new account never gets a rest timer.** Settings shows Rest timer "On" beside Default rest "None" (`p-40`), so ticking sets starts nothing and nothing explains it. Where: `DefaultRestSetting.tsx:18`; default is empty. Evidence: `first-rest`. Who: every new user, until they find the setting or set a rest by hand. Confirmed. Accounts with planned rests are fine.

**F7. Starting a block makes trained exercises say "Not trained".** Training > Exercises quietly filters to the current block. After starting one, Deadlift and Hammer Curl, both done 5 days earlier, read "Not trained" and "—". The exercise page showed "0 sessions", yet an all-time "You 126 kg" beside a "Best est. 1RM 113.3 kg" with no label saying they cover different periods. The filter is only visible inside the options sheet, with no mark on its button. Where: `ExerciseLibraryList.tsx:205`. Evidence: `x-2` to `x-6`. Who: everyone who starts a block. Confirmed.

**F8. Small targets where hands are worst.** At 390x844: tick 36x36, weight 90x36, reps 54x36, RPE 50x36, rest time 62x26, add-set-between 28x28, set type 28x28, collapse 27x27, exercise tick and plate button 38x38, menu 39x39, workout time 49x13. At 360x780 reps shrinks to 45x36 and RPE to 42x36. Finish and "···" are at the top edge, out of thumb reach. Who: everyone, every set. Confirmed (also a-nav, with touch areas).

**F9. Popups arrive while you are doing something else.** The weekly review opened over Your splits and over Training, several seconds after launch. If the "already seen" answer takes longer than 4 s it is ignored, so a review seen on another device comes back (*Code*). Borders add one or more full screens after finishing or opening. Where: `App.tsx:2562-2590`, `appNoticeRules.ts:14`. Evidence: `x2`, `c-6`, `g-celeb` (440x956) for borders. My pictures of the weekly review were overwritten; a-visual has its own (`/tmp/relay-review/a-visual/tmp/s3.png`). Who: weekly at least. Confirmed (also a-visual).

**F10. Cardio cannot be saved offline.** The form says "Failed to fetch", twice, and nothing is queued. Strength workouts, weigh-ins, comments and reactions all wait and send themselves, so this is the odd one out. Evidence: `c-15`, `c-16`. Who: gyms with poor signal. Confirmed.

**F11. Editing cardio opens a strength workout.** "Set 1", "Reps 0", "Add set", "BW kg"; calories and heart rate appear only after tapping the set. The session card does not show them either. Evidence: `c-9`, `c-10`, `c-11`. Who: everyone who corrects a cardio session. Confirmed.

### Met often, hurts less

**F12. Tapping the comment button seems to do nothing.** Comments open at the bottom of the card, below the photo and exercises. On a card with a photo the box was at 977 px on an 844 px screen; the only visible change was the icon turning blue. Where: `WorkoutReactionControl.tsx:291-303`. Evidence: `f-10`, `f-11` against `f-12`. Who: everyone commenting on a card with a photo. Confirmed.

**F13. A swapped-digit weigh-in is accepted silently.** 38.1 kg after 83.3 kg saved with no question, showed a green "down 45.2" and flattened the trend chart. 832 is refused. Only the limit (above 0, up to 500 kg) is checked. Evidence: `b-7`, `b-8`. Who: occasional. Fix takes 4 taps. Confirmed.

**F14. Choosing "Private" does not make you private.** The choice looks selected at once, but only takes effect after a separate "Make my profile private" button, while the switches just below save immediately. I chose Private, left and came back: Private was still selected and the profile was still public. A small "PUBLIC" badge is the only sign. Where: `ProfileSharing.tsx:140`, `sharingChoices.ts:64`. Evidence: `p-37`. Who: few, but it is about privacy. Confirmed.

**F15. Phone Back often goes somewhere else than the arrow.** Exercise page: Back goes to Sessions, and Exercises then reopens the same exercise. Settings section: Back skips the list. A popup as the first thing after opening: Back leaves the app; I saw it with the blocks sheet and with a new-border screen. Where: `App.tsx:1163`, `:1689-1735`. Who: Android and browser users; edge swipe on an installed app was not tested. Confirmed in Chromium (also a-nav).

**F16. Home and the Start menu disagree.** After finishing the day's workout, Home said "Up next: Rest day" while the + menu offered "Upper body day". Evidence: `wo-home-after`, `wo-startmenu`. Who: every finished training day followed by a rest day. Confirmed once.

**F17. Finding exercises for a split is slower than in a workout.** On a "Push" day the list is A to Z (Back Extension, Back Squat, neck), with no pictures, recent exercises or day filter. "bench" also offered Cable Crunch. Evidence: `sp-6`. The new account's first workout has the same A to Z list on a Push day (`first-w2`). Who: split builders and new users. Confirmed.

**F18. Unclear before finishing.** Ticked and unticked working sets share the same green (also a-visual, a-nav); the finish question counts warm-ups and does not say unticked sets are left out of totals; the finish popup then shows a different count. A workout with one warm-up and nothing else still counted as a workout and added a day to the streak (29 to 30 on `sample-heavy`, `n-home` and `n-fin2`, 360x780; the 30 is read through the popup's blur). Confirmed.

**F19. Extra steps on common paths.** RPE costs 3 taps per set; saved-workout actions are below everything; ending a block has no direct button; a brand new user can pass 12 screens before Home. Confirmed.

### Wrapping and clipping (the owner's main concern)

| What breaks | Size | Evidence |
| --- | --- | --- |
| Picker filters are cut: "Body par", "Equipme" (`ExercisePicker.tsx:392`, `:403`) | 360 | `n-pick` |
| "Add selected / exercises 2" on two lines, taller than "Add superset" beside it (`ExercisePicker.tsx:484`) | 360, 390 | `n-pick2`, `first-search` |
| "Delete / set", "Rest after / set", "WEIGHT / (KG)" (`WorkoutLoggerScreen.tsx:3551`) | 360 | `n-log2` |
| "Back / Squat": two short words, two lines | 360 | `n-log` |
| Picker rows start a line with a lone "· Dec 22"; notifications with "· 23 Dec 2026" | 360, 390 | `n-pick`, `f-20` |
| Exercise list breaks names and dates while about 80 px stays empty | 360, 390 | `n-ex`, `x-1` |
| "83.3 / kg BW" on a record; "8 / weeks", "12 / weeks", "No set / date" | 390 | `wo-10`, `bl-3` |
| "Merge / exercises" button | 390 | `x-3` |
| "React to Hayden Heavy's Pull / A" | 390 | `f-9` |
| "Wednesday 23 Decem…", "February go…", "629 check-ins · latest 23…" | 360 | `n-home`, `n-body` |
| "Export data" alone on a row; "Custom" chip sits lower than the others | 390; 360 and 440 | `p-26`; `n-ex`, `g-ex` |

440x956 was clean apart from the chip. No sideways scrolling was seen on the screens I looked at. Files for 360 and 440 end in `-360x780.png` and `-440x956.png`.

---

## 3. What already works well

- **Nothing is lost to interruptions in a live workout.** Reload, closing the browser and offline all resume with sets and rest timer intact; a workout started elsewhere offers Save, Resume or Discard.
- **Planned days are fast:** one tap to start, one tap per set, sensible weights and rests filled in.
- **Offline** strength workouts, weigh-ins and comments wait and send themselves.
- **Plate calculator** in lb and kg, including a clear "nearest weight below".
- **Changing kg to lb mid-workout** converts everything correctly.
- **Deleting is careful:** the app shows the borders and badges you would lose (`x`); block, delete comment, delete split and restore all say exactly what happens.
- **Restore backup** compares backup and current counts; a wrong file gets a plain message.
- **Notifications** land on the exact comment, highlighted. Comment drafts and scroll position survive changing tabs.
- **Weigh-in** focuses the right field, accepts a comma and turns into "Update" on the same day.
- **Screenshot import** read every field of my one synthetic picture.
- **Settings search** jumps to and outlines the right section.
- **Swap exercise** ranks good replacements and can be undone.

## 4. Checked and corrected, or not covered

- With the window at half height, a set tapped *after* shrinking stays in view (`n-kb`, 360x780); one tapped *before* did not (`kb-1`). A real keyboard may behave either way. The header and rest bar leave roughly half of that window for sets.
- "Upper body day" listing squats is made-up sample data, not a fault.
- Not covered: create account (being rebuilt), a real camera or QR scan, video recording, CSV import, actually restoring a backup, replying to a comment (button seen, not used), pinning badges, dark theme beyond a glance, landscape, keeping the exercise filter after going back.
- Not verified: whether closing the first of 5 queued border screens discards the other 4. They did not return on the next opening.
