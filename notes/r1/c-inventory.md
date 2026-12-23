# C-inventory: what Relay offers today, and its unfinished edges

Round 1, investigation only. No repository file was changed. Code references are to `develop` at `6b2d36a1` (v1.5.0, pending). Frontend paths are under `frontend/src/`, backend paths under `backend/app/`.

**How it was checked.** I drove the built web app at 390x844 on a private sample copy (port 8151, now stopped) with sample-regular, sample-heavy, sample-new, sample-edge and an account I signed up in the app (sample-first). "Seen" means I saw it on screen; "code" means I only read it. The three-week return and the Monday review used a moved browser clock, so the server's own date stayed at 23 December. No test suite was run. The native app was not run; everything about it is from its code. Screenshots are in `/tmp/relay-review/c-inventory/shots/`.

## 1. Lead: why the two workout counts differ

**They count different things. Home's rule was chosen on purpose; the Training header was left on the old rule, and both say "workouts".**

| Where | Counts | Code |
| --- | --- | --- |
| Home > Profile card, "Workouts" | Every workout except cardio-only ones | `TodayScreen.tsx:476` reads `strength_workouts`, falling back to `total_workouts` |
| Training header, "N workouts logged" | Every workout, cardio-only included | `HistoryScreen.tsx:309`, shown at `:519`: `Math.max(total_workouts, workouts.length)` |
| Server | Sends both | `tracker.py:3950-3951`; the rule is in `training_time.py:35` |
| Native app | Same split | `mobile/src/features/home/ProfileCard.tsx:38` and `mobile/src/features/training/TrainingTabScreen.tsx:61` |

- **Why cardio matters:** Log cardio saves a cardio-only workout, so each session widens the gap by one.
- **Seen:** sample-first with one Push workout and two cycling sessions. Home says Workouts 1, Cardio 2. The Training header says "3 workouts logged", while a line on the same screen says "1 workout · 2 cardio" (`lead-1.png`, `lead-2.png`).
- **Intent:** commit `cd5fe044` moved Home, the profile header and the weekly tiles to the strength-only rule. The Training header was not part of it. I read that as an oversight, not a decision; no document says otherwise.
- **The samples hide it:** both numbers are 43 for sample-regular and 1,652 for sample-heavy, because the seed stores cardio in the older standalone form.

More places that disagree:

- **Profile:** "Workouts 1" sits beside "Last 30 days 3" (seen, `lead-3.png`). The first leaves out cardio-only sessions and the second includes them.
- **Block summary:** "Workouts 3" for the same three sessions (seen, `blk-2.png`; `tracker.py`, `block_stats`, `len(owned)`).
- **Imported and sample workouts:** Home and Training count them. A shared profile leaves out samples and shows imports separately (`sharing.py`, about 600-690). Borders leave out both.

## 2. Feature inventory

Taps are from Home. **Complete** = I found no unfinished edge. **Rough** = works, with a named edge. **Half** = a main part is missing.

