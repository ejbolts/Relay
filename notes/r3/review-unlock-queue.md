# Review: unlock-queue (C3), `feature/keep-unlocked-rewards` at 2bb41845

**Verdict: merge after fixes.** I could not lose a reward, or mark another person's through the real screens.

## Must fix

1. **The "MYTHIC" label is close to unreadable on the new background.** The old light lay over the text and turned the red pink; now plain #ef4444 sits on teal. Contrast at the same moment (320 px, 2.5 s): **1.17 now, 2.28 before**. Fix: lighter red and a dark backing for `.unlock-grade-5 .border-rarity`. `unlockSpotlight.css:430`, `profileBorders.css:286`. Picture: `mythic-label-old-top-new-bottom.png`.
2. **Open can throw the Collection over another screen.** With the profile code held back, tap Open, then Home before Profile loads: the Collection opened over Home 6 s later. Fix: clear `collectionToOpen` when the tab is no longer `profile`. `App.tsx:3328`, `ProfileIdentity.tsx:66`. Picture: `toast-open-and-collection-over-home.png`, 4th.

## Should fix

3. **Drop the rule that throws away an answer older than a minute** (`ANSWER_KEPT_MS`). Finish, phone down 75 s, Done: it asked again and the reward took 2.8 s, against 1.2 s in another run (one run each, busy machine). If the signal is gone by then, the answer it held is lost and nothing shows, even after reconnecting, until the next save or opening. The base shows nothing there either. It only prevents a repeat on a second device used at that moment.
4. **Name the account in the "seen" request:** an optional `account` in `UnlocksSeen`, ignored by the server when it is not the signed-in one. The base server accepts the unknown field (204). It replaces the `readLastUser` guard. Needs a backend test.
5. **Untested lines.** I removed each alone and all 31 tests still passed: `setRewardsRevision` after the save, `!unlockSpotlightOpen` on the records message, `initialBorder`, `notedBefore`, `keepalive`.

## Simpler

6. `rewardsRevision`: the refresh after a save sets the same value. Show what it gains on a slow line, or use `dataRevision`.
7. The re-check on return with `withRest` (about 40 lines) only helps someone who continues a half-finished celebration on a second device. I would remove it.
8. Keep `shownUnlocks.ts` and `useAppInUse.ts`; also listen for `click`, as some assistive tools may not send a pointer event (from reading, not tested).

## Can a real user hit the `christmas-2026` case?

Not in anything I tried, using the sign-in and sign-out screens and reading "seen" from the database:

| Case | Result |
|-|-|
| "Seen" never arrived, second person signs in, first returns | Lists kept apart; second saw all theirs; first's sent on return |
| "Seen" in flight on a 2.5 s line during the switch | Right account |
| Popup open in tab 1, switch in tab 2, with and without live sockets | Tab 1 went to sign-in; nothing sent |
| Session ended elsewhere, second person signs in on the same page | Nothing crossed over |

It needs the session to change outside the app's screens. The gap between sign-in reply and record was 15-62 ms. My offline switch was not completed.

## Losing, repeating, ordering

- Page crashed or reloaded part way: only the rest came back, each once.
- "Seen" failing (500): not shown again. Older server (404): quiet. List not writable: works from memory. All storage full or blocked: no rewards; the base is the same when blocked.
- Records then reward, or the reverse when records are 9 s late, then "6 more rewards": never on top of each other.
- Weekly review first, then reward, as on the base. Offline then reconnect, slow lines, phone down over a minute: reward arrived.

My setup caused an extra check in some runs.

## Mythic background

Compared at equal moments, 320, 390 and 1440, light and dark: as rich or richer, dark band gone, reduced motion as before. At 1440 the light sits above the border and shows separate blobs (optional). Frame rates not re-measured.

## Rules

Shared module only added to; notes and PARITY line present; no API change; `keepalive` body far below 64 KiB. Mobile checks not run by me.

## Pictures

After fix 1: `rewards-closed-early-before` and `-after`, `rewards-opened-collection-after`, `rewards-mythic-before` and `-after` (retake), all 390x844, and `rewards-late-records-before-390x844`.
**GIF: not yet.** The flow is right, but the label is lost and the background shows bands. Record again after fix 1.

Review evidence is in `/tmp/relay-review/review-unlock-queue/evidence/`, scripts and logs beside it. Branch unchanged, servers stopped.
