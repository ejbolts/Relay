## STATUS (24 Dec, 22:21 UTC): paused for the usage window. All edits are pushed (`136b6a96`), some checks are left
Branch `feature/finishing-touches`, folder `/home/user/wt/finishing-touches`, on develop `6b2d36a1`. No pull request opened. PR text (pictures and "How it was checked" still missing): `/tmp/relay-review/pr/finishing-touches.md`. Servers 8389 and 8390 are stopped.

**Done**
- All nine edits, release bullet, PARITY bullet. tsc, eslint and Prettier clean.
- 62 related frontend test files, run before the last two CSS commits: all pass except 7 tests that wait 1 s for the lazily loaded emoji picker. One of them also fails in the A18 folder, which has none of these changes (machine load 55 to 65).
- Mobile: typecheck clean, 52 Jest tests related to the settings search and the guides pass.
- Tab-bar focus, 45 Tab stops at 390x844: base 7 stops under the bar on Home, 4 on Social, 4 on Body; now 0 on each. Training was 0 on the base and was not repeated.
- Focus after a popup from an exercise's menu, keyboard only (Swap, Group as superset, Reorder, note, then Escape): base nowhere (body) in all four, now on that exercise's menu in all four.
- Message after "Wear border": seen in the running app, light (sample-regular) and dark (sample-edge). When several are worn or pinned in one go, the last one's message shows. "Badge pinned to your profile" is covered by the unit test, not yet seen in the app.
- Popups at 320x844, 200 %: titles and labels no longer cut or under the x in weigh-in, new goal, measurements, delete measurements, edit split, react and import review.

**Found and fixed today**
- The browser limits a dialog to "100% - 6px - 2em", so with 200 % text it lost a fifth of the phone's width. `popupDialog.css` now caps that, and so do the header of a full-screen popup and its Save button (`pulse.css`), and the base popup width (`styles.css`). The last one is not in the build that was checked.

**Left**
1. New build, then `bash q3.sh` (build, both servers, popups at four sizes, dark and other-size pictures).
2. Popups at 390x844, 100 %: all eight have the same measurements as on the base (title, buttons, header, footer). Repeat once on the new build, because of the `styles.css` line.
3. "New goal" still scrolls sideways at 200 % (377 in 254 px; its own Lose / Gain content, not the shared rule): report it, unless it is a line. Notifications was not measured after the fix (the Weekly review popup opened over it).
4. At 200 % the "Edit split" title stands close to the back button: measure.
5. See the "Badge pinned" message in the app (a queue whose last item is a badge); wrap check of touched screens; console errors.
6. Related frontend tests for popups once more, `merge.sh`, final report, stop servers by pid.

**Next command:** `cd /tmp/relay-review/finishing && bash q3.sh > q3.log 2>&1` (in the background, about 25 minutes)
