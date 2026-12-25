# Review joining-edits (in progress)
- merges clean with finish-says, #727, #731, #730, #712; CONFLICT in App.tsx with back-one-place
- FOUND (ran in app, 8374, live workout running): type 77.5, open link (waits), type 22.5 back, browser Back -> Training; editor hidden but still "open", session never opens, server says 2 members, no message. Cause: popstate leaves editingWorkout set; effect App.tsx:888 waits for it. Fix: in restoreNavigation, when leaving 'log' while trainJoinWaitingRef and neither unsaved nor saving -> setEditingWorkout(null).
- Toast is the only word about the wait, gone after 5 s.
- 77 web tests: 76 pass, 1 timeout under load (not-friends toast), to rerun
- mobile + web hooks drop the sync on refusal, so `unanswered` cannot block after a refusal.
- merge() in active_workouts.py: 9 repeated over partner's own correction back to the start value (8) wins (remote == base). Already so with Retry before this change.
- "same link again while waiting" -> "This code has expired. Ask for a new one." although they are in the session (server answers used codes so before "already here").
- toast at 200% text clamps to 3 lines and cuts the sentence; role=alert assertive (error) / status polite.
- sign-out mid-wait: fine. Header arrow with changes undone: session opens. plain-nolive join: 1 request, start sheet.
- trial merge with back-one-place resolved in /home/user/wt/rv-joining-m: tsc passes; 49/50, "joining is refused" fails once (#log instead of #training), rerunning
- merge with back-one-place: "joining is refused" fails for a real reason: AppHistory.back() does nothing while the link's own step back is on its way (step.follows false), so a save finishing in that moment leaves #log. Resolution saved in /tmp/relay-review/rv-joining/merge-back-one-place.patch
- plain with live workout: 1 request, session open, "Training with Hayden Heavy". Reload while saving: live workout with the partner opens.
- Stuck wait: failing test + fix verified (8/8 with, fails without): /tmp/relay-review/rv-joining/stuck-wait-fix.patch
- Partner sync, tried with a small three-way server: partner's own newer value 10 always kept; partner's own correction back to the start value (8) is overwritten by the repeated 9, same as before the change (Retry and next edit).
- Delete while waiting: session opens. "finding 4" test passes alone (timeout was load).
- after the 02:41 restart: base tests (without the fix) and mobile train tests requeued through heavy.sh (base2.log, mob.log)

# Verdict: merge after small fixes (reviewed b787428e, finished after the 02:41 restart)
**Must fix**
1. App.tsx:888-895, the wait can stay for ever. Live workout, type 77.5, open link, type 22.5 back, browser Back: Training shows, session never opens, server counts 2 members, nothing said. Fix (tested, 8/8; test fails without): in that effect, with `editingWorkout && trainTogether.session`, call `setEditingWorkout(null)` when `tab !== 'log' && !editingWorkoutSaving && !unsavedEditRef.current`; add `tab`, `editingWorkoutSaving` to the deps. Patch with test: /tmp/relay-review/rv-joining/stuck-wait-fix.patch
**Should fix**
2. App.tsx:799, only a 5 s toast says that the session waits for Save or Discard; AGENTS.md wants required instructions beside the action. Show it as a line by Save while `trainJoinWaiting`. Toasts are cut after three lines at 320 px with 200 % text (seen on another toast).
3. App.tsx:1075 catch: same link again while waiting says "This code has expired. Ask for a new one." though they are in. While waiting, answer `inviteExpired` with `showTrainJoinWaits(...)`.
4. feature/back-one-place conflicts in App.tsx in three places (navigateBack, restoreNavigation, leaveWorkoutEditor). By hand: tsc passes, 49 of 50 tests. The failure is real: `AppHistory.back()` does nothing while the link's own step back is on its way, so a save finishing then stays on #log. `back()` must go one further when `step.follows` is false. Resolution: merge-back-one-place.patch
**Optional** the "Save or discard" toast stays over the opened session after Discard; name the partner case below under Risks.
**Partner fix** newer value from the partner kept. Exception, same before this change: they put it back to the start value themselves, the repeat overwrites that.
**Not tested** "eight of ten tests fail without the fix" (queue full), slow or failing save in the browser, real iOS, full session, native app by hand, screen reader itself, the related tests of the five clean merges.
