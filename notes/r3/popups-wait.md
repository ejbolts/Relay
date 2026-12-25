# popups-wait: popups wait their turn (A11)

**Done (25 Dec, 02:05 UTC).** Branch `feature/popups-wait-for-home`, worktree `/home/user/wt/popups-wait`, last commit `b2bc9ccc`, pushed, tree clean.
My servers (8351, 8352) are stopped. PR text: `/tmp/relay-review/pr/popups-wait.md`. No pull request opened. Version stays 1.5.0, no migration, no server change.

**Left:** nothing on my list. Next step is a reviewer (see "What a reviewer should attack").

## Conflicts

- Merged in: #681 (newest), #686 (contains #682), #699 (contains #680). These three were enough: `merge-order.py --only none --pairs` lists no conflict
  with any open pull request, also not with #693, #701, #705, #709, #713, #716, #720, #726, #727, #728.
- #727 (cardio without signal): `App.tsx` keeps its line `{restAlertReminderOpen && <RestAlertReminder .../>}`; the name is now worked out from the turn.
  So #727 merges cleanly and needs no hand.
- #699: the review also waits for `homeKnown` (all of Home's figures loaded), as #699 asks. New test: with one failed read it stays closed, otherwise it opens.
- #701 and others: the release bullet moved after "Weekly streak" (#680, which this branch contains).
- None of the 53 open branches adds a use of what I removed (`launchPromptAllowed`, `canShowReleaseAnnouncement`, the states in `App.tsx`).

## What each popup did and does (seen in the app unless marked)

| Popup | Before (develop) | Now |
| --- | --- | --- |
| Weekly review | On Social, on Training, under a finger, in mid-scroll, during a workout | Only Home, screen left alone for 0.6 s, no control used, no workout running |
| Weekly review, slow answer, already seen | Opened again | Stays closed; the bell has it |
| The same with an older copy on the phone | Opened again (7.4 s after opening) | Stays closed |
| Offline | Opened | Stays closed |
| What's new, slow answer, already seen | Opened again | Stays closed |
| A reward and a review due together | Reward 5 s after the review was closed | Review; the reward at the next visit |
| Reward waiting at opening | On Training | Only Home, one per visit |
| Reward just earned | After Done | After Done, also after another popup |
| Tap 0.06 or 0.25 s after it opens | Closed the review | Does nothing (1.2 s after: closes it) |
| Version badge after a popup | Nothing happened | Opens What's new |
| Bell on Training after a popup | not run | Opens the review |
| Next day, app left open | Opened after taps the day before | Held back that day, opened on the next |
| New account | not run | Tour, import step, then nothing more |
| Turn on rest alerts? | Over the workout just started | The same, but not once the workout has been touched (tests), and one per visit |
| Reduced motion | not run | The same as without |
| Tips | Quiet for 1.5 s | Also not under a finger or a scroll (tests only) |

Unchanged on purpose: the finish popup, "Still working out?", sync conflicts, banners and messages. They answer something already happening.

## Timing: Done to the reward (quiet lane, taking turns)

| | Done 5 s after the finish popup | Done at once |
| --- | --- | --- |
| #681 alone | 511, 515, 544 ms | 530, 572, 520 ms |
| This branch | 521, 524, 516 ms | 529, 531, 523 ms |

No difference. The 7.5 s and 5.2 s from before came from the overloaded machine.

## Checks

- After the merges: 23 related web test files passed (`UnlockSpotlight`, `AppLaunchPrompts`, `AppRewards`, `WeeklyReviewPrompt`, `AppOpeningData`, `AppStartup`,
  `useLaunchPrompt`, `launchPrompts`, `appNotices`, `apiOffline`, `Tips`, `PopupDialog`, `AppFinishSummary`, `RestAlertReminder` and more), `tsc`, eslint,
  prettier, `npm run build`; mobile typecheck and its review and guides tests (65). The full suites were not run; CI has not run on this branch.
- 21 cases in the app on the merged build (`/tmp/relay-review/popups-wait/cases.mjs`). In one run, on the overloaded machine, nothing had opened 2.5 s after the
  finger was lifted. Three more runs in the quiet lane opened it 0.6 to 0.8 s after lifting.
- Before Home: three small new modules, about 4 KB before compression, needed for the first popup. No new large import. Not measured in a build against a build.

## Found on the way

- Likely cause of "seen, but opens again": `getAppNotices` answers from this phone's older saved copy after 4 s or offline, and that counted as the account's
  answer. The copy now says so (`saved`), and never opens anything.
- "Seen" is sent once and not repeated if that fails; another device can then still show the review. Left as it is.
- In the bell the review sits by date, so on a busy account it is on a later page. Left as it is.

## Decisions to check

- After any tap on a control nothing opens by itself for the rest of that visit (from the plan). People who always tap at once see it in the bell only.
- Rest alerts stay in the workout: on Home the question would come too late.
- What's new follows the same "late answer" rule; the proposal wanted to keep its old 4 s rule.
- If a part of Home cannot be loaded, only the review waits; What's new, the tour and rewards may still open.

## How it is built

`launchPrompts.ts` (pure rule and order), `useLaunchPrompt.ts` (gives turns, new visit on a new day), `screenUse.ts` (finger, scroll, control used, taps meant for
the screen below), one line in `PopupDialog.tsx`. `App.tsx`, `WeeklyReviewPrompt.tsx`, `UnlockSpotlight.tsx`, `appNotices.ts`, `api.ts`, `useReleaseAnnouncement.ts`,
`Tips.tsx` use it. Documented in README, TECHNICAL-REFERENCE ("Prompts when the app opens"), PARITY.

## What a reviewer should attack

1. A popup that never opens: screen readers, keyboard, a mouse wheel that keeps sending events, a phone whose clock is wrong.
2. The tap guard is meant only for popups that open by themselves. If one is called for and never appears, does the next popup a person opens
   ignore its first 0.4 s? (`opening` in `screenUse.ts`)
3. Reward queue from #681 with this turn-taking: a second reward that arrives while the first is open; signing out while one waits.
4. Coming back after midnight with a sheet or a workout open.
5. Tour for a new account followed by the import step and Settings.

## Best pictures (`/tmp/relay-review/media/popups-wait/`)

1. `popups-training-before.gif` / `popups-training-after.gif` (320 px, 9 s, under 0.4 MB each; an orange ring marks the tap)
2. `popups-training-before|after-360x780.png` (also 390x844, 440x956)
3. `popups-workout-before|after-390x844.png` (also 360x780, 440x956)
4. After only: `popups-home-after-*` at 320, 360, 390, 440, 1440 and dark 390. The popup itself looks as before.

The reads were held back for 3 s for the Training pictures, to stand for a slow line.
