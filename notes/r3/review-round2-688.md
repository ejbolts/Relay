# Review of #688 round 2 (c22f7dec..9ac9cdaa) - independent reviewer, work in progress

Plan: (1) own lost-answer/late cases in a worktree, (2) older clients/servers, (3) migration/backup/limits, (4) the two changed tests, (5) two tabs, (6) needless questions.

## Findings (in the order found)
- F1 (merge order, should-fix): `0076_active_workout_recent_saves.py` and `/home/user/wt/reimport/backend/migrations/versions/0076_import_memory.py` both follow 0075. Whichever merges second must be renumbered (two alembic heads otherwise).
- OK: my own version of the builder's generator (2-3 devices, one tab each; plus saves that ARRIVE LATE at any moment, plus typing during a save) ran 20,000 sequences: no loss, nothing silently revived.
- OK: the two tests changed because they pinned the loss: reason is right (both dropped an undone removal without a question).
- OK (question 6): one phone, new server, 5,000 generated sequences with lost, late and unsent saves, restarts, undo: 0 questions asked, 0 faults. (With an older server a question can appear on one phone, but only after a save arrives late; accepted.)
- F2 (defensive gap on the server, should-fix, small): when the phone's list of unanswered saves is missing (cleared by another tab, storage write failed) but its own save had arrived, the server silently merges from the old base: undone squats lost, `conflict: false`. The server can see it: `recent_saves` holds this device with a revision > `change.revision` that the request does not list. Rule to add in `change_draft`/`unanswered_base`: any listed device or `save.device` whose applied save is newer than `change.revision` and is NOT listed -> conflict. One tab never triggers it. Test: backend/tests/test_review_688.py::test_forgotten_note_loses_undo (copied to /tmp/relay-review/review-688/).
- OK: >40 devices asks; hostile `unanswered` (null, 101 saves, bad base, deep, 2**40, long device) 422 or question, never 500; 20 MB base takes 0.1 s and is not stored; other account with the same device id is separate.
- small: `unanswered.base` and `saves[].draft` have no 512 kB limit like `base`/`draft` (not stored, so low).
Still planned: stop() during a save clears the list (TS test), two tabs (TS), body size growth on a weak uplink, migration up/down/up + export/restore, old client answers compared with c22f7dec.
- F3 (silent loss, also before this PR, one line): `activeWorkoutSynchronizer.ts` drain: `if (!response.conflict) this.deps.unanswered?.(null)` runs BEFORE `if (this.stopped) return`. A synchronizer stopped while its save is on its way (session ended, signed in again within 10 s) clears the list but does not store the new base; the next one treats its own save as another device's edit and an undo is dropped, status `synced`. Fix: swap the two lines. Test: src/reviewTabs.test.ts "one tab, signed out and in again" (copied to /tmp/relay-review/review-688/).
- F4 (known gap, two tabs; silent loss, also before this PR; does NOT even need a lost answer): each tab keeps its own base in memory while draft + list + stored base are shared. Tab A saves a removal, undo made offline, tab B (older base) wakes first -> looks in step -> takes the server's copy -> undo gone. Fix: at the start of each drain use the stored base when its revision is newer than the one in memory. Tests: same file, first two.
- Tried in my worktree: F3 swap + F4 re-read of the stored base (new optional dep `savedBase`) + F2 server rule: all three TS tests and the F2 server test pass, my generators, the 5 client test files and both server files stay green (diff: /tmp/relay-review/review-688/fixes.diff).
- F5 (should-fix): a save body grows on a weak uplink. 7 exercises x 4 sets, draft 8.3 kB: first save 16.6 kB, after 10 unanswered tries 108 kB (6.5x), also when nothing was typed in between (identical drafts are listed again). The save has a 10 s limit, so it needs 13 kbit/s at first and 87 kbit/s after ten tries: a phone in a bad spot may stop syncing until the signal is much better. No loss (draft stays on the phone). Fix: send drafts only when the read just before shows the server moved on, else only device+number; do not list an identical draft twice. Test: /tmp/relay-review/review-688/reviewSize.test.ts.
- OK: migration up/down/up on a copy of the sample database: other columns identical, integrity ok, `alembic check` finds nothing, one head.
- OK: older clients: 3,000 random old-style saves (stale revisions, discards, replaces, no base) against the old and the new server code: identical answers, no new field in an answer. Backups leave the live workout out on purpose (`account_backups.py` L80), so the new column never enters an export.
- F6 (not new, one phone, bad signal; no loss but "removed comes back silently"): start a workout, its FIRST save arrives but the answer is lost, discard it: at the next sync the workout is back on screen, status `synced`. `unansweredSince` only looks at the local draft's and the base's session, both null here. Test: reviewOther.test.ts "one phone: a workout discarded".
- F7 (not new, outside this diff): the same fault lives on in a partner's edits on your workout (`trainTogether.ts` PartnerWorkoutSync, own request loop, sends no numbers): partner changes reps 8->9 (arrives, answer lost), corrects back to 8 -> server keeps 9, status `synced`, nothing said. Test: same file. Own follow-up.
- **F6 CORRECTED: it IS new, a regression of this round -> MUST FIX.** The client of c22f7dec passes the same test (with an older and with the new stand-in server); 9ac9cdaa fails it. Cause: the session check added to `unansweredSince` (activeWorkoutSynchronizer.ts ~L122-129): after discarding the first unsaved workout both local and base draft are null, so the list is ignored and the device's own save is taken for another device's workout. Fix to try: accept the list when both are null.
  Size of F6: all 1,728 orders of three steps (edit/discard/nothing x ok/lost/unsent/offline) after a first save with a lost answer, one phone: discarded workout back on screen in 156 with 9ac9cdaa, 0 with c22f7dec (reviewDiscard.test.ts). My first fix (fix-discard.diff) leaves 12; looking at those now.
  Fuller fix (/tmp/relay-review/review-688/fix-discard.diff, 7 lines): check the list's session after the read, against the local, base AND server workout. Result: 0 of 1,728 come back (same as c22f7dec), 3,000 of my late-save sequences and the 5 client test files stay green.

