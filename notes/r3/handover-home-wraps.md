# A8 home-wraps, paused (branch feature/home-text-in-one-piece, /home/user/wt/home-wraps, head 7b6b3241, base 6b2d36a1; not pushed)
DONE: all code for groups 1-4 (one commit each), release bullet, PARITY line. tsc ok and `npm run build` ok at a9b1f491; the WIP commit after it changes two test files only.
DONE: 20 related test files: 223 passed; the 10 failures were 2 raw-markup checks (fixed in WIP, 40 pass) and 8 PopupDialog ones from my warm-up config (8 pass with the project's config). AppSplitSkip passed.
DONE: merge-tree clean against all 16 other local feature branches. Looked at: Home at full/half/third width, block dialog, reaction title, comments scroll (390, Social), session closing (390).
NOT DONE: remaining related tests (27 files: list in the t4 command, rerun with the project's config, --testTimeout=60000 --maxWorkers=1), eslint after the last edits, final tsc.
NOT DONE: wrapping check for home, sessions, feed and for sample-edge/heavy; the matching run on the base; legend on edge 370-466, heavy 393+, Home calendar, profiles, feed.
NOT DONE: 200% text and dark after the last CSS edits, 1440, 690, other sizes and accounts; media (media.mjs, before/after) and the comments GIF; final report r3/home-wraps.md.
NEXT: fold WIP 7b6b3241 into db3115ca (recommit.py shows how), `bash serve2.sh` (serves the built branch on 8282) and serve.sh 8281 /home/user/relay-base, then `wrapall.sh 8282:after 8281:before`, compare with cmp.py, then tests, media, report.
Helpers are in /tmp/relay-review/home-wraps/ (lab, run, dialogs, react, comments, sessions, legend, media .mjs/.sh). after-all (sample-regular, home-all + blocks) is finished in wrap/after-all.
DISTRUST: a-wrap/baseline.json as "before": it lacks cuts that are visible on the base today (Muscle freshness, profile name), so compare with a fresh base run.
DISTRUST: wrap/after-home (stopped part-way) and t4.log (one file only). A 404 in the console with sample-edge was not compared with the base.
DISTRUST: thirds still wrap or cut some text (block timeline labels). Combined look with weekly-streak on a half-width This week card was not checked, only the merge.
STOPPED: servers 8281 and 8282, Vite, the browser run and the test run.
