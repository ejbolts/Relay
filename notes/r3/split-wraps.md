## STATUS (24 Dec, 22:00 UTC): Weekly volume is back to the base layout, head `9c739617`
Committed and pushed. The PR text is `/tmp/relay-review/pr/split-wraps.md`. Where the older sections below speak of three muscles across, this one counts.

**Weekly volume**, by the coordinator's decision: two columns, mark, name and number on one line, the bar over the full width below. `splitVolume.css` differs from the base only in the gap in that line (4 instead of 6 px), the name (a second line instead of "…") and the touch area of the "?".
| | 320 | 344 | 360 | 390 | 440 |
| --- | --- | --- | --- | --- | --- |
| Bar, base and new | 122 px | 134 | 142 | 157 | 182 |
| First day against the base | +17 px | +5 | +5 | +5 | +5 |
| The same at 200 % text | +27 px | +15 | +15 | +15 | -35 |

- At 200 % text the bars are 16 px longer than on the base; the base cut or touched 6 names or numbers there at 320, 2 at 344 and 1 at 360, now 0.
- Rows are 38 px high, as on the base. "Mid / Upper Back" takes two lines at 320 px only.
- The first day was 22 px lower with this card. 17 of them are won back: the name field and "Use this split" with its date stay 44 px to press but reach into the blank space around them (`routines.css`).
- `bars.mjs` (three accounts with a split, five widths, 100 and 200 %, light and dark): no name or number cut or touching, more sets never a shorter bar. A bar shows the share of the muscle's own goal, as on the base.
- `stress.mjs` puts the longest names and "100.5" into the rows: nothing touches; "Lateral neck flexors" beside "100.5" takes three lines at 320.
- Wrapping check, both accounts, six widths: 17 places with wrapped or cut text (13 before this change; the 4 new ones are "Mid / Upper Back" on two lines at 320, once per screen) and 7 touch targets under 44 px (5 are the Weekly volume rows, 2 the shared header buttons of 40 px).
- **Release bullet** follows "Splits and calendar" and no longer mentions Weekly volume. No conflict with the 44 open pull requests, with D11, or after a squash merge of #702.

**What the review asked for**
1. **Remove button and pill:** no longer overlap, 4 px between them, both 44 px high. 240 real taps (middle and edges of both, 320, 344, 360, 390, 412 and 440 px at 100, 125, 150 and 200 % text): the pill never removes, the cross always does.
2. **Set stepper:** stays on its row from 320 px up to 200 % text, and so do "?" and the menu.
3. **First day:** starts 12 px higher than on the base (534 against 546 px); it was 76 lower, 84 at 320. (Superseded: Weekly volume then stood three across, see the status.)
4. **Muscles:** at least 8 px above the divider in every state measured.
5. **Text:** wrapping and touch targets are counted separately: 57 to 13 and 67 to 2.
6. **Also:** "Your split" in Settings keeps its label on one line at 320 px, and the wrong comment about "…" is corrected. Three types still put the move buttons on a row of their own, unless the last row has room.

**Why the wrapping check missed "add exercise".** It is the check, not the app. The "own rep range" step changes the split, so closing the editor now asks "Discard changes?" (A9). The check answers with the Close button, which keeps the editor, and goes round for 50 seconds. After that either the editor or the question was on top, by chance. **Any wrapping check of the split screens on a branch with A9 has this fault.** The fix is in my copy, `/tmp/relay-review/split-wraps/tools/wrap-screens.mjs`: `clearDialogs` presses Discard, and "add exercise" waits for the search list. I did not touch the shared tool.

**Good to know:** no automated test guards the tap areas, because jsdom has no layout. Only the browser script `pill-taps.mjs` does.

# A18 · The split editor and Settings stay in one piece

Branch `feature/split-editor-in-one-piece`, folder `/home/user/wt/split-wraps`, head `9c739617`, on develop `6b2d36a1`, with A9 (`acc5b0b0`) merged in. Pushed, clean. No pull request opened. Servers stopped.

