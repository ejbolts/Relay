# a-nav: finding, moving around and reaching things in Relay (Category A, Round 1)

Investigation only; no repository file was changed. Code references are to `develop` at `6b2d36a1` (v1.5.0), paths under `frontend/src/`. Scripts, raw output and screenshots: `/tmp/relay-review/a-nav/`.

**How it was checked.** Built web app in Chromium with touch at 390x844 (workout also at 360x780 and 440x956), on private sample copies, mostly `sample-regular`; launch popups also with `sample-heavy`, `sample-edge` and `sample-new`. "Back" means the browser's Back (`page.goBack()`). Nothing here was run on a real phone, in Safari, or with a real screen reader. The machine was heavily loaded (load average 16-24), so I give no speeds.

**Labels.** *Confirmed* = seen running. *Code* = read, not run. *Guess* = my inference.

## 1. Findings, by felt impact

### A. Losing your place

| # | What | Where | Evidence | Who | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | **Back leaves the app from every main tab.** Tabs replace the history entry and never go to Home first. It is deliberate ("so Back does not replay every tab"), but there is no Home stop either. | `App.tsx` `selectMainTab` (~1130), `setTab` (~951) | Home, Training, Social, Body: one Back leaves | Everyone using browser or Android Back | Confirmed in Chromium; installed app on Android not tested |
| 2 | **Back from an exercise skips the exercise list and lands on Sessions.** The header arrow goes to the list. The next Back leaves the app. The installed app's edge swipe takes the same route. | Exercise detail is component state, not history: `HistoryScreen.tsx:170`, `:497`; `navigateBack` (~1163) handles settings and the log only | Confirmed for Back and arrow; edge swipe is Code (`App.tsx:2593`) | Anyone browsing exercises | Confirmed / Code |
| 3 | **Back from a settings page skips the settings hub and lands on Home**; the header arrow goes to the hub. | same function | Confirmed | Everyone | Confirmed |
| 4 | **A minimised workout comes back when you press Back.** Each minimise by handle or Escape adds a history entry. After two minimise/resume rounds Back went Home, workout, Home, workout, Home, out. | `resumeLiveWorkout` (~1187) pushes; `LiveWorkoutSheet.tsx:101` | Confirmed | Everyone mid-workout | Confirmed |
| 5 | **Back or Escape inside a workout minimises the whole workout** instead of closing the exercise menu, set-type menu, set editor or workout details. After Escape the exercise menu is still open on return. The "···" menu, plate calculator, picker, finish and time dialogs behave correctly. | `LiveWorkoutSheet.tsx:138`; `overlayBack.ts` only knows `dialog[open]` and `aria-modal` | Confirmed | Keyboard, Android Back | Confirmed |
| 6 | **Tapping an exercise name in a workout leaves the workout**, and the page's header arrow says "Back to exercises" and goes to the list. Browser Back does return to the workout. | `WorkoutLoggerScreen.tsx:3685`; `HistoryScreen.tsx:497` | Confirmed | Mid-workout | Confirmed |
| 7 | **Home edit mode ignores Escape, and Back leaves the app** with the layout unsaved. | `TodayScreen.tsx:974`; not known to `overlayBack.ts` | Confirmed | Anyone editing Home | Confirmed |
| 8 | Opening a popup as the first thing after launch, then Back, leaves the app rather than closing it. With an earlier app screen behind, Back correctly closes only the popup. | popups add no history entry; popstate handler (~1702) | Confirmed in Chromium. Chrome on Android may close `<dialog>` itself first | Android | Confirmed in Chromium; Android is a Guess |
| 9 | Tapping Sessions while already on `#training` adds a second entry, so the next Back seems to do nothing. | Training section tabs | Confirmed | Everyone | Confirmed |

### B. Logging a set

