# Review of A7, the exercise list (`feature/exercise-list-one-glance`, 4df92243)

**Verdict: merge after fixes.** Clearly calmer and quicker to scan. Tested in Chromium beside the base.
Pictures: `/tmp/relay-review/review-exercise-list/shots/`.

## Must-fix
1. **From 1 January the day disappears.** With the clock at 2 January 2027, all ten rows read "Dec 2026"; the base reads "Dec 22",
   "Dec 21" (`sh-january.png`). Last week and a month ago then look the same. Cause: `formatLastDone`
   drops the day for earlier years. Fix: day, month and year in this list; "Dec 22, 2025" in every dated row fits at 320, 344 and
   390 px. Leave the shared helper alone (picker and native app use it). Update the test.
2. **A cut name without spaces can be read nowhere.** The "?" popup's title runs under the X and off the card (`sh-pneumo.png`,
   sample-edge, 320 px); the exercise page cuts titles too. The popup fault is older, but the list used to show the whole name.
   Fix, tried in the browser: `.exercise-muscle-dialog h2 { overflow-wrap: anywhere }`.

## Should-fix
3. **Words split at 125% browser text on a 390 px phone:** "Mid / Upper Ba|ck" (`sh-words.png`); also at 400 px, and at 420 to 430 px
   with 22 px text. The base was much worse. Cause: `exerciseList.css` stacks rows only below 19rem and shrinks the chart by pixels.
   Fix: `19.95rem`, and `23.125rem` instead of `370px`. Tried at 320 to 440 px with 16 to 22 px text: only "Half-/Kneeling" breaks, at its hyphen.

## Optional
- With invented numbers as wide as "≈ 1,058 lb", "Back" also splits at 320 px. Very rare.

## The questions
- **Dash:** level with the grey line, in the numbers' column. It looks meant. Leave it.
- **"?":** 105 real touches at 320, 360 and 390 px. Name, number and initials always opened the exercise; the "?" and the spot just
  below it always opened the popup. Simulated aim (8 px scatter), share that opens the popup:

  | Aim | Before | After |
  | --- | --- | --- |
  | Name | 0% | 0% |
  | Number | 0% | 0%; 7 to 11% at 320 |
  | Grey line | 0% | 5 to 24% |
  | Middle of the row | 49 to 98%; 1% at 440 | 31 to 42% |

  Acceptable: one tap closes the popup.
- **"Merge exercises" on one line:** right, at 320 and 390.

## Tested and fine
- Looked at 320, 344, 390, 690 and 1440 px; dark, tinted, OLED, light tinted, glass off.
- Trends loading, failing, Retry: nothing lost, no more movement than before.
- Assisted pull-ups, bodyweight dips, pounds, "≈", very long names, typed or no equipment, hidden, custom, block and "All time".
- 150 and 200% text: no sideways scroll, names whole.
- Keyboard: row, then "?"; Escape returns focus. Accessibility tree: every part once; "?" now comes before the grey line.
- Speed, one paired run at load 22: 93 ms before, 89 ms after.
- 20 related tests pass. The new and the changed test fail on the old component, so nothing is weakened. No unneeded code or new
  console errors.

## Not tested
Real phones, Safari, a real screen reader, the native app. Reduced motion was not run; the change adds no animation. 412 px was
measured, not looked at; 360 and 440 only in the builder's pictures. "≈" only with invented values.

## Pictures for the pull request
`before`/`after` 390x844, `new-account-…` 390x844, `five-years-…` 320x568, `text-200-…` 390x844. They stay valid after the
fixes. Leave out `long-names-…` unless the repaired popup is shown too.
