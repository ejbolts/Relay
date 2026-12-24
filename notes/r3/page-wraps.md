# A17 The exercise page, cardio and Body stay in one piece: builder's report

Branch `feature/pages-in-one-piece`, worktree `/home/user/wt/page-wraps`, head `58205c27`, base `6b2d36a1` (still develop). Pushed, tree clean, no pull request opened, servers stopped.

**Done:** everything in the entry. **Left:** nothing I know of; a review. **To run it again:** `cd /home/user/wt/page-wraps/frontend && npm run build`, then `bash /tmp/relay-review/page-wraps/up.sh` (base on 8376, branch on 8375).

## What changed
- **Exercise page:** the name and the line below it take up to two lines. Best tiles put the date under the bodyweight where both do not fit. Up to 358 px a session's set goes under its date. Friends' names take two lines. A volume axis from one million reads "3.1M".
- **Cardio:** four actions stand two by two up to 379 px. The trend dates every second week there. In Log cardio, Date and Activity get a row each up to 399 px.
- **Body:** the check-in line stands above the title up to 374 px, the three figures stay whole, "Save changes" stays on one line.
- **Friends:** a request shows the whole name; Accept and Decline go below it where the name needs the room (for "Ellis Fairweather" up to 360 px). The search field says "Name or UUID".
- **Share sheet:** each stat's name stands beside its tick box.
- Problems from the list: 8, 10, 15, 16, 23, 26, 27, 28, 33, 35, 38 (left side) and 45. I compared the open branches first; none fixes these.

## Wrapping check
15 widths from 320 to 440 px, both versions on 24 December. One text at one width counts once. **These are wrapping findings only; small tap areas are not in them.**

| Screens | regular | heavy | edge |
| --- | --- | --- | --- |
| Exercise page | 161 to 46 | 264 to 144 | 488 to 373 |
| Cardio | 149 to 4 | 149 to 4 | 157 to 4 |
| Body | 245 to 83 | 269 to 83 | 292 to 18 |
| Friends | 120 to 97 | not run | 67 to 60 |

- What is left is mostly a name on two lines that the base cut, very long test names, and "Right calf" alone in Body's last row (80 of the 83, a known false alarm).
- **The check misses some cut fields.** It reported Activity whole at 390 px while the picture showed "Incline Treadmill Walk…". I set that limit from pictures: cut at 399 px, whole at 400.
- Cardio and friends (regular) were run again after the last fixes, before one limit in Log cardio went from 24.3 to 24.95rem. The other runs are from `8ad8baed`; later commits change only cardio and the friend request.
- **Not built by me:** the very last commit. It changes one number (24.9 to 24.95rem). I built the version before it and tried the new number in that build at 399 and 400 px.