| # | What | Where | Evidence | Who | Status |
| --- | --- | --- | --- | --- | --- |
| 10 | **A second tap on the set tick unticks it**, with no guard. The row also moves up 26 px when ticked, under the finger. | `WorkoutLoggerScreen.tsx:3206-3225` | Single tap: ticked, 2 of 2. Double tap: unticked, 5 of 5. Because of load the second taps landed about 0.8-1.8 s after the first, so I have not measured a true fast double tap | Sweaty hands, hurried users | Confirmed at those gaps |
| 11 | **Most set-row targets are under 44 px.** See section 4. Worst: rest time 62x26, exercise name 94x20, collapse 30x44, set tick 40x48 (drawn 36x36), weight/reps/RPE 36 high. | `pulse.css:4370`, `:4246`; `setRestControl.css:12`; `setInsertButton.css:10` | Measured twice with separate scripts | Everyone mid-workout | Confirmed |
| 12 | **The workout time is a 63x14 target.** The code adds 12 px above and below, but the parent clips it. | `styles.css:3757`; clipped by `overflow: hidden` on `.workout-header-meta` | Parent height measured at 13 px | Anyone correcting the time | Confirmed |
| 13 | **Unticked working sets already have a green row** in light, and their numbers are faint: weight and reps 4.17:1, RPE 2.73:1. | `pulse.css:4402` | Pixel-sampled | Everyone in light | Confirmed (a-visual reports the green too) |
| 14 | **The menu that holds most workout actions is almost invisible.** "···" is three dots about 1.35 px across. Behind it and "⋮": pause (also on the rest dock while resting), rename, adjust time, swap, superset, train together. | `Icon.tsx:39` | Dot size is computed from stroke width | Everyone | Confirmed on the exercise page icon; size elsewhere computed |
| 15 | On Home, tapping an empty past day during a workout opens "Cancel your current workout?" with a red "Cancel & create new". Focus starts safely on "Keep current workout". | week strip | `shots/a-create-dialog.png` | Mid-workout | Confirmed |

### C. Contrast

All ratios were sampled from pixels; I recalculated the ones marked * from the colours.

| # | What | Ratio | Where |
| --- | --- | --- | --- |
| 16 | **Coming days in the Training calendar**, which are tappable ("Plan for ..."), dark | **1.24*** (also fails in light) | `pulse.css:1863` colour, then `styles.css:839` 0.32 opacity on top |
| 17 | **Training block name on its bar**, light, all six accents | **2.46** neutral, **3.21*** blue | `trainingBlocks.css:111` fixed `#0b0d0f` |
| 18 | Notification and friend-request badge, dark, 10-11 px | **3.23*** | `auth.css:870`, white on `--p-danger` |
| 19 | Placeholders in friend, exercise, settings and picker search | 3.7-4.1 | no colour rule, so the browser's `#757575` |
| 20 | Muted grey on the light page: dates, inactive tabs, eyebrows | 4.44*-4.48* (needs 4.5) | `lightMode.css:19` `#69727a` |
| 21 | Smaller light misses | "Finish" 4.15*, "Delete set" 4.4, W badge 4.42, a soft red Delete button 4.33, machine camera icon 2.69 (dark amber), version text 3.0 | |

Accent-coloured text otherwise passes in both themes and all six accents. Disabled controls are faint (1.35-1.6), which WCAG allows.

### D. Screen reader

From Chromium's accessibility tree on 19 screens and sheets. I did not listen with VoiceOver or TalkBack.

| # | What | Where | Status |
| --- | --- | --- | --- |
| 22 | **Set buttons do not say which exercise, and the number is wrong.** "Complete set 2" is the row shown as "1" when there is a warm-up. In a five-exercise workout "Edit weight for set 1" occurs four times. | `WorkoutLoggerScreen.tsx:3209`, `:3334` | Confirmed |
| 23 | **A ticked set reads as a contradiction**: the name becomes "Mark set 1 incomplete" while also reporting "pressed". | `:3211`, `:3219` | Confirmed |
| 24 | **Exercise headings in a workout are called "View full history for Back Squat"**, so moving by heading never gives the plain name. | `:3690` | Confirmed |
| 25 | **Exercise, Profile, friend profile, Settings and the workout have no main heading.** The title is bold text. Settings has a single h3. | `OverlayScreenHeader.tsx` | Confirmed |
| 26 | **After opening an exercise or a profile, focus is lost to the page body.** Settings pages focus their heading (good). | same screens | Confirmed |
| 27 | **The picker's search box has no name.** Its label holds only a hidden "⌕". | `ExercisePicker.tsx:380-390` | Confirmed |
| 28 | Collapse appears twice per exercise with the same name; the page title is "Relay" on every screen. | `:3720`, `:4149` | Confirmed |