| Feature | Where | Taps | How it is found | State | Edge or overlap |
| --- | --- | --- | --- | --- | --- |
| Up next | Home, Start | 1 | First card | Rough | On a planned rest day it still leads with a large Start workout; no way to pause for illness or travel |
| Empty workout | Home, Start | 1 | Beside Start workout | Rough | A new exercise's first set is a warm-up (gap 5) |
| Set logging: RPE, warm-up, drop, attempted, partial and assisted reps | Logger | 1-2 | On the row | Complete | Partial and assisted reps are switched on in Settings |
| Supersets, reorder, swap, notes, recent history | Logger, exercise menu | 3 | Behind the three dots | Complete | Last time's note shows under the exercise |
| Rest timer | Logger | in workout | Between sets | Complete | |
| Plate calculator | Logger, barbell exercises | in workout | Small icon by the name, one tip | Complete on web | Missing from the native app, recorded in `mobile/PARITY.md` |
| Rep ranges and next weight | Logger, split editor | 3+ | Finish popup, tip, setup guide | Rough | Always adds 2.5 kg or 5 lb, whatever the lift (`repProgression.ts`) |
| Machines: photos, settings, normalise, merge | Logger, exercise page | in workout | "Add machine" row | Complete | |
| Pause, adjust time, rename, change type | Logger menu | 2 | Three dots | Complete | |
| Train together | Logger menu | 2 | Three dots, one tip | Complete by code | I did not run a two-person session |
| Finish popup | After Finish | - | Automatic | Rough | Leaves out most progress (section 3) |
| Sessions: calendar, type and machine filters | Training | 1 | Tab | Half | No text search; 135 pages for sample-heavy |
| Session details: export, edit, delete | Training | 2 | Tap a row | Rough | No Repeat workout on web (gap 3) |
| Exercise progress: e1RM, top set, volume, friends table | Training > Exercises | 3 | Tab, then exercise | Complete | |
| Custom exercises, hide, merge | Training > Exercises | 3 | + and three dots | Complete | The catalogue belongs to PR #676 |
| Cardio: log, trend, zones, screenshot import | Training, Start | 2 | Strip on Training | Rough | Zone minutes hidden until zones are set, but shown in the weekly review (gap 9) |
| Split editor and library | Home, "Edit split" | 1 | Link on Up next | Complete | |
| Training blocks and deload | Home card | 1 | Card, setup guide | Rough | Summary range and deload edges (gap 8). Overlaps fresh starts |
| Fresh starts | Settings > Training | 2+ | Settings only | Complete | Overlaps blocks as a second way to restart records |
| Sets per muscle | Home | 0 | Default card | Complete | |
| Body: check-in, trend, goals | Body, Home card | 1 | Tab | Rough | Reaching the goal is not acknowledged. Body weight has three Home cards plus Body goal |
| Home cards | Home pencil, "Add cards" | 1 | Link at the end, one tip | Complete | 18 cards, 12 hidden by default. Cardio alone has three |
| Weekly review | Popup, bell | automatic | First visit in a new week | Rough | No Settings, Training or profile entry; unavailable after a week off |
| Borders, badges, challenges | Profile > Collection | 2 | Profile, celebrations | Complete | 73 borders, 19 badges. Overlaps the PR and records lists |
| Friends feed, reactions, comments, head to head | Social | 1 | Tab | Rough | Set counts disagree with Home; nothing arrives as a phone alert |
| Adding friends, QR | Social > Friends, Profile | 2 | Tab | Complete | |
| Share card, CSV per workout | Session or finish popup | 2-3 | Export | Complete | |
| Notifications inbox | Bell | 1 | Badge | Complete | |
| Phone alerts | Settings > Notifications | 2 | Settings | Half | One switch; alerts are about the live workout and video only |
| Video logger, YouTube | Home header | 1 | Camera icon | Not assessed | I did not upload a video |
| Import, export, full backup | Settings > Data | 2 | Settings, prompt after sign-up | Complete by code | I opened the screens and did not run an import |
| Quick tour, tips, setup guides | First run, bulb, Settings > Help | 1-2 | Automatic, bulb | Rough | The tour's Social step names a "Find" control, but the tabs are Feed and Friends (`appGuideSteps.ts:47`) |
| Appearance, account, admin, offline, live sync | Settings | 2 | Settings | Not assessed in depth | Other reviewers' area |

## 3. Moments