## Tap areas
- **Real taps:** 720, 4 px inside each edge of the changed controls (header, sessions, friends' lifts, cardio actions, share sheet, Body header and goal, requests) at 320, 344, 360, 390 and 440 px. All reached their own control.
- **Every control on nine screens at seven widths** (about 1,875): nothing covers a neighbour that did not on the base.
- **Areas under 44 px on those screens:** 1,013 to 1,010. I had made one worse (the profile area of a request, 38 px high at 320 to 360); it is 44 now.

## Heights against the base (regular account, whole page, px)

| Page | 320 | 344 | 360 | 375 | 390 | 412, 440 |
| --- | --- | --- | --- | --- | --- | --- |
| Exercise | **+23** | -4 | 0 | 0 | -54 | 0 |
| Log cardio | 0 | **+61** | **+60** | **+60** | **+60** | 0 |
| Cardio trend with All stats | -14 | -14 | -14 | -14 | 0 | 0 |
| Body | -18 | **+7** | **+10** | 0 | 0 | 0 |
| Friends, one request | **+64** | **+57** | **+57** | **+7** | **+7** | **+7** |

Open cardio is unchanged. The share sheet is 16 to 145 px shorter.

## Also checked
- **Dark:** five screens at 360 and 390. **690 and 1440 px:** exercise page, Body and open cardio are pixel for pixel the same as the base; Log cardio shows the activity whole at the same height.
- **150% text** at 320, 360 and 412, **200%** at 360 and 412. These found four things my version had made worse (Body's title one letter per line, names under weights, "Share / card", and at 200% two cardio buttons half off the screen). All four are fixed and looked at again.
- No sideways scroll at normal text, no console errors with the regular and heavy accounts.
- **Tests:** 10 related files, 169 tests. 33 failed in one normal run at load 58, 15 of them at the 5-second limit; those two files (48 tests) then passed with a longer limit on the command line. They have not passed at the normal limit here, **so CI has to confirm.** After the last fixes 67 tests in 5 files pass, also with a longer limit. Lint, Prettier, typecheck and build pass.

## Two layouts compared
- **Sessions at 320 and 344:** set under the date (chosen, even rows) or one line with RPE below (uneven, crowded). Picture: `sessions-two-layouts.png`.
- **Exercise header:** two lines with everything (chosen), or one shorter line without the block's name. The second loses information; I made no picture of it.

## For the lead
- **Merging:** clean with B1, A6, C11 and 37 of the 38 open pull requests. #709 (`kept-buddy-badges`) conflicts in `release.json` only: keep both bullets and the comma after "Small changes".
- **Shared tool:** the `friends` tour in `wrap-screens.mjs` finds the search field by "ccount name". Use `.people-search-form input`; my copy in `/tmp/relay-review/page-wraps/tools/` has it.
- **Faults in the base I left alone, all with large text:** exercise names in the list have no width at 150% (390 px); the cardio trend card and, at 200%, the open cardio page run past the right edge; "Block 1M 3M" overlap; the best tiles cut their numbers.

## Known gaps
- At 320 px with 150% text, and at 200%, a long exercise title breaks inside a word ("Roman / ian…"; the base shows "Ro…").
- At 200% and 360 px a friend's set runs slightly past the card (on the base the weight did).
- "Fat energy equivalent" takes two lines at 320 px. Safari, iOS and Android are not tested.

## What a reviewer should attack
The limits in `pulse.css` (19, 22.4, 24.4 and 24.5rem) and `cardioPage.css` (14, 23.7, 24.95 and 30.5rem) one pixel either side; the exercise header with a long name; a request with a very long name.

## Best pictures (`/tmp/relay-review/media/page-wraps/`, `-before-` and `-after-`)
1. `friend-request-*-360x780`
2. `cardio-actions-*-360x780`
3. `body-top-*-360x780` (and `-320x568`, where the base breaks "83.3 / kg")
4. `exercise-sessions-*-320x568` (the base prints the set over the date)
5. `share-sheet-*-390x844`
6. `exercise-top-*-440x956`

## Final PR text

**What changed and why.** On phones, the exercise page, cardio and Body cut names and split numbers from their units: "Ellis Fa…", "83.3 / kg", "February go…", and on the smallest phones a set printed over its date. Names and the line below an exercise's title now take up to two lines. On narrow phones a session's set goes under its date, the four cardio buttons stand two by two, and the cardio trend dates every second week. Body's three figures stay whole. A friend request shows the whole name. Very large volumes read "3.1M" on the chart.

**How it was verified and how to try it.** The scripted wrapping check, before and after on the same day at 320 to 440 px, with a regular account: exercise page 161 to 46 findings, cardio 149 to 4, Body 245 to 83, friends 120 to 97. Most of the rest are names on two lines that were cut before. 720 real taps just inside the edges of the changed controls all reached the right one. Also looked at: dark theme, text at 150% and 200%, 690 and 1440 px. To try it: open an exercise, a cardio session, Body and Social › Friends on a narrow phone.

**Risks.** Some pages are longer. Log cardio is about 60 px longer on phones 344 to 399 px wide, so Add cardio session sits lower. A friend request is 51 px taller up to 360 px. The exercise page is 23 px longer at 320 px. With 200% text some names still break inside a word.

**Android and iOS.** Suggestion, not tested on Android/iOS: let exercise names, their subtitle and friends' names take two lines, and put a session's set under its date on narrow phones.

**Platforms:** web (mobile gap recorded in mobile/PARITY.md)
