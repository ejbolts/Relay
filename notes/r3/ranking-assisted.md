# E4. Friends' ranking counts assisted lifts the right way

Branch `feature/ranking-assisted-lifts`, folder `/home/user/wt/ranking-assisted`, parent `feature/histories-read-once` (#728). Text: `/tmp/relay-review/pr/ranking-assisted.md`.
Scripts and logs: `/tmp/relay-review/ranking-assisted/`. Pictures: `/tmp/relay-review/media/ranking-assisted/`.

## The fault, on relay-base (8442)
`seed.py`: three friends' "Assisted Pull-up", less help in December than in November (45 to 30, 35 to 20, 55 to 40 kg).
Ranking: Blake 55 kg x 10 ("73.3 kg"), Riley 45 x 8, Avery 35 x 8. Two faults: the most help leads, and everybody is shown with the old, easier set. The head to head did the same.
Now: Avery 20 x 8, Riley 30 x 8, Blake 40 x 8.

## What decides
- **Rule:** least help, then most reps (`lift_rank` in lift_comparison.py; `liftRank` behind `leaderOf` in liftComparisonDisplay.ts). It uses `body_load` and `typed_weight` on the server, `countedWeight('help')` in the app.
- **Same help, different reps:** more reps, as in records. **Different help:** records use the body weight, the ranking doesn't: the order would give away body weights that are not shared, and "20 kg help" could stand below "25 kg help".
- **Ties:** first the earlier date, then the name, as before. 44 lb typed and imported tie.
- **Own exercises differ:** each member's own name and equipment decide, as for their records, so both viewers see the same. A lifted weight ranks above help; the bar is then one piece in the leader's colour.
- **Machine weights evened out:** help x factor, with ≈, as records do.
- **0 kg:** counts as no help and leads. An empty weight stays out. On other lifts 0 stays out, also on "Band-assisted Bench Press" with a barbell.
- **1 to 30 reps** still applies, as in records. The tile has no such limit, on any lift.

## After the review (findings 1 to 3)
- **Tile and Top set chart** (`progressChart.ts`): `hasProgressValue` lets a 0 in only with reps and a ratio; `beatsPoint` is the order (least help by `countedWeight`, then reps; equal ones: the latest, as before). `bestSetLabel`: "No help × 5".
- **The condition holds:** the server sends 0 for an empty weight only when no counted set of the session has a weight, and then it sends no ratio. Pinned in `test_record_rule.py`, with and without a body weight. Without a body weight a 0 stays skipped, so there the page and the ranking still differ.
- **Machine views:** an empty weight on one machine no longer beats real help on another, nor counts as a PR in one machine's list. The weekly point of the chart takes more reps too.

| Other place | Says the same? |
| --- | --- |
| Exercise list | Names no best set; its estimate counts a 0 as the whole body |
| Sessions on the page | Yes, "0 kg × 5"; the right column said "–" and now "0" |
| A workout in the session list, line under the sets in the logger, records | Yes already. They write "0 kg", as logged |
| Finish summary, "three sessions running" | Took the most help; fixed |
| Guide to splits, example | Took the most help and said "add weight"; assisted lifts are left out |
| Share card | Shows no weights of sets |
| Home, "Up next" | **No, still "20×8"** (tried). `sessionTemplateFromWorkout` needs `topWorkingSet(sets, loadKind(movement.exercise))`, but #700 and #703 rewrite those lines. To do after them |
| Native | Tile and chart take the right set; "Heaviest set" and "0 kg" stay, in PARITY |

## What changed
- `lift_comparison.py`: the rule, `assisted: bool = False` on `LiftBest` (additive; `estimated_1rm` stays filled). What an exercise's sets share is worked out once per exercise instead of per set; that pays for the extra column.
- `liftWeightDisplay.ts`, `liftComparisonDisplay.ts`, `liftRanking.ts`: words, leader, bar, labels. New: `liftMeasure`, `liftBestLabel`. No export renamed or removed.
- `LiftComparison.tsx` now uses these files; its copies are gone. I kept the names `estimate` and `bestSet` there so that the lines #706, #736 and #737 change nearby stay as they were. `orderLiftsForPicker` and `toggleLiftSelection` still have a twin in the web file (not needed here).
- `liftComparison.css`: "help" under the weight, one rule. Also `types.ts`, both release notes, TECHNICAL-REFERENCE, PARITY (a new line below "Assisted lifts").

## Checks
| What | Result |
| --- | --- |
| `answers.py` + `same.py`, parent against branch, 17 accounts | 1,992 answers, 9,666 bests, the same apart from the new field |
| `answers.py time sample-heavy`, timing lane, 3 turns each | ranking 52 to 51 ms, head to head 329 to 329 ms. My first version was 3 to 8% slower, so I changed it |
| `test_lift_comparison.py` | 17 pass. Without the fix: 4 of the 5 new ones fail, and 2 older ones for the new field. The fifth guards ties |
| `test_conditional_sharing.py` | 4 pass |
| Web tests of the four files | 34 pass, 9 of them new; with the rule taken out of `liftComparisonDisplay.ts` 4 fail |
| Mobile typecheck; exerciseInfo and profileStats tests | pass; 24 pass. No mobile test changed |
| tsc, eslint, prettier, ruff, build | pass |
| Old web + new server, new web + old server (`mix-*`) | both work; new order with old figures; as before with the old server |
| Browser at 360, 390 (also dark), 440, 320x568, 690x829, 1440x900 | no console errors |
| 16 widths 320 to 440, kg and lb, long names, ≈, no help | "50.13 kg" is a digit wider than "70.2 kg", so "Blake Tamarind" is cut up to 344 instead of 330. #721 gives names two lines |
| Bytes | index.css +141 (12 compressed), the release note in index.js, LiftComparison.js +963 (loaded on demand) |
| `merge-order.py --only none --pairs` with 78 branches | one conflict: `progressChart.ts` with #746 (same-day-order), whose sort stands right below my filter. Keep my `.filter` line and their comment and `.sort`: tsc 0, 108 tests pass so. #736 conflicted too; I moved an import |
| After the review: web tests of 18 files | 257 pass, exit 0; with each rule taken out, 7 fail; with the ratio not looked at, 3 fail |
| Server: lift comparison, record rule, conditional sharing | 54 pass, exit 0. With `-weight` instead of `-typed_weight(weight)` the pounds test now fails |
| Mobile typecheck; training, exercises, guides, finish and profile tests | 0; 167 pass, exit 0; no expected value changed |
| Merged with #741, #701, #737, #721, same-day-order and #742 | tsc, the 34 web and 17 server tests pass. Not built or looked at |

With sample-edge as a friend there are 404s in the console: that account's pictures are missing on purpose, and the old web app shows them too.

## For the reviewer: what to attack
- `Exercise.name.icontains("assisted")` in the query only lets 0 kg sets in; Python then decides with `body_load`.
- The word rule is #720's: "assisted" as a whole word, not on free weights.
- A typed 0 that means "I don't know", or a Strong import with 0.0. Records have the same weakness.
- Old native and web builds: leader of the head to head is wrong until they update; the ranking's order is right at once.

## Not checked
- The native app on a device or simulator. Its row shows "≈ 110.3 lb help" on one line; at 320 to 360 wide that may squeeze a long name.
- I did not run the wrap-check tool; the widths above come from my own script (`show.mjs`), with pictures looked at for 320, 360 and 390.