| Moment | What happens now | Checked | Silent? |
| --- | --- | --- | --- |
| First workout | Ordinary finish popup, no mention that it is the first | Seen, `fw-9` to `fw-12` | **Yes** |
| All-time PR | Toast with trophy and confetti, badge on the set, detail popup | Seen, `pr-4`, `pr-5` | No |
| Block or fresh-start PR | Same toast and badge with a narrower label | Code, `workoutPr.ts:640-798` | No |
| PR in the finish popup | "All time Relative strength PR · 1.60x BW · at 83.3 kg BW", with no weight, reps or improvement | Seen, `pr-7`; `recordLabels.ts:24` | Text only |
| Cardio PR | Celebration toast | Code | No |
| Muscle target met | Tick on the logger's shelf, full bar on Home; not in the finish popup | Code, `WeeklySetsShelf.tsx:131-149`; Home bar seen | Nearly |
| Streak | Small text on Home once above one day | Seen | Nearly |
| Weekly training goal met | There is no workouts-per-week goal to meet | Code | Does not exist |
| Cardio goal met | "Goal reached" text in the Cardio trend | Code, `CardioScreen.tsx:586` | **Yes** |
| Weight goal reached | Toast says "Check-in saved"; Body and the bulb show a general tip about maintaining a range | Seen, `goal-1` to `goal-3`; the check `weightGoalReached` only feeds the tips | **Yes** |
| Block finished | Home card says "Finished · See your summary". Only if an end date was set | Seen, `blk-1`, `blk-2` | Easy to miss |
| Badge or border earned | Full-screen celebration, five rarity levels, up to five in a row | Seen on sample-edge | No |
| 5, 50, 100, 250 workouts; 200 and 1,000 tonnes | Through borders only; no tier after 250 workouts or 1,000 tonnes | Code; Million Kilo Club seen | No, then nothing |
| One-year anniversary | One Year Strong badge; nothing for later years | Code | No, then nothing |
| Friend's record | Shown in the feed; no alert | Code | Nearly |
| Back after a break | Nothing on Home. A block is suggested only after training again, inside the weekly review | Home seen with the clock at 14 January; the rest is code, `trainingBlockSuggestion.ts` | **Yes** |
| New week | Weekly review popup | Seen, `wk-p0` | No |

I did not trigger a block-only PR, a cardio PR, a muscle target being met, a cardio goal, an anniversary or a friend's record.

## 4. What brings a person back

- **App closed:** almost nothing. The only push messages are rest finished, workout still active, workout auto-saved, video ready, admin reset requests and a test (`notifications.py:286-361`, `processing.py:501`, `password_reset_requests.py:115`, `main.py:395`). Friend requests, comments, reactions, the weekly review, a planned day and a finished block all wait in the app.
- **Weekly review:** the strongest loop. It opens by itself in a new week, but only if the week before had training.
- **Up next:** the best everyday loop. It names the next session and fills in the weights.
- **Friends:** feed, reactions and comments are lively in the samples, but only once the app is open.
- **Collection:** upcoming rewards show how close they are, in the weekly review too. A healthy pull, because most measure weeks or totals.

**New account, no data or friends** (seen): quick tour, import prompt, then a Home of empty cards. Up next says "Push day · No previous session of this type yet. Start empty and add exercises." No starter routine or question about how often they train. The exercise picker opens A to Z, starting at Back Extension Machine even for a Push day.

**Back after three weeks** (seen, clock at 14 January): Home looks ordinary. No weekly review and no review entry in the bell, so earlier reviews can't be opened either. "Upper body day" fills in the weights from before the break, with "stay at 67.5 kg" (`ret-start.png`).

**Is it healthy?** Mostly, with two exceptions:

- **The streak counts calendar days in a row** (`tracker.py`, about 4075-4092; `sharing.py:1155-1160`). A planned rest day ends it. Someone following a 3 to 6 day plan perfectly never builds one, while sample-heavy shows 29 days by never resting. Friends see it on the profile. Rest, illness and travel are not considered. The Iron Habit border already uses a kinder rule, 4 days a week.
- **The weekly review marks less training in red**, with no allowance for a deload or a week away. `weeklyReview.ts` and `weeklyReviewDisplay.ts` never read a block's `deload` flag. Seen: red -2 workouts, -37 sets, -10.5 t (`wk-p0.png`).

## 5. Gaps a regular lifter would notice

Ordered by how much I think they matter. Refinements of existing features come first.