### E. Keyboard

| # | What | Status |
| --- | --- | --- |
| 29 | **The Start menu opens without taking focus.** Tab moves on to Social; the options sit before the button and need three Shift+Tabs. The page behind stays reachable. `AppTabBar.tsx` | Confirmed |
| 30 | **The Training calendar costs about 92 Tab presses** to cross; profile calendars more. No arrow keys, no skip link. | Confirmed |
| 31 | **Focused controls can sit hidden under the tab bar**, 4-9 per screen; the page has no bottom scroll padding. | Confirmed |
| 32 | The workout's **rest time select shows no focus at all**; the drag handle and collapse chevron change only faintly. | Confirmed by pixel comparison with real Tab presses |

### F. Popups

| # | What | Where | Status |
| --- | --- | --- | --- |
| 33 | **The weekly review can return on another device after you closed it.** If the account's notices take over 4 s, the app gives up waiting and shows it. | `appNoticeRules.ts:14`, `appNotices.ts:45` | Confirmed: 6 s delay with local storage cleared showed it; no delay did not |
| 34 | **Launch popups stack.** `sample-edge` got Weekly review, then 0.7 s later a full-screen border, "1 of 5". The border popup is not in the one-prompt-per-visit list. | `launchPrompts.ts`, `UnlockSpotlight.tsx` | Confirmed |
| 35 | **Large content opens as centred cards that cannot be swiped down**: Notifications (4 pages, no "mark all read"), Collection, Weekly review, Tips. Similar-looking sheets can. | `useSheetDismiss.ts:18`; only the `sheet` variant | Confirmed / Code |
| 36 | Dragging on the dimmed area scrolls the page behind (0 to 285 px). Dragging on a short dialog's own content did not. | no scroll lock in CSS | Confirmed |
| 37 | Collection's border lights keep moving with Reduce Motion on (slowed to 4.8 s). | `profile-border-lights` | Confirmed; the only case found |

### G. Finding things

| # | What | Status |
| --- | --- | --- |
| 38 | **No past session is visible on Training's first screen.** Cardio starts at y 172, the calendar at 315, the first session at about 768, under the tab bar. Then 5 per page, no text search. | Confirmed |
| 39 | **The same thing has two names**: "Exercises" tab, but "All 6 in Progress" in the weekly review (`WeeklyReviewSummary.tsx:136`) and `#progress`; "My splits", "Your split", "Edit split"; "Muscle credits" and "Muscle set credits". | Confirmed |
| 40 | **Settings pages are headed "All settings"**, open 99 px scrolled and repeat the search; about 22% of the screen passes before the page's own name. `App.tsx:2237` | Confirmed |
| 41 | **Home's header gives the niche video logger the same weight as notifications.** Five 40x40 icons. | Confirmed |

**Most hidden for their value** (my judgement, using c-inventory): 1. Weekly review, popup and bell only. 2. Swap and superset, and pause outside a rest, behind the faint dots. 3. Train together, the same menu. 4. Collection, two taps with no pointer. 5. Rep-range suggestions. 6. Fresh starts, Settings only.

## 2. Navigation map

| From | Opens | Closes by | Browser Back | Escape |
| --- | --- | --- | --- | --- |
| Main tabs | tab bar | - | leaves app | - |
| Notifications, day sheet, picker, finish, time, plates | tap | close button; sheets also swipe | closes it, or leaves the app if first entry | closes, focus returns |
| Start menu | Start | scrim | leaves app | closes |
| Home edit mode | pencil | pencil | leaves app | nothing |
| Exercise detail | Training list, workout | arrow to list | Sessions, or the workout if opened there | - |
| Settings page | hub | arrow to hub | Home | - |
| Profile, then Collection | header picture | arrow / close | one step at a time | closes Collection |
| Friend profile | feed, friends | arrow | Social, same scroll | - |
| Live workout | Start, Resume | handle, swipe | minimises | minimises |
| Workout menus and set editor | tap | tap outside | minimises the workout | minimises the workout |
| Finish summary | after saving | swipe, Done | not tested | not tested |

