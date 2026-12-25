# Review of A5 (feature/back-one-place, b52b2633) — running notes

Own diff = `git diff <merge of #685 #702 #735> HEAD` (27 files). Servers: 8530 combined with A5, 8531 before A5, 8532 branch alone.

## Findings (as found)
1. MUST-FIX (07:45): the step back made at start-up is missed. Reload with a popup open on Home (or in Edit Home): `show` runs in a
   layout effect and calls `history.go(-1)`; the `popstate` listener is added in a passive effect, later. The app then thinks it is at
   index 1 while the browser is at 0. Next Edit Home + Cancel leaves the app. Script edit1.mjs. (details below)

   Confirmed (07:35). Order seen on 8530: `replaceState 1,dashboard,left0` 794 ms, `go -1` 822, `POP 0` 920, `LISTEN popstate` 992. In 8 of 9 reloads
   the popstate came before the listener. Results: "Edit Home, reload, Social, Home" -> OUT of the app (left to the page before it);
   "popup, reload, Edit Home, Cancel" -> OUT of the app; also after an update from today's release with Home at index 2
   (Home > Profile > Home): `go -2` at start is missed too, entries then numbered 3 over a browser index of 1.
   Fix tried in /home/user/wt/rv-back-one-place (8533): `useLayoutEffect` instead of `useEffect` for the popstate listener (App.tsx "The app
   restores each screen's scroll itself"): all these cases right. Evidence: b30.txt, up-8530.txt, boot2.mjs, update.mjs in
   /tmp/relay-review/review-back-one-place/.

2. (07:36) The browser's REAL Back button (toolbar click in a headed Chromium, no key press or script gesture between): after a Back that only closed
   something (`stay` pushes an entry without a tap), Chromium skips all of the app's entries on the next Back and leaves the app.
   8533: `menu_tab`: Training > Filter by machine > BACK closes it > BACK LEFT THE APP (should be Home). `past_changed`, `split_changed`,
   `edit_changed`: BACK asks > BACK LEFT THE APP. The builder used Alt+Left (a key press counts as a tap), so did not see it.
   toolbar.mjs, tool-8533.txt; old build in tool-8531.txt.
3. Fine so far: walker on the repaired build 8533 (seeds 11-13, 21-24, ~560 steps, 4 accounts, two at CPU/4): no wrong screen, no lost text.
4. (07:44) Suggested patch for 1 and 2: /tmp/relay-review/review-back-one-place/suggested.patch (worktree /home/user/wt/rv-back-one-place, not committed).
   2 = `stay` after a Back goes forward to the entry that was left instead of adding it again. Existing tests: 76 of 80 pass; the 4 others wait for
   one popstate less than there now is (AppBackNavigation "asks before...", "closes the sheet...", appHistory "a Back or Forward that is refused" x2).
   Old build (8531) has the same skip (live menu: Back, Back leaves the app), so 2 is no regression, but the PR's promise is not kept there.
5. Fine: arrow twice, arrow+tab, three tabs at CPU/6 (slow.mjs 8530); focus + scroll after Back for settings, exercise list, friend, Home
   (focus-8533.txt); sign out and in as another account (sign-8533.txt: Back 1 = the first account's Settings place, shown with own data);
   late save while elsewhere; links over an unsaved editor / Edit Home ask first (wk1.txt), better than the old build.
6. (07:56) MUST-FIX 1, tried: the listener as `useLayoutEffect`, moved above the layout effect that shows the tab. New test in AppBackNavigation
   ("hears the step back it takes itself when the app is reloaded with a popup open") red on the branch, green with it: must-fix.patch (made on the
   combined build; App.tsx context differs on the branch). fix2-real-back.patch = finding 2 (tests need two more waits).
7. Mutants (tests real?): `asked` rule, stay-before-closing, thenBack are each caught. Not caught: popup entry's own `leftFor` when it is added;
   `showExercise(null, false)` on Back from an exercise (App.tsx).
8. Popup that opens by itself (weekly review, 8532, no touch at all): real Back leaves the app (nt-sheet2.png). The PR table and the release
   note say "closes the popup". Chromium's rule; cannot be fixed with entries. Say it under Risks.
9. 200 % text at 360: settings title "Data & c..." and the page's own heading is now hidden (big.png). Optional.
10. Installed app (navigator.standalone, app as first entry, touch swipes): right, Back on Home at the first entry stays (nothing to leave), stand.mjs.
11. Walker totals: 8530 (as it is) 536 steps, app off by one entry 3 times, each after a reload with a popup / Edit Home open. With fix 1 (8533, 8535, 8536):
    1,094 steps, never. Checked per step: address, history entry and screen agree, tab bar there, no console error (404 left out), typed text not gone without a question.
12. Branch alone (8532): "Edit Home, reload, Social, Home" leaves the app too. Real Back on 8530: tool-8530.txt.
13. Step delayed on purpose: 1.5 s fine; 2.6 s: after Exercise > Social the person is put back on Training; never taken: one extra Back (late.mjs). Optional.
## Verdict (08:00): merge after fixes. Must: 1 (App.tsx:1857 on the branch) with its test, PR text rows. Should: 2. Optional: 7, 9, 13.
Servers and Xvfb stopped, worktree rv-back-one-place removed; patches kept in /tmp/relay-review/review-back-one-place/.
