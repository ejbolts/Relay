# A4 · Back closes the open menu first

Branch `feature/back-closes-menus`, worktree `/home/user/wt/back-menus`, base `origin/develop` 6b2d36a1, head 98af1a21, pushed. No PR opened. Evidence and scripts in `/tmp/relay-review/back-menus/`, media in `/tmp/relay-review/media/back-menus/`.

## What changed
- `frontend/src/overlayBack.ts`: a list of open layers beside the dialogs. `useBackLayer(open, close, place)` registers a menu while it is open. `closeTopOverlay()` closes a menu inside the top dialog, then the dialog, then the newest menu under it. Focus returns to the button that opened the menu, without a ring after a tap.
- A layer is skipped when its screen is hidden (a minimised workout), when it is under a dialog, or when it is scrolled out of sight or under the workout's header (16 px or less showing is only the card's empty padding). Otherwise Back would seem to do nothing.
- A Back swipe starts with a touch at the edge, which already closes a menu that closes on a tap outside. The Back that follows counts as done. A tap, scroll or drag that ends on the page is forgotten as the finger lifts; a touch the phone takes over is forgotten 2 s after that.
- `frontend/src/menuDismiss.ts`: `useDetailsMenu` for the exercise menu, which now also closes on a tap outside (it stayed open before).
- `LiveWorkoutSheet.tsx`: Escape asks `closeTopOverlay()` before minimising. `EdgeSwipeBack.tsx`: the iPhone edge swipe also sees open menus.
- One `useBackLayer` line each: Start menu, workout "···" menu (with its type list), set type menu, workout details, Body row menu, friend's "…" menu, Export menu, Add menu, exercise page menu, split editor menu and search, plate bubble, Home tips, tip bubble, offline notice.
- Not layers: the set editor (as decided), comment threads, folds and filters, Home edit mode (A5).
- History entries are unchanged (A5). No CSS. No new PARITY line: the native app's sheets already close on Back, so the web now matches.
- Release note after "Opening Relay" in `frontend/release.json` and `docs/RELEASE-NOTES.md`.

## Results
**Every menu by Back, Escape and tap outside** (`walk.mjs`, 390x844; base with `sample-regular`)
| | Base | Mine |
| --- | --- | --- |
| Back with a menu open | leaves the screen or puts the workout away for all 16 menus tried; in the split editor it left the editor, and at the plate bubble it closed the whole plate dialog | closes the menu, stays, focus on its button |
| Escape | minimised the workout from the exercise menu, set type menu and workout details; the rest closed. Exercise page menu: no base result (script timeout) | closes the menu for all |
| Tap outside | exercise menu stayed open; the rest closed | closes all |
| Nothing open | Back and Escape minimise | same |

On the final build the workout menus ran at 390x844 with `sample-edge`, 360x780, 440x956 dark, 1440x900, and 360x780 dark with `sample-heavy`; the other menus at 390x844. One Back on the Start menu read as failed on a cold first launch: the weekly review popup had opened over the menu and Back closed the popup first, as it should. Two later runs passed. The tip bubble was not reached in the browser; a unit test covers it.

**Layered cases** (`layers.mjs`, final build)
| Case | Base | Mine |
| --- | --- | --- |
| Exercise menu over details, Back x3 or Escape x3 | first press goes Home (after Back, both are still open there) | menu, details, then Home |
| Plate dialog over details | dialog, then Home with details open | dialog, details, then Home |
| Back twice at once | not comparable: script had other menus open | menu closes, workout stays |
| Back twice 60 ms apart | not comparable, same reason | menu, then Home |
| Back in the same instant as choosing a menu item | goes Home | stays in the workout |
| Details left open, workout minimised, Back | Home's own Back | same |
| Details scrolled out of sight, Back | Home | Home |
| Simulated Android swipe, simulated iPhone edge swipe | menu stays open or the screen is left | menu closes, stays |

**Tests**
- 57 related files at e7e5d827: 785 passed, 2 failed under load. The two also fail on unchanged base under the same load, and pass on both sides with longer time limits:
  - `SharedWorkoutHistory`: 1 s wait for the reaction picker. Failed on base and mine in both rounds; with a 20 s wait 7 of 7 on both.
  - `AppExerciseSwap`: time limits. Default limits: base 9 of 12 failed, mine 12 of 12. Long limits: 12 of 12 on both, twice. Mine looked slower one after the other (211 and 224 s against 190 and 106 s), so I ran both at the same time: base 264 s and 296 s, mine 266 s and 285 s.
- After that run only `Tips.test.tsx` changed (Back closes an open tip and the Home tips); it and `overlayBack.test.tsx` pass, 61 tests.
- `npm run build` passes on the final app code; types (`tsconfig.app.json`), eslint on changed files and prettier pass on the final commit. No full suite was run locally.

**Wrap check, logger, 6 widths, base and mine on the same day:** the same 74 findings, none on one side only. Two are new against the old baseline ("10" on the plate drawing, "Lower" on Home at 320) and are on base too. Not reached on either side: "picker selected", "PR details".

**Console:** no new errors. `sample-edge` logs three 404s for a sample photo on base and mine alike.

