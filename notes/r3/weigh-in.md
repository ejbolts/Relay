# C13 Check-ins that notice typing slips and reached goals: builder's report (24 Dec)
Branch `feature/weigh-in-check`, on `origin/develop` 6b2d36a1, pushed at `2d2b41b0`, 0 behind. No pull request opened.
**Done:** everything asked, and every finding of the review (`review-weigh-in.md`). **Left:** nothing. Servers are stopped.

## What changed
- A body weight that is unlikely beside the check-in nearest to its day opens the app's own popup before it is saved: **"Is 38.1 kg right?"**, "Your check-in on Dec 21 was 83.3 kg.", **Change it** / **Yes, save it**.
- The check-in that reaches a loss or gain goal says **"Goal reached: 81.3 kg"**: on Home in the usual toast, beside **Undo**; on Body in a toast (Body said nothing before, and still says nothing otherwise).
- Nothing is refused, no server work, no `mobile/` source file changed.

## After the review
| Finding | Now |
| --- | --- |
| A dangerously low weight was announced | The weight itself is judged. A loss goal is not said below 60 kg (50 kg if the profile says female), more than 3% past the target, or after a fast loss: more than 1% a week plus 3% for water, counted from the goal's start and from every earlier check-in. Such a check-in is only "saved". I read every other sentence of the change again: none praises or pushes |
| A second tap or held Enter answered unseen | A tap counts only if it was **made** at least 0.4 s after the question was on screen. My first fix used a timer, and real taps at load 45 got through it: a busy phone hands the second tap over late. Key repeats are ignored, also just after closing. A tap beside it does nothing. A number counts as asked only once it was answered |
| Title under the × at 200% text | Cause: the **shared popup header**. Its × grew with the text to 88 px. One safe rule fixes it for every popup: × stops at 48 px. Nothing changes at normal text size. This title may now break before "kg", only from 115% text at 320 px |
| Two decimals in pounds | Fixed: "Goal reached: 180.8 lb" |
| Goal changed on another device | Not done: Relay reads goals once per opening on purpose; reading after every change costs a request each time |
| A slip while check-ins still load | Not done: the first save on a slow line would have to wait. It is rare and has Undo |

## The two rules (`frontend/src/weighInCheck.ts`, pure, no browser)
**Slip.** Compared with the person's own nearest check-in, never with what people weigh.
| Case | What happens |
| --- | --- |
| Same day | asked above 10% difference |
| Each week between the two | 1.5% more is allowed |
| Months or years apart | never more than 1.8 times: swapped digits and pounds (2.2 times) are still asked, half a year of losing or gaining is not |
| Pounds typed as kilos, or the other way round | adds "If you typed pounds, that is 83.3 kg." |
| First check-in | asked only below 15 kg or above 300 kg |
| The number that puts a saved slip right | not asked |
| Older day added or edited | compared with the days around it, not with today |

**Goal.** Said for the newest check-in only, and only the first one since the goal began. Never for: a range to stay in (nothing is "reached"), a number that was asked about, or a loss that is too low, too far or too fast (table above). Relay knows no height, so these are where a healthy weight ends at 1.64 m and 1.80 m.

