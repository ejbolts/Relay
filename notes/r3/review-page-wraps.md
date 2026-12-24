# FINAL VERDICT (24 Dec, 21:47 UTC), head f6398399: MERGE

Both should-fixes of round 1 are fixed. No must-fix or should-fix is left. The text below is the working record; where round 1 says "none yet" or lists findings 1 and 2 as open, this block replaces it.

- Finding 1 (Log cardio too long, activity name cut): fixed. 390 and 412 px: name whole in the picture, "Add cardio session" 685-733, tab bar from 776.
- Finding 2 (PR badge uneven): fixed. Two exercises on sample-regular, 25 widths 320-440: never mixed. sample-heavy sweep not done (no badge on its first page of sessions, my script timed out).
- Longer pages: worth it. +18 px per badge at 360-424 buys even rows; +60 px on Log cardio only at 344-358 buys the whole activity name; +57 px per friend request buys the whole name.
- Optional, none blocks: (a) "Edit metrics" can be hit over 42 px instead of 44, 6 px between the button rows, 8 would do; (b) share sheet at 320: "Personal records" ends 6 px right of the buttons; (c) 200 % text, 360: exercise title still "Bar…", friend's arrow touches the set line; (d) 130 % text, 360: Running's subtitle loses "82 sessions" (shown in the tiles).
- Old faults seen, not from this branch: at 200 % range buttons on top of each other, best tiles cut, Cardio trend wider than the screen, Suggested friends' names one or two letters wide, tab bar labels touching.
- Not done: CI has not run (no pull request open for the branch when I looked); the two test files were rerun at 58205c27, not at f6398399 (only styles and the release note changed since); dark only on sample-edge 100 % and sample-heavy 130 % (there without Body and trend); 200 % only light, sample-regular; no real screen reader, no real phone.
- Shared tool: since c3d97854 clearDialogs in wrap-screens.mjs presses any "Discard", so on sample-edge it opens "Discard this workout?" again and again. It should press it only in "Discard changes?".

---

# Review of A17 "Pages in one piece" (`feature/pages-in-one-piece`, 58205c27)

**Verdict: none yet.** Stopped at 17:14 UTC for the usage limit. No must-fix found so far; two should-fix, both measured.
On what is checked so far it would be "merge after fixes".

## Findings so far

1. **[should fix] Log cardio is longer than it needs to be at 360 to 399 px.** Date and Activity each take a full row,
   so the page is 962 px instead of 902 and "Add cardio session" ends at 793 px instead of 733: on a 390x844 phone it
   is half behind the tab bar (starts at about 776); on develop it is whole. The name needs a 164 px field; half of a
   390 phone is 159. Trial at 360, 375, 390 and 393 (CSS added in my browser only): second column at least 10.25rem
   (`minmax(0, 1fr) minmax(10.25rem, 1fr)`) and no full-width rows: page 902, button ends at 733, fields 124/164 at 360 and
   154/164 at 390, no label or field reported cut. Not looked at yet: a border pop-up covered my trial pictures. Below 360 the
   stacked rows are right. `cardioPage.css` 262-268. Pictures: review-page-wraps/s3.png; media/page-wraps/cardio-log-*.png.
2. **[should fix] Exercise page, Sessions: the record badge is newly uneven at 390 px.** "All time PR" sits beside the date in
   some rows and under it in others. sample-regular, Romanian Deadlift, measured every 5 px: mixed at 385-410 after,
   395-410 on develop; all under at 390 on develop. Cause: the 0.5rem gap up to 24.4rem (`pulse.css` 3089-3093).
   Idea: badge under the date until every row has room for it (about 415 px). Picture: media/page-wraps/exercise-sessions-after-390x844.png.
