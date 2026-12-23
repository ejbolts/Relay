# Experience: what I propose to build

Round 2, category A. Base `6b2d36a1`. Paths are under `frontend/src/` unless they start with `backend/` or `mobile/`. Pictures are in `/tmp/relay-review/a-proposer/`.

**The aim:** nothing you logged gets lost, the set row is easy to hit, Back goes where you expect, and text stops breaking. Sixteen changes, no new features. Strongest first.

| # | Change | Who feels it, how often | Size | Risk |
| --- | --- | --- | --- | --- |
| 1 | Removing an exercise never loses training | Rare, but it blocks saving a workout | S | Low |
| 2 | A set row you can hit | Everyone, every set | M | Medium |
| 3 | Back does what you expect | Everyone, most sessions | M | Medium |
| 4 | Change a weight in one tap | Everyone, every workout | S | Low |
| 5 | Small wraps on the main screens | Everyone, daily | M | Low |
| 6 | Home cards that work at half width | Anyone who makes cards smaller | S | Low |
| 7 | Back-off sets keep their own weight | Anyone who drops weight after a top set | M | Medium |
| 8 | Unsaved changes are never silent | Split editors; anyone changing privacy | S | Low |
| 9 | Errors, loading and missing photos you can read | Everyone, now and then | M | Low |
| 10 | Cardio saves without signal | Cardio in gyms with poor signal | M | Medium |
| 11 | Readable in both themes | Everyone, daily | S | Low |
| 12 | Opening a session or comments keeps your place | Everyone, often | S | Low |
| 13 | Popups wait for Home | Everyone, weekly | S | Low |
| 14 | A missed day opens with its plan | Anyone logging late | S | Low |
| 15 | Body history and menus match the app | Everyone who weighs in or logs | M | Low |
| 16 | Dialogs and toasts close as smoothly as they open | Everyone, daily, but subtle | S | Low |

Two small extras that other proposals wait for (weigh-in question, cardio editing) follow after 16.

**How this was checked.** Every plan was read against the code. Changes 2, 4, 5 (the exercise list) and 6 were also tried as layouts in the running app at three or four widths, in light mode, on sample accounts. The rest are plans only.

**The wrapping sweep (`a-wrap.md`) was not finished** when I wrote this. I used its partial results: 225 screen states at 390 px, and some at 320 to 360 px. Its final list should be added to change 5 before building.

---

## 1. Removing an exercise never loses training

**What you notice.** Drop one half of a superset and the workout still saves. Remove the wrong exercise and you can undo it.

**Evidence.** `a-workflows` F1: after removing one of two superset exercises, Finish shows "WORKOUT FINISHED", then the server refuses the save. Trying again fails the same way. Seen twice. F4: "Remove exercise" deletes logged sets with no question and no undo, although deleting one set and swapping both have Undo.

**Plan.**
- `workoutSupersets.ts`: new pure `dissolveLoneSupersets(movements)`. The same rule is already written inline in `workoutTypeSwap.ts:165-170`; use the shared one there too.
- `WorkoutLoggerScreen.tsx:1555` `removeMovement`: apply it, and keep the exercises as they were for Undo, the way `swapUndo` does.
- `workoutFinish.ts` `finishedWorkoutInput`: apply it once more when saving. Native uses this function and has the same fault (`mobile/src/features/workout/loggerState.ts:781`), so both apps and already broken drafts are fixed.
- `backend/app/tracker.py:834-841`: treat a superset of one as no superset instead of answering 422. No backend test asserts that 422. This rescues installed older apps and workouts already waiting on a phone.
- Same behaviour as native for the question: ask only when the exercise has a ticked set.

**Copy.** Dialog: "Remove Back Squat?", "Its logged sets will be removed too.", buttons "Keep" and "Remove". Toast: "Back Squat removed", action "Undo". Both are native's words.

**Judge by.** Repeat F1 online and offline: refused today, saved after. Tests: remove from a group of two and of three; undo restores order, sets and superset; server accepts a lone key.
**Can go wrong.** Undo after another edit must not throw that edit away: put back only the removed exercise and its superset, and skip it if it is already there.
**Leaves out.** Nothing from F1 and F4.

## 2. A set row you can hit

**What you notice.** The tick, weight, reps and rest are bigger and stop moving when you tap. Done sets look done. A second tap by accident no longer unticks.

**Evidence.** `a-workflows` F8 and `a-nav` 10, 11, 22, 23: tick drawn 36x36, reps 54x36, rest 62x26, insert 28x28 at 390 px. Ticking opens the "0.99x BW" line and moves rows by 23 to 26 px. A second tap unticks (5 of 5). `a-visual` 24: unticked sets are already green. For screen readers, "Complete set 2" is the row shown as "1".

**Layouts compared** (`cmp-row-light-320.png`, `-360`, `-390`, `-440`):

