# Wrapping on phones: what breaks, why, and the simplest fix

Checked on `/home/user/relay-base` (6b2d36a1), web app, light theme, text at 100%, glass at its default. No app code was changed. Fixes below are proposals; none has been built or tried.

Picture paths start at `/tmp/relay-review/a-wrap/`. CSS and component paths start at `/home/user/Relay/frontend/src/`. Every finding with every width and text: `/tmp/relay-review/a-wrap/baseline.json`.

## What was and was not checked

399 screen states, 1,015 raw findings from about 330 rule-and-check pairs, grouped by hand into the 49 problems below.

| Screens | regular | edge | heavy | new |
| --- | --- | --- | --- | --- |
| Home, Sessions, Exercises, exercise page, split | 18 sizes | 18 sizes | 320, 360, 390, 440 | 320, 360, 390, 440 |
| Cardio | 18 sizes | 18 sizes | only its first two states | not run |
| Feed, Friends, inbox, own profile, first-run popups | 18 sizes | 18 sizes | not run (first-run popups: none appeared) | not run (first-run popups: none appeared) |
| Friend's profile | 18 sizes | 18 sizes, one part at 6 | not run | not run |
| Collection, guides, Settings, its popups, Body, Home with every card, training blocks | 6 widths | 6 widths | not run | not run |
| Live logger | 6 widths | first state only, 6 widths | not run | not run |
| Finish popup, cardio logger | 6 widths | not run | not run | not run |
| Start menu | 18 sizes | not run | 4 sizes | 4 sizes |

18 sizes = 320 to 440 in tens plus 344, 375, 412, 466, 690. Six widths = 320, 344, 360, 390, 412, 440.

**Never run:** video logger, admin console, sign-in and forgotten-password dialogs, offline banner, landscape 844x390, text at 200% or page zoom, dark theme, the fresh-load confirmation, touch-target sizes, exact 384, 393, 402 and 669 widths, desktop 1440. The CSS sets no `text-size-adjust` and about 1,200 of its font sizes are in rem, so larger browser text will grow them; how the screens hold up is unknown.

**Tours that did not get there:** logger "picker selected" and "PR details", choosing a machine in the cardio logger, Sessions share menu, the "Training blocks" guide's later steps, feed reaction picker while resizing. Sample-new and sample-heavy lack some content on purpose (49 entries in `missed` in the JSON). 48 more entries (`notRun`) are screens I stopped before they opened.

## Shared causes

1. **Fixed side columns take the room, the name gets what is left.** Exercises list, logger header, split editor, Up next, Sessions rows, friends' lifts. Most of the top problems.
2. **`overflow-wrap: anywhere` on names.** It allows breaks inside words and also lets a column shrink to one letter. `exerciseList.css:301`, `auth.css:374`, `muscleSets.css:130`, `styles.css:4335`, `homeLayout.css:409`. `break-word` keeps the safety for long words without shrinking the column.
3. **Numbers, units and dates joined with an ordinary space.** "Dec / 22", "8 / weeks", "11h / 56min", "1,088 / kg". Prefer `white-space: nowrap` on the value over a non-breaking space in the shared formatters: those are used by the native app and matched by tests.
4. **Three or four equal tiles at every width** (`repeat(3, minmax(0, 1fr))`). Profile time tiles, Body summary, training-block choices, finish popup.
5. **Wrapping rows with no plan for the last item.** Legends, tiers, action buttons.
6. **No `text-wrap: balance` or `pretty` anywhere.** `balance` on dialog titles and tile names would clear many lone last words of three-word text. It cannot help two-word names.

## Problems, ranked by how many people see them

Ranking is my judgement from how often the screen is opened, how many of the four accounts show it, and whether it happens at 360, 390 or 440. There is no usage data behind it. Severity 3 = most users at core sizes, 2 = common sizes or content, 1 = extremes only.

### Severity 3

