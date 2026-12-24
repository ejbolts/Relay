# C13 Check-ins that notice typing slips and reached goals: builder's report (24 Dec)

Branch `feature/weigh-in-check`, on `origin/develop` 6b2d36a1, pushed at `2ccdd3e6`. No pull request opened.

## PAUSED (24 Dec, usage limit). Not ready for review yet
**Done:** the feature, its tests, release note and docs. App runs on `a1473462` (table below).
**Last fix, `2ccdd3e6`, not proven in the app:** when a server answer landed while the question was open, Home's field went back to 83.3, so **Change it** did not show the typed 38.1. Now it puts the number back. 53 related tests and lint pass; the new test fails without the fix. **The build and type check were stopped halfway: this commit has never been built.**
**Left, in this order:**
1. `bash /tmp/relay-review/weigh-in/final.sh`: builds, then runs `enter.mjs` (late answer) and Home at three sizes. It waits for 3,000 MB itself. `dist` still holds `a1473462`.
2. Look at `body-body-goal-after-390x844` and `-440x956`: retaken because the toast was missing, not looked at since.
3. Correct the table and the test count in the PR text, remove this part, stop the server (`mine.pid`), hand back.

**For the lead, not changed:** a server answer that lands while someone types a weight on Home replaces the typed number. If they then save, the old number is saved. I saw it once in five tries, with a check-in deleted on the server just before a reload. The code is the same on `develop` and a test in `WeightInput.test.tsx` wants it, so it needs its own decision.

## What changed
- A body weight that is unlikely beside the check-in nearest to its day opens the app's own popup before it is saved: **"Is 38.1 kg right?"**, "Your check-in on Dec 21 was 83.3 kg.", **Change it** / **Yes, save it**.
- The check-in that reaches a loss or gain goal says **"Goal reached: 81.3 kg"**: on Home in the usual toast, beside **Undo**; on Body in a toast (Body said nothing before, and still says nothing otherwise).
- Nothing is refused, no server work, no `mobile/` source file changed.

## The two rules (`frontend/src/weighInCheck.ts`, pure, no browser)
**Slip.** Compared with the person's own nearest check-in, never with what people weigh.
| Case | What happens |
| --- | --- |
| Same day | asked above 10% difference |
| Each week between the two | 1.5% more is allowed |
| Months or years apart | never more than 1.8 times: swapped digits and pounds (2.2 times) are still asked, half a year of losing or gaining is not |
| Pounds typed as kilos, or the other way round | adds "If you typed pounds, that is 83.3 kg." |
| First check-in | asked only below 15 kg or above 300 kg |
| Child-size account | same rule, own history: 31.9 after 31.4 is saved, 13.4 is asked |
| The number that puts a saved slip right | not asked |
| Older day added or edited | compared with the days around it, not with today |

**Goal.** Said for the newest check-in only, and only the first one since the goal began. Never for: a range to stay in (nothing is "reached"), a number that was asked about, or a weight-loss target below 50 kg (woman) or 60 kg (man, or sex not set). Relay knows no height, so these are where a healthy weight ends at 1.64 m and 1.80 m.