## What changed
**Split editor**
- A long workout type no longer widens the whole day. Before, the set and move buttons and ⋮ were cut off at the right edge, at every phone width.
- Exercise names and their muscles show in full. Muscles wrap between names, never inside one.
- A day's workout types are as wide as their text, so two fit in a row.
- In the add-exercise list a very long word wraps instead of running out.

**Volume sheet.** Up to 390 px wide the exercise name has its own row, with the stepper below it. Muscle names wrap instead of ending in "…".

**Your splits.** Template names use the full card, with the plus below. "Upper" is no longer cut to "Up…" at 320 px.

**Settings.** Paired buttons such as "Choose CSV file" and "Download backup" stay on one line, and take a row each when two do not fit. "Default weekly sets per muscle" has the full row.

**Touch areas.** All moved buttons, the "?" beside Weekly volume, and the split library's calendar, week, "Exercises & sets" and "Muscles" controls take a 44 px press. They were 25 to 40 px.

The cards are shared with Settings > Training > Workout types > exercises, which gets the same layout. `.profile-button-row` in `auth.css` also serves the Profile page's buttons.

Files: 14 in `frontend/src` (11 are CSS), `release.json`, `RELEASE-NOTES.md`. Nothing in `mobile/`.

## Layouts compared
| Place | Option 1 | Option 2 | Picked |
| --- | --- | --- | --- |
| Exercise card, 24 cards | Name on the full width, "?" and ⋮ beside the muscles. No name on two lines at any width, 3369 px high at 320 and 3309 at 390 | "?" and ⋮ beside the name. 12 names on two lines at 320, 7 at 360, 1 at 390, 0 from 400. 3201 px at 320, 2921 at 390 | Option 1 on narrow cards, option 2 from 388 px, with a little more room for the name. There no name wraps either and the list is 400 px shorter (2907) |
| Volume sheet row | Name beside the stepper. 206 px high at 390, one name on two lines | Name on its own row. 252 px high, every name on one line | Option 2 up to 390 px, option 1 above |
| Weekly volume | Two across, 44 px rows. First day at 630 px at 320 and 622 from 344 to 390; the longest name breaks at 320 | Three across, name above its bar. First day at 534 px at every width, every name on one line, bars shorter | Option 2 |
| "Next 7 days" buttons | 44 px boxes. The row wrapped at 390 and the dates broke at 320 | Old size, with touch areas over the blank edges | Option 2 |

Pictures of the first: `layout-name-first-*` and `layout-buttons-beside-*` at 320 and 390.

**Height against the base**, all 24 cards of the split together (`sample-regular`):
| Width | Base | New |
| --- | --- | --- |
| 320 | 3133 px, 13 names on two lines | 3405 px, none |
| 360 | 3016 px, 7 | 3342 px, none |
| 380 | 2952 px, 3 | 3327 px, none |
| 390 | 2920 px, 1 | 2925 px, none |

So below 388 px each card is about 11 to 16 px taller, from the larger buttons and the muscles that now show in full.

## Checks
| Check | Result |
| --- | --- |
| Vitest on `c8e9af5a`'s code | 179 in 19 files (144 in 13 related, 35 in 6 release and settings), pass |
| Vitest before | 260 in 27 related files on `2b9d853a`. After it only CSS and the release note's place changed: 53 in 7 files, then the 20 release tests, pass |
| Types, eslint, prettier, build | Clean |
| Conflicts | 109 local and remote branches: `feature/app-review-working-notes`, and three old ones without a pull request that conflict with develop just the same. A9 and A18 merge cleanly in both orders, also as squashes |