| # | Screen | Broken text, widths, accounts | Cause | Simplest fix | Picture |
| --- | --- | --- | --- | --- | --- |
| 1 | Training > Exercises, every list row | "Incline / Dumbbell / Press", "Barbell Bench / Press": 2 to 4 lines at **every width 320-466**, all four accounts. At 320 words split ("Pulldow / n"). Detail line "Quads · Machine · Dec / 22" | `exerciseList.css:217-225` keeps 2.75rem + 3rem + the value column beside the name, also when the little chart is empty; `pulse.css:6447` adds padding with glass on; `:301` `anywhere` | Room: let an empty chart column take no width (`auto`), and move the "?" next to the name or let the detail line run under the chart. Keep the date together. Two lines, then "…" for typed names | `f-reg/crops/short-wrap--exercises_list--small--regular-390.png` |
| 2 | Logger, exercise header | "Romanian / Deadlift" 320-412, "Standing Calf / Raise" to 380, "Back / Squat" 320-360, "Leg / Extension" 320. At 320 the name runs into the arrow and "Yester…" is cut | `pulse.css:3988` one row: icon, name, then arrow, plate, tick and menu; `:3529`, `:4003` | Rearrange: name on its own line across the card, with "Yesterday" and the buttons on the line below. Keep the buttons 44 px | `g-reg/crops/label-wrap--logger_workout--button_movement-history-link--regular-360.png` |
| 3 | Logger, set table head | "WEIGHT / (KG)" on two lines 320-360, regular and edge, on every exercise | `pulse.css:4173` column widths, `:4195` | `nowrap` on that heading; it sits left and "Reps" is centred, so it should fit. Otherwise "KG" | `g-reg/crops/orphan--logger_workout--span--regular-360.png` |
| 4 | Home > Up next | "Romanian / Deadlift", "Standing Calf / Raise" 320-430 (fits 440), regular and heavy; every name at 320 | `pulse.css:626-657` two columns, each with the weight beside the name | Rearrange: weight under the name, or one column on phones | `f-reg/crops/short-wrap--home_week_calendar--span--regular-390.png` |
| 5 | Calendar legend: Home, Sessions, own and friend's profile, feed | "Pull" alone on a second row 344-400 (regular, heavy 360 and 390); "Full body" 410-466 (edge) | `pulse.css:2127-2138` | Room first: a smaller gap. If four still do not fit, an intended 2 x 2 grid | `f-reg/crops/row-orphan--sessions_delete_workout--li--regular-390.png` |
| 6 | Profile time tiles | "11h / 56min" 320-380, "208h / 45min" to 412; one tile becomes taller | `sharing.css:300-319` three equal tiles, 0.65rem side padding, 1rem numbers | Less side padding and `nowrap`; then "11h 56m" | `f-reg/crops/orphan--profile_own_profile--dd_num--regular-360.png` |
| 7 | Own profile, top card | "Riley / Regular" 330-370, "Regul / ar" at 320; "Joined / December / 2026" 320-380 | `profileSex.css:14`, `auth.css:369-384`: photo and two buttons on the same row | Rearrange: put the QR and edit buttons on their own row or in the header. Then "Joined Dec 2026" | `f-reg/crops/short-wrap--profile_own_profile--span_profile-name--regular-360.png` |
| 8 | Body, goal tile | "February goal" ends in "…" 320-390, fits at 412. "220.02 / lb" 320-360 (edge) | `BodyCompositionScreen.tsx` about :395; `pulse.css:3406`, `:3414`, tiles `:3852`; the arrow takes part of the tile | Move the arrow to the tile's corner, less side padding; then "Feb goal" | `t-body/wrap.md` |
| 9 | Exercise picker (logger) | Filters read "Body par", "Equipme" at 360 and "Body", "Equip" at 320. Names wrap to 2 or 3 lines 320-412 | `pulse.css:5240` two selects plus "+", `lightMode.css:268`; `styles.css:4335` | Move "+" up beside the search field, or less inner padding. "Muscle" is a shorter first label | `g-reg/crops/field-clip--logger_picker--select--regular-360.png` |
| 10 | Exercise page, line under the title | "Chest · 10 sessions in Autumn stre…" cut 320-420, all accounts | `styles.css:8754`, `lightMode.css:205` | Shorter: drop the muscle or the block name, which the page already shows | `f-reg/crops/clip--exercise_ordinary_lift--span--regular-390.png` |

### Severity 2

