# popups-wait: popups wait their turn (A11)

## Where this stands (24 Dec, paused for the usage limit; NOT finished)

Branch `feature/popups-wait-for-home`, worktree `/home/user/wt/popups-wait`, stacked on C3 (`feature/keep-unlocked-rewards`, merged in).
Last commit `a18ef6d7`, pushed, builds. My servers (8351, 8352) are stopped.

**Done:** the rule and its use in the app; tests; release bullet (after "Updates"), README, TECHNICAL-REFERENCE, PARITY (after "Phone alerts");
most cases on both builds (table below).

**Left, in this order:**
1. `./mem.sh && ./serve.sh start 8351 /home/user/wt/popups-wait`, then
   `taskset -c 2,3 node cases.mjs 8351 slowAnswerOldCopy,offline,slowAnswerSeen,untouched,tapAsItOpens`, then `./serve.sh stop 8351`; then
   `slowAnswerOldCopy` on the base (`./serve.sh start 8352 /home/user/relay-base`). All in `/tmp/relay-review/popups-wait/`.
   These two (offline, old copy) are fixed in `a18ef6d7` but **not yet seen working in the app**.
2. Time from Done to the reward, C3's build (`/home/user/wt/unlock-queue`) against this one, three runs each in the timing lane. One run on the
   busy machine gave 7.5 s here and 5.2 s on develop: neither can be trusted, but it must be checked that this change adds nothing.
3. Related tests once more on the last commit (`--maxWorkers=2`): `AppRewards`, `AppLaunchPrompts`, `WeeklyReviewPrompt`, `UnlockSpotlight`, `Tips`,
   `PopupDialog`, `useReleaseAnnouncement`, `AppFinishSummary`, `RestAlertReminder`, `appStyles`, `AuthGateOpening`; `npx eslint` on the changed files.
   Mobile: `npm run typecheck` and its `review` and `guides` Jest tests (it uses the type `LaunchPrompt`). None of the mobile checks has run.
4. merge-tree with C11 #679, S1 (sign-up), A4 #685, B1 #699, A6 #698, A9, A16.
5. Pictures (`media/popups-wait/`: before/after at the three core sizes, a short GIF of Training tapped while waiting), a look at the other sizes,
   then the final PR text below and this section removed.

## What each popup did and does (seen in the app unless marked)

| Popup | Before (develop) | Now |
| --- | --- | --- |
| Weekly review | On Social, on Training, under a finger held down, in the middle of a scroll, during a workout | Only Home, screen left alone for 0.6 s, no control used yet, no workout running |
| Weekly review, answer slow and already seen | Opened again | Stays closed; the bell has it |
| What's new, answer slow and already seen | Opened again | Stays closed |
| A reward and a review due together | Reward 5 s after the review was closed | Review; the reward comes at the next visit |
| Reward waiting at opening | On Training | Only Home, one per visit |
| Reward just earned | After Done | After Done (also after another popup) |
| Tap 0.06 or 0.25 s after it opens | Closed the review | Does nothing |
| Version badge after a popup | Nothing happened | Opens What's new |
| Bell on Training after a popup | not run | Opens the review |
| Next day, app left open | Opened after taps the day before (so nothing left) | Held back that day, opened on the next |
| New account | not run | Tour, import step, then nothing more |
| Turn on rest alerts? | Over the workout just started | The same place, but not once the workout has been touched (tests), and one per visit |
| Reduced motion | not run | The same as without |
| Tips | Quiet for 1.5 s | Also not under a finger or a scroll (tests only) |

Unchanged on purpose: the finish popup, "Still working out?", sync conflicts, banners and messages. They answer something already happening.

## Found on the way

- The likely real cause of "seen, but opens again": `getAppNotices` answers from this phone's older saved copy after 4 s or offline, and that counted
  as the account's answer. The copy now says so (`saved`), and never opens anything.
- The mark "seen" is sent once and not repeated if that fails; another device can then still show the review. Left as it is.
- In the bell the review sits by date, so on a busy account it is on a later page.

## Decisions to check

- After any tap on a control nothing opens by itself for the rest of that visit (from the plan). People who always tap at once see it in the bell only.
- Rest alerts stay in the workout: on Home the question would come too late. The rule covers it.
- What's new follows the same "late answer" rule; the proposal wanted to keep its old 4 s rule.

## How it is built

`launchPrompts.ts` (pure rule and order), `useLaunchPrompt.ts` (gives turns, starts a new visit on a new day), `screenUse.ts` (finger, scroll, control used,
taps meant for the screen below), one line in `PopupDialog.tsx`. `App.tsx`, `WeeklyReviewPrompt.tsx`, `UnlockSpotlight.tsx`, `appNotices.ts`, `api.ts`,
`useReleaseAnnouncement.ts`, `Tips.tsx` use it. Gone: `launchPromptAllowed`, `canShowReleaseAnnouncement` (their tests are replaced by `launchPrompts.test.ts`).

Tests last run: `launchPrompts`, `useLaunchPrompt` 12, `UnlockSpotlight` 31, `appNotices` + `apiOffline` 40, `Tips` + `tipScheduling`: passed. `AppRewards`,
`WeeklyReviewPrompt` and `AppLaunchPrompts` passed at `34032996`, not since.
