# Review: C10, a warning before an edit costs a reward

`feature/warn-before-reward-loss` at `08e83caf`, only the commits after `118d20a2` (#686). 24 Dec, 14:26 to 15:13 UTC.

## Verdict: merge after fixes (2 must-fix, both small)

The core is right. In the app: 145 to 90 kg asks, "Keep editing" leaves workout and awards identical, "Save anyway" saves once.

### Must-fix

1. **The server's second look is not from one moment** (`tracker.py:3783`, `edit_impact` in `border_impact.py:240`).
   After undoing the edit it makes about 20 separate reads. Two results, both shown with a throwaway test:
   - Another device deletes and logs again the squat/deadlift workout in between: at 3 of 20 places the list leaves out
     Pound for Pound II, which is lost. If it were the only award at stake, the edit would save without asking (from the code).
   - Another device deletes the workout itself at that moment: **500** (`ObjectDeletedError`). A plain save answers 404.

   Fix tried in a throwaway merge with #696 (merges without a conflict): right at all 20 places, 404 instead of 500, the 9 tests of
   `test_edit_impact.py` pass. It needs #696 in this branch, and a test for each case:
   ```python
   workout_id = workout.id
   db.rollback()
   loss = one_moment(db, lambda: edit_impact(db, user, missing, today))
   if loss.borders or loss.badges:
       raise awards_at_stake(loss)
   workout = load_workout(db, user.id, workout_id)  # 404 when deleted elsewhere
   return replace_workout(...)
   ```
2. **"Keep editing" can leave you not editing** (`App.tsx:1776`). Slow server: Save, then Back while it saves (allowed; the base
   then just saves). The question comes up over Training, and "Keep editing" stays on Training with no
   word. The entries survive, but only Edit on the same card shows them; Start opens the normal start menu.
   Go back to the editor there, for example `setTab('log')` (not tried). Pictures `late-back`, `late-question`, `late-kept-390x844.png`.

### Should-fix

3. **The known gap has a small honest answer.** Reproduced: 95 raised to 110 kg in a workout between two PRs takes Old Rival away.
   - How likely: rare. 0 of 40 on sample-heavy and 0 of 129 on sample-regular (+5 kg, +30 %, a heavier set added). Only Old Rival,
     Hat-trick and Record Breaker can go this way, and only from a workout older than a later PR.
   - The server already refuses it with `check_awards=true`; only `editCanCostAwards` (`editAwardLoss.ts:44`) doesn't ask it to look.
   - So: also ask when a ticked set grows or is added **and a later workout exists**. Today's workout stays as fast; an older one costs
     about 0.2 s on a five-year account. If not, the release note's "If correcting a workout would cost you…" promises too much.
4. **With `members-own-day`:** whichever goes in second must change `today = date.today()` in the check, as the builder notes.
   Not tested by me.

### Optional

5. At 150 % and 200 % text the cards spill over the edge. That is the delete question's CSS, not touched here.

## Tested and found fine

- **Keep editing, Back, Escape:** only the question closes, focus returns to Save, stored workout byte-identical. Enter opens it on "Keep editing".
- **Save anyway:** two clicks on a server answering after 2.5 s: one check and one save, revision 1 to 2, exactly the 3 listed borders gone.
- **Lost answers:** check lost: nothing saved. Save landed, answer lost: Save again closes the editor, still revision 2.
- **Offline** before Save or after the question: nothing saved, entries kept, asks again once online.
- **Another device saving meanwhile:** "Keep my version" first, then the question again, saved once.
- **Older clients and servers:** without the parameter it saves as before (its test passes); #686's server ignores it and saves once. Native app: unchanged, noted in PARITY.md.
- **Cost, sample-heavy, CPU ms** (timing lane, load about 60, compare only with each other): nothing worn, lighter plain 109, checked 315;
  worn, plain 392, checked 319; refused 611 to 781. Notes and added sets don't take the check.
- **Pre-check:** read against every award rule; I found no other miss.
- **18 sizes, 320 to 690 wide,** 11 borders light and 3 awards dark: no bad wrap, both buttons 48 high and on screen.
- **Tests:** `test_edit_impact` (9), `test_border_impact` (21), the 3 related web files (47) pass. Console: only the browser's 409 line.
- Not tested: 1440x900 myself, reduced motion, pounds, a screen reader, real phones, full suites (CI).

## Pictures for the pull request (`/tmp/relay-review/media/edit-warning/`)

1. `save-border-saved-before-360x780.png` and 2. `save-border-question-after-360x780.png`
3. `save-border-kept-open-after-390x844.png`
4. `save-badge-question-after-390x844.png`
5. `save-border-question-after-dark-390x844.png`
6. `save-border-question-after-320x568.png`
7. `/tmp/relay-review/review-edit-warning/many-light-390x844.png` (11 borders)

Don't use `save-border-saved-before-390x844.png` or `save-border-saved-after-390x844.png`: the card still says 145 kg after the save (an old fault).

Reviewer's test and server fix, not committed: `/tmp/relay-review/review-edit-warning/test_review_probe.py`, `server-fix.patch`.

## Second look (e54f1087, 24 Dec 15:52 UTC on)

- In progress. My throwaway tests on this head: list whole at all 20 places, deleted workout 404, Old Rival refused. `test_edit_impact` (12) passes.
- Browser, 390x844, server 9 s late: Save, Back, question over Training, "Keep editing": back in the editor, 90 kg and the note still there, focus on Save, server untouched, Back then asks "Discard changes?".
- Same after Back and then Social. Today's workout, a heavier set (80 to 82.5) and a ticked added set: one plain PUT each, nothing else about awards. Earlier session 95 to 97.5: checked, saved, no question; 95 to 110: asks about Old Rival.
- Join case TRIED on this head: workout running, saved workout edited 145 to 90, Save (server 9 s late), Train together invite link opened: the running workout opens; the question then comes; "Keep editing" shows the running workout. The typed 90 is gone, the stored workout is untouched (revision 1, 145 kg). Base still to compare.
