# Review of A3, bigger set rows (`feature/bigger-set-rows`, aa2ce80d)

**Verdict: merge after fixes.** Clearly better than develop; two small must-fixes.
Evidence: `/tmp/relay-review/review-set-rows/` (`shots/`, sheets `s1` to `s13.png`, scripts).

## Must-fix
1. **In a superset, a double tap logs sets nobody lifted.** The tick scrolls to the partner, so the second tap lands on another control.
   Second tap 250 ms after the tick showed: 6 of 10 ended wrong, all false logs, once the partner's whole exercise (3 sets). Develop: 5 of 10
   wrong, 3 of them only an untick. The guard compares the set (`setTickGuard.ts:17`), per card; it should compare the **place** (24 px,
   500 ms) for the whole list. Tried in my copy: **0 of 10 wrong**, +16 lines: `place-guard.patch`. It still needs tests: rewrite
   `setTickGuard.test.ts`. One expectation in `AppWorkoutControls.test.tsx` changes on purpose: a tick within 500 ms after an untick is
   ignored too. Repeat with `n-super2.mjs`.
2. **The keyboard focus ring on the tick is cut off** (regression, `s11.png`): only two vertical lines are left. Draw it on
   `.row-complete-button::before`, or use a negative `outline-offset`.

## Should-fix
3. 200% text, open set: Delete runs off the card, by 102 px at 360 and 22 px at 440 (develop 217 and 137). The builder's report says nothing
   does. Let `.set-editor-tools` wrap and give the extras `minmax(0, 1fr)`. 150% fits from 360 px.
4. "at 83.3 kg BW" is gone for weighted sets (only Workout details shows it). Suggest "Heaviest 82.5 kg · 0.99× BW (83.3 kg)".
5. The plates tip says "beside the exercise" (`tipDefinitions.ts:52`); the button is now above the sets. Use words that fit both apps.
6. Pull request text: "Ticking no longer moves the rows below" holds for folded sets. An open set still folds (122 px, develop 98).

## Optional
- 14 px back: let the last rest line be 30 px and reach down over the "Heaviest" line, which takes no taps.
- Three taps 270 ms apart still untick; an ignored tap could restart the 500 ms.
- Plates cannot be reached on a folded card any more (one extra tap).

## Answers
1. **Better?** Yes. Done and to-do differ at a glance in all five looks. A four-set card is 69 px taller at 390 and 42 px at 360, where the
   last tick sits only about 5 px lower. Worth it.
2. **Removed?** No control: 182 before and after, with every kind of set. Information: point 4. Old workouts edit fine. View-only and
   partner screens use their own components.
3. **Guard:** three sets ticked 180 ms apart all count, also when events arrive 3 s late. Keys and scripted clicks are never held back; a pen
   counts as a finger. A deliberate untick within 500 ms is lost; acceptable. Superset: point 1.
4. **Moves:** 0 px for first tick, record badge, rest timer and last set (develop up to 25). A superset scrolls on purpose, as before.
5. **Steps:** right for 80, 101.25, 1, 0 and unrounded weights, kg and lb; saved like typing; stepping back gives the exact weight. None when
   a set opens empty. Assisted exercises store positive numbers, so + means more help.
6. **Badge:** simulated taps aimed at the weight open the badge in 7 to 17% (develop 25 to 33%). Taps on the badge miss in 11 to 27%
   (develop 2 to 12%), mostly hitting nothing. A good trade.
7. **Access:** to-do weights have 4.5 to 9.6:1 contrast (develop 4.0 to 8.6). Done is clear without colour. Order and names are right.
   Exceptions: points 2 and 3.
8. **Speed: not slower.** Timing lane, load 20 to 35; the 4 to 18% did not come back. Ranges are wide, so do not claim "faster" either.

   | Median | Develop | A3 |
   | --- | --- | --- |
   | Tick until shown, 6 passes | 434 ms (312-523) | 448 ms (288-620) |
   | Tick until it answers | 466 ms | 462 ms |
   | Add a set until shown | 446 ms | 313 ms |
   | Browser CPU, tick / add a set | 1590 / 1725 ms | 1590 / 1715 ms |
9. **Merge:** no conflict with #684, #685, #687, #688 or #689. All together build, look and work right.
10. **Tests:** not weakened. 55 tests in 7 files pass. The place guard is the simpler rule.

## Also fine
320 px: "101.25 kg" and "100" overlapped on develop and no longer do. No sideways scroll, no new console errors.

## Not tested
Real phones (iOS may time taps differently), VoiceOver, TalkBack, live Train together (code read only), `AppWorkoutRecovery` tests, full suites.

## Pictures for the pull request (8)
`media/set-rows/workout-logger-…`: `three-sets-one-thumb-after-360x780.gif`, `sets-before-360x780`, `sets-after-360x780`,
`open-set-before-360x780`, `open-set-after-360x780`, `sets-after-dark-390x844`. My `shots/`: `overlap-8331-sample-regular.png` (before) and
`overlap-8332-sample-regular.png` (after), 320 px. Retake "after" pictures if point 4 changes the line.
