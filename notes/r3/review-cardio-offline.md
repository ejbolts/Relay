# Review of A10 "Cardio without signal" (`a54af907`)

**Verdict: merge after fixes.** One must-fix, outside the queue: a badge people already hold is taken away. The queue held in every case: one session, all its numbers.

## Must-fix
**1. An earned badge disappears at the next deploy.** `backend/app/tracker.py`, `sync_workout_cardio_sessions`, "One set needs no average". The session's distance is no longer rounded to two decimals, and awards read that number. Old sessions change too: the server works them all out again when it starts with new code.
- Seen: on develop a run of 21.0975 km (the official half marathon) counts as 21.1 and earns **First Half Marathon**; I pinned it. The A10 server started on a copy of that data: badge gone, pin gone. Likewise 4.9975 km no longer earns **First 5 km**.
- AGENTS.md: earned badges are kept (badges shipped in 1.4.0).
- Smallest fix: drop `session.distance_km = only.distance_km` (the rest can stay exact), give the new test's 18.255 km two decimals, as the form takes, and test 21.0975 km.

## Should-fix
**2. A confirmed session can still vanish from the phone.** The server has it once, but whoever misses it logs it again. Develop does the same; the PR text calls the fault fixed.
- **App opened while a session waits, lists slow:** it is sent at once, then the phone's older copies replace it. Home and the week missed it for the 20 s I watched (lists held back 15 s, busy machine). `App.tsx`, opening effect: `setWorkouts(saved.workouts)` skips `keepConfirmedSaves`, and `cachedDashboard` is not marked as a saved copy.
- **Answer arrives, signal goes, app closed and opened without signal:** queue empty, week 67 to 20 min, until the signal is back. `confirmedSavesRef` lives in memory only. A small stored note until the server lists it would solve both.

**3. No test guards the App.tsx part.** `keepConfirmedSaves` is tested alone. No App test was changed, so all would pass without its call, on the very lines that conflict with #699.

**4. Watts, METs and climb leave the row after the answer** until cardio is read again: the saved workout has no `cardio_metrics`. Copy them from `queued.finished` in `completeWorkoutSave`.

## Optional
- At 200% text and 320 px the (shared) toast shows only "Share card".
- Also on develop: with slow lists, a deleted session comes back until the server answers.

## `keepConfirmedSaves`
Right within one visit: nothing hidden, doubled or dropped, and the higher revision wins. Tried with late lists after a lost answer and after an edit.

## Merging ("keep both" is not enough)
Tried in a scratch copy.
- **#699, App.tsx:** one `show()` must hold the `setSavedPreviews` line, `madeFromAnswer` and `markHomeReads('shown', 'dashboard')`. For workouts: A10's `keepConfirmedSaves` with #699's `markHomeReads`. #699 also drops the `refreshedRef` guard on the opening copies, so fault 2 gets more room: fix it first.
- **`popups-wait-for-home`, App.tsx:** keep the `cardioShare` line and take their `turn === 'rest-alerts'` line. Its turn rule waits for any open overlay (read, not run).
- **#698, CardioScreen.tsx:** take its `{problem}`, but put `ref={errorRef}` on the `<p>` inside it, or the jump to the message is lost silently.
- **#698, no conflict shown:** its test "offers no Retry beside a session that could not be saved" uses `api.createCardio`, which A10 removes. Both type check and test fail; it must use `onSaveSession`. Nothing else failed there.

## Tested and fine (390x844; also 360 dark, 440)
- No signal, closed, opened, back; lost answer with two taps; two tabs.
- 503 and 500 retried; 422 reviewed and finished with every number, date and a 1,500-character note; 409 shows the card.
- Sign out asks; another account sees and sends nothing; the owner's then arrives once.
- Storage full: message in view, form kept, saved later. Delete and Undo. Records and distance badges after sending.
- Field errors and toast at 320 to 440 in steps of 10 (toast at four widths): nothing cut. Wrap tool on Home (edge, regular): nothing from this change.
- 61 web tests and the backend file pass.

**Not tested:** real phones, pounds, keyboard, an older web release, the wrap tool on cardio and sessions (ran out of time).