**What was entered stays (the lead's decision).** On Home, a server answer fills only a weight or body-fat field nobody has touched since its last save. Typing, emptying, and − / + all count as touching. Saving stores what is on the screen.

## Every place that saves a body weight
| Place | Covered |
| --- | --- |
| Home check-in, all four card modes | yes, one function |
| Body > Log weigh-in: today, another day, updating a day | yes |
| Body > history > Edit | yes |
| Offline | same: both rules use what is on the phone |
| CSV import and account archive | not covered: they have their own review step before saving |

## Checks
| Check | Result |
| --- | --- |
| `npm run build` | passed on `067d4adc`; after it only a test was added |
| eslint, prettier on changed files | pass; `mobile/PARITY.md` fails prettier on `develop` too |
| 29 test files that use the changed code or the shared popup, 310 tests, final code, machine load about 55 | 303 passed; 7 hit their 5 s limit in three files of the logger. Those three files again with 30 s: 51 of 51 |
| Mutations | 41 in all: 12 of the first rules, 10 of "what was entered stays", 19 of these fixes. Two slipped through at first; each got a test and is now caught |
| Rules run over the 2,498 check-ins of the sample accounts | 0 questions; made-up slips asked: pounds and lost point 100%, first digits swapped 99%, first digit one off 99% |
| `merge-tree` with the 45 newest `origin/feature` branches | clean, except `app-review-working-notes` in `README.md` (keep both sides) |
| Driven again on the final code at 390: everything on Home and on Body | all ok. Before these fixes also at 360 and 440, offline, pounds, a first check-in, gaining, a range, dark |
| **Real double and triple taps**, 30, 120 and 250 ms apart, 360 and 390: Home with the button under "Yes, save it", under "Change it" and lower, and Body | 24 of 24: the question stays, nothing is saved, and Change it then works. Held Enter, Escape and Back: ok. Back was sent as the browser's own "cancel", as Android does; not tried on a phone |
| Goals driven from Home and from Body: 57 kg at goal 62, 47 at 50 (woman), 57.9 with no sex set, 2% a week, 4% past the goal, an ordinary loss and gain | only the last two are announced |
| Title and ×, 320 to 440 px, 100 to 200% text | no overlap for this popup and "Weekly review"; "No working sets" keeps 3 px at 320 and 200% |
| Late answer, same script on both builds: 83.1 entered, then the server's number lands | base: replaced by 82.1, and 82.1 was saved. Mine: 83.1 stays and is saved. Untouched fields are filled, also again after the save |
| `wrap-check.mjs`, Body, regular account, six widths | 0 new. 9 "at more widths" (344 px): the same two places wrap on the base at 344 too |

## Pictures (`media/weigh-in/`, 360x780, 390x844, 440x956)
1. `body-home-slip-before-` / `-after-`: 38.1 kg on Home. Best pair.
2. `body-home-goal-before-` / `-after-`: the toast.
3. `body-body-slip-before-` / `-after-`: the same on Body.
4. New: `body-home-slip-large-text-after-` (200% text), `body-home-low-weight-after-` (57 kg at goal 62: only saved).
5. `body-home-pounds-after-`, `body-edit-slip-after-`, `body-body-goal-after-`. Dark, 390 only: `body-home-*-after-dark-`. All looked at.

## What a reviewer should attack
- The limits: 10% on a day, 1.5% a week, 1.8 times at most, 15 and 300 kg for a first check-in. They are my judgement, not measured on real people.
- A slip inside the limits (83.3 typed as 85.3 or 88.3) is saved without a question. So is a first check-in of 38.1 instead of 83.1.
- The 60 and 50 kg limits. A tall woman at 52 kg still reads "Goal reached: 52 kg"; without a height Relay cannot know.
- The speed limit also silences some honest ones: in a simulation 2 to 8% of arrivals at 1% a week, and more with a noisy scale.
- A slip that was saved below the goal and never corrected counts as "already reached", so the real moment is not announced later.
- Home stays open behind the other tabs. A number typed there and not saved is still in the field after a save on Body, beside the tick with the saved one. Pressing **Update** then stores the typed one.
- A new phone that has not read the goals yet says "Check-in saved" when the goal is reached. Waiting for the server would hold up the save.
- Focus: "Change it" puts the cursor back in the weight field, so a phone's keyboard opens. Not tried on a real phone.

## PR text
Title: **Ask about a weigh-in that looks like a typing slip**

Can be merged on its own, in any order. Planned as C13 in the review's change list. A13 (body history) builds on it.

### What changed and why
Typing 38.1 kg after 83.3 kg was saved without a word and flattened the chart. Now Relay asks first: "Is 38.1 kg right? Your check-in on Dec 21 was 83.3 kg." You choose **Change it** or **Yes, save it**. The number you typed stays, and a number you have answered for is not asked about twice.

- A double tap or a held Enter cannot answer it by accident, and a tap beside it does nothing.
- It asks on Home, in Body's weigh-in form and when you edit an old check-in, also without a connection.
- It compares with your own check-in nearest to that day. The longer ago that was, the more it may differ. Small and large people are treated alike.
- If you typed pounds as kilograms, or the other way round, it tells you what the number would be.
- A first check-in is only questioned below 15 kg or above 300 kg.

The check-in that reaches your weight goal now says "Goal reached: 81.3 kg" instead of "Check-in saved". On Home, **Undo** stays beside it. There is no confetti and no reward, and nothing about how fast it went. It is said once per goal. It is not said for a range to stay in.

It is also not said when a loss is nothing to celebrate: a weight under 60 kg (under 50 kg if your profile says female), more than 3% below the goal, or lost faster than about 1% a week. Such a check-in is just saved. Relay knows no heights, so it stays quiet when in doubt.

While you type a weight or body fat on Home, a late answer from the server no longer puts the old number back. Saving stores what you see.

With very large text, the title of a popup no longer slides under its close button. That button is shared by all popups and now stops growing at 48 pixels. At normal text size nothing changes.

### How it was checked
- In the running app, from Home, Body and an old check-in: losing, gaining, keeping a range, kilograms, pounds, a first check-in and offline.
- The popup at 25 sizes from 320 to 1440 pixels wide: phones, folding phones, sideways and desktop. Dark mode at three phone sizes.
- With real double taps, 30 to 250 milliseconds apart, on Home and on Body: the question stays and nothing is saved.
- 44 new tests. Of 41 deliberate mistakes put into the code, each is caught by a test.
- With a late server answer, the version before this change replaced a typed 83.1 with 82.1 and saved that. Now 83.1 stays and is saved.
- None of the 2,498 check-ins in the made-up accounts would have been questioned. Real accounts can differ.

**To try it:** on Home, type half your weight and save it. Choose **Change it**: your number is still there.

### Risks
- Someone who reaches a goal fairly fast, or with a scale that jumps around, may see only "Check-in saved".
- The limits are a judgement. Someone whose weight really changed a lot in a few days is asked once.
- A small slip, such as 85.3 instead of 83.3, is not noticed.
- A number typed on Home and left unsaved stays there, even if you then save another one on Body. The saved number is shown above it.
- Weights in an imported file are not questioned. The import already shows a review before it saves.

### Android and iOS
_Suggestion, not tested on Android/iOS:_ both rules and their words are in one shared file, `weighInCheck.ts`, so the native app can show the same popup later. Until then it saves without asking. Its check-in card also still puts the saved number back when an answer lands while you type. Both are recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)
