# a-visual: does Relay look and move like one finished phone app? (Category A, Round 1)

Base: `develop` 6b2d36a1 (v1.5.0), read-only checkout `/home/user/relay-base`; paths below are relative to `frontend/src` there. Sample accounts only, ports 8115 and 8116. No repo files changed. No solutions here: those wait for Round 2.

**Short answer.** Mostly yes. The dark and light themes, cards, primary blue, tab bar, logger rows, sheets, charts and Collection read as one good app at every size tested. What gives it away is: (1) failed or slow loads that say the account is empty, (2) dark-only leftovers in the light theme, (3) the Body tab, Videos, Log cardio and a few menus still drawn in an older style, (4) motion that is polished going in and missing going out, and (5) small spacing, wording and unit differences between screens that show the same thing.

**How it was checked.** About 420 screenshots were taken; most were looked at, mainly as contact sheets, with close-ups where something looked off. Animations were watched frame by frame with playback slowed to 8% (`slow/`), and recorded with a frame counter at CPU 4x (`mo4-*.log`).

**How far to trust the numbers.** The machine carried a load average of 20 to 35 on 4 cores all through this work, so the frame rates here are pessimistic and only useful for comparing one action with another. Layout, colour, contrast, wording, durations and "does it animate at all" do not depend on load.

Evidence paths are relative to `/tmp/relay-review/a-visual/` unless they start with `/`. "Confirmed" = seen in the running app, or read directly in the code when marked "code".

---

## 1. Findings, most visible first

### A. Things a regular user will notice

