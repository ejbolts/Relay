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