| # | Screen | Broken text, widths, accounts | Cause | Simplest fix |
| --- | --- | --- | --- | --- |
| 11 | Friend's profile, "…" menu | The menu opens past the right edge: "Copy UUID" and "Block" partly **off screen, 58 of 258 px**, 320-466 for a pending request, 320-370 for a friend. Picture `f-reg/shots/friend-profile_menu--regular--390.png` | `sharing.css:193-199` `left: 0; width: max-content` | Line it up with the button's right side when the button is right of centre; cap the width at the screen |
| 12 | Collection, border details | Tier buttons: five tiers leave **V alone at 370-410**; four tiers leave **IV alone at 330-375** | `profileBorders.css:604`, `:610` | Smaller gap and padding so five fit from 360; below that, equal columns so rows are even |
| 13 | Collection, tiles | "Bench Club / III", "Cardiomaniac / I", "Gravity Defier / III", "Record Breaker / I": lone numeral at most widths | `profileBorders.css:642`, grid `:487` | Tie the numeral to the last word, or put it on its own small line for every tile |
| 14 | Own profile, Body weight chart | "Goal 81.3 kg" is drawn over the line and its end dot at 390. Clear at 360 and 412. Picture `f-reg/shots/profile_own_profile--regular--390.png` | `chartLayout.ts:194-240` keeps its default spot when neither side is clear | Try the far left of the goal line before giving up. Shared with mobile |
| 15 | Exercise page, Sessions rows | The date sits **on top of** the set: "Tue 22 Dec" over "135 kg × 5" at 320 (heavy), 320-350 (edge). Picture `f-hn/shots/exercise_ordinary_lift--heavy--320.png` | `pulse.css:2997-3012`: the date cannot wrap and its column may shrink to nothing | Smaller gap and narrower value column; at 320 put the RPE under the set |
| 16 | Exercise page, bests | "at 83.3 kg BW · Tue 2…" cut 320-360, three accounts. Picture `f-reg/crops/clip--exercise_ordinary_lift--small--regular-360.png` | `pulse.css:2956` | Date on its own line, as the other three tiles do |
| 17 | Training block dialog | "8 / weeks", "12 / weeks", "No set / date" 320-412; "Custom" sticks out of its button at 320 | `trainingBlocks.css:232-272`, four columns | 2 x 2 on phones |
| 18 | Home header | "Wednesday 23 D…" cut 320-360, all accounts; the buttons drop to a second row at 320 and 344 | `pulse.css:322`, `:271` | "Wed 23 Dec" at those widths; smaller gaps between the buttons |
| 19 | Home, Recent Friends Activity | "Yesterday · 7:15 PM · …" cut 320-412 | `sharing.css:1253` | Let the line use the room under the two icons, or drop the label chip to it |
| 20 | Home, Sets per muscle | "Mid / Upper / Back" two lines at every width | `muscleSets.css:130` | A few more px for the name column; the bar can give them |
| 21 | Split editor | "Incline Dumbbell / Press" 320-400; muscles cut to 420; "Add workout / day" 320-350; at 320 "+" drops under the day type | `routines.css:846`, `:872`, `buttons.css:97`, `routines.css:632`, `:776-805` | Name across the card, "?" and "⋮" in the corner. "Workout day" / "Rest day" with the plus |
| 22 | Split editor with a long custom type (edge) | The day body is **401 px wide**: set stepper, "⋮" and move buttons are cut off 320-440 and the dialog scrolls sideways. Picture `f-edge/shots/split_editor--edge--360.png` | `routines.css:750` and `:766-805`: grid children without `minmax(0, 1fr)` | Let the column shrink; type name on one line with "…" |
| 23 | Cardio trend charts | "Nov / 30" 320-375, all accounts | `cardioPage.css:255-294` | Label every second week, on one line |
| 24 | Logger, "…" menu | "Workout / type" beside "Upper b…" at every width | `liveWorkout.css:327-344` | Wider menu; label "Type" |
| 25 | Home cards at half or third width | Exercise names one letter per line, "Edit split" runs into the next card (320-390), "Start workout" cut, dates "2/4", "2 / days" upright | `homeLayout.css:405-409` `anywhere` in narrow cards; `trainingSplit.css:402`, `pulse.css:691`, `homeInsights.css:206`, `:343` | `break-word`; stack label over value in narrow cards; do not offer third width for cards that need more |
| 26 | Share workout sheet | "Personal records" drops **below its own tick box** 320-390. Seen at 360 and 390; the tool only reports 320 and 330. Picture `i-reg/shots/exercise_share_card--regular--390.png` | `workoutShareCard.css:103` `flex-wrap` on the label | Do not wrap tick box and text apart: value under the text in a grid |
| 27 | Exercise page, friends' lifts | "Blake Tam…", "Kit Larks…" cut 320-350; long names at all widths; "137.5 kg × / 12" at 320 | `liftComparison.css:295-306` | Smaller gaps, `nowrap` on the set; two lines for the name |
| 28 | Cardio session, actions | "Delete" alone on a second row 320-375 | `cardioPage.css:212-217` | 2 x 2 |
| 29 | Settings > Training | "Default weekly sets per / muscle" 344-412; "Add type" alone 320-360 | `settingsHub.css:253`, `WorkoutTypesSettings.css:97` | "Weekly sets per muscle"; let the button fill the row |
| 30 | Settings > Data | "Choose CSV / file" 320-344, "Download / backup" 320-360 | `styles.css:7326`, `workoutCsvGuide.css:49` | One button per row on phones |
| 31 | Exercise list options | "Merge / exercises" 320-390, "Start a / block" 320-330 | `exerciseList.css:203-209` | One button per row |
| 32 | Swap sheet | "Dumbbell Goblet / Squat" 320-360; one muscle chip alone 320-440 | `exerciseSwap.css:110-174` | Match percentage on the equipment line |
| 33 | Log cardio | "Incline Treadmill Walk…" cut in the select 344-380 and 690 | `styles.css:6149` | Exercise field across the full row |
| 34 | Collection dates | "Unlocked 21 Dec / 2026" 320-350; the arrow alone 344-360 | `profileBorders.css:348` | Keep date and arrow together; drop the year in the current year |
| 35 | Friends, requests | "Ellis Fa…", "Asked 23 / Dec 2026" 320-360; placeholder "Account name or U…" cut 320-390 | `sharing.css:573-585` | Buttons under the name; "Name or UUID" |
| 36 | Finish popup | "1,088 / kg" 320-344 | `weeklyReview.css:50`, `finishedWorkout.css:21` | `nowrap`, less tile padding |

