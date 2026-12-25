# Recheck of A5, head b6fd10dc (started 10:30 UTC)
- 10:31 Point 2: with every write delayed 3 s, finishing needs two sync round trips before the workout is handed over, so the summary opens
  about 5.8 s after Finish (measured once: Finish 1076, Back 1576, Home 1919, SUMMARY 6876, answer 9984 ms). The builder looked about 5 s after
  Finish: too early, not lost. 24 runs under way: /tmp/relay-review/review-back-one-place/re/f-*.txt
- Tests: appHistory + AppBackNavigation 62 pass at b6fd10dc; listener as a plain effect turns 1 red (named reload test).
- Script note: my first rounds pressed the wrong button ("Finish anyway" vs "Finish workout"), nothing was finished in them; not evidence.
- 10:36 stopped my third browser (limit is two); base (develop, 8581) runs after the branch.
- 10:40 finish.mjs now starts every run from a copy of a saved draft with a fresh session id, so repeats work. First runs: Back during the sync
  goes Home; the summary opens by itself when the workout is handed over (1 s delay: ~1.9 s after Finish; 3 s: ~5.9 s; 6 s: ~11.9 s).
- 10:43 mutants: listener plain effect 1 red; "stay" adding the entry again 10 red; showExercise left open 1 red. (62 green as it is)
- 10:43 toolbar Back, 12 runs on 8580 (1/3/6 s; 0.1 s after Finish, during, just before hand-over, at the answer): 9 of 9 Backs before the summary
  -> Home, then the summary by itself; 3 of 3 at the answer -> Back closes the open summary (deliberate). 12 of 12 saved once, or still waiting in the queue with 1 POST.
- 10:45 all 5 mutants red (listener 1, stay 10, exercise 1, popup leftFor 1, late step 2).
- app's own way back (minimise) during the sync: 3 of 3 -> Home, summary by itself, saved once.
- Back at the very moment the summary opens closes it (visible ~0.5 s): same on develop (8581 round 1).
- 10:47 POINT 2 on 8580 (head b6fd10dc), delays 1/3/6 s, 34 finishes that went through: Back before the summary 18 (9 toolbar, 5 minimise, 4 swipes that did nothing while the sheet was up): summary by itself 18/18.
  Back when or after it opened 16: Back closes it, as on develop. Saved once 32, still in the queue with one POST under way 2 (6 s), twice 0, lost 0. Two more runs never finished ("Can't finish yet", empty workout): not evidence.
- Point 4: develop (8581) with the weekly review opened by itself, no touch: first Back leaves the app (nt-8581-0.png). Same as the branch in my first review.
- 10:49 Point 1: boot2 three ways right on 8580 (reload with popup / Edit Home open: the app hears its first step; no offset). Toolbar twice: menu_tab, settings, live_menu right; profile_popup script error (no "QR code" button found). late: step 1.5 s and 2.6 s late stay on Social, then Home, then leaves.
- Point 3, split editor with typed text, two toolbar presses: develop leaves the app at 100 and 300 ms, text gone; branch 100/300/700 ms stays with the text (3 of 3), Edit Home changed 3 of 3 stays.
- "past" case ERR (button not found) in my dbl script on heavy: not tested there.
- PR "All 60 end in the right place": head4/390.txt 59 ok + 1 that needs a fresh server, ok in 390b.txt line 3. True.
- 10:52 Point 3: develop loses the split's text at 100, 300 and 700 ms (3 of 3), Edit Home changed leaves at 100 and 300 ms; branch 0 of 6. Live workout: branch at 90 ms leaves the app; the draft and the typed 37 kg are there after opening again.
- Point 5: splitlost "Settings tapped, message, Back" right (Back asks, Keep keeps 4 sets, Discard ends on Settings). Join answer with the question open: edit stays, message shows, Keep keeps the text; Discard joins (members 2). Edit Home changed: question and the train dialog both, nothing lost.
- OPEN: a train link opened with Notifications open: popup closes, no join asked (2 of 2, 8580). With the calendar popup it was asked. Develop: asked only later. Being looked at.
- 10:56 Point 2 before/after: develop (8581, sample-devon) shows the summary as late: 3 s delay 5.8 s after Finish, 1 s 1.9 s; branch 5.8-5.9 s and 1.9 s. Cause: the finish first syncs the live workout twice
  (activeWorkoutSynchronizer.ts:274 finishFields -> sync) and only then hands it over (App.tsx:1957-1965). Not lost. Leaving the app before the hand-over (Back twice): opened again, summary shown, saved once (branch 2 of 2, develop 1 of 1).
- Point 3 total: branch split 90/100/150/200/250/300/700 ms and Edit Home 100/300/700 ms: 10 of 10 stay. Develop: split 3 of 3 left, text gone; Edit Home left. Live workout (branch 90, 250 ms; develop 150 ms) leaves, typed weight kept.
- Point 4: branch (sample-jules, weekly review on screen, nt-8580-0.png) and develop both leave on the first untouched Back.
- FINDING, older than A5: #train= or #friend= link opened while Notifications is open on Home: popup closes, link is lost. Branch: only Notifications (calendar popup works). Develop: both lost.
  Cause: the popup closes at once and its address goes over the link's before hashchange reads it; App.tsx:1838-1847 takes the invite only over an editor. Tried: capture both invites first in restoreNavigation:
  /tmp/relay-review/review-back-one-place/link-over-popup.patch; 8582 with it: 8 of 8 right; 78 of 78 tests (appHistory, AppBackNavigation, AppJoinDuringEdit). No test for it yet.
- Point 6: Profile, Settings, Appearance, Notifications, Account & privacy at 360x780 light, 440x956 dark, 360x780 dark 200 %, 320x640 130 %: no cut title, no sideways scroll, arrow back to Settings; "Account & privacy" two lines at 200 %.
- Not checked: past workout with quick presses (script did not find Edit), exercise page and split header at these sizes, 2.5 KB, phones, Safari, combined build at this head.
- Servers, Xvfb stopped by pid; worktree removed. Nothing committed.