3. **[optional] Share sheet at 320:** "Personal records" ends about 6 px right of the buttons' edge, still inside the sheet
   (builder's picture share-sheet-after-320x568.png; not measured).
4. **[optional, old] Body at 320, pounds (sample-edge):** in the daily list "↓ 0.8" sits beside the weight in some rows and under it in
   others; develop shows the same rows (s9.png, before and after). "Log measurements" takes a row of its own; a pop-up covers
   that spot in my develop picture, so not compared. The diff touches neither. Pictures: review-page-wraps/s1.png, s2.png, s9.png.
5. **[not compared] Running page, sample-edge:** the check reports week dates over each other at 320-360; on the picture they are clear.

## Done
- Read the whole diff. Release bullet is the same in both files; PARITY line is there. Prettier is clean on the changed frontend files.
- Own check, **after** only, sample-edge, 100 %, light, 320-440 in steps of 10: Body, Cardio trend, Log cardio, Friends, exercise page,
  Running page with an open session. Left over: long typed names on two lines (Friends to 400), the 92-letter exercise name in two lines then "…",
  "at 157.4 lb BW · / Sun 20 Dec" breaking between two facts, "vs previous week" on two lines at 320-350 on Running.
- Looked at the builder's pictures at 320, 360 and 390 for all nine groups (Log cardio at 360, 390, 440). Better than before: friend request,
  Body header and tiles, cardio dates (page 14 px shorter), cardio buttons two by two, share sheet, friends' lifts, exercise header.
- Friends +57 px per request below 390: worth it, the name is whole and both buttons are wide.
- Screen readers: the dates hidden on narrow phones lose nothing, each bar keeps "Week of …: 23 min" (read in the code).
- merge-tree of 58205c27 clean with #692 e6668791, #698 c9accebd, #702 acc5b0b0, #706 47f5ae1f, split-wraps c8e9af5a,
  weigh-in-slips (C13, `feature/weigh-in-check`) 2d2b41b0, server-weigh-in-records 05dd9884, cardio-without-signal a54af907,
  #699 ac184235, #679 01713927, cleared-cardio e2b7278a, #701 79b7a21f. One pair at a time, not all together.
- Tests alone at the normal 5 s limit: ProgressMachineWeights 13 of 13; PulseCharts 21 of 21; AppMachinePhotos 33 of 35, two ran
  out of time (6.2 and 5.1 s) at load ~58 with my browser on the same cores; those two pass when rerun alone. So every one of the
  48 tests has passed at the normal limit, but AppMachinePhotos never in one single run.

## Left
- **Before** run (develop): only Body, sample-edge, 7 widths, is complete. It shows what the change mends there: "220.02 lb" split at
  340-375, "February goal" cut at 340-390, the check-in line cut at 340 and 360. At 320 a pop-up covered the top, so that width does not count.
- Share sheet: my walk up to 17:12 measured the page behind it (my popup closer had shut the sheet); walk.mjs is fixed, rerun it.
  Ignore the "share" part of out-after-edge-100-light.txt.
- Trial pictures of finding 1 (trial.mjs now closes the pop-up); dark; 130 % and 200 % text; sample-new, -regular, -heavy; Edit weigh-in.
- Hit areas and focus order by hand; 690 and 1440 px; a merged build of Body and Cardio; lint and typecheck; the builder's report
  (read only its line about the tests so far).

## How to go on
- Folder /tmp/relay-review/review-page-wraps/ : `bash up.sh 8427 /home/user/wt/page-wraps`, `bash up.sh 8428 /home/user/relay-base`
  (the build in page-wraps/frontend/dist is from 16:53, four minutes before the last commit: it has 24.9rem where 58205c27 has
  24.95rem for the cardio form, checked in the built CSS. Only a 399 px wide screen differs, and none was tested. The commit itself is not built.)
- `setsid nohup bash queue.sh q2 q2.txt &` runs the lines of q2.txt one browser at a time with 3,300 MB free (delete
  out-before-edge-100-light.txt first); `touch STOP` ends it after the current line. `node trial.mjs <port> regular [log|sess]`.
- Results out-<before|after>-<account>-<text>-<theme>.txt and pics/; sheets with crop.py.
- 17:14 UTC: servers 8427 and 8428, the walk and its queue stopped by pid; ports closed. No source file changed.

---
# Round 2 (24 Dec, from 20:37 UTC), head f6398399 (styles = e8dac8aa, build of 19:52 holds them)
Servers 8427 new, 8428 base; queue q3.txt, log q3.log, results out-*.txt (round 1's are in old/). Findings below as they come.
- Merge: clean with the 44 open pull request branches, split-editor-in-one-piece and cardio-without-signal (f6398399).
- Throwaway merged copy (detached, no branch): /home/user/wt/a17-merged-review = f6398399 + #692, #698, #702, #706, A18, C13, cardio-without-signal; build log build-merged.log. Remove with `git worktree remove --force` when done.
- SHARED TOOL FAULT (not A17): `clearDialogs` in tools/wrap-screens.mjs since c3d97854 presses every button named "Discard". On sample-edge's "Unfinished workout" pop-up that opens "Discard this workout?", then closes it, again and again (picture review-page-wraps/r1.png). It never deleted the workout here, but pages are slow and pictures covered. It should press Discard only in the "Discard changes?" question. My scripts use the version before it.
- Queues now: q5.sh/q5.log (200 % both builds, tap areas, dark, sessions sweep, 130 %, 690/1440), then q6.sh (exercise pages at 200 %). Merged build is ready: serve /home/user/wt/a17-merged-review.
- 200 % text, sample-regular, new build (r2, r3, r4.png): Body's title, check-in line above it and the three figures are whole; the figure sits beside its name in some rows and under it in others (optional). To compare with develop: request's Decline and "Fairweather" past the card's edge at 320/360; check-in line ends in "…".
- 200 % text compared (dif.py, r5, r7.png), sample-regular, 320/360/390: no fault that develop did not have. Much better: Body's figures whole ("B… 83.3 / kg" before), request with name and both buttons (Accept ran off the card before), friends' names on two lines. Cardio trend one row shorter. Left, old: Suggested friends' names squeezed to one or two letters beside "Add friend"; range buttons; trend card wider than the screen; Search field too narrow.
- Tap areas, own point-by-point measurement (tap.mjs), sample-regular, after at 320/360/390, before at 360: nothing covered, everything on the screen, visual order = focus order in every changed group. Log cardio, requests, search, share sheet, sessions with a badge, Edit weigh-in: 44 px or more. Same as before: header buttons 40, session rows without a badge 38 high, trend chips 32. Two pixels less: "Edit metrics" 42 high instead of 44, because "Delete" now stands below it (6 px between the rows; 8 would do) [optional].
- No information lost (all visible text compared at 360): only four of the eight week dates of Cardio trend, and a tap on a bar still names its week.
- Dark, sample-edge, 320/350/390/412 (d1-d3.png): right everywhere. Finding 1 of round 1 FIXED: at 390 and 412 the activity's name is whole in the picture and "Add cardio session" (685-733) stands above the tab bar (776); page 902 px. 350 px: 980 (+60 on develop's 920?/see builder: +61). Only typed names on two lines and "vs previous week" on two lines at 320-350 remain. Share sheet at 320: "Personal records" still ends 6 px right of the buttons' edge [optional]. My "Edit weigh-in" picture of sample-edge was covered by the Weekly review.
- Finding 2 of round 1 FIXED: badge sweep, every 5 px 320-440, sample-regular, Romanian Deadlift: under the date in every row 360-420, beside it 320-355 and 425-440, never mixed (develop mixed at 395-410).
- 130 % dark, sample-heavy, 360/390 (e1, e2.png): exercise page, Log cardio, open cardio session, Friends, share sheet right. Running at 360: line under the title loses "82 sessions" to "…" (three facts, two lines); shown again in the tiles [optional].
- 200 % text, exercise and Running pages (g1.png), 360/390, against develop: better, nothing newly broken. Title "B" -> "Bar…" (name still not readable: optional, two header buttons take the room), friends' names and dates whole, tiles' figures cut as before, range buttons on top of each other as before. A friend's arrow touches the set line at 360 [optional].
- 690 and 1440 px against develop, sample-edge light, pixel compare: Body the same; heights all the same; three intended changes: Log cardio's activity field is wider with the name whole (h1.png; develop cut "Incline Treadmill W…"), search hint "Name or UUID" for "Account name or UUID", long exercise title on two lines (h2.png).
- Second badge sweep (Barbell Bench Press, regular): same, never mixed.
- Merged build (seven branches, 75368b60) on 8428, sample-edge light 360/390: Log cardio and Cardio trend right and the same size as A17 alone (m1.png); Body pictures covered by start-up pop-ups, being repeated.
- Merged build, Body repeated (m2, m4.png): same as A17 alone, sample-edge 360/390 and sample-regular 390. The "Edit weigh-in" timeout on sample-edge was the Weekly review pop-up over the page, not a fault; it opens on sample-regular.
