# Handover, C1 weekly streak: c81b5139 (WIP) on feature/weekly-streak, /home/user/wt/weekly-streak
All six fixes are written; NONE is tested yet. Only `tsc -b` and prettier ran on this code.
1. Old date crash: written (day difference // 7) with an API test for three week starts, own and friend's view. Test never run.
2. Wording: release.json, RELEASE-NOTES, PARITY, reference, types.ts done. README needed nothing. CHANGES.md is the lead's.
3. Best beside a shorter streak: layout A is in the code ("Best 32" small under the tile, "?" popup with the rule on own screens only).
   Layout B (a quiet line under the tiles) is NOT tried; the two are not compared at 320, 360, 390 and 440 px.
4. homeLayout.css `flex: 1 1 auto`: done, not looked at in the app. 5. weeks_off removed from API, types, tests, docs. 6. PARITY bullet kept in place, "not in the app yet".
Next: 1) ruff, pytest test_week_streak + test_sharing, the changed vitest files, eslint. 2) npm run build.
3) serve on 8271 and seed with /tmp/relay-review/weekly-streak/seed3.py: change its sample-oneweek weeks to (0,2,3,5,6,*range(8,36)); as written it gives 33, not a fall. Expected: open 5, best 32 (worked out by hand).
4) Compare layouts A and B, 200% text at 370 to 430, dark; wrap-check.mjs for home and profile (a-wrap baseline). 5) Mobile typecheck.
6) Retake pictures: home week heavy and home calendar mwf at 3 sizes, friend profile, profile ended. 7) Update r3/weekly-streak.md and its PR draft, final commit.
Distrust: r3/weekly-streak.md still describes dd6882b2 (weeks_off, old wording, "pauses"); frontend/dist is the old dd6882b2 build (both new builds stopped or failed);
the "?" with its enlarged 44 px target was never seen on a screen; the after pictures in media/weekly-streak predate the fixes.