**First screen at 390x844** (tab bar starts at 784): first content at y 110 on Home, 172 on Training, 265 on Exercises, 274 on Social (after the friends rail), and the chart at 383 on Body (after the stat tiles). So Exercises spends about a third of its first screen on controls.

## 3. Thumb reach

| Action | 390x844 | 440x956 |
| --- | --- | --- |
| Minimise | 1% down | 1% |
| Finish, options | 5%, top right | 4%, top right |
| Set ticks | 40-71%, right side | 55-82% |
| + Add set | 81% | 91% |
| Rest controls | 95% | 96% |

Frequent actions are low and reachable. Finish and pause's menu are at the far corner. The rest dock's largest button is Pause (it pauses the workout too), while the small "×" that ends the rest sits beside the time.

## 4. Touch targets under 44x44 (hit area, 390x844)

| Workout | Hit | Elsewhere | Hit |
| --- | --- | --- | --- |
| Set tick | 40x48 | Header icons, all tabs | 40x40 |
| Weight / reps / RPE | 91x36 / 54x36 / 51x36 | Calendar days | 42x40 |
| Rest after set | 62x26 | Calendar type legend | 64-110x23 |
| Exercise name | 94x20 | Feed person name | 156x18, touching the title |
| Collapse | 30x44 | Range chips | 36-46x32, 2 px apart |
| Insert set | 44x30 | Feed / Sessions tabs | 175x36 |
| Set type number | 42x48 | Measurement history | 328x16 |
| Plate calculator, finish exercise | 38x44, 2 px apart | Weight steppers | 32x42 |
| Workout time | 63x14 | Shared-profile filter | 36x36 |
| Minimise handle | 390x20 | Muscle filter chips | 36 high |

At 360x780 the weight and reps cells narrow to 76x36 and 45x36, and "Delete set" and "WEIGHT (KG)" wrap to two lines. At 440x956 the cells widen but heights stay the same.

## 5. Already good

- Each tab keeps its scroll position, sub-tab and search text. Back from a friend returns to the same place in the feed.
- Dialogs trap focus, loop, close on Escape and return focus to the opener. Destructive dialogs start on the safe choice.
- Double taps are safe elsewhere: finishing sent one save, check-in, weigh-in and comment one request each, and + Add set added one set. Accept friend sent two requests, both 200, with no visible fault.
- No unnamed buttons on any screen checked. Selected tabs, pressed filters and expanded menus are reported. The main charts have names, and those names offer arrow-key reading (I did not try the keys).
- The rest timer does not chatter: only a `timer` role changes each second, and it is silent by default. The weekly set totals were announced once when I ticked a set.
- Reduce Motion stopped every looping animation on Home, Training, Social, Body, Profile and the workout. I did not check the border celebration with it on.
- Pinch zoom is allowed. The iPhone-only `maximum-scale` is documented as not affecting it (`iosInputZoom.ts`); I did not test that on an iPhone.
- Small links on Home (Skip, Edit split, See all) have extended hit areas.

## 6. Corrected or dropped along the way

- An early script listed reaction counts, the Body goal tile and the weight field as having no focus ring. Real Tab presses showed they do, so they are not findings. Body figure labels have a focus style in code, but I could not see it because the label was under the tab bar.
- Three contrast hits were sampling errors and are left out: clipped notification rows, "Finish workout" under the rest dock, and decorative border art.

## 7. Not covered

Real devices, Safari, and VoiceOver or TalkBack. Text enlarged to 200% or iOS text size. Whether a PR or error is spoken (the PR message has `role="status"` in code, `WorkoutLoggerScreen.tsx:3643`). Train together with two people. First screens opened directly at `#split`, `#videos` and `#progress`. Swipe-to-close on every one of the 86 files using popups; the variants were read from code and a sample was tried. Native app: nothing tested.