**Bench** (`bench.mjs --only workout`, `sample-heavy`, CPU slowed 4x, 6 single passes a side, taking turns, timing lane; median ms with range)
| | Base | Mine |
| --- | --- | --- |
| Tick a set, ready | 401 (356-529) | 428 (366-452) |
| Tick a set, input to paint | 428 (376-568) | 444 (384-488) |
| Add a set, ready | 436 (289-955) | 380 (312-531) |
| Add a set, input to paint | 364 (256-808) | 360 (296-456) |
| Start workout, ready | 734 (672-831) | 902 (652-1040) |
| Minimise, ready | 94 (75-141) | 106 (48-112) |

Tick and add set: no difference beyond the noise. Start workout was slower on mine in 5 of 6 pairs, so I checked it further:
- 8 more cold starts a side, with builds and servers swapped halfway: mine was slower in 3 of 8 pairs. In 7 of 8 the slower one was whichever ran second.
- A count of DOM reads, writes and listeners on start found the same work in both builds, apart from background preloading, which varies on both.
- So I found no slowdown from this change, but these runs are too noisy to rule out a small one.

## After the review (24 Dec)
Two cases where the first Back did nothing visible, both fixed in `overlayBack.ts`:
1. **A finished drag at the side used up a later Back.** A touch whose end the page sees is now forgotten as the finger lifts. Only a touch the phone takes over is remembered, for 2 s, because its Back comes when the finger lifts. The app's own edge swipe goes back in the same instant as its touch ends, so it needs no wait.
2. **Workout details under the workout's header counted as visible.** The measure now starts below that header, except for the header's own menu and for a dialog in front of it. More than 16 px must show: with 2 px or less, closing them changed no pixel, and the last 14 px are empty padding.

Running app at 360x780, new build:
| Case | Result |
| --- | --- |
| Workout menu open, workout pulled down from the side, Back | moves on the first press after 0.3 s and after 3 s |
| Exercise menu open, drag sideways, down at the top, or scroll, at the side, then Back | first press puts the workout away, after 0.3 s and after 3 s |
| Simulated phone swipe, Back 0.1 s or 1.5 s after the phone takes the touch | menu closes, workout stays |
| Same, Back 3.5 s after | puts the workout away |
| Details showing -26, 1 or 12 px below the header, Back | puts the workout away |
| Details showing 40 px, Back | closes them |
| All 16 menus by Back, Escape and tap outside | all ok |
| Reviewer's edge swipe script | same results as before the fix |

Tests: 5 new or extended cases in `overlayBack.test.tsx` and a new `ExerciseAddMenu.test.tsx`. Each fails when its rule is taken out. 20 related files, 287 tests, pass.

## Media
Before and after Back on the exercise menu at 360x780, 390x844 (light and dark) and 440x956, the open menu at the same sizes, and two GIFs. The fixes do not change these screens. Captions for the GIFs, as nothing on screen shows the press:
- `workout-menus-back-before-360x780.gif`: "Before: the exercise menu opens. Back is pressed at about 4 seconds, and the whole workout is put away."
- `workout-menus-back-after-360x780.gif`: "After: Back is pressed three times. At about 5 seconds it closes the exercise menu, at about 9 seconds the set type menu, and at about 10 seconds, with nothing open, it puts the workout away."

## Known gaps
- Back swipes on a real Android phone or iPhone were never tested, only simulated touches in Chromium.
- A menu opened as the very first thing after launch, then Back, still leaves the app: there is no history entry to use. That needs A5.
- If someone holds a phone's Back swipe for more than 2 s after the phone takes the touch, the menu closes and the screen is left too, as before this change.
- In the instant a chosen item closes the exercise menu, a Back is used up by the closing menu.
- The set type menu, Start menu and others keep their own Escape code; making the menus alike is A14.

## Draft PR text
**Title:** Close the open menu on Back and Escape before leaving

### What changed and why
With a menu open, Back left the screen or put the workout away, and Escape minimised a workout from three of its menus. Back and Escape now close the newest menu first and return focus to its button. With nothing open they work as before.

"Add note" in the workout menu opens the workout details, so leaving the workout from there now takes one more Back: the first closes the details.

Menus register themselves in `overlayBack.ts` while open, next to the dialogs it already handled. A menu inside a dialog closes before the dialog; one under a dialog waits. A tap outside now also closes the exercise menu.

### How it was verified and how to try it
The menus were closed by Back, Escape and a tap outside on the old and new build (the tip bubble by a unit test only), plus two menus at once, a dialog over a menu, quick double Back and simulated Back swipes. Related tests, build, lint and types pass. Two existing tests hit their time limits on a busy machine, on the old code as well, and pass on both with longer limits. Ticking and adding a set take as long as before.

Try it: start a workout, open an exercise's menu and press Back. The menu closes and the workout stays. Press Back again and the workout is put away.

### Risks
A menu that forgot to unregister could use up a Back. Registration ends with the menu, hidden or covered menus are skipped, and a touch at the side is forgotten when it ends. Real phone gestures still need a check on Android and iPhone.

### Android and iOS
Suggestion, not tested on Android/iOS: the native app's sheets already close on Back, so nothing changes there.

Platforms: web