### Severity 1

| # | Screen | Broken text, widths, accounts | Cause |
| --- | --- | --- | --- |
| 37 | Weekly review and block summary with huge totals (edge) | "13,222,53 / 8 lb", "39,806,82 / 0 lb": number split between digits to 440 | `weeklyReview.css:50`, `:65`, `trainingBlocks.css:534`. Use "39.8M lb" or tonnes, as the feed does |
| 38 | Charts with huge numbers (edge) | "3,100,000" 20 px past the left edge; "23 Dec" 6 px past the right, all widths | `pulse.css:3097` |
| 39 | Logger at 320 | "147.5 kg" touches the reps | `trainingBlocks.css:284` |
| 40 | Custom exercise form | "Choose mu", "Direc" cut 320-350 | `styles.css:4214`, `:4281` |
| 41 | Split templates | "Push / Pull / / Legs" 320-344 | `routines.css:123` |
| 42 | Profile tile labels | "Last 30 / days", "44 / workouts" 320-330 | `sharing.css:307` |
| 43 | Feed and session cards | Date line cut at 320 (long durations to 390); "PR" alone on a row 320-330; "React to Blake Tamarind's Pull / A" 390 | `pulse.css:3683`, `socialFeed.css:206` |
| 44 | Home at 320 | "2 workouts · 29-day / streak", "This / week", stepper on its own row, "Start empty workout" cut on a past day | `homeLayout.css:104-111`, `pulse.css:695` |
| 45 | Body at 320 | Legend "Goal" alone; "Log body / measurements"; "Save / changes" | `pulse.css:3803-3814`, `styles.css:1595` |
| 46 | Settings at 320 | "Delete / account", "Choose / photo", "Your / split" (edge, to 390) | `machineSheet.css:174`, `trainingSplit.css:369-389` |
| 47 | Plate calculator at 320 | "Trap bar" alone on a second row | `plateCalculator.css:179` |
| 48 | Dialog titles 320-360 | "Training / blocks", "Create a new / workout?", "Customise Cardio / distance" | `lightMode.css:284`, `popupDialog.css:38`. `text-wrap: balance` |
| 49 | Machine sheet QR card | "Riley Re…" 320, "@sample-reg…" 320-344 (Train together) | `trainTogether.css:1085-1098` |

## The six leads

