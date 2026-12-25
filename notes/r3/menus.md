# A14 · Menus that look like one app

Branch `feature/menus-look-alike`, worktree `/home/user/wt/menus`, base for "before" `/home/user/wt/menus-base` (961aa90c). Ports 8363 (before), 8364 (after). Scripts and logs: `/tmp/relay-review/menus/`.
Contains #685, #695, #726 (with #679, #680, #698, #699, #717) and #701.

## STATUS (25 Dec, 02:20 UTC): ready for a reviewer
Head `d0c23915`, pushed. PR text: `/tmp/relay-review/pr/menus.md`. Pictures: `/tmp/relay-review/media/menus/`.

## Results
- **Tests.** 219 (`AppMachinePhotos`, `AppWorkoutRecovery`) and 243 of 244 (18 other files) pass with 60 s limits; the last one ("asks every time, from every type to every other") has 30 s written into it, times out on my branch and on the base alike, and passes in 229 s from a temporary copy. With normal limits the first two files fail in the same way on both: 183 on mine, 186 on the base; one time-out, then the tests after it.
- `tsc -b`, eslint and Prettier clean; build done on the code of d0c23915.
- **Sizes.** 390 light and dark, 360, 440, 1440, sample-edge: every item 44 px or more. 320 to 440 in steps of 10: clean for ten menu states; the sweep of the workout type list is not in the log. I used my own sweep, not `wrap-check.mjs` with the baseline.
- **320 px at 200 %.** Found and fixed: Export ran off the right edge (mine); set type and check-in stuck out before as well. The workout menu shows about two items and scrolls, as before. The exercise page's menu was not reached at that size, before or after.
- **Opened low**, 360, 390, 440, also with the rest timer: every item reachable. One early run at 360 left Body's Delete step 41 px under the tab bar; five later runs were right. Not explained.
- **Keyboard** (`k-after.log`, `q3-keys-reduced.log`, old build `q3-keys-before.log`): Escape, Back, tap outside and focus on seven menus. Not run for the exercise page and the split editor.
- **Merging.** 62 branches against my head, one at a time: no conflict. All together in one order was not tried on the final head; `merge-order.py` ran out of its time here. An earlier full run flagged #700 as "something broken"; I did not look into whether that has to do with this branch.
- No test on a real iPhone or Android phone.

## Which menus are the family
| Menu | Opens from | Family |
| --- | --- | --- |
| Exercise in a workout | ⋮ | yes |
| Workout, and its list of types | ··· | yes |
| Check-in on Body, and its Delete step | ⋮ | yes |
| Exercise in the split editor | ⋮ | yes (same class as the first) |
| Set type | the set's number | yes |
| Exercise page | ⋮ | yes |
| Add, in the exercise list | + | yes |
| Friend's profile | ··· or the friend button | yes |
| Export, in Sessions | Export | yes |
| Start | Start in the tab bar | no: three round buttons that fan out |

## Two looks compared (`looks.png`)
A: the workout menu's look (raised grey, inset rows, blue icons, one line above the red item). B: a plain card with a line between all rows. A chosen: B sinks into the page in dark, and its lines run together with the set rows behind it.

## Wider than the entry, for the reviewer
- Nine menus instead of three. The other six already looked nearly the same.
- A menu opened low now scrolls into view. Before, 3 of 8 items of the exercise menu could be reached there.
- Body's Delete and Cancel are 44 px instead of 36.
- `:root` gets the same `scroll-padding-bottom` line as `feature/finishing-touches`.
- #701 is merged in because both change the friend's menu in `sharing.css`.

## What a reviewer should attack
The scroll when a menu opens low (`menuInView.ts`), above all on iOS Safari and right after Delete on Body; the shared rules reaching a button they should not (`appMenu.css`, `pulse.css` now leaves menu items out of the workout actions rule); the friend's menu together with #701.

## Process note
I stopped my own first picture queue with `pgrep -f` and `kill` in one command. The pids were the ones my start script had printed, so nothing else was hit, but the look should have come first. I also ran a picture queue, a waiting queue and the tests side by side on a loaded machine.
