# A4 · Back closes the open menu first

Branch `feature/back-closes-menus`, worktree `/home/user/wt/back-menus`, base `origin/develop` 6b2d36a1. No PR opened. Evidence and scripts in `/tmp/relay-review/back-menus/`, media in `/tmp/relay-review/media/back-menus/`.

## What changed
- `frontend/src/overlayBack.ts`: a list of open layers beside the dialogs. `useBackLayer(open, close, place)` registers a menu while it is open. `closeTopOverlay()` closes a menu inside the top dialog, then the dialog, then the newest menu under it. Focus returns to the button that opened the menu, without a ring after a tap.
- A layer is skipped when its screen is hidden (a minimised workout), when it is under a dialog, or when it is scrolled out of sight, so Back never seems to do nothing.
- A Back swipe starts with a touch at the edge, which already closes a menu that closes on a tap outside. The Back that follows counts as done, unless the touch became a tap or a scroll.
- `frontend/src/menuDismiss.ts`: `useDetailsMenu` for the exercise menu, which now also closes on a tap outside (it stayed open before).
- `LiveWorkoutSheet.tsx`: Escape asks `closeTopOverlay()` before minimising. `EdgeSwipeBack.tsx`: the iPhone edge swipe also sees open menus.
- One `useBackLayer` line each: Start menu, workout "···" menu (with its type list), set type menu, workout details, Body row menu, friend's "…" menu, Export menu, Add menu, exercise page menu, split editor menu and search, plate bubble, Home tips, tip bubble, offline notice.
- Not layers: the set editor (as decided), comment threads, folds and filters, Home edit mode (A5).
- History entries are unchanged (A5). No CSS. No new PARITY line: the native app's sheets already close on Back, so the web now matches.
- Release note after "Opening Relay" in `frontend/release.json` and `docs/RELEASE-NOTES.md`.

## Results
**Every menu by Back, Escape and tap outside** (`walk.mjs`, final build, 390x844)
| | Base | Mine |
| --- | --- | --- |
| Back with a menu open | leaves the screen or puts the workout away for all 16 menus tried; in the split editor it left the editor, and at the plate bubble it closed the whole plate dialog | closes the menu, stays, focus on its button |
| Escape | minimised the workout from the exercise menu, set type menu and workout details; the rest closed. Exercise page menu: no base result (script timeout) | closes the menu for all |
| Tap outside | exercise menu stayed open; the rest closed | closes all |
| Nothing open | Back and Escape minimise | same |

The workout menus were also run at 360x780, 440x956 dark, 1440x900, with `sample-edge` and with `sample-heavy` dark: all ok.

**Layered cases** (`layers.mjs`, final build)
| Case | Base | Mine |
| --- | --- | --- |
| Exercise menu over details, Back x3 or Escape x3 | first press goes Home, both still open | menu, details, then Home |
| Plate dialog over details | dialog, then Home with details open | dialog, details, then Home |
| Back twice at once | not comparable: script had other menus open | menu closes, workout stays |
| Back twice 60 ms apart | not comparable, same reason | menu, then Home |
| Back in the same instant as choosing a menu item | goes Home | stays in the workout |
| Details left open, workout minimised, Back | Home's own Back | same |
| Details scrolled out of sight, Back | Home | Home |
| Simulated Android swipe, simulated iPhone edge swipe | menu stays open or the screen is left | menu closes, stays |

**Tests**
- 57 related files: 785 passed, 2 failed under load. Both also fail on unchanged base under the same load, and pass on both sides with longer time limits:
  - `SharedWorkoutHistory`: 1 s wait for the reaction picker. Failed on base and mine in both rounds; with a 20 s wait 7 of 7 on both.
  - `AppExerciseSwap`: time limits. Default limits: base 9 of 12 failed, mine 12 of 12. Long limits: 12 of 12 on both, twice. Mine looked slower one after the other (211 and 224 s against 190 and 106 s), so I ran both at the same time: base 264 s, mine 266 s.
- `npm run build` (with `tsc -b`), eslint on changed files and prettier pass on the final code. No full suite was run locally.

**Wrap check, logger, 6 widths, base and mine on the same day:** the same 74 findings, none on one side only. Two are new against the old baseline ("10" on the plate drawing, "Lower" on Home at 320) and are on base too. Not reached on either side: "picker selected", "PR details".

**Console:** no new errors. `sample-edge` logs three 404s for a sample photo on base and mine alike.

BENCH_PLACEHOLDER

## Media
Before and after Back on the exercise menu at 360x780, 390x844 (light and dark) and 440x956, the open menu at the same sizes, and `workout-menus-back-before/after-360x780.gif` (0.9 and 1.3 MB).

## Known gaps
- Back swipes on a real Android phone or iPhone were never tested, only simulated touches in Chromium.
- A menu opened as the very first thing after launch, then Back, still leaves the app: there is no history entry to use. That needs A5.
- In the instant a chosen item closes the exercise menu, a Back is used up by the closing menu.
- The set type menu, Start menu and others keep their own Escape code; making the menus alike is A14.

## Draft PR text
**Title:** Close the open menu on Back and Escape before leaving

### What changed and why
With a menu open, Back left the screen or put the workout away, and Escape minimised a workout from three of its menus. Back and Escape now close the newest menu first and return focus to its button. With nothing open they work as before.

Menus register themselves in `overlayBack.ts` while open, next to the dialogs it already handled. A menu inside a dialog closes before the dialog; one under a dialog waits. A tap outside now also closes the exercise menu.

### How it was verified and how to try it
Every menu was closed by Back, Escape and a tap outside on the old and new build, plus two menus at once, a dialog over a menu, quick double Back and simulated Back swipes. Related tests, build, lint and types pass; two tests hit time limits on a busy machine, on the old code as well.

Try it: start a workout, open an exercise's menu and press Back. The menu closes and the workout stays. Press Back again and the workout is put away.

### Risks
A menu that forgot to unregister could use up a Back. Registration ends with the menu, and hidden or scrolled-away menus are skipped. Real phone gestures still need a check on Android and iPhone.

### Android and iOS
Suggestion, not tested on Android/iOS: the native app's sheets already close on Back, so nothing changes there.

Platforms: web