**Pictures** (`/tmp/relay-review/review-cardio-offline/shots/`): `s2-hidden-8431`, `s9-race`, `s7-refused-home`, `s4-full`, `w1-errors-390-100`.

---

# Second look (6b71cb4d) - finished 22:54 UTC

Read of 5ddcb912/116d056a and both merges:
- P1 (badge rounding): FIXED in code (one-set branch gone); to confirm with half.py.
- P6 merges: resolved as I described (one show(), errorRef in problem, test uses onSaveSession).
- P1 CONFIRMED FIXED running: half.py, 21.0975 km counts 21.1 and earns First Half Marathon on base and on the branch. Account switch: AppContent is keyed by account (TipsProvider key), so confirmed saves in memory cannot pass to another account.
- P2a (app opened while it waits, lists 15 s late): FIXED running (s9: 2 cardio on Home from +1.2 s to the end; list has it).
- P2b (answer, signal gone, closed, reopened offline): FIXED running (s2: week stays 67 min, card stays, server 1).
- P3 (App test for the wiring): FIXED, AppConfirmedSaves.test.tsx (323 lines) + confirmedSaves.test.ts.
- P4 (watts/METs/climb leave the row): fixed in code (withSentCardioMetrics/keepSentCardioMetrics).
- P5 optional: duplicate `if logged_metrics` line - see below; deleted workout back with slow lists: open, said openly in the PR text (as on develop).
- P5 duplicate line: FIXED (one left in tracker.py).
- Pictures (8): all match their captions; sample data only; before = "Failed to fetch", after = toast + 70 min/2 sessions + zone 47/150; no-minutes pair right.
- NOTE: at 22:41 the branch moved to 5047aa21: not only the release note (24495217) but a merge of feature/body-history-colors (43 files). My runs are on 6b71cb4d (own worktree /home/user/wt/rv-cardio-2nd, port 8433; dist built from 6b71cb4d).
- s3 lost answer + closed + opened + lists slow: server 1, week 67 min throughout, one card. PASS.
- s5 (so far) sign out while waiting: asks; other account sees 20 min/1 session, "1 held", server list of the other has only its own. PASS.
- s5 complete: owner back, sent once with watts 183, two POST 201 total (one per account). PASS. s4: two tabs, each once; storage full = clear message in view, form kept, then saved once. PASS.
- Merge 5047aa21 (body history): only two keep-both conflicts in App.tsx (imports, the opening Promise.all). Resolution right by reading; not run by me.
- Own test s12 (6b71cb4d, port 8433; log /tmp/relay-review/review-cardio-offline/r2-s12.log):
  - B two sessions wait, only the first gets through, app closed and opened offline: both shown once, 92 min, Home 3 cardio; back online: server each once. PASS.
  - C device note is encrypted (no readable text); note damaged + opened offline: app opens, the session is missing until signal returns, then there once. No errors. PASS (safe).
  - A five stored entries, four damaged, the good one without any new field: app opens, one session sent once, no errors; queue text cut off = new save still stored and sent. PASS.
  - D/F first run: my script did not press the second Discard, and the retry was too quick; repeating.
  - D refused, Discard, "Discard workout": gone, also after closing and opening; server never had it. PASS.
  - F answer lost, lists already have it, then confirmed, cut, opened offline: counted once everywhere (Home 2 cardio, week 67). PASS.
  - G sign out: the device note is gone. PASS.
- s10b: delete right after saving, Undo works; with slow lists the deleted card shows again (over 26 s here) while the server has 1. Open, as on develop, said in the PR text.

**Verdict: merge after small fixes (PR text only).**
1. "Home offers **Review**" -> "Home offers **Review workout**" (the button's real name).
2. The branch is now 5047aa21, not 6b71cb4d: it also merged feature/body-history-colors. Only read by me (two keep-both conflicts in App.tsx, right). frontend/dist there is still the 21:31 build. Run the related tests and one offline save on that head before merging.

Not tested: real phones, native app, an older web release, edit right after a save in the running app (unit test only), a strength workout through the new path in the running app, the 92-award comparison (I repeated only the half marathon).