**Wrapping check**, fresh copies, two accounts, six widths from 320 to 440. New build `c8e9af5a` for split and Settings; pop-ups and exercise page from `75f1b578`. Split: both builds today with the corrected check, all 16 states reached.
| Screens | Base | New | Only on the new build |
| --- | --- | --- | --- |
| Split, wrapped or cut text | 57 | 13 | 3, see below |
| Split, small touch targets | 67 | 2 | 0 |
| Settings, wrapped or cut text | 37 | 28 | 0 |
| Settings pop-ups | 15 | 14 | 0 |
| Exercise page | 38 | 37 | 0 |

The 3: two for the longest sample names in the add-exercise list, which now wrap (on the base they ran out of view); and the blank edge of a week button over the dates, on purpose. Of the 13, 11 come from `sample-edge`'s very long names. The other two are "Upper body" on two lines in the volume sheet at 320 px, and that week button. This morning the base gave 60, because the editor then opened another training day.

**Size sweep**, 15 widths from 320 to 440 at 100, 150 and 200 % text. `sample-edge` light and `sample-regular` dark. Faults at all widths, `sample-edge`, repeated on `c8e9af5a` for the new build:
| Screen | Text | Cut off, base / new | Too small to press, base / new | Cut text, base / new |
| --- | --- | --- | --- | --- |
| Editor | 100 % | 259 / 0 | 780 / 0 (1) | 3 / 0 |
| Editor | 200 % | 295 / 0 | 600 / 0 | 80 / 0 |
| Volume sheet | 200 % | 21 / 0 | 0 / 0 | 0 / 0 |
| Settings, Training | 200 % | 19 / 4 | 15 / 3 | 15 / 15 |

(1) The sweep counts the "?" 15 times, because its touch area is not centred on it. Measured point by point it is 44 x 44 px, and the rows below keep theirs.
Settings, Data: button labels on two lines 13 / 0 at 100 %, 74 / 1 at 150 %, 80 / 43 at 200 %. No count is higher than on the base in either account (`sample-regular` dark was not repeated on `c8e9af5a`). The split library, plan, calendar and "Use split" were swept with `sample-edge` in light only: also nothing higher.

**In the browser:** every moved button was pressed at 360, 390 and 440 with both accounts, in dark, at 320x568 and 1440x900, and does what it did. No sideways scroll there. The type exercises editor has nothing cut off at 320 to 1440, also at 200 % text, where the base scrolled sideways by up to 65 px.

One picture run on the new build timed out while the machine was overloaded. On a fresh copy the same run passed on both builds.

**Console:** nothing new. `sample-edge` logs a 404 on both builds.

## Pictures
`/tmp/relay-review/media/split-wraps/`, all from today, before and after. Suggested for the pull request:
1. `split-editor-day-*-edge-360x780.png`
2. `split-volume-sheet-*-360x780.png`
3. `settings-data-*-edge-320x568.png`

All after pictures of the editor, volume sheet and Settings were retaken on `c8e9af5a`. New pairs: `split-editor-top-*` and `split-editor-two-types-*` at 320x568, 360x780, 390x844 (also dark) and 440x956.

## What to attack
- A day with three long types: the move buttons then take a row of their own.
- Very large text together with a narrow phone.
- The Profile page's buttons and the machine sheet's "Add a machine" labels, which share changed rules. I changed them but took no pictures.
- The "Muscles" touch area reaches 21 px down, over the blank space above the first day.

## Known gaps
- **At 200 % text:** the sheet scrolls sideways by up to 14 px and the "Use split" dialog by up to 17 px at 320 and 330. "Show in split" is cut, and Settings, Data still wraps labels. The base has these too, most of them worse.
- **Not changed, same on the base:** in Settings the section headings are 18 px high and the "Default rest" field 40 px; the header's back and settings buttons are 40 px; the two-month calendar's days are 32 px wide.
- A very long split name does not fit in the name field.
- No speed measurement was made. The cards have a few more elements than before.
- No real phone was used.

## For the coordinator
- The release bullet now follows **"Splits and calendar"**.

## PR text
See `/tmp/relay-review/pr/split-wraps.md`.