## Verdict: MERGE AFTER FIXES
**Must fix**
1. F6: a discarded workout comes back on one phone (regression of this round). Diff and tests above; add reviewDiscard/reviewOther "one phone" as a regression test.

**Should fix, small, no blocker (all three tried together, tests green: fixes.diff)**
2. F3: swap two lines so a stopped synchronizer does not clear the list.
3. F4: two tabs: use the stored base when it is newer. No lost answer needed to lose an undo; likely only with two open tabs, or browser + installed app on Android (shared storage). Loses only an undo/correction back to the older value, never newly typed sets. Not new.
4. F2: server asks when a device's own newer applied save is not listed (covers a full storage and a cleared list).
5. F5: save body grows to 108 kB on a weak uplink.

**Smaller / elsewhere**
- F7: partner edits (`PartnerWorkoutSync`) still drop a correction after a lost answer. Not new; own follow-up.
- F1: migration 0076 clash with feature/reimport-knows-exercises; renumber the later one.
- 512 kB limit missing for `unanswered.base` / `saves[].draft`; not stored.
- A lone surrogate in any text field makes the shared validation handler answer 500; not from this change.
- The TS stand-in server leaves out the "more than 40 devices" rule; the Python test covers it.

**Not checked:** browser, native app on a device, `mobile/` tests, CI re-run by me.


# Second look (9ac9cdaa..c13d11c0), in progress
Plan: rerun my tests, refused-short-save loop, one and two devices with finish/discard/start in every order, old clients, needless questions.
- My earlier tests on c13d11c0: 1,728 discard orders on one phone: 0 come back (was 156). Forgotten save: asks now. Save body stays 16.6 kB over 14 unanswered tries (was 108 kB). >40 devices, hostile input, isolation: as before.
- Every order of add/undo/discard/finish/nothing x ok/lost/unsent/offline (reviewOrders.test.ts), one phone, 32,000 orders: 0 lost, 0 come back; 1,185 ask (c22f7dec 1,156). Two phones, 1,600 orders: back 0 (was 121), asked 381 (was 569), "lost" 101 (was 103): looking at the 29 extra questions and the 101 now.
- Two phones, one or both only logging/undoing with a bad signal: 0 questions (older version: 252 of these orders). The 101 "lost" all need: phone A never had ANY answer in this workout, B logged into it, A finishes -> the finish names no revision and replaces B's sets silently. Not new (103 before); the builder names it as a known gap.
- "A save without its earlier drafts": 1,500 sequences where another phone logs, or an old save arrives, BETWEEN the read and the save (reviewRace.test.ts): 0 faults, never more than 2 reads in one sync, so no loop and no endless question.
- One phone: 0 questions unless a discard or a finish did not get through and another workout was started. With a discard: 1,082 orders, same as before. With a finish: 103 (before 74), all need a first save that never got an answer.
- Tried to remove the needless question after "discard that did not get through, then start another" on one phone: questions drop from 27 to 6 of 1,600 orders, but 2 orders then LOSE the new workout. Not safe, so do not use it as is (fix-discard-then-start.diff, idea only). Not a blocker: same as before this PR round.
- Older apps: 300 random old-style saves, also with remembered saves of an updated phone on the account: answers identical to c22f7dec. Server test file of the builder: no failure. GitHub's four checks on c13d11c0: success.

## Verdict for c13d11c0: MERGE
All five points are solved. No must-fix.
Not new, for follow-ups, in this order:
1. Phone A never got any answer in a workout, phone B logged into it, A finishes: B's sets are gone without a question (finish without a revision). This is the one case left where the promise is broken; it should be named in the PR's risks.
2. One phone: discard that did not get through, then another workout started: a needless question. Same as before.
3. The partner's correction after a lost answer (F7).
Small: a first save that never got an answer + finish + start again on one phone asks in 29 more of 32,000 orders than before; an own save arriving more than four newer saves later asks (1 in 3,000 generated sequences, needs a request stuck for about 40 s or more).
Housekeeping: two untracked files of the builder in /home/user/wt/safe-removal/frontend/src (tmpRealServer.ts, tmpSequences.test.ts) must not be committed.
Not checked: browser, mobile/ tests, #693, the synchronizer against the real API (the TS stand-in server was used).
Note on follow-up 1: 2 of the 101 orders (add:lost, finish:lost or unsent, add:lost) asked on c22f7dec and are silent now; same cause (finish without a revision). The other 99 were silent before too.