1. **PRs follow body weight, so real progress can earn nothing.** Records compare estimated 1RM divided by body weight (`relative_strength.py`; documented at `docs/TECHNICAL-REFERENCE.md:36`, so it is a decision, not a bug). Run through the API on sample-new, five reps each time:

   | Date | Body weight | Bench | Result |
   | --- | --- | --- | --- |
   | 2 Nov | 80 kg | 100 kg | First session, no PR |
   | 16 Nov | 80 kg | 102.5 kg | All-time PR |
   | 1 Dec | 84 kg | 105 kg | **Nothing** |
   | 15 Dec | 86 kg | 107.5 kg, heaviest ever | **Nothing** |
   | 20 Dec | 79 kg | 102.5 kg, 5 kg less than before | **All-time PR** |

   With no weigh-ins, sample-first got a PR for each 2.5 kg added. So logging body weight while gaining removes PRs. Certain. Affects anyone gaining weight, and record-based borders and friends' views.
2. **Daily streak punishes planned rest.** See section 4. Certain. Affects nearly everyone training 3 to 6 days a week.
3. **No Repeat workout on web.** The native app has one (`mobile/src/features/training/RepeatWorkoutButton.tsx`), built on the shared `sessionTemplateFromWorkout` (`trainingSummary.ts:446`). `mobile/PARITY.md` does not record the difference. Certain by code. Affects anyone without a fixed split.
4. **Past sessions can't be searched.** `HistoryScreen.tsx` has a calendar, a type legend and a machine filter, then page numbers. Notes can't be searched at all; an exercise's own page lists its sessions. Certain. Grows with history.
5. **The first set of a new exercise is a warm-up, and Add set copies it.** Seen: a beginner's three sets were all warm-ups, and the workout saved with no sets and no volume. The warning offers "Finish anyway" or "Keep working out", not "count these as working sets" (`WarmupOnlyFinishDialog.tsx`). Certain. Affects new accounts most.
6. **Timed holds have no home.** Plank is logged as weight and reps. Entering 60 for a minute asks "Add high rep set?". There is no hold timer or seconds field for strength exercises (`models.py:64`). Certain. Affects anyone doing planks, hangs or carries.
7. **The high-rep question returns every workout.** Anything above 20 reps asks, and the skip lasts one workout (`setEntryConfirmation.ts`). Certain. Affects calves, abs and light work.
8. **Block edges.**
   - The finished summary is headed "23 Nov - 20 Dec" but counted three workouts from 21 to 23 December (seen, `blk-2.png`). `block_stats` counts up to today or the next block, not to the planned end. **This is a bug.**
   - A deload block only labels the week. I found nothing that lowers suggested weights or sets (code).
9. **The same thing shows two numbers.**
   - Workouts: section 1.
   - Sets: Home's friends card counts warm-ups (`friendSession`, `friendFeedData.ts:76`), while the Social feed counts working sets (`feedStats`, `:189`). Seen: the same Pull A was 17 sets and 12 sets.
   - Zone 2: Training shows "- / 150 min" until heart-rate zones are set (`CardioScreen.tsx:349`), while the weekly review shows 23 / 150 for the same week (`WeeklyReviewSummary.tsx:190-202`). Seen on sample-regular.
10. **No warm-up suggestion for a new working weight.** Last time's warm-ups are carried over (`workoutStartMovements.ts:147`), so this only bites on a new exercise or a big change. Certain by code.
11. **Nothing for time away.** Up next has Skip, but no pause for illness or travel. Certain by code search.
12. **Not offered at all** (code search): a 1RM percentage table, reps in reserve, left and right sides, lift goals, progress photos. These would be new features, so I rank them last.

**Checked and present, so not gaps:** plate calculator, deload option, editing past sessions, undo for deletes, imports and skips, last-time notes, e1RM charts, machine settings, correcting a live workout's time, protection against overwriting a newer edit.

**Small documentation drift:** `docs/FEATURE-DECISIONS.md:29-37` still lists live time correction and stale-edit protection as undecided. Both are in the app (logger menu; `tracker.py:3728`).

**Not an app fault:** sample "Upper body" days that list squats come from the seed data, whose splits label leg days as upper body.

## 6. Not covered

Video upload, a two-person Train together session, a real import or backup restore, real push delivery, and the native app on a device.