| Lead | Result |
| --- | --- |
| Goal label on Body cut at 390 | Confirmed, 320-390; fits at 412 (8) |
| "Goal" label over the trend chart | Not on the Body screen for regular or edge. Confirmed on the **profile** chart at 390 (14) |
| Long names wrap in the Exercises list | Confirmed, worst problem found (1) |
| Up next names wrap at 390 | Confirmed, 320-430 (4) |
| Lone "I" in collection titles | Confirmed, not just "Deadlift Club" (13) |
| Tier V alone | Confirmed at 370-410 for five tiers; IV alone at 330-375 for four (12) |

Looked right at every width checked: app guide steps, export and sign-out dialogs, Settings hub, Appearance (except two colour names at 320), rename and adjust-time dialogs, reorder sheet, superset sheet, exercise note, "No working sets" question, bottom navigation, Start menu.

Seen in passing, not wrapping: the dark label on the dark blue training-block bar on Home looks low in contrast. I did not measure it.

## Running the check for one screen

Start the build you want to check, run, then stop the server you started:

```sh
T=docs/reviews/2026-12-24-app-review/tools
$T/serve.sh 8191 /path/to/your/worktree &      # needs a built frontend there
node $T/wrap-check.mjs --port 8191 --accounts sample-regular --screens exercises \
  --widths 320,360,390 --out /tmp/wrap --baseline /tmp/relay-review/a-wrap/baseline.json
```

Measured: `--screens body` (12 states, 3 widths) took 2 min 40 s with the machine at a load of 33. Speed on an idle machine is unmeasured, and a whole account took over an hour here, so the 1 to 2 minute target for a full sweep was **not** met. Change `--screens` for the problem being fixed:

| Problem | `--accounts` and `--screens` |
| --- | --- |
| 1, 31, 40 | `sample-regular`, `exercises` |
| 2, 3, 9, 24, 32, 39, 47 | `sample-regular`, `logger` (25 states: allow 10 minutes or more) |
| 36 | `sample-regular`, `finished` (saves a workout: restart the server afterwards) |
| 4, 18, 19, 20, 44 | `sample-regular`, `home` |
| 25 | `sample-regular`, `home-all` |
| 5 | `sample-regular`, `sessions` |
| 6, 7, 14, 42 | `sample-regular`, `profile` |
| 8, 45 | `sample-regular`, `body` |
| 10, 15, 16, 26, 27, 28 | `sample-heavy`, `exercise` |
| 11, 34 | `sample-regular`, `friend-profile` |
| 12, 13, 34 | `sample-edge`, `collection` |
| 17, 37 | `sample-edge`, `blocks` (adds blocks, then removes them) |
| 21, 22, 41 | `sample-edge`, `split` |
| 23, 33 | `sample-regular`, `cardio` |
| 29, 30, 46 | `sample-regular`, `settings` |
| 35 | `sample-regular`, `friends` |
| 43 | `sample-regular`, `feed` |

### Reading the output

- `wrap.md` lists New, At more widths, At fewer widths and Fixed. `wrap.json` has everything; `crops/` has a picture of each; `--shots 360,390` also saves whole screens.
- A fix is done when its rows appear under **Fixed** (or At fewer widths) and **New** is empty. Only the screens and widths you ran are compared.
- "Not reached" means the tour could not open that state, so it was **not** checked. Expected for things an account does not have; anything else needs another run.
- Findings on texts people typed (sample-edge names) are fine if they show two lines and "…".
- Always look at the pictures: the tool measures lines and boxes, not whether it looks right.

### Known false alarms

- `label-wrap` on `.exercise-option-tags`: separate chips wrapping, reported as one text.
- `clip` on `.training-block-segment`: very short blocks on the bar show only a letter by design (heavy).
- `row-orphan` on lists of many chips, such as Edit Home's "Add sections" (12 items) and the swap sheet's muscles.
- `orphan` on whole sentences of help text in Settings: harmless.
- `overlap` on cardio week labels against the neighbouring blank bar (`cardioPage.css:479`), unless two labels touch.
- `trainingSplit.css:240` "New workout type" over search results in the split editor.
- `body-goal-tile` "At more widths" for sample-edge: its baseline was taken before the rule learned that an arrow can force "…". Regular's is up to date.
- Sheets look see-through in the pictures because the tool turns the blur off for speed. The app is not like that.

### Known misses

- Text dropped below its own tick box or icon while staying on one line (26).
- Anything only visible after a scroll inside a small panel.
