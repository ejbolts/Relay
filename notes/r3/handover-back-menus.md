# A4 back-menus, paused 23 Dec 22:15 UTC. Branch feature/back-closes-menus, /home/user/wt/back-menus, head e7e5d827, tree clean, not pushed.
DONE: code, tests, release note. Build, tsc, eslint, prettier passed (eslint/tsc not rerun apart from the build after e7e5d827).
DONE: mine, every menu by Back/Escape/tap outside: all ok at 390x844; workout menus also 360x780, 440x956 dark, 1440x900, sample-edge, sample-heavy dark. Layered, double Back and simulated swipe cases ok (mine-again.txt, mine-swipes.txt, mine-body.txt). Base results: base-live.txt, base-rest.txt, base-again.txt. All in /tmp/relay-review/back-menus/.
DONE: media in /tmp/relay-review/media/back-menus/ (9 or more PNG, 2 GIF, looked at). Base pictures used sample-regular only, so the sample-heavy mix-up does not touch them.
OPEN, tests (vt3.txt, 785 passed, 2 FAILED, neither explained yet):
 - SharedWorkoutHistory "puts reaction and comment buttons on each profile workout": reaction picker not found within waitFor. I changed SharedProfiles.tsx, so this may be MINE. Load is only a guess.
 - AppExerciseSwap "asks every time, from every type to every other": hit its own 30 s limit at load ~45. Load is likely, not shown.
OPEN, wrap check of logger (wrap/wrap.md): 2 new, 1 at more widths, 2 fixed. No CSS changed, so probably data or date, but NOT compared with base on the same day; crops not looked at.
NOT DONE: bench.mjs --only workout base vs mine through lock.py; final report r3/back-menus.md with PR text (Platforms: web).
NEXT: run the two failing tests alone on mine, then on base 6b2d36a1; run wrap-check logger on base 8286; then bench; then the report.
DISTRUST: the first Android swipe results in mine-again.txt (before e7e5d827); before-swipe runs on base carry an open menu from one case to the next; real phones never tested.
KNOWN LIMITS: a menu opened first thing after launch, then Back, still leaves the app (needs A5). Back within ms of choosing a menu item is used up by the closing menu.
Servers 8285/8286 stopped; start again with tools/serve.sh.
