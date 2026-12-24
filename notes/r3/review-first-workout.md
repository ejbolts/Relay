# Review of C7 "A first workout that counts"

Worktree /home/user/wt/first-workout at a8039ec5, commits after 3dd8d9e9 (#695). Servers 8405 (C7) and 8406 (#695's build).

## Second look (24 Dec, 15:53 to 16:05 UTC, head daee38b7, server 8421): **merge**
All three must-fixes and the older cardio fault hold. Nothing new to fix.
- **Cardio through the real save.** New account, Running 5 + 1 km, then a second workout with bench and Running 10 + 1.2 km. All four runs saved as normal. Records:
  distance 10 km, duration 55:00, fastest 5 km 27:30, fastest 1 km 5:30, and the finish popup names the same four. The second workout opened with last time's two runs.
- **Strength workout and Train together.** The partner's phone showed W and 1 for bench, and "Set 1 55 min 10 km", "Set 2 9 min 1.2 km" for Running (read-only). A set the partner adds has no
  type, so it is a working set (`trainTogether.ts:341`; read, not tapped).
- **Side effect: no goal, weekly review or sets-per-muscle number is wrong.** After both workouts sets per muscle held only the one bench set (pectorals 1, front delts and triceps 0.5), the finish popup said
  1 set, 480 kg. Read in the code: cardio gives no muscle credit (`tracker.py:449`, `training_metrics.py:400`, `liveMuscleSets.ts:152`); weekly review, Training cards and Social use
  `strengthSets`; block totals count strength only. `sets_this_week` was 5 (1 bench + 4 runs), but neither app shows that field.
  What does change on screen: the calendar day now lists a live run, "Running 4 sets"; before, it was left out. Naming cardio apart from sets is C8's job.
- **Dialog at 100, 115, 130, 150, 175 and 200 % text, 320x568 and 360x780:** no button label cut, no sideways overflow, all three choices readable; it scrolls when tall. At 200 % on 320 the unticked line starts
  below the edge. The shared popup title runs into the close button at 200 % (older, not C7).
- **Unticked line:** nothing at 0, "1 set isn't ticked and won't count.", "3 sets aren't ticked and won't count." (3 across two exercises). One line at 360 wide.
- 48 rule tests pass; the two accidental test edits are reverted. The dialog run had no console errors.
- **Not tested here:** opening the dialog with 200 % text already on (I enlarged it while open; the builder measured opening), and the console of the cardio run: my script stopped after the save, on a badge popup it didn't close.

**Best pictures:** in /tmp/relay-review/media/first-workout/, 390x844: workout-logger-first-exercise-before and -after, finish-popup-first-workout-before and -after, home-after-first-workout-after,
finish-reminder-only-warm-ups-after (new, with the unticked line); and /tmp/relay-review/review-first-workout/shots/z1-finished.png (360x780, the cardio records).

## First look (a8039ec5): merge after fixes (three small ones)
The main promise holds: a beginner's Add set gives working sets, and base's 3 warm-ups become 2 sets and 400 kg.

### Must fix
1. **Two cardio rows give wrong records and counts.** `workoutSetInsert.ts:23` also applies to cardio. The first cardio set is stored as a warm-up the user
   can't see (`workoutSets.ts:13`; the row shows 1), and now only the second becomes normal. Runs of 5+1 km, then 10+1.2 km: C7 records "distance 1.2 km",
   base records nothing. Home's weekly sets go 0 -> 1 and the folded card says "1 completed set" for two. Repro: g1.mjs, cardio_api.py.
   Fix: leave cardio out of the rule, with a test. The shared rule reaches the native app too.
2. **Larger text cuts the button labels where they differ.** "Finish as working sets" is cut from 130% at 320 wide, 150% at 360, 175% at 390/440; at 200% on 360 the
   choices read "Finish as work" and "Finish as warm". Base's "Finish anyway" fits up to 150% everywhere. Fix: let this dialog's footer buttons wrap
   (`warmupOnlyFinishDialog.css`). Shots d1-dark-200-360, d1-dark-200-320.
3. **The reminder hides entered sets that aren't ticked.** Warm-up ticked, working set 60x8 entered but not ticked: it says "No working sets", and the blue button counts the
   warm-up while the real set stays unticked. The silence is older; the button that promises working sets is new. Fix: when `untickedSetCount` > 0
   (`WorkoutLoggerScreen.tsx:1536`) say so, e.g. "1 set isn't ticked and won't count." Shots c1-before, c1-dialog, c1-after.

### Optional
- Two existing tests in `AppWorkoutRecovery.test.tsx` (lines 1101 and 1171) got a changed date they don't need; both pass without it. Revert.
- `workingSetCheck.ts:25` calls the button "Count as working sets"; it is "Finish as working sets".

### Outside C7, for the backlog
- Cardio logged live is stored as a hidden warm-up in base too, so the first set of a cardio exercise never earns a cardio record.

### Tested and fine
Records, volume and undo (80x5 counted at finish: 1RM record and +400 kg; Resume, back to W, finish as warm-ups: both gone again); no border was unlocked in that run, and
no server file changed. Superset, reps-only and weighted bodyweight sets; two exercises at once; double tap saves once; offline finish then sync; keyboard; dark mode;
320 to 440 in tens, 466, 690, 1440 at normal text; the Default rest line; high-rep questions; no console errors beyond expected offline ones. The weight step buttons are not back.
Tests: 25 rule tests, 9 recovery cases, 17 mobile tests pass; undoing each of the three shared rules fails its test.

### Not tested
Assisted or partial reps in the browser, pounds, Train together, a refused save (the builder's unit test covers it), the native app on a device, whole suites, timing (load 55 to 88).

### Best pictures for the pull request (/tmp/relay-review/media/first-workout/, all 390x844)
workout-logger-first-exercise-before / -after, finish-popup-first-workout-before / -after, home-after-first-workout-after,
finish-reminder-only-warm-ups-after (take again after fixes 2 and 3), settings-default-rest-none-after.

## Notes as found
- Scoped tests pass: workoutSetInsert, workingSetCheck, setEntryConfirmation, DefaultRestSetting (25), the
  related AppWorkoutRecovery cases (9), mobile loggerState + finishReview (17).
- `workingSetCheck.ts` comment names a "Count as working sets" button; the button says "Finish as working sets". Optional.
- Beginner run confirmed in the browser (390x844, new account, W 20x10, Add set twice, tick all): base saves/asks about 3 warm-ups,
  C7 finishes straight away with 2 sets, 400 kg. No console errors.
- Two EXISTING tests in AppWorkoutRecovery.test.tsx ("prefills a ranged routine day's rows", "fills what saved exercises leave
  blank") had `last` changed to another date. Both pass without the change; it is an accidental edit. Optional: revert.
- "Finish as working sets" with two warm-up-only exercises: a DOUBLE tap saves once, both become normal, summary 2 sets / 960 kg,
  dashboard sets_this_week 2. "Resume workout" brings back the sets as working sets 1/2 (not W): the conversion is not undone.
- FOUND (should-fix): state W 60x8 ticked + working set 60x8 typed but NOT ticked. Finish shows "No working sets", names only the
  warm-up, never mentions the entered unticked set; "Finish as working sets" then counts the warm-up and leaves the real working
  set unticked (saved: `normal 60x8, normal(unticked) 60x8`). The ordinary finish dialog says "x of y sets ticked"; this one replaces it.
  Base has the same silence, but there the set was another W and the button did not promise working sets. Shots c1-before, c1-dialog, c1-after.
- Dialog at 320 to 440 in tens, 466, 690, 1440: no sideways scroll, all three buttons one line and 48 px high; message one line from 410,
  two balanced lines below; the names list scrolls at 320x568 with the buttons kept in view. Dark mode fine. Shots d1-light-*, d1-dark-360.
- FOUND: at 200% text (360 and 320 wide) the buttons read "Finish as work" and "Finish as warm" / "Finish as wo" and "Finish as wa": the
  label is cut exactly where the two choices differ, and one of them changes the saved data. Shots d1-dark-200-360, d1-dark-200-320.
- Larger text, C7 dialog at 780 high: "Finish as working sets" starts to be cut at 130% on 320 wide, 150% on 360, 175% on 390 and 440;
  all three labels cut at 200% on every phone width (table in d2-c7.log). Shared popup buttons are nowrap, so base's shorter labels clip later.
- Offline: push-up (reps only, no weight) + dips in a superset + running, finished offline with "Finish as working sets": queued, synced once online,
  saved as normal, 2 sets, 80 kg; cardio untouched. Errors only the expected ERR_INTERNET_DISCONNECTED.
- TO CHECK: new cardio's first set is saved with set_type warmup (UI shows "1", base does it too); C7 makes the SECOND cardio set normal. Records/sets count?
- Base at the same text sizes: "Finish anyway" fits up to 150% on every width and is only cut from 175% at 320; so C7 is worse from 130%.
- CONFIRMED, cardio side effect (g1.mjs, both builds): new account, Running 30 min 6 km, Add set, 8 min 1.5 km. Rows read "1" and "2".
  Base saves [warmup, warmup], folded card "0 completed sets", dashboard sets_this_week 0. C7 saves [warmup, normal], "1 completed set", sets_this_week 1.
- MUST-FIX, wrong cardio records (cardio_api.py, server on 8405). Two sessions, 5 km + 1 km then 10 km + 1.2 km:
  as base saves them -> no records; as C7 saves them -> "distance 1.2 km, duration 500 s, pace" while the 10 km run is ignored;
  if cardio were never a warm-up -> distance 10.0 km, duration 3300 s, pace. Cause: createWorkoutSet marks every first cardio set as a warm-up
  the user can't see or change (row shows 1, workoutSets.ts:13); workoutSetInsert.ts:23 now makes only the second one normal.
  Fix: `movement.exercise.kind !== 'cardio' &&` in that condition plus a test. The hidden cardio warm-up itself predates C7 (own item:
  cardio logged live never earns a record).
- High reps in the browser: calf raise 40x25 asks once, the next set and the next workout don't; 250 typed for 25 still asks. "Finish as warm-ups"
  saves the warm-up unchanged. Keyboard: focus starts on Keep working out, Tab reaches both others. No console errors.
- Same run, second session: prefilled W + working set, only W ticked (session cut short). The reminder again hides the unticked working set, and the blue
  button, exactly where "Finish anyway" used to be, now turns the real warm-up into a working set. Label is explicit, but see the unticked finding.
- Mutation check (scratch copy): undoing each of the three shared rules fails its own new test (3 of 3). Tests are real.
- PARITY.md claims checked in mobile/src: WorkoutSheet.tsx:894 still "Finish anyway"; MovementCard.tsx:689 passes no usualReps. Correct.
- Builder's report read only now. It lists "a new cardio exercise with several rows" as read in the code, not tried: that is the wrong-records must-fix above.