**What was entered stays (the lead's decision).** On Home, a server answer fills only a weight or body-fat field nobody has touched since its last save. Typing, emptying, and − / + all count as touching. Saving stores what is on the screen.

**Never twice.** A number that was asked about is not asked again, on Home or Body, until another number has been saved.

## Every place that saves a body weight
| Place | Covered |
| --- | --- |
| Home check-in, all four card modes | yes, one function |
| Body > Log weigh-in: today, another day, updating a day | yes |
| Body > history > Edit | yes |
| Home "body fat only" save | sends the saved weight unchanged, so nothing to ask |
| Undo | puts the old value back, no question |
| Offline | same: both rules use what is on the phone |
| CSV import and account archive | not covered: they have their own review step before saving |

## Checks
| Check | Result |
| --- | --- |
| `npm run build` (with `tsc -b`) | passed on `a1473462`; **not run to the end on `2ccdd3e6`** |
| eslint, prettier on changed files | pass; `mobile/PARITY.md` fails prettier on `develop` too |
| `weighInCheck` (18), `WeighInQuestion` (11), both new, and 3 related files: 53 tests | pass on `2ccdd3e6` |
| 28 related files, 241 tests, machine load 40, before the last two commits | 238 passed; 3 in `AppLaunchPrompts` failed there (one is its 5 s limit), all 4 pass when run alone |
| 12 mutations of the rules (before the last two commits) | each caught |
| Rule run over the 2,498 check-ins of the sample accounts | 0 questions; made-up slips asked: pounds and lost point 100%, first digits swapped 99%, first digit one off 99% |
| `merge-tree` with the 40 newest `origin/feature` branches | clean, except `app-review-working-notes` in `README.md` (keep both sides) |
| Driven, `a1473462`: Home at 360 and 440, Home dark at 390, Body and old check-in at 360, 390, 440, gaining and a range at 390 | all ok |
| Driven, `a1473462`: Home at 390 | **failed three times.** Once blocked by a late reward popup; twice at "Enter asks too", after all earlier steps passed. `enter.mjs` showed the late answer described above |
| Driven on an earlier build, 390: offline and sent once back online, a first check-in, pounds | all ok; not repeated since |
| Popup at 320 to 440 in steps of 10, 344, 375, 384, 393, 402, 412, 466, 669, 690, 1440 and 568x320, kilos and pounds | one-line title and buttons, 48 px high (47 at 1440), no number split from its unit, no sideways scroll |
| Goal right after opening, with the server's answer held up | said, from the phone's copy. A browser that never read the goals says "Check-in saved" |
| `wrap-check.mjs`, Body, regular account, six widths | 0 new. 9 "at more widths" (344 px): the same two places wrap on the base at 344 too |

## Pictures (`media/weigh-in/`, 360x780, 390x844, 440x956)
1. `body-home-slip-before-` / `-after-`: 38.1 kg on Home. Best pair.
2. `body-home-goal-before-` / `-after-`: the toast.
3. `body-body-slip-before-` / `-after-`: the same on Body.
4. `body-home-pounds-after-`, `body-edit-slip-after-`, `body-body-goal-after-`.

## What a reviewer should attack
- The limits: 10% on a day, 1.5% a week, 1.8 times at most, 15 and 300 kg for a first check-in. They are my judgement, not measured on real people.
- A slip inside the limits (83.3 typed as 85.3 or 88.3) is saved without a question. So is a first check-in of 38.1 instead of 83.1.
- The 60 and 50 kg limits for saying a loss goal. A tall woman with a goal of 52 kg still reads "Goal reached: 52 kg"; without a height Relay cannot know.
- A slip that was saved below the goal and never corrected counts as "already reached", so the real moment is not announced later.
- Home stays open behind the other tabs. A number typed there and not saved is still in the field after a save on Body, beside the tick with the saved one. Pressing **Update** then stores the typed one.
- A new phone that has not read the goals yet says "Check-in saved" when the goal is reached. Waiting for the server would hold up the save.
- Changing the number of a day that is the account's only check-in is never questioned: it is usually a correction.
- Focus: "Change it" puts the cursor back in the weight field, so a phone's keyboard opens. Not tried on a real phone.

## For A13
`BodyCompositionScreen` now saves through its own `saveCheckIn`. A quiet history table can reuse `unlikelyWeighIn` to mark an odd row, if wanted.

## PR text
Title: **Ask about a weigh-in that looks like a typing slip**

Can be merged on its own, in any order. Planned as C13 in the review's change list. A13 (body history) builds on it.

### What changed and why

Typing 38.1 kg after 83.3 kg was saved without a word and flattened the chart. Now Relay asks first: "Is 38.1 kg right? Your check-in on Dec 21 was 83.3 kg." You choose **Change it** or **Yes, save it**. The number you typed stays, and the same number is not asked about twice.

- It asks on Home, in Body's weigh-in form and when you edit an old check-in, also without a connection.
- It compares with your own check-in nearest to that day. The longer ago that was, the more it may differ. Small and large people are treated alike.
- If you typed pounds as kilograms, or the other way round, it tells you what the number would be.
- A first check-in is only questioned below 15 kg or above 300 kg.

The check-in that reaches your weight goal now says "Goal reached: 81.3 kg" instead of "Check-in saved". On Home, **Undo** stays beside it. There is no confetti and no reward, and nothing about how fast it went. It is said once per goal. It is not said for a range to stay in, or for losing weight to a low target: under 60 kg, or under 50 kg if your profile says female. Relay knows no heights, so it stays quiet when in doubt.

While you type a weight or body fat on Home, a late answer from the server no longer puts the old number back. Saving stores what you see.

### Before and after

Best pairs, each at 360 x 780, 390 x 844 and 440 x 956: `body-home-slip-before` / `body-home-slip-after`, `body-home-goal-before` / `body-home-goal-after`.

### How it was checked

- In the running app, from Home, Body and an old check-in: losing, gaining, keeping a range, kilograms, pounds, a first check-in and offline.
- The popup at 25 sizes from 320 to 1440 pixels wide: phones, folding phones, sideways and desktop. Dark mode at three phone sizes.
- 29 new tests. Twelve deliberate mistakes in the rules were each caught by a test.
- None of the 2,498 check-ins in the made-up accounts would have been questioned. Real accounts can differ.

**To try it:** on Home, type half your weight and save it. Choose **Change it**: your number is still there.

### Risks

- The limits are a judgement. Someone whose weight really changed a lot in a few days is asked once.
- A small slip, such as 85.3 instead of 83.3, is not noticed.
- A number typed on Home and left unsaved stays there, even if you then save another one on Body. The saved number is shown above it.
- Weights in an imported file are not questioned. The import already shows a review before it saves.

### Android and iOS

_Suggestion, not tested on Android/iOS:_ both rules and their words are in one shared file, `weighInCheck.ts`, so the native app can show the same popup later. Until then it saves without asking. Its check-in card also still puts the saved number back when an answer lands while you type. Both are recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)
