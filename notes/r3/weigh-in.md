# C13 Check-ins that notice typing slips and reached goals: builder's report (24 Dec)

Branch `feature/weigh-in-check`, on `origin/develop` 6b2d36a1, pushed. No pull request opened.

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
| `npm run build` (with `tsc -b`), eslint, prettier on changed files | pass |
| `weighInCheck` (17), `WeighInQuestion` (10, new, Home and Body mounted) | pass |
| 28 related files, 241 tests, machine load 40 | 238 passed; 3 in `AppLaunchPrompts` failed there (one is its 5 s limit), all 4 pass when run alone |
| 12 mutations of the rules | each caught |
| Rule run over the 2,498 check-ins of the sample accounts | 0 questions; made-up slips asked: pounds and lost point 100%, first digits swapped 99%, first digit one off 99% |
| `merge-tree` with C11 (#679), B1 (#699), A6 (#698), A1, A19 and every other open review branch | no conflict |
@@DRIVEN@@

## Pictures (`media/weigh-in/`, 360x780, 390x844, 440x956)
1. `body-home-slip-before-` / `-after-`: 38.1 kg on Home. Best pair.
2. `body-home-goal-before-` / `-after-`: the toast.
3. `body-body-slip-before-` / `-after-`: the same on Body.
4. `body-home-pounds-after-`, `body-edit-slip-after-`, `body-body-goal-after-`.