| # | What | Where | Evidence | Who | Status |
|---|---|---|---|---|---|
| 1 | **A failed load pretends the account is empty.** With every read failing and nothing cached, Home says "Start a workout – Log your first session to get a suggested next workout"; Training says "0 workouts logged", "Your log is empty" for a person with 43 workouts, with no error and no Retry; Body says "0 check-ins" and "Your first check-in will appear here." next to a raw "Request failed (500)Retry" (no space). Only Social has a proper message and button. | Training empty state `HistoryScreen.tsx` ~740; Home and Body equivalents | `tmp/st1.png` | Anyone on a bad connection or during a server fault, with no cached data | Confirmed (forced 500s) |
| 2 | **Slow load shows a false "none" too.** On the first visit to Training right after opening, the header said "43 workouts logged" while the list said "No workouts this week or last week", then the real list arrived. `b-network` saw the same class of fault on Home in 4 of 16 reopenings of sample-heavy. | `HistoryScreen.tsx:779-785` (shown whenever the page's groups are empty, with no check for "still loading") | `slow/tab-1.png` | Slow phones and connections | Seen once here under heavy load; two attempts to force it with delayed requests gave the skeleton instead, so the exact trigger is a guess |
| 3 | **Error boxes are dark maroon in the light theme.** Near-black box with red or grey text on a white page. In "Can't finish yet" the text measures 3.3:1 and the box touches the button row; on Social and friend profiles the text is grey on near-black and almost unreadable. | `styles.css:4805-4811` (`.inline-error, .message, .error-box`, no light rule); about 34 uses | `shots/a-regular-lg-finished-light-390x844.png`, `tmp/st1.png`, `tmp/st2.png` | Everyone on light, whenever anything goes wrong | Confirmed |
| 4 | **Coming dates in the calendar are practically invisible in dark**: 1.24:1 (light 1.68:1). The planned-day outline shows but the number does not, so the calendar cannot be used to look ahead. | `pulse.css:1863` (`#4a5157`, faded further) | `tmp/z1.png`, `tmp/z5.png` | Everyone on dark: Training, Home calendar, own and friend profile | Confirmed, measured |
| 5 | **Calendar keeps a blank sixth row** (about 55-60 px) above the legend in any month with five week rows. Most noticeable on the empty Training tab and on 375x667, where it pushes the first session off the screen. | `calendarRange.ts:50` (`while (cells.length < 42)`) | `tmp/z1.png`, `tmp/z2.png`, `tmp/z5.png` | Everyone, 4 screens | Confirmed |
| 6 | **Body is the least finished tab.** The history table is in the old style: warm greys (`rgb(214,211,207)`, `rgb(166,165,162)`) and a different blue from the rest of the app, bright full-width separators, 8 px side padding where cards have 16+, year on its own line, heavy blue ⋮; a raw browser ▶ triangle for "Measurement history"; "Avg Week" beside "Avg Monthly"; falling weight always green and rising always red, even with a goal to gain; missing Shoulders/Wrist drawn as a label with nothing under it. | `styles.css:1467-1492`, `4579-4624` (old `--line`, `--muted-ink`, `--accent-dark` tokens) | `tmp/d1.png` | Everyone who weighs in | Confirmed |
| 7 | **Two menus on the logger look like two different apps.** Exercise ⋮: white, 5 px corners, a line under each row, 11.8 px text, black icons and a larger red bin. Workout "···": frosted, 14 px corners, no lines, 14 px text, blue icons. The Body row menu is a third style (text only, line between). | `styles.css:6363-6431` vs `liveWorkout.css:266-322` vs `styles.css:4599-4624` | `tmp/l3.png` (3rd and 4th) | Everyone who logs | Confirmed |
| 8 | **Set counts disagree about the same workout.** Two sets ticked (one warm-up): logger header "2 sets", confirm popup "2 of 21 sets ticked", then finish popup, feed and history "1 set". | Logger `WorkoutLoggerScreen.tsx:1746,2242,2628` counts all; `trainingSummary.ts:66` `workingSets` elsewhere | `tmp/s4.png` (last two rows), `tmp/s5.png`, `tmp/l2.png` | Everyone who logs warm-ups; looks like a lost set | Confirmed |
| 9 | **Volume changes unit by screen.** The same session is "925 kg" in the finish popup and feed and "0.9 t" on Training; "7,520 kg" against "7.5 t"; weekly review shows "20.0 t" with "+2,708 kg" under it. Deliberate per screen, but reads as different numbers. | `trainingSummary.ts:242-256` | `tmp/s5.png`, `tmp/l2.png`, `tmp/ni.png` | kg users | Confirmed |
| 10 | **Weekly review can open over whatever you moved on to.** It is prepared from Home and has no check for the current tab, so on this slow machine it opened over Training, over Social, and over a just-opened workout. | `App.tsx:2562-2577` (`enabled` has no tab condition); stays open once opened, `WeeklyReviewPrompt.tsx:98-100` | `slow/tab-2.png` to `tab-4.png`, `tmp/s3.png` | Once a week per person, on slow phones | Confirmed under heavy load; how often on a real phone is a guess |
| 11 | **Light training-block bar: near-black label on strong blue** (3.21:1 at 10.9 px). Dark theme is fine because the bar is pale there. | `trainingBlocks.css:107-127` (fixed `#0b0d0f` on `--p-accent-text`) | `tmp/l1.png`, `tmp/z3.png` | Light, everyone with a block (Home and Training blocks) | Confirmed, measured |
| 12 | **Home's header does not line up with the other tabs.** Its title and buttons sit about 13 px lower because of the "Web beta" row, and it has five buttons against three, so the header jumps on every switch to or from Home. At 320 px the buttons drop to their own row and take 60 px more. | `TodayScreen.tsx:133-155`, `pulse.css:259-303` | `tmp/z1.png`, `tmp/z2.png` | Everyone, every session | Confirmed |
| 13 | **Settings pages are headed "All settings"** (the back label) instead of "Training" or "Appearance", and open scrolled so "Search settings & profile" is cut and dimmed under the header. The search box repeats on every page. Hub rows are about 78 px tall, so "Help & about" is below the fold at 390x844. | `App.tsx:2237`, `SettingsHub.tsx:77` | `tmp/d2.png`, `tmp/l3.png` | Anyone in Settings | Confirmed |
| 14 | **Picker text looks highlighted in light.** Each "Posterior chain · Barbell" has a grey rectangle hugging it. Dark is clean. An old chip background is put back by the light stylesheet after the new design removed it. | `lightMode.css:261-264` undoes `pulse.css:5278-5285` | `tmp/pk.png`, `tmp/f2.png` | Light, every exercise search | Confirmed |
| 15 | **Older-looking screens.** *Log cardio*: 9-11 px bold labels, small bold placeholders, "OCR fills the form for review", blue import panel. *Videos*: accent capital eyebrow, 32 px heading, drop-shadow cards, "•" separator. *Split editor*: raw browser selects and date field. | `CardioScreen.tsx:414`; Videos and split editor styles | `tmp/l1.png`, `tmp/l2.png` | Cardio, video and split users | Confirmed |

### B. Differences that look like mistakes

| # | What | Where | Evidence | Status |
|---|---|---|---|---|
| 16 | **Same thing, different words**: "Bodyweight" / "Body weight" / "Weight" / "Check-in"; "Log weigh-in" opens a form saved with "Save check-in"; "New goal" opens "Add bodyweight goal"; "Add cards" opens "Add sections"; "Upper body day" becomes "Upper body workout". "Recent Friends Activity" is the one title in Title Case. "Account name or UUID" and a raw account UUID are shown to ordinary users. | `HomeLayoutSections.tsx:172,377`, `FriendsActivity.tsx:52`, `SharedProfiles.tsx:602-610` | `tmp/d1.png`, `tmp/l1.png`, `tmp/s6.png` | Confirmed |
| 17 | **Date order mixes, but only on some phones.** A phone set to US English shows "Dec 22, 2026" on Body, measurements, day sheets, picker and exercise pages, beside "22 Dec" and "Wednesday 23 December" everywhere else; the same goal reads "by Feb 21, 2027" in its form and "by 21 Feb 2027" on Profile. On an Australian phone Body reads "22 Dec 2026" and it all matches (tested with `en-AU`). | Phone language: `appShared.ts:17`, `BodyCompositionScreen.tsx:387,644,736`, `BodySizesCard.tsx:45,51`, `ExerciseLibraryList.tsx:199`, `CardioScreen.tsx:79`, `calendarRange.ts:54` and others. Fixed British: `homeDateLine.ts`, `trainingSummary.ts`, `sharedProfileDisplay.ts:93`, `profileDisplay.ts:16` and others | `tmp/m1.png`, `tmp/d1.png` | Confirmed |
| 18 | **One chart, three looks.** Body trend: white/black average with grey dots; its landscape view: blue average; Profile: raw blue line, with "Goal 81.3 kg" printed over the end of the line. | Body, landscape and profile charts | `tmp/d1.png` | Confirmed |
| 19 | **Two kinds of popup in light.** Bottom sheets sit on a pale frosted backdrop, centred cards on dark grey blur. In one minute of use the page behind goes white, then grey. | `popupDialog.css:226` against the centred-dialog backdrop | `tmp/l2.png` | Confirmed. The sheet/card split itself is documented (`PopupDialog.tsx:24-29`), but short pickers appear as both |
| 20 | **Exercises lose their pictures on their own page.** Training > Exercises shows letter tiles ("BS", "LE"); feed, logger, picker and exercise detail show the drawings. | `ExerciseLibraryList.tsx:178`, `exerciseInitials.ts` | `tmp/s1.png` | Confirmed. May be deliberate; belongs near PR #676, so only noted |
| 21 | **On/Off controls**: Settings uses "● On" text pills, the split editor a real switch (`routines.css:540`). **Disclosures**: browser ▶ on "Muscle targets" and "Measurement history", chevrons on "Workout types" and "Fresh starts". | as listed | `tmp/d2.png` | Confirmed |
| 22 | **Icons drawn as text**: search in the picker is a rotated "⌕" character (`ExercisePicker.tsx:381`), "＋ Add set" and "＋ Add exercise" use a wide text plus (`WorkoutLoggerScreen.tsx:2444,4144`), ⋮ and ··· are characters. Everywhere else uses the drawn set. | as listed | `tmp/pk.png` | Confirmed |
| 23 | **Deleting works four ways**: workout = extra inline row "Confirm delete / Cancel" that pushes the list down; measurement = dialog; goal = red text link; set = swipe or "Delete set". While deleting, a dark navy pill shows even in light, then a white toast in a different style. | `styles.css:8548-8566` (fixed colours) | `tmp/s3.png` (bottom row), `tmp/l2.png` | Confirmed |
| 24 | **Unticked working sets are already green** in light: only the tick button separates done from not done at a glance. Dark shows it better. | set-type colours in the logger | `tmp/f2.png`, `tmp/s4.png` | Confirmed; how much it matters is an opinion |
| 25 | Forms: last values as bold grey placeholders look already filled; the weigh-in notes box has no label; in "Log body measurements" the Date label is 13 px regular and all others 10 px bold. | Body forms | `tmp/d1.png` | Confirmed |
| 26 | Notifications rows start a line with "· 23 Dec 2026", always a full date, never "Today". | notifications list | `tmp/m1.png` | Confirmed |
| 27 | Alignment: "Start" sits about 9 px lower than the other tab labels; "Start workout" is off-centre beside "Empty"; "Sets per muscle" is not level with its week switcher; the empty Training card touches the calendar card with no gap; "Edit workout" hugs the last row of a day sheet; "Customise" covers "Today" in layout editing. | Home, Training, tab bar | `tmp/tb2.png`, `tmp/w4.png`, `tmp/l1.png` | Confirmed |

### C. How many different values are in use

Counted from computed styles across 60 dark screens (light in brackets where counted).

| Property | Distinct | Notes |
|---|---|---|
| Font sizes | **45** | 13, 12, 11, 14, 10, 15, 16 carry most text; the tail is values like 10.4, 10.88, 11.52, 12.48, 12.8, 13.5, 17.92 px. Smallest: 8.32, 9, 9.28, 9.92 px |
| Weights | 10 | 400 to 900, including 550, 650, 750, 850 |
| Letter spacings | 26 | |
| Corner radii | 21 | 20 (cards), 12 (buttons) and round dominate; 3, 5, 6, 9, 11, 13, 18 also appear |
| Shadows | 27 (54) | includes inset rings used as outlines |
| Button heights | **66** (70) | Common: 40, 44, 38, 36, 18, 24, 35, 32, 42, 30. Design has three: 36, 44, 48 |
| Icon sizes | 43 (47) | Common: 22, 18, 16, 14, 20, 15, 12 |
| Input heights | 12 (23) | 24 to 48 px for single-line fields |
| Text colours | 36 (27) | Design greys are three; a second warm set lives in Body history |

Cause (code): two layers. `styles.css` (9,512 lines) is the older look; `pulse.css` (6,454 lines) overrides it screen by screen, and `lightMode.css` overrides both. Findings 3, 6, 7, 14 and 23 are all places where an override is missing or lands in the wrong order.

---

## 2. States

| State | What was seen | Verdict |
|---|---|---|
| First use | Home, Training, Social, Body all say something and offer a button. Social is the clearest. Body's "Your first check-in will appear here." is squeezed into a 15 px pill. Friend profile "Head to head ? – ?" and four dashed hexagons are unexplained. | Good, uneven |
| Loading | Social has its own skeleton with the real header. **Home, Training and Body all show the same Home-shaped skeleton with no title.** Exercise detail uses a spinner. | Uneven |
| Jumps as data arrives (layout shift) | Home 0.138 + 0.046 (cards jump 172 px when Up next arrives); Training 0.144 (calendar pushed down 160 px when the cardio card arrives); Social 0; Body 0 | Home and Training above the usual 0.1 "good" limit |
| Error | See 1 and 3. | Weakest state |
| Offline | Screens stay as they were. A pill appears only after the outage has lasted 20 s (`connectionMonitor.ts:46`), by design; nothing tells you before that. Friend profiles show the unreadable box; friends' photos fall back to initials after an offline reopen (`b-network`). | Calm, but silent |
| Missing picture | Avatars fall back to initials: good. **A missing workout photo leaves a blank grey box 408 px tall** with no icon or text (sample-edge). `tmp/w4.png`, `tmp/z2.png` | Photo state not designed |
| Disabled | Faded primary blue, clear in both themes. | Good |

---

## 3. Use of space

First screenful (`tmp/z1.png`, `tmp/w4.png`, `tmp/z2.png`):

| Tab | 375x667 | 440x956 |
|---|---|---|
| Home | Up next, This week, top of Training block | Same plus the start of Sets per muscle |
| Training | Cardio card and 4 of 5 calendar rows. **No session visible** | Calendar, blank row, first session, "Last week" heading |
| Social | Friends rail, one post, top of the next | Two posts, first photo |
| Body | Stats, buttons, most of the chart | Plus the top of the body figure |

- **Wasted:** the sixth calendar row; about 24 px above each title on top of the safe area; a lone friends rail with two empty places; the Collection's rows of one or two badges; on 690 px and wider, Sets per muscle puts the goal mark at under half the width and the numbers far right (`tmp/z3.png`, `tmp/z4.png`).
- **Cramped:** Home's header at 320-375; Body's three stats at 320 ("220.02 / lb", "February ..."); Log cardio; the logger during rest.
- **Logger during rest at 375x557** (SE size with the address bar showing): header ends at 84, the rest bar takes 489-545, and for a few seconds after a tick the weekly-sets shelf takes 418-490. That leaves 334 px, about four set rows. `tmp/m2.png`
- **Weight goal far from the current weight** flattens the line to nothing (sample-edge, `tmp/w4.png`).
- 360x780 matches 390x844 with one line less; at 320x568 Training shows only two calendar rows and Home's Start button sits just above the tab bar (`tmp/z6.png`).
- 412x915, 440x956, 690x829, 466x678 and 1440x900: no sideways scrolling, nothing broken. Wide screens keep a 720 px column with a floating tab bar.

---

## 4. Motion

Full list with file:line can be printed again with `python3 anim.py a` (224 animation declarations) and `python3 anim.py t` (164 transitions).

### 4.1 Inventory

| Trigger | Motion | Duration, easing | Where | Says |
|---|---|---|---|---|
| Tab switch, opening Profile/Settings/friend | Slide and fade; forward and back differ | 300 ms | `pulse.css:5506-5512` | Direction |
| Tab icon | Small pop | 380 ms | `pulse.css` `tab-pop` | Selected |
| Segmented control, range chips | Pill slides | 360 ms | `motionHooks.ts` | Moved |
| Sheet in / out | Slides up / down, follows the finger | 360 / 240 ms | `popupDialog.css:172-250` | Where it lives |
| Centred dialog in / **out** | Pops in / **nothing** | 260 ms / 0 | `pulse.css:5555`; `PopupDialog.tsx` `dismiss` returns early unless it is a sheet | |
| Full-screen editor in / **out** | Slides in / **nothing** | 240 ms / 0 | `popupDialog.css:264-300` | |
| Workout sheet open / minimise | Slides up / down | 420 / 280 ms | `liveWorkout.css:15-85` | Still running below |
| Tick a set | Tick pops, colours change, bars grow | 340 / 200 / 260 ms | logger styles | Done |
| Add, remove, collapse sets | Rows glide | 200-560 ms | `motionHooks.ts` | |
| Rest bar | Rises; fill shrinks each second | 220 ms / 1 s | `pulse.css:4849-5059` | Time left |
| Charts, bars | Draw in | 950 / 700 ms | `chart-wipe`, `grow-x` | Fresh data |
| Comments | Card grows | 340 ms | `WorkoutComments.tsx:99` | |
| Reaction | Drops into place | 360 ms | `reaction-drop` | Yours |
| Toast in / **out** | Drops in, countdown bar / **vanishes** | 220 ms / 0 | `toast.css:52-215` | |
| Pull to refresh (Social and Body; not Home or Training) | Page follows the finger, settles | 300 ms | `pullRefresh.css` | |
| Haptics | Only on edge-swipe back | | `EdgeSwipeBack.tsx:93` | |

**Reduced motion** is thorough. With the phone setting on, every animation and transition recorded on tabs, cards, exercise pages and charts ran at 0 ms and no loop was left running (`motion-rm.mjs`; rule at `pulse.css:5868-5890`, plus the app's own setting).

### 4.2 Where motion is missing (things snap)

| Action | What happens | Evidence |
|---|---|---|
| **Expand / collapse a session on Training** | Everything below jumps away in one frame, then the detail fades in. Collapse is instant. Long workouts lose your place. (Comments and logger cards do glide.) `pulse.css:5533` | `slow/card-0..5.png`, `slow/cardclose-*.png` in `tmp/s1.png` |
| **Close any centred dialog** (notifications, weigh-in, goal, filter, confirmations) | Card and dark backdrop vanish in one frame | `tmp/s2.png` (bottom right) |
| Exercise back to the list | No motion, though opening it has some | `tmp/s1.png` (last row) |
| Settings hub to a page and back | No motion, while every other push slides | `tmp/s3.png` |
| Feed to Friends | Pill slides, content snaps; Sessions to Exercises fades | `tmp/s6.png` |
| "+2 exercises" on a post | Snaps open | `tmp/s6.png` |
| Workout and exercise menus | Appear and vanish at once | `mo4-workout.log` |
| Body: change range, measurement date, table page | Nothing, while the exercise chart redraws and Training's pages fade | `mo4-cards.log` |
| Toast ending; deleted session leaving the list | Vanish | `tmp/s3.png` |

### 4.3 Motion that distracts or glitches

- **Ticking moves the rows.** The "0.99× BW · at 83.3 kg BW" line (about 23 px) opens under the ticked set and closes under the previous one, unanimated, so the first tick pushes every row down and a later one shifts the row you just touched. Between sets with the same load it does not move (1 px). `tmp/s4.png`, `tmp/m2.png`
- **Endless loops:** today's ring in the week strip and calendar, 2.4 s (`pulse.css:1926,1969`), also under open popups; "All time PR" halo on every such badge, 2.4 s, many at once on an exercise page (`styles.css:5123`); live dot, 1.6 s; presence dots, 1.4-1.8 s; update-button sheen, 4.5 s. In an unslowed run here an open popup sat at 34 fps with nothing happening while tab switches ran at 53-60 (`mo1.log`), which agrees with the known backdrop-blur finding.
- **Closing comments stretches the card:** for part of the 340 ms the stats and exercise rows spread apart, then settle. `slow/react-1.png`
- After finishing, Home first shows the workout you just did as "Up next", then swaps to "Rest day" behind the popup. `slow/fin2-1.png`, `slow/fin2-2.png`

### 4.4 Speed of response at CPU 4x (loaded machine: compare, do not quote)

| Action | Longest frame | Rate over the action |
|---|---|---|
| Exercise picker opening | **928 ms** | 3 fps |
| Picker closing | 799 ms | 8 fps |
| Reaction sheet opening | 788 ms | 14 fps |
| Body tab / start workout | 407 / 399 ms | 35 / 33 fps |
| Tick a set | 265-280 ms | 28-31 fps |
| Collapse exercise | 277 ms | 26 fps |
| Weigh-in opening | 238 ms | 23 fps |
| Expand a session | 118 ms | 34 fps |
| Feed / Friends, metric change, page change | 64-110 ms | 50-55 fps |

---

## 5. Phone fit

| Check | Result |
|---|---|
| Notch and home bar, portrait (59/34 px written into the served CSS) | **Good everywhere tried**: tabs, sheets, dialogs, logger, picker, profile, settings. `tmp/f1.png`, `tmp/f2.png` |
| Landscape 844x390 with 59 px side insets | Tabs, logger, sheets and profile fine. **Settings runs under the notch**: content starts 14 px from the edge. The tab bar floats over 88 of 390 px. `tmp/f3.png`, `tmp/f4.png` |
| Viewport units | `dvh` used throughout; leftover `100vh` only as fallbacks (`auth.css:4`, `liveWorkout.css:278`) and `styles.css:78`. `--body-edit-viewport-height` (`styles.css:1542`) is read but never set |
| Address bar shown (about 110 px less) | Logger, rest bar and header adapt. `tmp/m2.png` |
| **Keyboard open** | Only the exercise picker, new exercise and emoji sheets measure the keyboard. Others rely on the browser. At 390x844 with a roughly 336 px keyboard (top at about 508): weigh-in field is visible but "Save check-in" is at 557-605, "Set goal" at 539-587, "Save measurements" at 693-741, so **Save is probably hidden until the keyboard is dismissed**. Comment "Send" (432-472) stays visible. Suggestion to check, not tested on Android/iOS |
| Hairlines and icons at 2x and 3x | Sharp. All lines are 1 CSS px, no half-pixel hairlines, so they look slightly heavier at 3x than in native apps |
| Pictures | From `b-network`: feed photos at 0.81 of the needed size at 3x (slightly soft), Strength Level logo 0.56 (blurry), other import logos oversized |
| Tab bar glass | Page text shows through behind the labels (for example "Glutes" under "Home"). Readable, a little untidy. `tmp/tb2.png` |

---

## 6. Already great: do not lose

- The overall dark and light look: calm cards, one blue, one typeface, clear hierarchy. It holds from 320 to 1440 px with no sideways scrolling.
- Logger rows: set-type colours, big tick, in-place editing, plate calculator, rest bar with 30-second steps, weekly-sets shelf that shows progress and then leaves.
- Bottom sheets that follow the finger both ways; the sliding pill in segmented controls; the start menu's spring; the pull to refresh.
- Direction-aware tab and screen slides, charts that draw in, the reaction that drops into place.
- Reduced motion, covered completely.
- Social: its skeleton, its empty state and its zero layout shift are the model for the other tabs.
- Collection and unlock popups, weekly review, finish and share popup, exercise detail page, body figure, sign-in.
- Toasts with Undo and a visible countdown.

---

## 7. Not checked, or checked thinly

- No real phone and no iOS or Android browser: keyboard, address bar, haptics and true smoothness need one.
- PR celebration, confetti and the Mythic unlock popup were not re-recorded (see `c-rewards` for those).
- Tab switches and popups were timed unslowed only; the CPU 4x repeat was still queued when this was written.
- Pull to refresh was tried once, on Social; toast and Undo timing only at slowed playback.
- Large phones 412-440 and the unusual sizes: the four tabs only, not every form.
- The other accent themes, OLED, Stained and the glass levels were not compared.
- Cause of `HistoryScreen` finding 2.
- A blue line across the logger header and focus rings on Close in some screenshots are artefacts of scripted clicks: with real taps there were none (`shots/a-regular-realtap-*.png`).
- Text and button wrapping: left to `a-wrap`.
