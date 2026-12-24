## STATUS (stopped 24 Dec 17:15 UTC for the usage limit)
**Done**, committed and pushed as `c8e9af5a`, worktree clean, both servers stopped. A9 (`acc5b0b0`) and develop (`6b2d36a1`) have not moved.
1. **Remove button and pill:** no longer overlap, 4 px between them, both 44 px high. 240 real taps (middle and edges of both, 320, 344, 360, 390, 412 and 440 px at 100, 125, 150 and 200 % text): the pill never removes, the cross always does.
2. **Set stepper:** stays on its row from 320 px up to 200 % text, and so do "?" and the menu.
3. **First day:** starts 12 px higher than on the base (534 against 546 px at 320, 360 and 390); it was 76 lower, 84 at 320. Weekly volume now stands three across. Nothing is left of the 76 px, but the bars are shorter.
4. **Muscles:** at least 8 px above the divider in every state measured.
5. **Extra:** "Your split" in Settings keeps its label on one line at 320 px (point 6). Point 7's comment is corrected. Point 5 (three types put the move buttons on a row of their own) remains, except where the last row has room.

**Left**
- Find out why the wrapping check reports nothing for "add exercise" (see below), then put the final split number in the pull request text.
- Optional: repeat the size sweep at 150 and 200 % text.

**Do not trust**
- **"127 to 11" for the split screens.** Two runs today gave 11 (9 without touch targets), but both report nothing for the "add exercise" state, where the earlier run had 5 findings. Only one of those 5 is fixed. I opened that state by hand: the long names in the list still take two or three lines. So expect about 15 (13 without touch targets).
- **The size sweep table below** is from before `c8e9af5a` and was not repeated.
- No automated test guards the tap areas; jsdom has no layout. Only the browser script does.
- The build was started just before the last edit, which changed comments and the release note's wording only.

**Next commands**
```
bash /tmp/claude-0/s/417721185367/scratchpad/restart83.sh
cd /tmp/relay-review/split-wraps
taskset -c 2,3 node /home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-check.mjs --port 8283 --jobs 1 --accounts sample-edge --screens split --widths 320 --shots 320 --out /tmp/relay-review/split-wraps/w14
```
Then look at the "add exercise" picture in `w14/shots` (I have not run this; check the `--shots` option first).

# A18 · The split editor and Settings stay in one piece

Branch `feature/split-editor-in-one-piece`, folder `/home/user/wt/split-wraps`, head `c8e9af5a`, on develop `6b2d36a1`, with A9 (`acc5b0b0`) merged in. Pushed, clean. No pull request opened. Servers stopped.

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

**Wrapping check**, fresh copies, two accounts, six widths from 320 to 440. New build `c8e9af5a` for split and Settings; pop-ups and exercise page from `75f1b578`.
| Screens | Base | New | Only on the new build |
| --- | --- | --- | --- |
| Split, wrapped or cut text | 60 | 9 reported, about 13 expected | 1: the blank edge of a week button over the dates, on purpose |
| Split, small touch targets | 67 | 2 | 0 |
| Settings, wrapped or cut text | 37 | 28 | 0 |
| Settings pop-ups | 15 | 14 | 0 |
| Exercise page | 38 | 37 | 0 |

**Size sweep**, 15 widths from 320 to 440 at 100, 150 and 200 % text. `sample-edge` light and `sample-regular` dark. Faults at all widths, `sample-edge`:
| Screen | Text | Cut off, base / new | Too small to press, base / new | Cut text, base / new |
| --- | --- | --- | --- | --- |
| Editor | 100 % | 259 / 0 | 780 / 0 (1) | 3 / 0 |
| Editor | 200 % | 295 / 0 | 600 / 0 | 80 / 0 |
| Volume sheet | 200 % | 21 / 0 | 0 / 0 | 0 / 0 |
| Settings, Training | 200 % | 19 / 4 | 15 / 5 | 15 / 15 |

(1) The sweep counts the "?" 15 times, because its touch area is not centred on it. Measured point by point it is 44 x 44 px, and the rows below keep theirs.
Settings, Data: button labels on two lines 13 / 0 at 100 %, 74 / 1 at 150 %, 80 / 43 at 200 %. No count is higher than on the base in either account. The split library, plan, calendar and "Use split" were swept with `sample-edge` in light only: also nothing higher.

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
- The release bullet now follows **"Imported training"**. After "Rest days" it touched A17's bullet. ANCHORS.md reserves that place for **C4**, which has no worktree yet, so C4 needs another one.

## Draft PR text
**Title:** Keep the split editor and Settings in one piece on every phone

### What changed and why
With a long workout type, the split editor's day grew wider than the phone. The buttons for more sets, moving a day and an exercise's menu were cut off at the edge. Exercise names broke onto two lines and their muscles ended in "…". In Settings, "Choose CSV file" and "Download backup" broke onto two lines.

- In the split editor nothing is cut off any more, and names and muscles show in full.
- In the weekly volume sheet the exercise name has its own row on phones up to 390 px wide.
- Template names in Your splits stay on one line.
- Buttons in Settings take a row of their own when two do not fit side by side.
- Weekly volume shows three muscles across instead of two, with each name above its bar. Rows are taller to tap and the days still start slightly higher than before.
- Small buttons in the split editor and Your splits are easier to hit: 44 px, where some were 25 to 40 px.

The exercises of a workout type in Settings use the same cards and change with them.

### How it was verified and how to try it
Old and new build were compared on the same day at 15 widths from 320 to 440 px, with normal, 150 % and 200 % text, in light and dark, and with an account full of long names. On the split screens the wrapping check went from 60 places with wrapped or cut text to [FINAL NUMBER, see status], and from 67 small touch targets to 2. On a day with two workout types, 240 taps on the second type and its remove button all did the right thing, at six widths and four text sizes. Every button that moved was pressed on three phone sizes and on a desktop size. Related tests, types, lint and build pass.

Try it: open Edit split, give a day a long workout type and look at the set buttons. Then open Settings > Data & connections on a narrow phone.

### Risks
On phones 320 to 387 px wide it is a trade: each exercise card is about 11 to 16 px taller, because its buttons are larger and all its muscles show. From 388 px the height is about the same as before. The bars in Weekly volume are shorter than before, most of all at 320 px. With 200 % text a few Settings labels still wrap, fewer than before.

### Android and iOS
Suggestion, not tested on Android/iOS: check the app's split editor with a long workout type and with large text. No shared rule changed, so `mobile/PARITY.md` needs no entry.

Platforms: web

(Add the usual attribution lines when opening.)
