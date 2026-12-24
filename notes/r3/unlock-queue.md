# unlock-queue: no reward is lost when you close the popup (C3)

Branch `feature/keep-unlocked-rewards`, worktree `/home/user/wt/unlock-queue`, base `6b2d36a1`.

## What changed

- **Each reward is noted on the phone as it shows**, per account (`relay:shown-unlocks:v1:<account>`). The server is told
  once: when the celebration ends or the app is hidden. If that never arrives, the next check leaves those out and sends
  them then. The cached reads are cleared once, as before.
- **The request names its account** (optional `account` in `POST /api/profile/unlocks/seen`). When another account is signed in,
  the server answers `409 unlocks_account_mismatch` and saves nothing. I chose a refusal over a quiet 204 (tips do the same), so
  the phone keeps that account's list for its next check. Older app releases leave the field out; older servers ignore it.
- **Closed or reloaded half way:** the rest shows at the next opening.
- **Closed with X, Back or Escape with some left:** all are marked seen, and a message says "4 more rewards in your
  Collection" with **Open**, which opens the Collection at the first one that was not shown. Those beyond five in a row use the
  same message, so the line inside the popup ("N more unlocks in your Collection") is gone on the web.
- **After a workout** the rewards are asked for behind the finish popup, once the refresh that follows the save is in,
  and shown after Done. Offline: after the workout was really sent.
- **Order:** records message, then rewards, then "N more rewards". A reward popup never opens under a message, and no
  message is put over it.
- **Two tabs or devices:** a screen nobody has touched for a minute neither asks nor shows.
- **Mythic background:** a ready-soft gradient that is only turned and faded, instead of a live 60 px blur with a hue
  shift. It now runs on behind the header, so the hard dark band is gone. On wide screens it sits behind the border and its
  colours run into each other. The words have a soft dark shade and the grade label a dark backing (Mythic in a lighter red).
  Reduced motion shows none of the moving light, as before.

## After the review

1. Contrast of the Mythic text and all grade labels: fixed, see "Contrast".
2. "Open" and then another tab: the wish is dropped. In the app with the profile's code held back: Open, Home, code arrives -> Home
   stays, no Collection; without leaving, it opens.
3. The one-minute rule for answers is gone.
4. The account is named in the request; the browser's own guard is gone.
5. Each untested line now fails a test of its own when removed: the records message waiting for the reward, `initialBorder`,
   `notedBefore`, `keepalive`; also the new `account`, `click` and "Open, then another tab" lines (checked in a copy, with all seven removed at once).
   `rewardsRevision` is deleted: the refresh after a save sets the same value. I did not measure a slow line; earlier runs showed that
   refresh 0.4-2.6 s behind the records reply, which is the most it could gain, normally while the finish popup is still open.
6. The re-check on return is gone, and `useAppInUse` also listens for `click`.
7. 1440 px: the light is centred on the border and the separate blobs have merged.

## Files

- New: `frontend/src/shownUnlocks.ts`, `frontend/src/useAppInUse.ts`, `frontend/src/AppRewards.test.tsx`
- Changed: `frontend/src/{UnlockSpotlight.tsx,unlockSpotlight.css,profileUnlocks.ts,App.tsx,api.ts,ProfileScreen.tsx,SharedProfiles.tsx,ProfileIdentity.tsx,ProfileBorderPicker.tsx,UnlockSpotlight.test.tsx}`,
  `frontend/release.json`, `docs/RELEASE-NOTES.md`, `docs/TECHNICAL-REFERENCE.md`, `mobile/PARITY.md`
- `api.ts`: `keepalive: true` and `account` on the existing "seen" request. `profileUnlocks.ts`: additions only; what the native
  app uses is unchanged.
- Server: `backend/app/{accounts,profile_unlocks}.py`, `backend/tests/test_profile_unlocks.py`

## Commands and results

| Check | Result |
| --- | --- |
| `npm run build` (runs `tsc -b`) | passed, at the last commit |
| `npx eslint`, `npx prettier --check` on the touched files | passed |
| `prettier --check mobile/PARITY.md` | fails on its table, as it does on `origin/develop`; my line is not part of it |
| `AppRewards.test.tsx` | 4 passed, at the last commit |
| `UnlockSpotlight`, `ProfileBorderPicker`, `ProfileIdentity`, `AppFinishSummary`, `AppLaunchPrompts`, `appStyles` | 81 passed, at the last commit, with `--testTimeout=60000` |
| `backend/tests/test_profile_unlocks.py`, `ruff check` | 8 passed; clean |
| The same tests with the seven lines removed, in a copy | 10 failed, as they should |
| 32 more related files | 332 passed on the reviewed commit, not repeated |
| `mobile/`: `npm run typecheck`, `jest awardChecks` | passed on the reviewed commit; the shared module has not changed since |

`merge-check.sh`: no conflict with any feature branch, `feature/no-false-empty` included. It lists `feature/app-review-working-notes`
only because that notes branch deletes the app's files.

The full suites were not run (project rule).

## Contrast

Lowest value at any pixel behind the text, from pictures every 1 to 1.5 s over the 36 s after which the light repeats (every 3 s for the
other grades). Light and dark theme gave the same values.

