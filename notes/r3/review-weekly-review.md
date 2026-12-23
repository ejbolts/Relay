# Review of C11, `feature/kinder-weekly-review` (d17ff745)

**Verdict: merge after fixes.** Fix 1 is required; I recommend 2 as well. The colour and deload rules hold up.

## Findings

**1. Must-fix: at 200% text, record rows are unreadable, and worse than the base in kind.** The value is printed on top of
"Relative strength PR" and names break as "Deadl/ift" and "Seate/d…"; the end of "−0.3 kg" is cut off at the pop-up's edge.
The base hid the names, but nothing overlapped.
- Reproduce: root font size 200%, sample-regular, last week, at 320, 360 and 390 px. No overlap flagged at 440 px.
- Cause: the new `white-space: nowrap` in `frontend/src/weeklyReview.css:108` and `:175`, with no way to wrap.
- Names already break mid-word at 130% on 320 px.
- Evidence: `/tmp/relay-review/review-weekly-review/shots/overlap-200.png` (base, branch, trial fix).
- Trial fix, injected in the browser only: `flex-wrap: wrap` on the `h3`; the record button as a wrapping flex row, name
  `flex: 1 1 min(6.25rem, 60%)`, value `margin-left: auto`. Overlap gone at all three widths, and no
  wrap faults at normal size (320, 360 px). The zone row still spills at 200%, as on the base.

**2. Should-fix: "Lighter on purpose." can sit over a heavier week.** sample-regular with last week marked as a deload shows
it above green +1 workout, +15 sets, +2,708 kg (`a1.png`, same folder). I made that block through the API; a deload after a week
off would do the same. Say only "Deload week." when sets and volume are not lower
(`WeeklyReviewSummary.tsx:62`, `weeklyReviewDisplay.ts:108`).

**3. Optional**
- Reach a goal on Tuesday, set the next one on Friday: that week's change is grey, because the goal at the week's end judges it
  (`weeklyReview.ts:244`). Logic run only.
- After a loss goal is reached, more loss is grey here but still "favorable" in Body's history. Say so in the PR.
- Goals come from the network only. Offline the weight stays grey, and on a slow link it turns from grey to green.
  `api.saved.bodyWeightGoals` already exists.
- No test covers judging by the end of the week: using its start instead still passes all 55 logic tests.
- The builder's lowest green contrast (5.46:1) is not right: I get 5.11:1 on the default light tile. It still passes 4.5:1.

## Tested and fine
- **Shared colours.** Only the review, its Collection rows and the finish pop-up use these styles; Body and profiles do not. Finish
  pop-up against the base: same layout, slightly darker in light mode. Native gets grey for less through the shared tone
  (code read only).
- **Still rewarding.** Trophies stay gold; more records and muscles at goal stay green.
- **Deload rule.** All 7 start days with weeks starting Monday, Sunday and Saturday: exactly one week is marked each time. A deload without
  a planned end is never marked, but the app's button always sets one. Seen in the app on a Sunday-start account.
- **Weight goals.** Gain, lose, reached, keep (outside and inside the range) and none, in the app in kg. Pounds by logic run only.
- **Normal text size.** No wrap or overflow faults at 320 to 400 px in steps of 10 (except 380) plus 384 and 440, over three
  accounts; most widths with one account and one colour mode only.
- **Screen reader names** (Chromium's tree): the weight heading ends "…, towards your goal". Tiles and list rows expose only "−2", as on the base.
- **Tests.** 10 deliberate breaks: 9 were caught, the tenth is the gap above. 74 related tests pass unbroken.
- **AppLaunchPrompts.** The same 3 of 4 tests fail on the branch and on the base, side by side under load. Not caused by this change.
- **AGENTS.md.** Release bullet, PARITY entry and docs are in place; no API change. No screenshots are committed, so the PR
  should embed them.

## Not tested
Real phones, native app, keyboard only, foldables and desktop, a failed goal read (my script never got the review open), reopening the app
offline. My script could not open a review for sample-new or sample-admin; I did not confirm why.

## Pictures for the pull request
In `/tmp/relay-review/media/weekly-review/`, all starting `engagement-weekly-review-`:
1. `deload-light-before-390x844.png` and 2. `deload-light-after-390x844.png` (red to grey, deload line)
3. `deload-dark-before-360x780.png` and 4. `deload-dark-after-360x780.png` ("Standing Calf Ra…" no longer cut)
5. `this-week-light-before-390x844.png` and 6. `this-week-light-after-390x844.png` (weight green towards the goal)

Retake the "after" ones if a fix changes what they show. The branch was not changed.
