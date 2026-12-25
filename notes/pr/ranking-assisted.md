**Merge #746 first.** This branch contains its commits, and those of #728 and #720. It merges without a conflict with every open pull request. Planned as {{plan:E4|E4 in the review's change list}}.

## What changed and why

On an assisted pull-up or dip, the weight you log is help, so less is better. #720 fixed that for records and the exercise's own page. The friends' ranking and the head to head still went by the largest number, so whoever needed the most help led.

- **Less help leads:** in the friends' ranking on the exercise's page and in the head to head on a friend's profile. With the same help, more reps lead.
- **Everybody's best set is the right one:** it was often an old set with a lot of help. Now it is the one with the least.
- **It says that it is help:** "20 kg help" and "8 reps". The estimated 1RM is gone there, because one worked out from help means nothing. The heading says "Least help", or "All-time best" when other lifts are compared too.
- **The bar follows:** the longer part belongs to whoever leads.
- **Somebody who needs no help any more** (0 kg logged) is first, with "No help". Before, that set was left out.
- **The exercise's page says the same:** the tile "Least help" and the Top set chart skipped a logged 0, so the page could say "20 kg × 8" right above "You, No help". Now the tile says "No help × 5" and the chart draws the 0. With the same help the tile takes the set with more reps, where it took the latest. An empty weight still stays out of both.
- **Two more places took the set with the most help:** the line "three sessions running" after a workout, and the example in the guide to splits, which told you to add weight to an assisted lift.

All other lifts keep their ranking and their figures. Records, volume, borders and badges are not touched.

## Before and after

Three sample friends, who all needed less help in December than in November.

| Friends' ranking, before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/ranking-assisted/ranking-before-390x844.png|Before at 390 pixels: Blake leads with 55 kg of help, shown as an estimated 1RM of 73.3 kg}} | {{img:/tmp/relay-review/media/ranking-assisted/ranking-after-390x844.png|After at 390 pixels: Avery leads with 20 kg help, then you with 30 kg, then Blake with 40 kg}} |

| Head to head, before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/ranking-assisted/head-to-head-before-390x844.png|Before at 390 pixels: you lead the assisted pull-up with 57 kg against 44.3 kg}} | {{img:/tmp/relay-review/media/ranking-assisted/head-to-head-after-390x844.png|After at 390 pixels: Avery leads the assisted pull-up with 20 kg help against your 30 kg}} |

20 kg × 8 on 1 November, then 10 kg × 12 and 0 kg × 5 on 10 December:

| The exercise's page, before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/ranking-assisted/tile-before-390x844.png|Before at 390 pixels: the tile says least help 20 kg × 8 and the chart has one point, while the ranking below says No help}} | {{img:/tmp/relay-review/media/ranking-assisted/tile-after-390x844.png|After at 390 pixels: the tile says No help × 5, the chart falls from 20 to 0, and the ranking says No help}} |

<details><summary>At 360 and 440 pixels, and in dark</summary>

| | Before | After |
| --- | --- | --- |
| 360 | {{img:/tmp/relay-review/media/ranking-assisted/ranking-before-360x780.png|Ranking before at 360 pixels}} | {{img:/tmp/relay-review/media/ranking-assisted/ranking-after-360x780.png|Ranking after at 360 pixels}} |
| 360 | {{img:/tmp/relay-review/media/ranking-assisted/head-to-head-before-360x780.png|Head to head before at 360 pixels}} | {{img:/tmp/relay-review/media/ranking-assisted/head-to-head-after-360x780.png|Head to head after at 360 pixels}} |
| 440 | {{img:/tmp/relay-review/media/ranking-assisted/ranking-before-440x956.png|Ranking before at 440 pixels}} | {{img:/tmp/relay-review/media/ranking-assisted/ranking-after-440x956.png|Ranking after at 440 pixels}} |
| 440 | {{img:/tmp/relay-review/media/ranking-assisted/head-to-head-before-440x956.png|Head to head before at 440 pixels}} | {{img:/tmp/relay-review/media/ranking-assisted/head-to-head-after-440x956.png|Head to head after at 440 pixels}} |
| 390, dark | {{img:/tmp/relay-review/media/ranking-assisted/ranking-before-390x844-dark.png|Ranking before in dark}} | {{img:/tmp/relay-review/media/ranking-assisted/ranking-after-390x844-dark.png|Ranking after in dark}} |
| 390, dark | {{img:/tmp/relay-review/media/ranking-assisted/head-to-head-before-390x844-dark.png|Head to head before in dark}} | {{img:/tmp/relay-review/media/ranking-assisted/head-to-head-after-390x844-dark.png|Head to head after in dark}} |

</details>

## The rules

| Case | What happens |
| --- | --- |
| Same help, different reps | More reps lead, on the tile too |
| Same help, same reps | Head to head: level. Ranking: who did it first |
| 44 lb typed and 44 lb imported | The same help |
| Machine weights evened out | The converted help counts, marked with ≈, as in records |
| Two members' own exercises differ (a band-assisted bench press on a barbell and on a machine) | Each member's own exercise says what their number is, as for their records. A lifted weight ranks above help |

**Why body weight plays no part:** records set the help against your own body weight. Between friends that would give away body weights that somebody may not share. So 20 kg of help ranks before 25 kg, whoever weighs more.

## How it was checked

- **No other lift changed:** 1,992 answers (every exercise and every pair of the 17 sample accounts, 9,666 best sets) are the same before and after.
- **Not slower:** five years of training, processor time. Ranking 52 ms before and 51 ms now, head to head 329 ms and 329 ms.
- **Old and new together:** the old web app with the new server shows the new order with its old figures. The new web app with an old server shows what it did before.
- **New tests:** six for the server and nineteen for the web. Each rule was taken out once, and its tests fail without it. One server test only pins down what the page relies on: a logged 0 has a ratio to the body weight, an empty weight has none.
- **In the running app:** the ranking, the head to head and the list that chooses lifts, at 16 widths from 320 to 440, in kilograms and pounds, with very long names, "≈" and "No help". Help shows two decimals where the estimate had one ("50.13 kg"), so in that case a long name is cut a little earlier: "Blake Tamarind" up to 344 pixels instead of 330.
- The typecheck, eslint, Prettier, Ruff and the build. In the native app the typecheck and 167 related tests.
- Home loads 141 bytes more CSS (12 compressed), and the release note.

**To try it:** log an assisted pull-up with 30 kg, and let a friend log one with 20 kg. Open the exercise's page: your friend is first, with "20 kg help".

## Risks

- Somebody who types 0 because they don't know the help is shown as "No help" and leads. An import from Strong with weight 0.0 on an assisted lift does the same. Records read a 0 the same way. An empty weight is still left out.
- Without any body weight logged, the page can't tell a typed 0 from an empty weight, so the tile and the chart still skip it, while the ranking says "No help". One check-in on Body before that session solves it.
- Home's "Up next" can still show the set with the most help from the last session. #700 and #703 rewrite the line that decides it, so it is left for after those.
- An app from before this change still names the wrong leader in the head to head until it is updated. Its ranking has the right order at once, because the server decides that.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the rule and the words are in shared files, so the native app gets the order, the leader, the bar, "20 kg help" and "8 reps" with its next build. Its exercise page then takes the right set too, and draws a logged 0, but the tile still says "Heaviest set" and "0 kg × 5". Its two headings still say "All-time est. 1RM"; the words for them are ready (`liftMeasure`), and both gaps are in `mobile/PARITY.md`. On a narrow phone, "≈ 110.3 lb help" on one line may leave little room for a long name: worth a look there.

Platforms: both (mobile gap recorded in mobile/PARITY.md)
