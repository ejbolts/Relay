# Report on the outside review

Another reviewer looked at these pull requests twice on 24 December, twice on 25 December and once on 26 December, and
passed on 23 faults. The later ones are in [Round 3](#round-3-25-december), [Round 4](#round-4-25-december) and
[Round 5](#round-5-26-december). Each one was reproduced with a failing test before the fix, fixed in the pull request that
owns the code (those of round 5 in one of their own), and then checked by somebody who had not built it. Nothing was merged. The release version stays 1.5.0.

## Ready to merge, in this order

| Step | Pull requests                | Why this order                                                                   |
| ---- | ---------------------------- | -------------------------------------------------------------------------------- |
| 1    | #696, #684, #695, #700, #703 | #700 and #703 read through #696. #703 contains #684 and #700, for the joint test |
| 2    | #688, then #693              | #693 contains #688                                                               |
| 3    | #691, then #697, then #707   | Each contains the one before                                                     |

The three groups do not depend on each other.

## #684 Suggested weights with imported and typed pounds

- **Cause:** the top sets were found by exact equality. 185 lb is 83.915 kg when imported and 83.91458 kg when typed, so
  the set of 8 did not count and the weight went up too early.
- **Change:** both count as one weight, with the comparison the app already had. No stored weight is rounded or changed.
- **Files:** `repProgression.ts`; tests in `repProgression.test.ts` and `backOffSets.test.ts`.
- **Before and after:** four new cases failed. Now 58 of 58 in those files pass, with 144 related web tests and 35 native
  ones. 185 lb for 12, 12 and 8 reps stays at 185 lb; all sets at 12 gives 190 lb.
- **Commit:** `5285018d`, GitHub's checks passed.
- **Remaining risk:** none found. **Recommendation: merge.**

## #695 Bigger set rows

No finding, and no change for one. It was part of the joint test below. Commit `3dd8d9e9`, GitHub's checks passed.
**Recommendation: merge.**

## #700 Repeat a past workout

**Round 1: sets of merged exercises were dropped**

- **Cause:** the server's answer for older history kept only the first matching exercise of a workout. The app also
  started with empty rows while that answer was missing.
- **Change:** the answer has every completed set of that workout, in order. A repeated workout also carries its own sets,
  in case the answer is late or fails.
- **Before and after:** the server gave `[(100, 6)]` for 100 kg x 6 and 80 kg x 8, and 8 web tests failed on the old code.
  All pass now.

**Round 2: a workout without sets while another device saves**

- **Cause:** workouts, exercises and sets were read one after another, so a save in between showed the old workout with
  no sets.
- **Change:** the whole read sees one moment of the database, with #696's helper.
- **Before and after:** the reviewer's test failed with `('Old day', [])` and passes now. So does a wider test that puts
  a save before every single query.

**From the joint test**, all with tests that failed before: the button says "Starting…" while it waits; the target line
names the weight that is filled in; an exercise only ever logged as warm-ups takes about 0.5 seconds of processor time to
read instead of 4.4.

- **Files:** `tracker.py`, `tracker_schemas.py`, `App.tsx`, `HistoryScreen.tsx`, `HistoryWorkoutCard.tsx`,
  `RepeatWorkoutButton.tsx`, `WorkoutLoggerScreen.tsx`, `exerciseHistory.ts`, `olderSession.ts`, `trainingSummary.ts`,
  `types.ts`, `workoutSets.ts`, `workoutStartMovements.ts`. Tests: `test_exercise_merge.py`,
  `test_conditional_baselines.py`, `repeatWorkout.test.ts`, `AppRepeatWorkout.test.tsx`, `AppRepTarget.test.tsx`,
  `exerciseHistory.test.ts`.
- **Local results:** 91 server tests, the related web tests and 44 native ones pass. 968 old and new answers are the same.
- **Commit:** `bfc7533c`, GitHub's checks passed.
- **Remaining risk:** editing an old workout that holds a merged exercise twice is refused, on `develop` too. That is
  change D4 in [`CHANGES.md`](CHANGES.md), not open yet.
- **Recommendation: merge, after #696 and #684.**

## #703 Search past sessions

**Round 1: a session on the phone could not be opened offline**

- **Cause:** the app asked whether the whole week was on the phone, not whether this session was.
- **Change:** a session that is there opens at once. The rest of its week is fetched when there is a connection, and the
  totals of a week that is only partly there are not shown as complete.
- **Before and after:** 11 tests were added for this, of which 4 failed on the old code. All pass now.

**Round 2: an error while a file was being imported**

- **Cause:** exercise names, workouts and details were read one after another. A workout imported in between held an
  exercise the search did not know yet, which ended in a `KeyError` and an answer 500.
- **Change:** the whole search reads one moment of the database, with #696's helper. The import is not held up.
- **Before and after:** the reviewer's test failed with that error. A second test, with an edit on another phone, showed a
  match with nothing in it. Both pass now, and so does a test with a save before every query.

**From the joint test:** a new test searches, opens, repeats, ticks every set and finishes. It fails when any one of three
rules from #684 and #700 is taken out.

- **Files:** `workout_search.py`, `SessionSearch.tsx`, `historyWindow.ts`. Tests:
  `test_workout_search.py`, `SessionSearch.test.tsx`, `historyWindow.test.ts`, `AppSearchRepeat.test.tsx`.
- **Local results:** 73 server tests, 34 app tests, 254 for the rules and the search screen, and the joint test pass.
- **Commit:** `3eacc0f2`, with #684 and #700 merged in. GitHub's checks passed.
- **Remaining risk:** the search rule exists twice, in Python and in TypeScript for offline use. Both are tested with the
  same cases.
- **Recommendation: merge, as the last of its group.**

## The four together

#684, #695, #696, #700 and #703 were merged locally and used in a real browser: find an old session, open it, repeat it,
log it and finish it. All 10 suggested sets were saved with their own weight and reps, at 360 x 780, 390 x 844 and
440 x 956, offline, on a slow line, with a failing history answer and from a machine's history. The logging screen has no
"− 2.5" and "+ 2.5" buttons.

## #688 Removing an exercise never loses training

- **Cause:** a phone removed squats and never got the answer. It then undid the removal offline, while a second device
  saved. The first phone could no longer tell its own save from the other device's, took the removal for the other
  device's wish, and dropped the squats without a word.
- **Change:** saves have a number, and the server remembers which ones arrived. The phone then knows what the other device
  really changed. If it can't tell, it asks which version to keep.
- **Files:** `active_workouts.py`, `models.py`, `train_together.py`, migration `0076_active_workout_recent_saves.py`,
  `activeWorkoutSynchronizer.ts`, `activeWorkoutSync.ts`, `unansweredDraftSaves.ts`, `api.ts`, `TECHNICAL-REFERENCE.md`.
  Tests: `activeWorkoutLostAnswer.test.ts`, `activeWorkoutSequences.test.ts`, `activeWorkoutSync.test.ts`,
  `test_active_workout_unanswered_saves.py`, `test_train_together.py`.
- **Before:** the reviewer's test failed with `expected ['curl 12,10', 'press 5'] to include 'squat 8,8'`. Of 6,000
  generated sequences, 725 lost something or brought something back.
- **After:** that test passes. 12,000 sequences against each kind of server, 400 against the real API, 1,728 orders of
  discarding a workout and 32,000 orders on one phone are without a silent loss. 296 related web tests pass.
- **Commits:** `3c06f086` to `c13d11c0`, GitHub's checks passed. The migration adds one nullable column and was tested up
  and down.
- **Remaining risk:** installed apps keep the old fault until they are updated. Two older ways to lose sets stay, both on
  `develop` too: a phone that never got an answer finishes and drops the other device's sets; and a phone that logged
  sets offline loses them when the other device finished the workout meanwhile. The second was found after this
  report was first written. Both are fixed by
  a change of its own, [#719](https://github.com/ejbolts/Relay/pull/719).
- **Recommendation: merge,** and #719 right after it.

## #693 Signing out never loses training

- **Cause:** when another account signs in, the first account's unsent check-ins are set aside. Deleting an account
  cleared only the live queue. The same was true for reactions and finished workouts.
- **Change:** a confirmed deletion removes that account's entries from all three, live or set aside. Everybody else's
  stay, and an expired session still gets everything back.
- **Files:** `sessionCleanup.ts`, `heldAccountData.ts`, `finishedWorkoutQueue.ts`; tests in
  `signOutKeepsWorkout.test.tsx`.
- **Before and after:** the reviewer's test failed (1 of 15), and three tests fail when the fix is taken out. Now 350
  related web tests and 117 native ones pass.
- **Commit:** the fix is `d777347a`, the head `c5660342` also contains #688's. GitHub's checks passed.
- **Remaining risk:** if the answer to "Delete account" itself is lost, what was stored for it stays on that phone.
- **Recommendation: merge, after #688.**

## #691 Imports don't hold everybody up (#697 and #707 follow)

- **Cause:** a sign-up saved the account first and the sample data later. If the database was busy in between, the answer
  was an error although the account existed, so a second try said the name was taken.
- **Change:** account, exercises and sample data are one save, and nothing that can fail comes after it.
- **Files:** `accounts.py`, `tracker.py`, `tracker_seed.py`, `training_metrics.py`, `presence.py`, `friend_activity.py`,
  `seed.py`; tests in `test_imports_do_not_block.py`, and four existing test files adapted to the one save.
- **Before and after:** two accounts and a 409 instead of one and a 201. Two newer tests fail on the first version of the
  fix, which could still fail after its save. All pass now, with 116 related server tests.
- **Second check:** the reviewer refused the sign-up at every statement, up to and including the last one. Nothing was
  left behind, and the same sign-up then worked.
- **Commits:** #691 `916735cc`, #697 `74c3233a`, #707 `8c64bf03`. GitHub's checks passed on all three.
- **Remaining risk:** a sign-up holds the database for about 35 ms (60 ms with sample data) instead of 10 ms. During a long
  import, signing in or up can answer "busy" after 8 seconds.
- **Recommendation: merge #691, then #697, then #707.**

## Round 3, 25 December

Five more cases, each with a failing test from the reviewer. All five tests failed first, pass now and were taken over
unchanged. Each fix is in the pull request that owns the code.

| Pull request | Head       | GitHub's checks |
| ------------ | ---------- | --------------- |
| #714         | `88035e91` | passed          |
| #715         | `58eebc29` | passed          |
| #718         | `19450052` | passed          |
| #719         | `367c73ff` | passed          |
| #731         | `9a908435` | passed          |

### #714 A workout saved during a restore disappeared

- **Cause:** a restore copies the account and then replaces it. A workout that another device saved in between was in
  neither.
- **Change:** with all other saves held back, the restore compares the copy with every row it is about to replace. If
  they differ it makes a new copy, up to five times. If the account still keeps changing, it restores nothing and says so.
- **Before and after:** the reviewer's test and five new ones failed. For one minute a second device saved all the time
  while the account was restored again and again: 6 of 96 saves were lost before, none of 81 now. All 1,889 server tests
  passed on GitHub.
- **Remaining risk:** the replaced workout is only in the "Before restore" copy, which only the server's administrator
  can use. Stopping the server in the middle of a restore was not tried.

### #719 A finished workout lost the machine used

- **Cause:** when another device had finished the workout, the version here was dropped although its machine, the
  machine's settings or the date were not in the saved one.
- **Change:** these three count now, and so does a workout type chosen by hand. If one is missing, the version here stays
  and Relay asks.
- **Before and after:** the reviewer's test and four of seven new ones failed. 24,000 generated sequences on two devices
  ran without a loss; two small later commits were tested but not run through them again.
- **Remaining risk:** if a machine was deleted meanwhile, or its settings are still loading, Relay can ask without need.

### #718 Correcting one run swapped calories

- **Cause:** after a merge a workout can hold one exercise twice. The server told the two runs apart by their length, and
  only after the save.
- **Change:** it compares the save with the stored workout first: unchanged entries, then the same note, the same sets,
  and last the same place. The session moves along with its run. The fields older apps don't know follow the same rule.
- **Before and after:** the reviewer's test gave 300 and 200 kcal the wrong way round. It passes now with 57 new ones, also
  together with #683, #711 and #727. A save of 20 exercises takes about 2.5 ms longer.
- **Remaining risk:** with two runs without notes, one deleted and the other corrected to be exactly like it in the same
  save, the server can't know which one is left.

### #715 A restored import hid a second workout

- **Cause:** bringing a deleted workout back made a new one, but the first import still listed the old one as deleted.
  Both then counted as a match.
- **Change:** the import that brings a workout back keeps which deleted one it stands for. Undoing that import takes it
  back. In the reviewer's case "Morning" also came in twice and "Evening" not at all; identical workouts now go by their
  names first.
- **Before and after:** the reviewer's test failed, and at least 26 of 35 new ones do without the fix.
- **Remaining risk:** none for released versions. Data saved by an earlier state of this branch can offer a deleted
  workout once more, with a warning.

### #731 The question left out notes only the saved workout has

- **Cause:** for a saved workout opened again, the question listed only what was missing there.
- **Change:** both directions are compared, and the question says that finishing here replaces the saved workout and
  deletes what only that one has. It also names machines, settings, type and date.
- **Before and after:** the reviewer's test and nine of eleven new ones failed.
- **In the running app:** tried on two phones, one of them without a connection while the other finished. Notes only the
  saved workout had were listed, and a machine recorded on one phone only was listed and kept. "Use other device" left
  the saved workout as it was, and one phone alone asked nothing. Nothing ran out sideways from 320 to 440 pixels.
- **Remaining risk:** while the workout is still open on both devices, the list doesn't name machines. A machine used for
  the very first time is called "A saved machine".

**Kept green:** #688, #693, #691, #697, #700, #703 and #708 were not changed, and GitHub's checks
pass on each. #714 was merged locally with #708, #709 and #720: the tests for the stricter privacy after a restore and the
20 sharing tests pass.

## Round 4, 25 December

Eight more cases, each with a failing test from the reviewer. All eight were real. Every fix is checked again by somebody
who didn't build it.

| Pull request | Head       | State                                                     |
| ------------ | ---------- | --------------------------------------------------------- |
| #711         | `3859843b` | fixed and checked                                         |
| #707         | `f6bcfb39` | fixed and checked                                         |
| #730         | `35916bb3` | fixed and checked                                         |
| #702         | `3ef1c4bc` | fixed and checked                                         |
| #735         | `c5b9b1f4` | fixed and checked                                         |
| #725         | `79bf82b4` | fixed and checked                                         |
| #727         | `2edf3011` | fixed and checked                                         |
| #739         | `a48be051` | fixed and checked                                         |
| #722         | `af6dcb50` | not one of the eight, found on the way; fixed and checked |
| #726         | `ff4379ce` | reported by the reviewer afterwards; fixed and checked    |
| #741         | `bc6c32ad` | reported by the reviewer afterwards; fixed and checked    |

### #711 Clearing one exercise cleared another one's numbers

- **Cause:** a number sent for any exercise counted as sent for all of them.
- **Change:** each exercise is looked at on its own, also when the save moves it and when only some of its sets carry the
  numbers.
- **Before and after:** the reviewer's test failed. Without the fix eight of the new tests fail, three of which need #718.
  With random saves through the real server, 26 of 35 workouts ended with wrong numbers before and none of 150 now, or of
  300 together with #718.
- **Remaining risk:** an app that sends the numbers for only some sets of an exercise and moves a set in the same save can
  get a number on the wrong set, and sending that save twice is refused as outdated. No released version of Relay's own
  apps does this. Five tests for an exercise that is in a workout twice wait for #718.

### #707 A split kept an exercise that an undo had removed

- **Cause:** a save checked the split's exercises and then wrote. An undo or a merge on another device could finish in
  between.
- **Change:** the save takes the database's write lock before it checks. The same goes for workout types, machine settings,
  matched weights, "use this split" and copying a friend's split. A refusal names the place, such as "day 1, exercise 6",
  and the draft stays.
- **Before and after:** the reviewer's test failed. With two devices saving and undoing at the same moment on a real
  server, 4 of 605 rounds ended broken before and none of about 650 now. #715 contains the fix.
- **Remaining risk:** a favourite, partial sets or a machine photo saved at the same moment as an undo can get a server
  error; nothing broken is saved. A workout started offline with an exercise that is then undone elsewhere can still get
  stuck, which is E7 in [`CHANGES.md`](CHANGES.md).

### #730 The first tap could save a different weight

- **Cause:** the rows waited for a newer list only while a field was in use. When the first thing you did was ticking a
  set, the list could change the weight between the press and the tick.
- **Change:** a press on any of an exercise's buttons holds its rows until the tap is handled, also on a touch screen, with
  the keyboard, during a scroll and while a question about an unusual set is open.
- **Before and after:** the reviewer's test and 12 of 16 tests of the new rule fail without the fix. In the running app, with
  real touches, 2 of 20 taps still saved the wrong weight with a first, smaller fix and none of 20 now.
- **Remaining risk:** not tried in Safari, on a real phone or with a screen reader.

### #702 A split was lost while it was being saved

- **Cause:** a workout that was waiting to start opened over the split editor during the save. When the save then failed,
  the name, the days and the start date were gone.
- **Change:** that workout waits until the split is saved. If the save fails, the editor stays as it was. A screen you
  open yourself still opens at once; a message then offers "Edit split", which brings everything back.
- **Before and after:** eight of twelve new tests fail without the fix, and the reviewer's test passes. The check found that
  the message left after 7 seconds and took the split with it, and that it was unreadable at 200 % text. Now it stays
  until it is answered, also while another app is open, and reads well from 320 to 440 px at up to 200 % text.
- **Remaining risk:** reloading the app, or being signed out from another device, still loses unsaved changes. If a new
  split was stored but the answer got lost, saving again makes a second copy, as before.

### #735 A name being typed was lost when a join was answered

- **Cause:** the answer to "Train together" closed the open workout editor's popup, such as the name or a note, with what
  was typed in it.
- **Change:** the session waits until the popup is closed and the workout is saved or its changes are given up.
- **Before and after:** five of six new tests fail without the fix, and the reviewer's test passes. In the running app nine
  popups and all typed fields kept their text, and the session opened once.
- **Remaining risk:** none for typed text. The message that explains the wait can stay up to 5 seconds over the session that
  has just opened.

### #725 A weigh-in deleted at the same moment ended in a server error

- **Cause:** the answer was read from the database after the save, when another device could already have deleted the row.
  The app then sent the weigh-in again. The released app does this too.
- **Change:** the answer is put together before the save is final and sent after it. A save that really fails still
  reports so and stores nothing.
- **Before and after:** the reviewer's test failed, now it passes with one more. 70 answers are the same as before, field
  by field. Five devices that saved and deleted at once got no server error.
- **Remaining risk:** if the answer never reaches the phone and the weigh-in is deleted elsewhere, the phone sends it again.
  The phone that saved it can also go on showing it until the next refresh.

### #727 An old exercise came back after a merge

- **Cause:** to keep watts, METs and climb, the app kept the session's whole old list of exercises.
- **Change:** it takes the server's list and adds only those three figures, each to the entry it belongs to.
- **Before and after:** the reviewer's test and two more fail without the fix. In 507 random workouts through the real
  server the exercises were always the server's, and no figure was on a wrong entry.
- **Remaining risk:** watts changed on another device show late, as before.

### #739 A second cardio day was done too soon

- **Cause:** the app looked only at the type of the workout, not at which day of the split the server gives it to.
- **Change:** the phone now works out the split's day by the server's rule. One table of cases is read by the tests of both.
- **Before and after:** the reviewer's test and nine more fail without the fix. The check then found a rare case of its
  own, a saved workout resumed without a connection that counted twice. That is fixed with one more test: with 40,000 random
  cases, 86 of those with a resumed workout were wrong before and none now.
- **Remaining risk:** in about 1 of 100 random cases Home goes on saying "to do" until the workout has synced. When only
  the last days are loaded on the phone, 3 of the 40,000 cases still said "done" too soon; without any saved list 165 did.

### #722 An older answer replaced the newer saved workouts

- **Cause:** two reads of the workouts run at once, and the older one's answer comes last. Without a connection a just
  finished workout was then missing. The released app does this too.
- **Change:** the saved list goes by when each read asked for its workouts.
- **Before and after:** four of six new tests fail without the fix. With random late answers, the older list was saved in
  160 of 3,600 runs before and in none of 5,200 now.
- **Remaining risk:** the other saved lists (Home's figures, records, exercises and others) have the same weakness. That is
  being fixed in a change of its own.

### #726 A fast loss was green for a goal to keep weight

- **Cause:** the limit for a safe loss was used only for a goal to lose weight.
- **Change:** it now counts for a goal to keep weight too.
- **Before and after:** two new tests fail without the fix. 120,000 random histories differ from before only where a fast
  loss turned from green to grey.
- **Remaining risk:** with a wide target range set after a long gap, a slow loss can stay grey instead of green.

### #741 A new record stayed unsaid after resuming a workout

- **Cause:** a warm-up with the same weight and reps, from before the workout was resumed, counted as already said.
- **Change:** only sets that could be a record count as said, and a set on a heavier machine is news of its own.
- **Before and after:** seven new tests fail without the fix. The check resumed 20,000 random workouts and found a rare
  repeat with matched machines, 19 times. None is left.
- **Remaining risk:** none found.

## Round 5, 26 December

Reviews of 16 more pull requests: #705, #706, #709, #712, #713, #716, #720, #722, #724, #726, #728, #729, #730, #738, #741
and #742. The faults in #722, #726, #730 and #741 were already fixed, and the reviewer confirmed that. Two were open. Both
are in `develop` too and have a pull request of their own:

| Found in | Fixed in | Head       | State             |
| -------- | -------- | ---------- | ----------------- |
| #713     | #757     | `573af759` | fixed and checked |
| #720     | #758     | `a27faccf` | fixed and checked |

### #757 Raising an earlier set took First PR away without a question

- **Cause:** a bigger set was only expected to cost a reward when the exercise was done again on a later day.
- **Change:** a later set of the same session counts too, and so do more than 30 reps and a run that is too fast.
- **Before and after:** in 7,529 random edits that cost a record, #713 alone missed 1,021. None of 4,253 is missed now.
- **Remaining risk:** an assisted lift on a matched machine whose earlier help exceeded the body weight is not asked about.

### #758 Repeating 167 lb was a new record

- **Cause:** pounds that round to a quarter kilogram, and those finer than half a pound, were compared as stored. The same
  goes for the body weight.
- **Change:** all of them compare as one weight. No stored weight changes, and nobody loses a reward.
- **Before and after:** each case fails without the fix. Server and app agree on 881,000 weights and 200,000 sets.
- **Also fixed:** with #720 alone, restoring a backup could take away an earned Old Rival. Release the two together.
- **Remaining risk:** kilograms that another app already rounded to two decimals still count a little lower.

## Round 6, 26 December

What was left of the four findings. **To check again, use these commits:**

| Found in | Fixed in | Branch                          | Commit with the change | Head       |
| -------- | -------- | ------------------------------- | ---------------------- | ---------- |
| #681     | #681     | `feature/keep-unlocked-rewards` | `c87a7d28`             | `7486da53` |
| #680     | #680     | `feature/weekly-streak`         | `38c01359`             | `2201fc87` |
| #680     | #749     | `feature/loose-ends-together`   | `031c6a2b`             | `031c6a2b` |
| #686     | #686     | `feature/rewards-allow-rest`    | `a9fee6b7`             | `140ff71d` |
| #686     | #705     | `feature/rewards-for-years`     | `6bb1970d`             | `2ca28d63` |
| #733     | #761     | `feature/cardio-only-home`      | `c7a34217`, `baaad57f` | `58029dc4` |

#749 has the new words in the release note, #705 has them in a test. The heads differ from the commits because #760 was
merged into these branches, see the end of this round.

### #681 Late word hid a reward that was earned again

- **Cause:** the app told the server which borders and badges it had shown, but not which day each was earned. Word that
  arrived after the training was deleted and done again also marked the new one as seen.
- **Change:** the request carries the day (`unlocks`: kind, key and `unlocked_on`), and the server marks only a reward
  earned on that day. The keys are still sent beside it for an older server, and older apps that send only keys work as
  before.
- **Before and after:** four server tests fail without the fix. They cover a late answer, the same answer twice, a second
  device, several rewards of which one is out of date, and an older app, each for borders and badges where that differs.
  `681-1.patch` sends the old request on purpose, so it still fails: without a day the server cannot tell the two apart.
- **In the app:** with the request held back, a workout deleted and done again a day later, both rewards were celebrated
  again, once. The same steps with the old request showed nothing.
- **Remaining risk:** training logged again for the same day is the same reward. An app version from before this change sends no
  day, so for it the old fault can still happen.

### #680 and #686 "Two in any eight" is not the rule

- **Cause:** the rule looks back from weeks (Mondays, months) that count, so eight weeks that end on a week off can hold
  three. The words promised less.
- **Change:** only words. "Once you start, you can miss up to two of the seven before each one", on Home, in the profile's help, in
  the Collection, in a friend's border, in the release note and in `mobile/PARITY.md`. No calculation and no earned reward changes.
- **Checked:** a reviewer compared the words with the rule on every history of 13 weeks and 14 months, and on 8,000
  random ones. An earlier version of the sentence was wrong for the start of a run; the reviewer found that.
- **Also fixed:** with text at 200 %, a friend's border popup cut the sentence off.
- `680-1.patch` passes now. `686-1.patch` no longer applies, because a test of the same case stands in its place; its own
  test passes too when it is added at the end of the file.

### #761 Home left out cardio when there was no workout (found in #733)

- **Cause:** Home took an empty list of workouts to mean no cardio either. `develop` does the same.
- **Change:** Home counts cardio saved on its own, each session once, and only when both answers are in. Until then it says it is
  loading, or "–" when one could not be loaded.
- **Also from the same mistake:** no weekly review after a week with only cardio, "Your log is empty" in Training under "1
  cardio logged", and "1 workout" on Home while the deletion of the only one could still be undone.
- **Checked:** `733-1.patch` passes. In the app with a cardio-only account and a mixed one: reload, offline and sent later, delete,
  undo, and answers that come late or fail.
- **Remaining risk:** on the first opening after the update without signal, the saved figures don't list these sessions yet.
- **Native app:** its numbers stay as they are for now; the gap is in `mobile/PARITY.md`.

### #760 One server test failed with today's FastAPI

- **Cause:** FastAPI 0.168.5 of 25 December reads a route's types on its first request. One test had put a class of its own
  in the place of `date` by then. GitHub installs the newest version, so Backend checks fail on `develop` too.
- **Change:** four lines in that test, `feature/tests-with-newer-fastapi`, `32fc2874`. The app doesn't change.
- **Merge it first.** Otherwise Backend checks fail until #716 is in, which changes the same test. #716 already contains #760, so the
  two don't conflict.

## Also changed by these reviews

Because of these findings, every later change was tested with lost answers, a second device and a save at every point in
between. That found further faults of the same kind in the released app, which are D4, D17, D18 and D20 in
[`CHANGES.md`](CHANGES.md).
