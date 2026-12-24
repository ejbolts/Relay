# B4. Rings and dots that stop working when nobody looks

Branch `feature/lighter-live-rings`, worktree `/home/user/wt/live-rings`, three commits on `origin/develop` 6b2d36a1 (last: 98f7c1a8), pushed. Ports 8265 (base) and 8266 (new).

## What changed
- Today's ring, today without a ring, the live dot on Start, a friend's workout dot and the pulse after a rest used to change a border, a size or a shadow 60 times a second. They now move and fade a ready-made shape (`transform` and `opacity` only).
- `OutlineRipple.tsx` (new): one masked band for the ring, the plain today and the rest bell. Its first size is measured from the tile (width/(width+14), less one screen pixel), so it fits a 38x83 day on a small phone and a 95x83 one on a desktop.
- The two dots have no component: a disc behind a copy of the dot, in CSS.
- At rest each shape has opacity 0, so reduced motion shows a clean ring and dots.
- Behind an open workout, and in the closed half of the week card, these loops pause and carry on afterwards. The same now goes for the ringing bell on the tab bar, the blinking dot of a live friend and moving profile borders. Home stays moving while it is being edited, and while the workout is dragged down and held: it is inert then, but still in view.
- `endlessMotion.test.ts` (new) guards the rules. With the old `pulse.css` its three tests fail.
- One release bullet in `frontend/release.json` and `docs/RELEASE-NOTES.md`, after "Battery and data".

Files: `frontend/src/` OutlineRipple.tsx (+test), endlessMotion.test.ts, WorkoutCalendar.tsx (+test), WorkoutRestTimer.tsx (+test), LiveWorkoutSheet.tsx (+test: a class on the body while dragging), pulse.css, sharing.css, profileBorders.css; `frontend/release.json`; `docs/RELEASE-NOTES.md`.

## Measured
`sample-heavy`, 390x844, left alone for 5 s, 4 rounds, both builds taking turns in the timing lane. Milliseconds per 5 s, median (range).

| | whole browser, base | new | main thread, base | new |
| --- | --- | --- | --- | --- |
| Workout open over Home | 1,590 (1,560-2,350) | 90 (70-110) | 1,452 (912-1,455) | 132 (84-268) |
| Home, ring and dot | 1,590 (1,500-2,410) | 1,520 (1,110-2,360) | 715 (507-829) | 122 (62-137) |
| Home, only the ring | 1,430 (1,260-2,070) | 1,360 (1,040-1,940) | 645 (378-854) | 95 (62-125) |
| Home, only the dot | 1,570 (1,410-2,340) | 1,370 (1,070-2,050) | 410 (270-438) | 56 (45-88) |
| Only the ring, scrolled away | 860 (680-1,070) | 250 (210-260) | 1,166 (723-1,233) | 93 (51-108) |
| Neither | 140 (130-150) | 140 (110-150) | 77 (60-97) | 118 (35-148) |

Read this honestly: with a workout open the work is nearly gone (1,590 to 90 ms). **Home itself costs about the same in total on this machine**, which has no GPU and draws every frame on the processor; only the main thread is freed (715 to 122 ms). What a phone with a GPU saves on Home was not measured. No battery or heat claim.

Repeated with the final code on a quieter machine (3 rounds, more frames drawn by both): workout open over Home 3,900 -> 90, Home 4,950 -> 3,680, main thread on Home 899 -> 74.

Pausing a ring that is scrolled away would save another 110 ms per 5 s here. Left out: it needs an observer per ring.

Logger (`bench.mjs --only workout`, `sample-heavy`, processor slowed 4 times, one pass at a time, taking turns, 6 a side, load near 35). Milliseconds, median (range):

| | base | new |
| --- | --- | --- |
| Tick a set, until shown | 414 (310-490) | 354 (289-422) |
| Tick a set, input to next frame | 444 (340-528) | 390 (332-436) |
| Add a set, until shown | 360 (265-581) | 362 (260-580) |
| Add a set, input to next frame | 360 (272-552) | 332 (256-552) |
| Fixed sum (is the machine equal?) | 708 (687-740) | 703 (697-741) |

No slower; the ranges overlap, so no gain is claimed. One of the six pairs ran across midnight UTC. Without it the picture is the same (tick 424 and 369, add 371 and 354).

### Reopening a minimised workout: not slower
The review measured a later first frame after a tap on Start (medians base 86 to 155 ms, new 135 to 256 ms). Its script keeps both browsers awake at once on the two cores of the timing lane, each with its workout open between taps. While this change is timed, the base browser beside it is still drawing covered rings; while the base is timed, the browser beside it is quiet. So the base gets the benefit of this change.

Tap on Start to the first frame, ms, medians, `sample-heavy` unless said:

| Set-up | base | new |
| --- | --- | --- |
| The reviewer's script, both awake (7 taps) | 136 | 175 |
| The reviewer's script, each build alone (7) | 135 | 113 |
| Own script, the other browser stopped (7) | 124 | 87 |
| Same, final code (7) | 115 | 90 |
| Same, final code, `sample-regular` (7) | 112 | 109 |

Which neighbour is awake decides it (6 taps each):

| Timed build | beside a base browser | beside a new browser |
| --- | --- | --- |
| base | 143 and 197 | 110 |
| new | 179 | 98 and 117 |

