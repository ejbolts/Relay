# D25 loose ends (branch feature/loose-ends-together, worktree /home/user/wt/loose-ends)

- **Done:** points 3 to 13, each with a test that is red on the old code; pushed at 11d3bcc7. #741, #742, #731, #732, #702, #713, #714, #716 are merged at their current heads (checked 08:44 UTC). Release note (2 bullets), PARITY line, pictures at three sizes, PR text `/tmp/relay-review/pr/loose-ends.md`.
- **Left:** no pull request opened (as asked). Bench not run: load 35 to 45, and 8521 is no clean base.
- **Next:** open the pull request; watch **Mobile checks** (see below); have a reviewer attack the points below.

## Results
- Web: 651 tests in 21 files, 1 failed (WorkoutComments emoji sheet, 1 s limit; passes alone). After the last two wording edits: 5 files, 222 passed.
- Server: 76 passed. The cardio wording test is red on the old profile_borders.py.
- Native: typecheck ok; 263 of 266. exercises passes alone; swapMachine fails without my change too (the Toast mock has no toastShowing); savedWorkouts fails on plain develop too (2 of 7, twice, even with 20 s waits: "Workout ended on another device", the mock server answers a second read with no workout). Both passed earlier today. Not known whether the load alone causes it.
- merge-order --pairs: no conflict with any open pull request.
- Wrap check: 21 new against the old baseline, 1 mine (Collection details, "49 / 50 workouts / and cardio" up to 360 px; left, it breaks before "and"). The first run was cut off in the logger group; a second one (wrap2) covers it: 8 new, none mine. The finish pop-up was reached by neither; its reward row was seen by hand at 320 px in dark.
- Browser: every point before and after at 390, pictures also at 360 and 440; 320 px in light and dark for the new texts.

## For the reviewer
- Point 9: a typed weight at or under the suggestion is never questioned.
- Point 5: the rest is matched by the workout's exact start time; one that ran during the update has none and can be lost once.
- Point 12: Undo tapped over Home leaves the focus on the page (nothing there to focus).
- Point 3: the words come from the server, so older installed apps and the native app show them; the weekly review's own reads do not.

Servers 8520, 8521 and the browser driver (8525) are stopped.

Logs: /tmp/relay-review/loose-ends/ (final.log, last.log, py2.log, mjest2.log, longer.log, dev-1.log, dev-2.log, wrap/, wrap2/).