| | needed | 320x568 | 390x844 | 1440x900 |
| --- | --- | --- | --- | --- |
| MYTHIC, reviewed build | 4.5 | 1.14 | 1.20 | 1.38 |
| MYTHIC, now | 4.5 | 8.50 | 8.55 | 8.46 |
| Requirement line, now (was 2.3-3.5) | 4.5 | 6.07 | 6.69 | 6.21 |
| "Also unlocked", now | 4.5 | 5.58 | 7.08 | 6.32 |
| "1 of 4", now | 4.5 | 5.03 | 6.38 | 5.74 |
| Name, now (large; worst colour of its gradient) | 3 | see note | 3.50 | 3.42 |

Note: at 320 px one of the small white lights that circle the border passes behind the top of the name for a moment, about 2.5% of its
area, as it did before. Other labels, lowest of the three sizes: Common 8.6, Rare 6.7, Epic 5.1, Legendary 10.2, Badge and
Challenge 6.1.

## Measured (same machine, load average 30-54, browser in the timing lane)

Taken on the reviewed commit, except where it says so.

Mythic popup, sample-regular, 390x844, frames per second over 4 s:

| | before | after |
| --- | --- | --- |
| first 3 s | 34.8, 37.5 | 55.7, 55.4 |
| settled | 34.6-40.3 | 59.8-60 |
| settled, last commit | | 60, 60, 60 |
| background hidden | 60 | 60 |

From tapping Done (about 2.5 s after the finish popup opened) to the reward popup, one run per lift:

| | before | after |
| --- | --- | --- |
| Back Squat | 2.48 s | 0.66 s |
| Deadlift | 1.55 s | 0.94 s |
| Bench Press | 1.30 s | 0.60 s |

One run each on a loaded machine, so read them as a direction rather than exact figures.

## Seen in the running app (production build, own server)

- sample-edge (11 awards, 6 popups, 5 shown): X at step 2 -> "4 more rewards", Open -> Collection, one save with all 11, nothing after a
  reload. Escape at step 2 -> the same. Reload at step 2 -> "1 of 4", without the two shown. All five finished -> "1 more reward".
  X at step 4 -> "2 more rewards".
- Three made-up awards added to the server's reply, so nine popups were due -> "4 more rewards" after the fifth.
- Back with a screen behind the popup -> same path as X. With nothing behind it Back leaves the app, as for every popup; the rest then
  comes back next time.
- Offline finish: nothing asked offline; after reconnecting the records message, then the reward about 2 s after it cleared (before the shorter opening delay).
- Records reply held back 6 s: on the base the records message covers the popup's title and X; now it shows after the popup is closed.
- Account switch on one phone (reviewed commit): each account kept its own list and its own rewards.
- Second tab while the first is at step 2: showed nothing within 25 s. I did not establish whether it had asked yet by then.
- sample-new, sample-heavy: no rewards, no errors.
- Reduced motion: no moving background, rings or confetti; the border's own soft glow remains, which this change does not touch.
- Popup and message at 320x568, 344x882, 360x780, 375x667, 384x832, 393x852, 402x874, 412x915, 440x956, 466x678, 669x951, 690x829, 1440x900
  and widths 320-440 in steps of 10, light and dark: no sideways scroll, no target under 44 px, no text cut. The message takes two
  even lines up to 410 px and one from 420 px.
- Console: only a 404 for a sample photo (sample-edge) and a 422 from my injected live workout, both also on the base build.

## Evidence

`/tmp/relay-review/media/unlock-queue/`: `rewards-mythic-{before,after}`, `rewards-closed-early-{before,after}`,
`rewards-opened-collection-after` at the three core sizes, 
`rewards-late-records-{before,after}-390x844.png` (the records reply was held back 6 s to force the order), and
`rewards-flow-after-360x780.gif` (320 px wide, 7 fps, 240 colours, 3.9 MB, no visible bands; recorded on 24 December on its own).
Before and after stills are from the same day (23 December); all "after" ones were taken again on the last commit.
Scripts and raw output: `/tmp/relay-review/unlock-queue/`.

## Known gaps

- The account named in the request is covered by a backend and a frontend test. I did not repeat the switch in the running app.
- If the device's storage is blocked, the list lives in memory only, so a reload before the save arrives shows rewards again.
- Two devices or tabs in use at the same time can both show the same reward.
- Not tried on a real phone, in Safari or in Firefox. `keepalive` on leaving is best effort; the list covers a miss.
- The native app still marks everything seen at the first sheet (recorded in `mobile/PARITY.md`).

## Draft PR text

**What changed and why**

Closing the first of several new borders or badges, or closing the app on it, dropped the rest without a word. Now the rest comes back at
the next opening, and closing early says "4 more rewards in your Collection" with Open. Rewards are looked up behind the finish popup, so
they follow Done sooner, and they wait for the records message instead of opening under it. The Mythic background no longer blurs live,
runs smoothly and has no dark band under the header, and its text stays readable while the light turns.

The "seen" request now names its account. The server refuses it (409) when another account is signed in, so a slow request after a switch
cannot mark the wrong account's rewards. The field is optional: older app releases and older servers keep working.

**How it was verified and how to try it**

Unit and app-level tests, the production build on sample accounts at the sizes above, and frame rates before and after. To try it: sign in as
`sample-edge`, tap Next once, then close with X (message with Open), or reload instead (the rest comes back).

**Risks**

The server now hears about shown rewards at the end rather than the start, so a lost request is repaired at the next opening. Tabs left
untouched for a minute stay quiet until they are used.

**Android and iOS**

Suggestion, not tested on Android/iOS: keep the list of shown rewards on the phone and use the shared `withoutUnlocks`, `celebrationUnlocks`,
`unlockKeys` and `moreRewardsLabel`, with a message that opens the Collection.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