With all loops off the new build takes 80 ms against 87 with them. So nothing in the mask or the loops needed to change, and none of the suggested rewrites were made. Scripts and logs: `/tmp/relay-review/live-rings/r2/` (`re.mjs`, `two.log`, `rev1.log`, `a1.log`, `last.log`).

Container units instead of measuring (review, finding 2): not taken. It could not be tried in Safari, and the measured size works everywhere the app does.

## All endless loops in the CSS
| Loop | Moves | Now |
| --- | --- | --- |
| today's ring, plain today, live dot, friend's workout dot, rest pulse | was border, size, shadow | transform and opacity; paused when covered |
| ringing bell, live friend's blinking dot, profile borders (9 kinds) | transform, opacity | paused when covered |
| Edit Home wiggle, pull to refresh, update banner, spinners | transform | left: seen only while in use |
| deleting a set, all-time record halo | transform, opacity | left: inside the workout |
| loading placeholders | background position, opacity | left: until loaded |
| guide pointers (`home-guide-tap`, `guide-target-pulse`) | shadow, outline | left: only while a guide points |
| unlock popup (`unlockSpotlight.css`) | mixed | left alone for C3; not covered by the new test |

## Checked
- Frames base above new at 0, 100, 500, 1,000 and 1,500 ms: 320, 390, 690 and 1440 px; light, dark, OLED, Stained; one, three and other workout colours; plain today and presence dot at 390 and 1440; rest bell at 390 and 1440. Same look. Two small differences: in the first 100 ms the new band is up to a pixel thinner, and it sits at most about a pixel off centre. Sheets: `/tmp/relay-review/live-rings/s*.png`, `z*.png`, `b-*.png`.
- Found by looking and fixed: a stray line beside the ring at 1440, a pulse off centre round the tab bar's bell, a presence dot one pixel too big, a missing drop shadow.
- Layout of the week card, calendar, tab bar and Training calendar at 26 sizes (320 to 440 in tens, and every size in the brief), all four accounts, base against new: 364 states, every element in the same place, no sideways scroll. In first runs a few states differed because a count or older months were still loading in one of the two; none differ once both have loaded.
- Reduced motion, system setting and the `data-reduce-motion` attribute: no loop left, same as base. Relay's own setting is gone since 1.5.0; only tests set the attribute.
- Dragging: with the workout held half-way down the ring and the dot move, as on the base; back up they pause, away they run.
- Pause: every loop stands still behind the open workout and runs again after minimising, twice in a row.
- Wrapping check, `sample-regular`, 6 widths: Home 3 new, Training 0 new, workout 2 new. Every one of them is also there on the base (the name "Lower" at 320, the plate calculator's "10"), so none comes from this change. Nothing was fixed by it either. Not reached on either build: day with two workouts, a picked exercise, record details.
- Console: no errors on regular, heavy, new; `sample-edge` has the same 404 on both.

## Tests
- `npm run build` (with `tsc -b`), eslint, prettier on all changed files: clean.
- vitest: WorkoutCalendar, WorkoutRestTimer, HomeInsightCards, SocialScreen, WeekCard, profileBordersMotion, endlessMotion, OutlineRipple: 67 pass. appStyles, screenStyles, AppStartup: pass.
- FriendsActivity: 2 of 16 fail **on the base too**, side by side on this loaded machine (reaction picker opens too late).
- After the review: LiveWorkoutSheet, endlessMotion, OutlineRipple (20 pass), WorkoutRestTimer, WorkoutCalendar, profileBordersMotion, appStyles (36 pass); tsc and the build clean.
- AppWorkoutRecovery: 7 of 184 failed at a load near 40, six of them on the 5 s limit. Those groups pass with a longer limit (23 pass). CI should confirm both files.

## Known gaps
- Full-screen dialogs over Home do not mark it inert, so loops run on behind them.
- Only tried in Chromium. Safari has to be looked at on a phone, above all the masked band.
- No line in `mobile/PARITY.md`: look and meaning stay the same.

## Draft PR text
**What changed and why.** Today's ring, the live dots and the pulse after a rest were redrawn 60 times a second for as long as Relay was open, also behind an open workout where nobody sees them. They look the same, but now move a ready-made shape, and they wait while a workout covers them. With a workout open over Home the browser's work fell from 1,590 to 90 ms per 5 seconds. Home itself takes about the same in total on a test machine without a GPU, but its main thread has 122 ms of work instead of 715. Reopening a minimised workout is not slower: 115 ms to the first frame before, 90 ms after, on that same machine.

**How it was verified and how to try it.** Frames of both builds were compared at four widths in four looks. Start a workout, minimise it, and watch today's ring and the dot on Start; tick a set and let the rest run out for the bell. `npx vitest run src/endlessMotion.test.ts src/OutlineRipple.test.tsx`.

**Risks.** The ring is drawn with a CSS mask, tried in Chromium only. A loop that stays paused would be a still ring, never a missing one.

**Android and iOS.** Suggestion, not tested on Android/iOS: look at the ring in Safari on an iPhone, and at how smoothly the workout scrolls with Home behind it.

Media: `home-rings-after.gif`, and before/after of the week, the calendar and the finished rest.

Platforms: web

## Evidence
`/tmp/relay-review/media/live-rings/`: 18 PNGs (three states, three sizes, before and after, all taken on 23 December UTC) and two GIFs from real recordings (taken together on the 24th). Scripts, frames and logs: `/tmp/relay-review/live-rings/`.