| | Today | **A, chosen** | B, native's columns |
| --- | --- | --- | --- |
| Weight / reps / RPE at 360 | 80x36 / 47x36 / 44x36 | 80x48 / 47x48 / 44x48 | 94x40 / 74x40 / 44x48 |
| Tick drawn | 36x36 | 40x40 | 44x40 |
| Card height at 360 | 586 | 593 | 579 |
| Drag handle | yes | yes | **gone** |

I choose A. B has the widest fields, but it removes the handle, which `mobile/PARITY.md` lists as a difference by design.

**Plan.**
- `pulse.css:4155-4480`: values fill the 48 px row; tick 40x40 with the touch area grown 3 px into the gaps; rest rows 36 px high with a 32 px pill (native's height) and a 44 px touch area.
- `workoutSetColours.css:43-47`: unticked rows are plain, and only the number keeps the set-type colour. Ticked rows get the fill, as in native.
- `WorkoutLoggerScreen.tsx:3379`: move the "0.99x BW · at 83.3 kg BW" line out of the row, to one line under the last set. Set rows then never move when you tick. This exact place was not in my trial.
- `checkSet` (`:3090`): ignore an untick within 700 ms of the tick on the same set. Compare the two taps' own `event.timeStamp`, so a slow phone does not stretch the gap.
- Names: "Complete set 1, Back Squat", using the visible number (`setNumberLabels`), and "warm-up" for a warm-up. The name stays the same when ticked and only `aria-pressed` changes. The exercise heading reads "Back Squat"; the link inside it says "history". About 44 label strings in 4 test files need the new words, with the same checks.
- `Icon.tsx:39`: the "···" and "⋮" dots are about 1.35 px wide; draw them as filled 3.5 px circles.

**Judge by.** Measured sizes at 320 to 440 px, before and after. At 360 and wider I expect every row control at 44 px or more. **At 320 px reps and RPE stay at about 42 and 40 px wide**; there is no room without dropping a column. Rows moved by a tick: 23 to 26 px today, 0 after.
**Can go wrong.** Someone who wants to untick at once must wait 0.7 s. Test the four set types in dark, OLED and Stained. Dark was not tried.
**Depends on.** After 1. The performance proposer may split up `WorkoutLoggerScreen.tsx`: agree who goes first. This change is mostly CSS and labels, so it is the easier one to move.
**Leaves out.** Finish and "···" out of thumb reach (F8): moving them is a new layout for the whole screen. Collapse chevron width.

## 3. Back does what you expect

**What you notice.** Back closes the menu that is open, then steps back one place. From an exercise you return to the list. From a settings page you return to Settings. From a tab you reach Home before the app closes.

**Evidence.** `a-nav` 1 to 7 and 9, all seen: Back leaves the app from every tab; an exercise goes to Sessions; a settings page goes to Home; a minimised workout comes back twice; Back in a workout menu minimises the whole workout; Home's edit mode is ignored. `a-workflows` F15 found the same.

**An earlier decision, kept.** Tabs replace the history entry on purpose (commit `3b0b250f`, "so Back no longer replays every tab switch"). I keep that. Back still never replays tabs; it only stops at Home once.

**Plan.** `App.tsx`, `appNavigation.ts`, `overlayBack.ts`, `LiveWorkoutSheet.tsx`, `HistoryScreen.tsx`, `AppTabBar.tsx`. One commit per point.
- *Menus.* `overlayBack.ts` only knows dialogs. Add a small list of open layers: `useBackLayer(open, close)`. Used by the exercise menu, set-type menu, set editor, workout details, "···" menu and Start menu. `closeTopOverlay()` closes dialogs first, then the newest layer. Escape in `LiveWorkoutSheet.tsx:138` asks it before minimising.
- *Tabs.* `selectMainTab`: leaving Home pushes one entry. Other tabs keep replacing it. Tapping Home replaces that entry with Home at once and then steps back over it, so the existing test "switches main screens in place" still ends on Home at index 0.
- *Exercise and settings pages.* `AppHistoryState` gets an optional `view`, so opening one pushes an entry and Back closes it. The header arrow uses the same path.
- *From a workout.* An exercise opened from a workout says "Back to workout" and returns there (`WorkoutLoggerScreen.tsx:3685`, `HistoryScreen.tsx:497`).
- *Minimise.* Minimising steps back when the entry below is the screen you came from, instead of adding one.
- *Home edit mode.* It becomes a layer: Back asks if something changed, else it just ends.

**Copy.** Home edit mode: "Discard changes?", "Your changes to Home will be lost.", "Keep editing", "Discard" (native's words).

**Judge by.** A table of 10 places and where Back lands, scripted before and after. Today 9 of `a-nav`'s 9 cases are wrong; I expect 8 fixed.
**Can go wrong.** Two fast taps (Home, then Training) while the step back is still under way: hold the second until it lands, and test it. iPhone's edge swipe uses the same function (`App.tsx:2593`), so check it in the installed app. Suggestion, not tested on Android/iOS.
**Depends on.** Build alone: other `App.tsx` changes come after it.
**Leaves out.** `a-nav` 8: a popup opened as the very first thing, then Back, still leaves the app. Fixing it needs a history entry for every popup. Dragging the page behind a dialog (36), and keyboard order (29 to 32) except where a layer fixes it.

## 4. Change a weight in one tap

**What you notice.** Open a set and tap "+ 2.5 kg". No keyboard. Exercise names fit on one line more often.

**Evidence.** `a-workflows` 1.2: "same as last time but +2.5 kg" for 5 exercises costs 24 taps and 15 typed characters, and there is no step button. "Back / Squat", "Delete / set", "Rest after / set" and "WEIGHT / (KG)" break at 360 px.

**Layouts compared.**
- *Editor* (`ed-cmp.png`): **E1, chosen**: a row with "− 2.5 kg" and "+ 2.5 kg", 44 px high, under the fields. Adds about 52 px, only while a set is open. E2 (steps beside the weight) moves the tick away from your thumb. E3 (one step in the tools line) overflows at 320 and 360.
- *Header* (`hd-cmp.png`): **H2, chosen**: the plate button moves to the empty right end of the column heads. "Back Squat" fits one line at 360 and "Romanian Deadlift" at 390 (two whole words over two lines at 360). H1 (buttons on their own row) makes every card about 40 px taller.

**Plan.**
- `repProgression.ts`: export the existing step (2.5 kg / 5 lb, inside `nextWeightKg`) and a small `steppedWeight(weight, direction, unit)`.
- `WorkoutLoggerScreen.tsx` set editor (~3540): the step row; labels "Rest after" and "Delete", with "set 2" only in the accessible name. Move `TipSlot id="plates"` with its button.
- Column head "KG" or "LB", spoken as "Weight in kilograms".
- The step is the one the "try 82.5 kg" line already uses: exactly 2.5 kg or 5 lb, with no rounding to a plate. 82.5 kg goes to 85; an odd 187.4 lb goes to 192.4.

**Judge by.** Repeat the walk: 15 characters to 0, with one tap more per exercise. Screens at 320 to 440.
**Can go wrong.** At 320 px "Delete" still ran slightly over in my trial; let the rest select shrink. Small dumbbells do not go up by 2.5 kg; typing stays as it is.
**Depends on.** After 2 (same rows). Shared step function: parity line, since native has no step row.
**Leaves out.** RPE in fewer taps (F19).

## 5. Small wraps on the main screens

**What you notice.** Names, dates and buttons stay in one piece, from the smallest phone up.

**Evidence.** `a-workflows` wrapping table; partial sweep results. Each row is one small fix:

| What breaks | Fix, in the owner's order | Where |
| --- | --- | --- |
| Exercise list: "Dec / 22", names on 2 to 5 lines | More room: the grey line runs under the name, across the help button and the small chart | `exerciseList.css:217-330` |
| Picker filters cut to "Body par", "Equipme" | More room: two equal columns, buttons below at 360 and under | `ExercisePicker.tsx:392`, `pulse.css:5224-5245` |
| "Add selected / exercises 2" | Shorten: "Add 2 exercises" | `ExercisePicker.tsx:484` |
| Picker rows: names breaking, lines starting with "·" | Rearrange: dot belongs to the item before it, items never split | `pulse.css:5278-5290` |
| "8 / weeks", "No set / date" | Rearrange: two by two instead of four across | `trainingBlocks.css:236` |
| "Merge / exercises" | Rearrange: full-width buttons, stacked | `exerciseList.css:203` |
| "Export data" alone on a row | Rearrange: two by two | Settings data section |
| "React to Hayden Heavy's Pull / A" | Rearrange: title "React", workout on the line above | `WorkoutReactionControl.tsx:282` |
| "· 23 Dec 2026" starting a line | The date gets its own line; "Today" and "Yesterday" where true | `FollowNotifications.tsx`, `.css` |
| "Wednesday 23 Decem…" at 360 | Shorten: "Wed 23 December" when narrow | `homeDateLine.ts` |
| "83.3 / kg BW", "2,750 / lb" | Number and unit in one unbreakable span | `HistoryWorkoutCard.tsx`, `SharedWorkoutDetail.tsx`, `workoutPr.ts` views |
| Last chart date 6 px past the edge | Align the last label to the right | `PulseCharts.tsx:974` |
| Split editor scrolls sideways with an exercise menu open (443 in 390) | Keep the menu inside the screen | `routines.css:898-910` |

**Layouts compared for the exercise list** (`ex-cmp.png`; 10 rows of `sample-heavy`):

| | Today | X1: chart under the number | **X2, chosen: grey line below everything** |
| --- | --- | --- | --- |
| Grey lines broken at 390 / 360 / 320 | 10 / 10 / 10 | 2 / 6 / 10 | **0 / 0 / 0** |
| Names on two lines or more at 390 / 360 | 4 / 4 | 0 / 1 | 2 / 4 |
| Average row height at 390 / 360 / 320 | 87 / 87 / 120 | 96 / 96 / 97 | **78 / 80 / 90** |

**Judge by.** The scripted check before and after at 320, 360, 390 and 440, on `sample-regular` and `sample-edge`. I expect most listed states at zero; typed names may still use two lines and "…".
**Can go wrong.** A truncated name with no way to see it in full. Every name that can end in "…" must open something that shows all of it.
**Depends on.** Before the features proposal's change 9 (same rows). Their change 1 fixes the week card's header, so I leave that one.
**Leaves out.** Up next pairs such as "Romanian / Deadlift": two whole words on two lines, and one column would make the card taller. Admin console.

**Should the check run automatically?** Not in the pull request checks. It needs Chromium, a built app and a seeded server, and CI has none of these. One size of 57 to 95 states took 7 to 11 minutes on this loaded machine; the whole frontend job is limited to 15. Line breaks also depend on fonts, so it could fail for no reason. Keep the scripts with the review tools, and have builders run them for the screens they touch. A nightly job can come later, once the list is at zero.

## 6. Home cards that work at half width

**What you notice.** Make Up next a small card and it reads "Up next" again, not one letter per line. Dates in the week strip stay whole.

**Evidence.** New in this round, from the partial sweep and my own run (`home-half.png`, `home-third.png`). At half width on a 390 px phone "Up next" is written as six lines of one letter. At 320 px "Edit split" runs into the next card and the dates split into "2 / 1". At a third, names become "Ba / c…". Any card can be made half width with one tap in Edit Home.

**Plan.** `homeLayout.css:405-520` only, in the existing container rules:
- Under 290 px: the label gets its own line, Skip and Edit split sit below it. `overflow-wrap: anywhere` becomes `break-word`, so short words stay whole.
- Under 180 px: the week strip becomes four days over three.
- Under 130 px: the set goes below the exercise name, and links stack.
- The training block card keeps its lines together at the top instead of spreading them out.
- "Start workout" becomes "Start" under 180 px; the full words stay in the accessible name (one line in `TodayScreen.tsx`).

**Tried:** the first card row is 61 px shorter at 390 px, and nothing overlaps at 320 to 440 at half width. **Not solved at a third:** Sets per muscle, Check-in and Friends still overflow at about 88 px of text width. A card only gets a third by being dropped into a gap that size.
**Judge by.** The check's "every card, compact" state, before and after.
**Can go wrong.** Little; full-width cards are untouched.
**Leaves out.** Stopping large cards from shrinking to a third. That is a shared layout rule and would change saved layouts: the owner's decision.

## 7. Back-off sets keep their own weight

**What you notice.** You did 40, 35, 35 last time. Next time shows 40, 35, 35, not 40, 40, 40.

**Evidence.** `a-workflows` F2, seen both ways: 40, 35, 35 came back as 40, 40, 40. And ticking a set overwrote the next one, so a plan of 10, 6, 6 reps became 10, 10, 6.

**Is it a rule?** Half of it. `docs/TECHNICAL-REFERENCE.md` (~442) says working sets without a planned weight get the target weight, and a test states it (`workoutStartMovements.test.ts:126`). But `repProgression.test.ts:73` says back-off sets are lighter on purpose and must not be judged. So I refine the rule and keep it for straight sets.

**Plan.** All in shared modules, so both apps change.
- `workoutStartMovements.ts` `templateMovement`: a blank working set whose matching set last time (`matchingLastSessionSet`) was at least 10% lighter than that day's heaviest is a back-off set. It keeps its own last weight and reps. All others get the target weight as now. A small drop from tiredness (80, 80, 77.5) still becomes 80, 80, 80.
- Mark those rows in the draft with an optional `backOff`. Old drafts without it work as today; it is not saved with the workout.
- `workoutSets.ts:53` `suggestNextSetFromLoggedSet`: do not carry onto a back-off row. And do not carry when the ticked set was left exactly as suggested: nothing changed, so there is nothing to pass on.
- Update the sentence in the technical reference and the parity file.

**Judge by.** The existing tests stay unchanged. New ones: 40/35/35, 80/80/77.5, 10/6/6 reps, and "+2.5 kg on the first set still moves the next two".
**Can go wrong.** 10% is my judgement, not a researched figure. Someone who failed badly last time keeps a light set once.
**Depends on.** Before the features proposal's change 7 (same file, another function).

## 8. Unsaved changes are never silent

**What you notice.** Leaving the split editor asks before it drops your work. Choosing "Private" says plainly that it is not done yet.

**Evidence.** `a-workflows` F3: the arrow, "All splits" and Back drop every change; lost three times out of three. A 15-exercise split takes about 45 taps. F14: Private looked selected after leaving and returning, while the profile was still public.

**Plan.**
- `RoutinePanel.tsx` `RoutineEditor`: compare `value`, `inUse` and `startDate` with the start; if something changed, `onClose` and `onShowAll` show the existing dialog (`WorkoutEditGuard.tsx`). `PopupDialog`'s Back, Escape and phone Back already go through `onClose`, so all four ways are covered.
- `ProfileSharing.tsx:160`: a line above the confirm button while a change waits. The choice goes back to the saved one when you leave the page. Tested behaviour stays: nothing changes until you confirm.
- `mobile/PARITY.md`: native's split editor should be checked for the same fault; I found no guard in `mobile/src/app/split/edit.tsx`.

**Copy.** "Discard changes?", "Your changes to this split will be lost.", "Keep editing", "Discard". Sharing: "Not changed yet. Your profile is still public."

**Judge by.** Tests for each way out, with and without changes; none asks when nothing changed.
**Can go wrong.** Adding and removing the same exercise must not count as a change: compare content, not taps.
**Leaves out.** A saved split draft. Asking is enough. Typed cardio and measurement values that Back drops: short forms; backlog.

## 9. Errors, loading and missing photos you can read

**What you notice.** An error in light mode is dark text on pale red, with a proper Retry button. A photo that can't load says so. Training does not jump as it loads.

**Evidence.** `a-visual` 3: error boxes are near-black in light, 3.3:1, about 34 places. A missing workout photo is a blank grey box 408 px tall. Layout shift: Home 0.138 + 0.046, Training 0.144 (0.1 is the usual limit). Training and Body load behind Home's outline with no title. "Request failed (500)Retry".

**Plan.**
- `styles.css:4805-4811`: use the theme's colours. Light: `#9f2626` on a 10% red tint, 6.5:1 (calculated). Dark looks the same as today.
- `api.ts:372`: when the server sends no message: "Something went wrong on our side. Try again." The code goes to the console.
- Retry next to an error is always a real button with a gap (Body's is glued to the text).
- `WorkoutPhotos.tsx:150`: a failed photo becomes a short tile, 96 px high, with an icon and "Photo not available". Tapping tries again. The photo's place is kept while it loads.
- `CardioScreen.tsx:320`: while loading, the week strip keeps its height instead of showing nothing, so the calendar is not pushed down 160 px.
- `App.tsx:2788`: Training and Body get an outline with their own title and shape. Social's is the model (its shift is 0).

**Judge by.** Contrast in both themes and all looks; layout shift on Training under 0.05 (from 0.144). For Home I expect some gain only, because Up next arrives late: performance's area.
**Can go wrong.** An account with no cardio must not see an empty strip appear and vanish: only keep the space when last known data had cardio.
**Boundary.** "Never claim the account is empty while we don't know" (`a-visual` 1 and 2) is the performance proposer's. Build theirs first, then this.

## 10. Cardio saves without signal

**What you notice.** Log cardio in a basement gym. It says it is saved on this phone, and sends itself later.

**Evidence.** `a-workflows` F10: "Failed to fetch", twice, nothing kept. Workouts, weigh-ins, comments and reactions all wait and send themselves.

**Plan.**
- New shared `cardioSessionQueue.ts` with the rules, built like `bodyMeasurementQueue.ts`, and `cardioSessionStore.ts` for storage, like `bodyMeasurementStore.ts`: same account ownership, lock and retry waiting.
- `backend/app/tracker_schemas.py:929`: optional `client_session_id` on `CardioSessionCreate`. `create_cardio_session` stores it on the workout it already creates. That column and its unique index exist (`models.py:995`, `:1036`), so no migration. The same id twice returns the first session.
- `CardioScreen.tsx save()`: put it in the queue, then send. New sessions only; edits still need a connection and say so.
- The week strip shows a waiting line. A refused one offers Retry and Discard, as weigh-ins do.

**Copy.** Toast: "Cardio saved on this phone". Strip: "1 cardio session waiting to send". Refused: "This cardio could not be saved. [reason]", "Retry", "Discard".

**Judge by.** Offline save, close, reopen, reconnect: exactly one session. Server test: same id twice, one row; without the id, as today.
**Can go wrong.** Records are only known after sending, so that toast shows later or not at all. Signing out must keep the queue with its owner, as the weigh-in store does.
**Leaves out.** Offline screenshot reading (needs the server). Native keeps its own form: parity line.

## 11. Readable in both themes

**What you notice.** Coming days in the calendar are readable in dark. The block bar's name is readable in light.

**Evidence.** Measured by `a-nav` and `a-visual`: coming days 1.24:1; block name 2.46 to 3.21:1; badge 3.23:1; grey text on the light page 4.44:1. In light, picker text sits in grey boxes.

**Plan.**
- `pulse.css:1863` and `styles.css:839`: coming days use the muted colour with no fade; the ring keeps its own strength. They stay quieter than past days by weight, not by being invisible.
- `trainingBlocks.css:111, 123`: white label on the current block in light: 6.1:1 (blue) to 7.9:1 (neutral) across all six accents, calculated from `appearanceChoices.ts`. The four other block colours (`tone-0` to `tone-3`) are the same in both themes and keep the dark label. Dark keeps its dark label.
- `lightMode.css:19, 27`: `#69727a` becomes `#636c74`: 4.89:1 on the page, 5.35:1 on cards.
- `auth.css:870`: white on the darker red in dark mode too.
- `lightMode.css:261-264`: remove the grey picker boxes that `pulse.css:5278` had removed.
- One rule for all search placeholders: the muted colour.
- Small misses in light from `a-nav` 21: "Finish" (4.15:1), "Delete set" (4.4), the W badge (4.42). One shade darker each. The Finish and set rules sit in the logger's CSS: do these after 2.
- *Blank sixth calendar row,* as its own commit. Six rows are deliberate (`mobile/src/features/training/calendarModel.ts:145`), so that swiping months does not move the page. Keep the six rows in the data. Set the visible height from the month on screen, and change it once, 200 ms, after a swipe has settled. Only 3 months in 2026 and 2 in 2027 need six rows (weeks from Monday). Saves about 55 px on Training. If a reviewer dislikes the movement, drop this commit.

**Judge by.** Contrast for all six accents, both themes, OLED and Stained: 4.5:1 or better.
**Can go wrong.** The muted grey is used everywhere; look at every tab once.
**Leaves out.** Fewer font sizes and corner radii (45 and 21 in use): a long clean-up nobody would notice in one release.

## 12. Opening a session or comments keeps your place

**What you notice.** Open a workout on Training and it unfolds while the rest slides down. Tap the comment button and the comments come into view.

**Evidence.** `a-visual` 4.2: everything below jumps in one frame; closing is instant. `a-workflows` F12: on a card with a photo the comment box opened at 977 px on an 844 px screen, so the tap seemed to do nothing.

**Plan.**
- `HistoryWorkoutCard.tsx`: use the existing `useHeightAnimation` (`motionHooks.ts:224`) on the card. `pulse.css:5533` keeps only the fade.
- Closing a long session whose top has scrolled away: bring its summary back into view first.
- `WorkoutReactionControl.tsx` `show('comments')`: once open, scroll just enough to show the last comments and the text field. It must not steal focus, or the keyboard would open.
- "+2 exercises" on a post uses the same glide.

**Motion.** Trigger: your tap. It shows where the detail came from and what moved. 340 ms, the same as logger cards and comments. Reduced motion: no movement; the scroll jumps. Cost: animating height redraws the list each frame. `a-visual` measured 34 frames a second for today's jump at 4x slowdown on a loaded machine. If it is worse than logger cards, animate only what is on screen.
**Judge by.** Position of the tapped row before and after: same place. Comment field inside the screen on a card with a photo.
**Can go wrong.** Long sessions (48 sets) are heavy; test with `sample-edge`.
**Depends on.** Before the features proposal's 10 (Repeat button, same card).

## 13. Popups wait for Home

**What you notice.** The weekly review opens on Home, never over your workout. One popup per visit.

**Evidence.** `a-workflows` F9, `a-visual` 10, `a-nav` 33 and 34: the review opened over Training, Social, Your splits and a just-opened workout. If the answer "already seen" takes over 4 s, it comes back on another device. `sample-edge` got a border screen 0.7 s after closing the review.

**Plan.**
- `App.tsx:2562`: `enabled` also needs `tab === 'dashboard'`, no live workout sheet and no Home edit mode. Once open it stays until closed. The bell still opens it any time.
- `appNoticeRules.ts`, `appNotices.ts:45`: if the account's answer is late, do not open the review by itself in this visit. What's new keeps its 4 s rule.
- `launchPrompts.ts`: add `'unlock'` to the list, so a border and a review never follow each other on the same opening. After finishing a workout the border still shows.

**Judge by.** Tests: slow answer, tab changed while waiting, border and review both due.
**Can go wrong.** Someone who never stays on Home sees the review later; the bell still shows it.
**Boundary.** What is inside these popups belongs to the features proposal (3 and 12). Build their 3 first.
**Leaves out.** The rest timer for new accounts (F6). "None" is the owner's choice (`dca3df0a`). The explaining line is in the features proposal's 7.

## 14. A missed day opens with its plan

**What you notice.** Tap Monday's missed workout on Wednesday and Monday's exercises are there. It is not saved as if you trained this minute.

**Evidence.** `a-workflows` F5: an empty "Other workout" opened with a clock running, and Monday's session was stored as 17:08 to 17:09, 1 minute.

**Plan.**
- `plannedDay.ts`: a past missed day also gives a training plan. The calendar already knows which type was missed (`calendarDayLook.ts:31`), but `plannedDayOn` answers "none" for the past. Only by-date splits have a fixed plan; workout-following splits keep today's question.
- `calendarCreatePrompt` and `CalendarCreateWorkoutDialog.tsx`: offer that plan. `startOnDay` already takes one (`App.tsx:1998`).
- `workoutResume.ts` `liveWorkoutTimes`: no start and end time when the workout's date is not today. The duration is left empty unless you set it. Shared, so both apps gain.

**Copy.** "Log Monday's workout?", "Push was planned for Mon 21 Dec.", buttons "Log Push", "Empty workout", "Cancel".

**Judge by.** Tests: past planned day, past free day, a workout started before midnight and finished after (keeps its times).
**Can go wrong.** The server must accept no duration: it does (`tracker_schemas.py:351`), and it works one out only from both times. Check that history shows "–" and not "0 min".
**Leaves out.** Correcting a live workout's time: still awaiting the owner's decision in `docs/FEATURE-DECISIONS.md`.

## 15. Body history and menus match the app

**What you notice.** The measurement history looks like the rest of Body. The three menus look like one app.

**Evidence.** `a-visual` 6 and 7: warm greys and another blue, 8 px padding where cards have 16, a browser triangle. The exercise menu has 5 px corners, lines and 11.8 px text; the workout menu 14 px corners, no lines and 14 px text; the Body row menu is a third style.

**Plan.**
- `styles.css:1467-1492`, `4512-4624`, `6134`, `6620-6640`: move the Body rules to a new `bodyHistory.css` with the app's colours and spacing. Date with its year on one line. Chevron instead of the triangle.
- New `appMenu.css` with the workout "···" menu's look (`liveWorkout.css:266-322`), used by the exercise menu (`styles.css:6363-6431`) and the Body row menu. Rows 44 px high. Same items, same order.
- Weight change is grey, or green when it moves towards your goal; no more "down is green" with a goal to gain. The rule for the goal's direction exists (`weightGoalReached`).

**Judge by.** Pictures side by side in both themes at 360 and 390.
**Can go wrong.** Old rules are layered; delete them rather than adding a fourth layer.
**Leaves out.** Log cardio, Videos and the split editor's browser selects (`a-visual` 15): each is its own redesign.

## 16. Dialogs and toasts close as smoothly as they open

**What you notice.** A centred popup fades away instead of vanishing in one frame.

**Evidence.** `a-visual` 4.2: dialogs, full-screen editors and toasts have 220 to 260 ms in and 0 ms out. Sheets already do both.

**Plan and motion.**

| Trigger | Helps you see | Out | Reduced motion |
| --- | --- | --- | --- |
| ×, Escape, tap outside a dialog | You are back where you were | Fade, 98% size, 140 ms | None, closes at once |
| Back from a full-screen editor | You went one level up | Slides right, 200 ms | None |
| Toast ends or is dismissed | It ended; it wasn't a glitch | Fade and 8 px, 160 ms | None |
| Settings page and back | Deeper or back | The app's slide, 300 ms | None |

- `PopupDialog.tsx` `dismiss`: the path sheets use, with a duration per type. Buttons that do something ("Delete", "Save") still close at once, so no action waits.
- `popupDialog.css`, `toast.css`, `Toast.tsx`; Settings uses the existing slide classes.
- *Tried and dropped:* fading a copy of the dialog. Copying 144 elements took 74 ms or more at 4x slowdown on this loaded machine.

**Cost.** Only opacity and transform. The blurred backdrop is already known to be slow: fade the dimming, not the blur.
**Judge by.** Frame times at 4x slowdown, no longer frame than today. Tests that expect a dialog to be gone at once must wait, as the sheet tests do (`SHEET_CLOSE_MS`). 55 test files touch dialogs; I did not count how many are affected.
**Can go wrong.** Everything feels slower if it is longer than this. **The weakest of the list: drop it first.**

---

## Two small extras other proposals wait for

**17. "Is that right?" for an unlikely weigh-in.** F13: 38.1 kg after 83.3 kg saved without a word. New shared `unusualWeighIn(previous, next)`: ask when a check-in is over 10% away from the last one within 60 days. Dialog like the one for heavy sets (`setEntryConfirmation.ts`): "Is 38.1 kg right?", "Your last check-in was 83.3 kg, 2 days ago.", "Change it", "Save 38.1 kg". `TodayScreen.tsx`, `BodyCompositionScreen.tsx`. Size S. The goal message (their 14) needs it.

**18. Editing cardio shows cardio.** F11: "Reps 0", "BW kg", "Add set"; calories and heart rate only after tapping the set. For a workout with only cardio, `WorkoutLoggerScreen.tsx` opens its one entry already unfolded, shows Time, Distance and Calories on top, and hides reps and body weight there. The session card also shows calories and heart rate. Same editor and same save, so their change 11 needs nothing extra. Size S.

---

## Building in parallel

| Lane | In this order | Mainly touches |
| --- | --- | --- |
| A, logger | 1, 2, 4, then 18 | `WorkoutLoggerScreen.tsx`, `workoutSupersets.ts`, `workoutFinish.ts`, logger part of `pulse.css`, `workoutSetColours.css` |
| B, navigation | 3, 13 | `App.tsx`, `overlayBack.ts`, `appNavigation.ts`, `LiveWorkoutSheet.tsx`, `launchPrompts.ts` |
| C, text | 6, 5 | `homeLayout.css`, `exerciseList.css`, `ExercisePicker.tsx`, `trainingBlocks.css`, `FollowNotifications.*` |
| D, start rules | 7, 14 | `workoutStartMovements.ts`, `workoutSets.ts`, `plannedDay.ts`, `workoutResume.ts` |
| E, look | 11, 9, 15 | `lightMode.css`, `styles.css`, `WorkoutPhotos.tsx`, `CardioScreen.tsx`, new `bodyHistory.css`, `appMenu.css` |
| F, saving | 8, 10, 17 | `RoutinePanel.tsx`, `ProfileSharing.tsx`, cardio queue, `tracker.py` |
| G, motion | 12, 16 | `HistoryWorkoutCard.tsx`, `WorkoutReactionControl.tsx`, `PopupDialog.tsx`, `Toast.tsx` |

**Shared files**
- `WorkoutLoggerScreen.tsx`: 1, 2, 4, 18 strictly in order, then the features proposal's 7 and 8. **3** adds one line per menu: build after 1, rebase on 2.
- `App.tsx`: 3 first; 9, 13 and 14 are a few lines each, after it.
- `styles.css`: 9 (4805), 11 (839), 15 (three blocks), 5 (none if rules go in each part's own file). New rules never go into `styles.css`; only old lines are changed or removed.
- `pulse.css`: 2 (4155-4480), 5 (5224-5290), 11 (1863), 12 (5533). Far apart, so they merge cleanly.
- `trainingBlocks.css`: 5 and 11. `CardioScreen.tsx`: 9 then 10. `TodayScreen.tsx`: 6 and 17.
- `frontend/release.json`, `docs/RELEASE-NOTES.md`, `mobile/PARITY.md`: one person reconciles them.

**With the other proposals.** Before theirs: 1, 2, 4 and 7 before features 7 and 8; 5 before features 9; 12 before features 10; 17 before features 14. After theirs: 13 after features 3; 9 after performance's empty-state fix. If performance splits `WorkoutLoggerScreen.tsx` or `App.tsx`, do 1 and 3 first (small and protective), then their split, then 2 and 4. Their file did not exist when I finished.

**If only five can be built:** 1, 2, 3, 5, 7. **Cheap and safe if there is room:** 6, 8, 11, 13, 17.

## Leave out

| Idea | Why |
| --- | --- |
| Default rest for new accounts (F6) | "None" was the owner's explicit choice in November |
| Home says "Rest day" while Start offers "Upper body day" (F16) | Deliberate: `App.tsx:533`. The menu offers the next day on purpose |
| kg in one place, tonnes in another (`a-visual` 9) | Deliberate per screen. Only the weekly review mixes both in one tile; that belongs to features 12 |
| RPE in fewer taps, saved-workout buttons at the top, "End block today" (F19) | Real, but new layouts. Next release |
| Split builder with templates, pictures and day filter (F17) | A new workflow, and close to PR #676 |
| No past session visible on Training's first screen (`a-nav` 38) | Needs a new order for the whole tab. Changes 9 and 11 give back up to about 55 px |
| One word for "Bodyweight", "Weight" and "Check-in"; date order on US phones (`a-visual` 16, 17) | Many files for little feel. Do it with the next Body work |
| Home's header: five icons and a lower title (`a-visual` 12) | The "Web beta" row causes it and will go away with the beta |
| Exercise initials instead of pictures in the list | Belongs to PR #676 |
| Arrow keys in the calendar, a skip link, headings on overlay screens (`a-nav` 25, 30) | Worth doing, as one accessibility pass after navigation settles |
| Pull to refresh, landscape, Save hidden by the keyboard | Need a real phone to judge |
| Fewer font sizes, radii and shadows | Risky clean-up without a visible result |
| Two-step sign-up | Already being built |

## What I ran and what I did not

- **Ran** (built app at the base revision, port 8251, sample accounts, light theme, layouts tried by injecting CSS or moving elements): the set row at 320, 360, 390 and 440 px; the open set editor and the exercise header at 320, 360 and 390; the exercise list at 320, 360 and 390; Home cards at half and a third, 320 to 440; the cost of copying a dialog.
- **Read, not run:** everything else. Contrast figures for new colours are calculated, not measured on screen.
- **Not done:** dark theme for the trials, `sample-edge` in the logger, a real keyboard, any real phone or Safari. Native was read, never run; anything about it is a suggestion, not tested on Android or iOS.
- **Not available:** the finished wrapping sweep and the performance proposal.
