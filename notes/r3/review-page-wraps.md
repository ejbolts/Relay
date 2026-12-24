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
